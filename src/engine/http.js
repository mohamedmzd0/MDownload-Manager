'use strict';

const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');
const { URL } = require('url');
const { spawnSync } = require('child_process');

const DEFAULT_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const REDIRECTS = new Set([301, 302, 303, 307, 308]);

// In-progress data (HTTP .part files, yt-dlp fragments) is kept in this hidden
// folder inside the save folder: the same volume (so the final rename is
// instant) but out of the user's way, and removed when it is empty again.
const TMP_DIR_NAME = '.myidm-tmp';
const hiddenTmpDirs = new Set();

function tmpDirFor(dir) {
  return path.join(dir, TMP_DIR_NAME);
}

/** Path of an HTTP download's .part file inside the hidden temp folder. */
function partPathFor(dir, fileName) {
  return path.join(dir, TMP_DIR_NAME, `${fileName}.part`);
}

/** Sets the Windows "hidden" attribute so Explorer hides the folder. */
function hideOnWindows(p) {
  if (process.platform !== 'win32') return;
  const key = path.resolve(p).toLowerCase();
  if (hiddenTmpDirs.has(key)) return;
  try {
    spawnSync('attrib', ['+h', p], { windowsHide: true, stdio: 'ignore', timeout: 5000 });
    hiddenTmpDirs.add(key);
  } catch {
    /* hiding is cosmetic — never fail a download because of it */
  }
}

/** Creates <dir>/.myidm-tmp (hidden on Windows) and returns its path. */
function ensureTmpDir(dir) {
  const tmp = tmpDirFor(dir);
  try {
    fs.mkdirSync(tmp, { recursive: true });
  } catch {
    return null;
  }
  hideOnWindows(tmp);
  return tmp;
}

/** Removes the hidden temp folder once it is empty (ignores errors). */
function cleanupTmpDir(dir) {
  const tmp = tmpDirFor(dir);
  try {
    if (fs.existsSync(tmp) && fs.readdirSync(tmp).length === 0) fs.rmdirSync(tmp);
  } catch {
    /* ignore */
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function sanitizeFilename(name, fallback = 'download') {
  let n = String(name || '')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/[<>:"/\\|?*]/g, '_')
    .trim();
  n = n.replace(/[. ]+$/g, '');
  if (!n) n = fallback;
  if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i.test(n)) n = '_' + n;
  if (n.length > 160) {
    const ext = path.extname(n).slice(0, 20);
    n = n.slice(0, Math.max(1, 160 - ext.length)) + ext;
  }
  return n || fallback;
}

function parseContentDisposition(cd) {
  if (!cd) return null;
  let m = /filename\*\s*=\s*([^']*)'[^']*'([^;]+)/i.exec(cd);
  if (m) {
    const v = m[2].trim().replace(/^"|"$/g, '');
    try {
      return decodeURIComponent(v);
    } catch {
      return v;
    }
  }
  m = /filename\s*=\s*"((?:\\.|[^"])*)"/i.exec(cd);
  if (!m) m = /filename\s*=\s*([^;]+)/i.exec(cd);
  if (!m) return null;
  let name = m[1].trim().replace(/^"|"$/g, '').replace(/\\(.)/g, '$1');
  if (/[\u0080-\u00ff]/.test(name)) {
    try {
      const conv = Buffer.from(name, 'latin1').toString('utf8');
      if (!conv.includes('\ufffd') && /[^\u0000-\u007f]/.test(conv)) name = conv;
    } catch {
      /* keep original */
    }
  }
  return name;
}

function filenameFromUrl(urlStr) {
  try {
    const u = new URL(urlStr);
    const seg = u.pathname.split('/').filter(Boolean).pop() || '';
    return seg ? decodeURIComponent(seg) : null;
  } catch {
    return null;
  }
}

function uniquePath(dir, fileName, isTaken = null) {
  const ext = path.extname(fileName);
  const base = fileName.slice(0, fileName.length - ext.length) || 'download';
  let candidate = path.join(dir, fileName);
  let i = 1;
  const inUse = (p) =>
    fs.existsSync(p) ||
    fs.existsSync(p + '.part') || // legacy layout: .part next to the file
    fs.existsSync(partPathFor(dir, path.basename(p))) ||
    (isTaken ? isTaken(p) : false);
  while (inUse(candidate)) {
    candidate = path.join(dir, `${base} (${i})${ext}`);
    i++;
  }
  return candidate;
}

function rawRequest(urlStr, { method = 'GET', headers = {}, signal, timeout = 30000 } = {}) {
  return new Promise((resolve, reject) => {
    let u;
    try {
      u = new URL(urlStr);
    } catch {
      return reject(new Error('Invalid URL'));
    }
    if (u.protocol !== 'http:' && u.protocol !== 'https:') {
      return reject(new Error('Unsupported protocol: ' + u.protocol));
    }
    const lib = u.protocol === 'https:' ? https : http;
    let req;
    try {
      req = lib.request(u, { method, headers, signal }, (res) => resolve({ req, res }));
    } catch (err) {
      return reject(err);
    }
    req.on('error', (err) => reject(err));
    req.setTimeout(timeout, () => req.destroy(new Error('Connection timed out')));
    req.end();
  });
}

async function requestFollowing(urlStr, { headers = {}, signal, timeout = 30000, maxRedirects = 10 } = {}) {
  let current = urlStr;
  for (let i = 0; i <= maxRedirects; i++) {
    const { req, res } = await rawRequest(current, { headers, signal, timeout });
    const status = res.statusCode || 0;
    const loc = res.headers.location;
    if (REDIRECTS.has(status) && loc) {
      res.resume();
      res.destroy();
      req.destroy();
      try {
        current = new URL(loc, current).href;
      } catch {
        throw new Error('Bad redirect URL');
      }
      continue;
    }
    return { req, res, finalUrl: current };
  }
  throw new Error('Too many redirects');
}

function parseContentRange(cr) {
  if (!cr) return null;
  const m = /bytes\s+(\d+)-(\d+)\/(\d+|\*)/i.exec(cr);
  if (!m) return null;
  return { start: Number(m[1]), end: Number(m[2]), total: m[3] === '*' ? null : Number(m[3]) };
}

/**
 * Inspect a URL: follow redirects, detect range support, total size, filename & mime.
 */
async function probe(urlStr, extraHeaders = {}, signal) {
  const headers = {
    'user-agent': DEFAULT_UA,
    accept: '*/*',
    'accept-encoding': 'identity',
    ...normalizeHeaders(extraHeaders),
    range: 'bytes=0-0',
  };
  let r = await requestFollowing(urlStr, { headers, signal, timeout: 25000 });
  let { req, res, finalUrl } = r;
  let status = res.statusCode || 0;

  // Some servers reject Range requests; retry with a plain GET.
  if (status === 416 || status === 400 || status === 501) {
    res.resume();
    res.destroy();
    req.destroy();
    const h2 = { ...headers };
    delete h2.range;
    r = await requestFollowing(urlStr, { headers: h2, signal, timeout: 25000 });
    ({ req, res, finalUrl } = r);
    status = res.statusCode || 0;
  }

  const h = res.headers;
  const statusMessage = res.statusMessage || '';
  let rangeSupported = false;
  let size = -1;
  if (status === 206) {
    rangeSupported = true;
    const cr = parseContentRange(h['content-range']);
    if (cr && cr.total != null) size = cr.total;
  } else if (status >= 200 && status < 300) {
    if (h['content-length'] != null) {
      const n = Number(h['content-length']);
      if (Number.isFinite(n) && n >= 0) size = n;
    }
  }
  const mime = String(h['content-type'] || '').split(';')[0].trim().toLowerCase();
  const cdName = parseContentDisposition(h['content-disposition']);
  const urlName = filenameFromUrl(finalUrl) || filenameFromUrl(urlStr);

  res.destroy();
  req.destroy();

  if (status >= 400) throw new Error(`HTTP ${status}${statusMessage ? ' ' + statusMessage : ''}`);
  return {
    finalUrl,
    status,
    size,
    rangeSupported,
    mime,
    filename: cdName || urlName,
    contentDisposition: h['content-disposition'] || null,
  };
}

function normalizeHeaders(headers) {
  const out = {};
  if (!headers || typeof headers !== 'object') return out;
  for (const [k, v] of Object.entries(headers)) {
    if (v === undefined || v === null || v === '') continue;
    out[String(k).toLowerCase()] = String(v);
  }
  return out;
}

module.exports = {
  DEFAULT_UA,
  TMP_DIR_NAME,
  tmpDirFor,
  partPathFor,
  hideOnWindows,
  ensureTmpDir,
  cleanupTmpDir,
  sleep,
  sanitizeFilename,
  parseContentDisposition,
  filenameFromUrl,
  uniquePath,
  rawRequest,
  requestFollowing,
  parseContentRange,
  probe,
  normalizeHeaders,
};
