'use strict';

const { spawn, execFileSync } = require('child_process');
const path = require('path');
const fs = require('fs');
const { tmpDirFor } = require('./http');

const MEDIA_HOST_PATTERNS = [
  /(^|\.)youtube\.com$/i,
  /(^|\.)youtu\.be$/i,
  /(^|\.)facebook\.com$/i,
  /^fb\.watch$/i,
  /(^|\.)fb\.com$/i,
  /(^|\.)instagram\.com$/i,
  /(^|\.)tiktok\.com$/i,
  /(^|\.)twitter\.com$/i,
  /(^|\.)x\.com$/i,
  /(^|\.)vimeo\.com$/i,
  /(^|\.)dailymotion\.com$/i,
  /(^|\.)twitch\.tv$/i,
  /(^|\.)soundcloud\.com$/i,
  /(^|\.)bilibili\.com$/i,
  /(^|\.)reddit\.com$/i,
  /(^|\.)pinterest\.com$/i,
  /(^|\.)linkedin\.com$/i,
  /(^|\.)snapchat\.com$/i,
  /(^|\.)rumble\.com$/i,
  /(^|\.)streamable\.com$/i,
  /(^|\.)vk\.com$/i,
  /(^|\.)ok\.ru$/i,
  /(^|\.)bandcamp\.com$/i,
];

// Upper bound of videos expanded from one playlist into individual tasks.
const MAX_PLAYLIST_ENTRIES = 200;

function safeHost(url) {
  try {
    return new URL(url).hostname.replace(/^www\./i, '').toLowerCase();
  } catch {
    return '';
  }
}

function isMediaUrl(url) {
  try {
    const u = new URL(url);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
    const host = u.hostname.replace(/^www\./i, '');
    return MEDIA_HOST_PATTERNS.some((re) => re.test(host));
  } catch {
    return false;
  }
}

/** True for playlist links (YouTube playlist / watch?list=, SoundCloud sets, generic ?list=). */
function isPlaylistUrl(url) {
  try {
    const u = new URL(url);
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
    const host = u.hostname.replace(/^www\./i, '').toLowerCase();
    if (/(^|\.)(youtube\.com|youtu\.be)$/i.test(host)) {
      if (u.searchParams.has('list')) return true;
      if (/^\/playlist\/?$/i.test(u.pathname)) return true;
      return false;
    }
    if (/(^|\.)soundcloud\.com$/i.test(host) && /\/sets\//i.test(u.pathname)) return true;
    return u.searchParams.has('list');
  } catch {
    return false;
  }
}

function safeWhere(cmd) {
  try {
    const out = execFileSync('where', [cmd], { encoding: 'utf8', windowsHide: true, timeout: 3000 });
    return out
      .split(/\r?\n/)
      .map((s) => s.trim())
      .filter(Boolean);
  } catch {
    return [];
  }
}

function findFfmpeg(explicit) {
  const candidates = [];
  if (explicit) candidates.push(explicit);
  candidates.push(...safeWhere('ffmpeg'));
  if (process.env.LOCALAPPDATA) {
    candidates.push(path.join(process.env.LOCALAPPDATA, 'Microsoft', 'WinGet', 'Links', 'ffmpeg.exe'));
  }
  for (const c of candidates) {
    try {
      if (c && fs.existsSync(c)) return c;
    } catch {
      /* ignore */
    }
  }
  return null;
}

function findOnPath(cmd) {
  const list = safeWhere(cmd);
  return list.find((p) => fs.existsSync(p)) || null;
}

/**
 * Resolve external tools (yt-dlp, ffmpeg, JS runtime for YouTube).
 */
function resolveTools({ binDir, ytdlpPath, ffmpegPath, mediaCookiesBrowser } = {}) {
  let ytdlp = ytdlpPath;
  if (!ytdlp) {
    const bundled = binDir ? path.join(binDir, 'yt-dlp.exe') : '';
    ytdlp = bundled && fs.existsSync(bundled) ? bundled : 'yt-dlp';
  }
  const deno = binDir ? path.join(binDir, 'deno.exe') : '';
  const ffmpeg = findFfmpeg(ffmpegPath);
  return {
    ytdlp,
    ffmpeg: ffmpeg || null,
    deno: deno && fs.existsSync(deno) ? deno : null,
    node: findOnPath('node'),
    cookies: mediaCookiesBrowser || '',
  };
}

const jsRuntimeSupport = new Map();
function supportsJsRuntimes(ytdlp) {
  if (jsRuntimeSupport.has(ytdlp)) return jsRuntimeSupport.get(ytdlp);
  let ok = false;
  try {
    const out = execFileSync(ytdlp, ['--help'], { encoding: 'utf8', windowsHide: true, timeout: 15000 });
    ok = out.includes('--js-runtimes');
  } catch {
    ok = false;
  }
  jsRuntimeSupport.set(ytdlp, ok);
  return ok;
}

function ytDlpBaseArgs(tools) {
  const args = [];
  if (supportsJsRuntimes(tools.ytdlp)) {
    if (tools.deno) args.push('--js-runtimes', `deno:${tools.deno}`);
    else if (tools.node) args.push('--js-runtimes', `node:${tools.node}`);
  }
  if (tools.cookies) args.push('--cookies-from-browser', tools.cookies);
  return args;
}

function killTree(child) {
  if (!child || child.exitCode !== null || child.killed) return;
  try {
    if (process.platform === 'win32' && child.pid) {
      spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true, stdio: 'ignore' });
    } else {
      child.kill('SIGKILL');
    }
  } catch {
    try {
      child.kill();
    } catch {
      /* ignore */
    }
  }
}

function cleanYtError(text) {
  if (!text) return '';
  const lines = text
    .replace(/\r/g, '')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  const errs = [];
  let capture = false;
  for (const l of lines) {
    if (/^ERROR:/.test(l)) {
      capture = true;
      errs.push(l);
    } else if (capture) {
      if (l.startsWith('[')) break;
      errs.push(l);
    }
  }
  let msg = errs.join(' ').replace(/^ERROR:\s*/, '').replace(/\s+/g, ' ').trim();
  if (!msg) msg = lines[lines.length - 1] || '';
  msg = msg.replace(/^ERROR:\s*/, '');
  return msg.slice(0, 400);
}

function augmentError(msg) {
  const m = String(msg || '');
  const lower = m.toLowerCase();
  if (lower.includes('sign in to confirm') || lower.includes('not a bot') || lower.includes('confirm your age')) {
    return (
      m +
      ' — Open MyIDM Settings → Media and enable "Use browser cookies" (pick the browser where you are logged in to YouTube).'
    );
  }
  return m;
}

// ------------------------------------------------------------ media metadata

function rawInfo(url, tools, { onChild } = {}) {
  return new Promise((resolve, reject) => {
    // --flat-playlist lists playlist entries quickly (no per-video probe); for a
    // single video URL yt-dlp still returns the full format list.
    const args = [
      '-J',
      '--flat-playlist',
      '--playlist-end',
      String(MAX_PLAYLIST_ENTRIES),
      '--no-warnings',
      '--no-progress',
      '--socket-timeout',
      '25',
      ...ytDlpBaseArgs(tools),
      url,
    ];
    let child;
    try {
      child = spawn(tools.ytdlp, args, { windowsHide: true });
    } catch (err) {
      return reject(new Error(err.code === 'ENOENT' ? 'yt-dlp was not found on this system' : err.message));
    }
    if (onChild) onChild(child);
    let out = '';
    let err = '';
    let done = false;
    const finish = (fn, val) => {
      if (done) return;
      done = true;
      fn(val);
    };
    child.stdout.on('data', (d) => {
      out += d;
      if (out.length > 40 * 1024 * 1024) killTree(child);
    });
    child.stderr.on('data', (d) => {
      err += d;
      if (err.length > 60000) err = err.slice(-30000);
    });
    child.on('error', (e) =>
      finish(reject, new Error(e.code === 'ENOENT' ? 'yt-dlp was not found on this system' : e.message))
    );
    child.on('close', (code) => {
      if (code === 0 && out.trim()) {
        try {
          finish(resolve, JSON.parse(out));
        } catch {
          finish(reject, new Error('Could not parse media information returned by yt-dlp'));
        }
      } else {
        const msg = cleanYtError(err) || `yt-dlp exited with code ${code}`;
        finish(reject, new Error(augmentError(msg)));
      }
    });
  });
}

function fmtSize(f) {
  if (!f) return null;
  return f.filesize || f.filesize_approx || null;
}

function approxSize(info, height, audioOnly) {
  const formats = (info.formats || []).filter((f) => f && f.format_id);
  const hasAudio = (f) => f.acodec && f.acodec !== 'none' && f.acodec !== 'undefined';
  const hasVideo = (f) => f.vcodec && f.vcodec !== 'none' && f.vcodec !== 'undefined' && f.height > 0;
  const audioCandidates = formats.filter((f) => f.vcodec === 'none' && hasAudio(f) && fmtSize(f));
  // Best audio estimate: prefer M4A (what `bestaudio[ext=m4a]` picks), else the largest known audio.
  const bestAudio = (() => {
    const m4a = audioCandidates.filter((f) => f.ext === 'm4a').sort((a, b) => fmtSize(b) - fmtSize(a));
    if (m4a.length) return fmtSize(m4a[0]);
    const any = audioCandidates.slice().sort((a, b) => fmtSize(b) - fmtSize(a));
    return any.length ? fmtSize(any[0]) : null;
  })();
  if (audioOnly) return bestAudio;

  const maxH = height || Infinity;
  const vids = formats.filter((f) => hasVideo(f) && f.height <= maxH && fmtSize(f));
  // Prefer the highest resolution that has a known size, MP4 first (matches the selectors), then the biggest at that height.
  const topHeight = vids.reduce((m, f) => Math.max(m, f.height), 0);
  if (topHeight > 0) {
    const atH = vids.filter((f) => f.height === topHeight);
    const bySize = (a, b) => fmtSize(b) - fmtSize(a);
    // The selectors prefer a video-only stream + best audio, so estimate that first.
    const videoOnly = atH.filter((f) => !hasAudio(f));
    const mp4Only = videoOnly.filter((f) => f.ext === 'mp4').sort(bySize);
    const anyOnly = videoOnly.slice().sort(bySize);
    const v = mp4Only[0] || anyOnly[0];
    if (v) {
      const vSize = fmtSize(v);
      if (vSize) return bestAudio ? vSize + bestAudio : vSize;
    }
    // No video-only stream with a known size: fall back to the progressive file.
    const prog = atH.filter((f) => hasAudio(f)).sort(bySize);
    if (prog.length) return fmtSize(prog[0]);
  }
  return null;
}

function heightLabel(h) {
  if (h >= 4320) return `${h}p (8K)`;
  if (h >= 2160) return `${h}p (4K)`;
  if (h >= 1440) return `${h}p (2K)`;
  if (h >= 1080) return `${h}p (Full HD)`;
  if (h >= 720) return `${h}p (HD)`;
  return `${h}p`;
}

function buildOptions(info, tools) {
  const hasFf = !!tools.ffmpeg;
  const formats = (info.formats || []).filter((f) => f && f.format_id);
  const heights = [
    ...new Set(
      formats
        .filter((f) => f.vcodec && f.vcodec !== 'none' && f.height && f.height >= 144)
        .map((f) => f.height)
    ),
  ]
    .sort((a, b) => b - a)
    .slice(0, 8);

  const options = [];
  options.push({
    id: 'best',
    label: 'Best quality (video + audio)',
    height: null,
    audioOnly: false,
    selector: hasFf ? 'bestvideo*+bestaudio/best' : 'best[ext=mp4]/best',
    size: approxSize(info, null, false),
  });
  for (const h of heights) {
    options.push({
      id: `h${h}`,
      label: heightLabel(h),
      height: h,
      audioOnly: false,
      selector: hasFf
        ? `bestvideo[height<=${h}][ext=mp4]+bestaudio[ext=m4a]/bestvideo[height<=${h}]+bestaudio/best[height<=${h}]/best`
        : `best[height<=${h}][ext=mp4]/best[height<=${h}]/best`,
      size: approxSize(info, h, false),
    });
  }
  options.push({
    id: 'audio-mp3',
    label: hasFf ? 'Audio only — MP3' : 'Audio only (M4A / original)',
    height: null,
    audioOnly: true,
    selector: hasFf ? 'bestaudio/best' : 'bestaudio[ext=m4a]/bestaudio/best',
    size: approxSize(info, null, true),
  });
  return options;
}

function isPlaylistData(raw) {
  if (!raw || typeof raw !== 'object') return false;
  const type = String(raw._type || '');
  return (type === 'playlist' || type === 'multi_video') && Array.isArray(raw.entries);
}

function pickThumb(info) {
  if (!info || typeof info !== 'object') return '';
  if (typeof info.thumbnail === 'string' && info.thumbnail) return info.thumbnail;
  if (Array.isArray(info.thumbnails) && info.thumbnails.length) {
    const last = info.thumbnails[info.thumbnails.length - 1];
    if (last && last.url) return last.url;
  }
  return '';
}

function normalizeEntry(e, index = 0) {
  if (!e || typeof e !== 'object') return null;
  const id = e.id != null ? String(e.id) : '';
  let url = e.webpage_url || e.url || e.original_url || '';
  if (url && !/^https?:\/\//i.test(url)) {
    url = id ? `https://www.youtube.com/watch?v=${encodeURIComponent(id)}` : '';
  }
  // Flat playlist entries usually carry a full URL; YouTube only gives the id in some cases.
  if (!url && id) url = `https://www.youtube.com/watch?v=${encodeURIComponent(id)}`;
  if (!url || !/^https?:\/\//i.test(url)) return null;
  const isYt = /(^|\.)(youtube\.com|youtu\.be)$/i.test(safeHost(url));
  return {
    id: id || `entry-${index + 1}`,
    url,
    title: e.title || e.fulltitle || `Video ${index + 1}`,
    duration: Number(e.duration) || 0,
    uploader: e.uploader || e.channel || e.owner || '',
    thumbnail: pickThumb(e) || (isYt && id ? `https://i.ytimg.com/vi/${encodeURIComponent(id)}/hqdefault.jpg` : ''),
  };
}

/** Quality choices for a whole playlist (entries are flat: no per-video format list). */
function buildPlaylistOptions(tools) {
  const hasFf = !!tools.ffmpeg;
  const options = [
    {
      id: 'best',
      label: 'Best quality (video + audio)',
      height: null,
      audioOnly: false,
      selector: hasFf ? 'bestvideo*+bestaudio/best' : 'best[ext=mp4]/best',
      size: null,
    },
  ];
  for (const h of [2160, 1440, 1080, 720, 480, 360, 240, 144]) {
    options.push({
      id: `h${h}`,
      label: heightLabel(h),
      height: h,
      audioOnly: false,
      selector: hasFf
        ? `bestvideo[height<=${h}][ext=mp4]+bestaudio[ext=m4a]/bestvideo[height<=${h}]+bestaudio/best[height<=${h}]/best`
        : `best[height<=${h}][ext=mp4]/best[height<=${h}]/best`,
      size: null,
    });
  }
  options.push({
    id: 'audio-mp3',
    label: hasFf ? 'Audio only — MP3' : 'Audio only (M4A / original)',
    height: null,
    audioOnly: true,
    selector: hasFf ? 'bestaudio/best' : 'bestaudio[ext=m4a]/bestaudio/best',
    size: null,
  });
  return options;
}

function summarizeInfo(raw, tools) {
  if (isPlaylistData(raw)) {
    const entries = (raw.entries || []).map((e, i) => normalizeEntry(e, i)).filter(Boolean);
    const first = entries[0] || null;
    return {
      id: raw.id || 'playlist',
      title: raw.title || raw.playlist_title || 'Playlist',
      uploader: raw.uploader || raw.channel || raw.playlist_uploader || (first && first.uploader) || '',
      duration: entries.reduce((sum, e) => sum + (e.duration || 0), 0),
      thumbnail: pickThumb(raw) || (first && first.thumbnail) || '',
      webpageUrl: raw.webpage_url || raw.original_url || '',
      extractor: raw.extractor_key || raw.extractor || '',
      isLive: false,
      isPlaylist: true,
      videoCount: entries.length,
      totalCount: Math.max(Number(raw.playlist_count) || 0, entries.length),
      entries,
      options: entries.length ? buildPlaylistOptions(tools) : [],
    };
  }
  let info = raw;
  if (info && Array.isArray(info.entries) && info.entries.length && !info.formats) {
    info = info.entries.find((e) => e && e.formats) || info.entries[0] || {};
  }
  return {
    id: info.id || 'media',
    title: info.title || info.fulltitle || info.description?.slice(0, 80) || 'Untitled media',
    uploader: info.uploader || info.channel || info.owner || '',
    duration: Number(info.duration) || 0,
    thumbnail: pickThumb(info),
    webpageUrl: info.webpage_url || info.original_url || '',
    extractor: info.extractor_key || info.extractor || '',
    isLive: !!info.is_live,
    isPlaylist: false,
    options: buildOptions(info, tools),
  };
}

function fetchMediaInfo(url, tools, opts = {}) {
  return rawInfo(url, tools, opts).then((raw) => summarizeInfo(raw, tools));
}

/**
 * Build the yt-dlp command line used to download a media task.
 */
function buildDownloadArgs(task, tools) {
  const hasFf = !!tools.ffmpeg;
  const option = task.option || { audioOnly: false, selector: null };
  const audioOnly = !!option.audioOnly;
  const selector =
    option.selector ||
    (audioOnly
      ? hasFf
        ? 'bestaudio/best'
        : 'bestaudio[ext=m4a]/bestaudio/best'
      : hasFf
      ? 'bestvideo*+bestaudio/best'
      : 'best[ext=mp4]/best');

  // The output template is relative: yt-dlp resolves it against `home` for the
  // finished file and keeps fragments / .part / merge intermediates in `temp`
  // (the hidden <dir>/.myidm-tmp/<task id> folder) while downloading.
  // Escape '%' so yt-dlp treats the base name literally, then append the ext field.
  const safeBase = String(task.baseName).replace(/%/g, '%%');
  const template = `${safeBase}.%(ext)s`;
  const taskTmp = mediaTmpDirFor(task.dir, task.id || 'task');

  const args = [
    ...ytDlpBaseArgs(tools),
    '--newline',
    '--no-playlist',
    '--no-warnings',
    '--continue',
    '--no-mtime',
    '--concurrent-fragments',
    '4',
    '--socket-timeout',
    '30',
    '--retries',
    '10',
    '--fragment-retries',
    '10',
    '--progress-template',
    'download:MYIDM_PROG %(progress.downloaded_bytes)s %(progress.total_bytes)s %(progress.total_bytes_estimate)s %(progress.speed)s %(progress.eta)s',
    '--progress',
    '--print',
    'after_move:MYIDM_FILE %(filepath)s',
    '--paths',
    `home:${task.dir}`,
    '--paths',
    `temp:${taskTmp}`,
    '-o',
    template,
    '-f',
    selector,
  ];
  if (audioOnly && hasFf) {
    args.push('-x', '--audio-format', 'mp3', '--audio-quality', '0');
  } else if (!audioOnly) {
    args.push('--merge-output-format', 'mp4');
  }
  if (tools.ffmpeg) args.push('--ffmpeg-location', tools.ffmpeg);
  args.push(task.url);
  return args;
}

/** Hidden working folder for one media task's yt-dlp temp files. */
function mediaTmpDirFor(dir, taskId) {
  return path.join(tmpDirFor(dir), String(taskId));
}

module.exports = {
  isMediaUrl,
  isPlaylistUrl,
  isPlaylistData,
  MAX_PLAYLIST_ENTRIES,
  resolveTools,
  fetchMediaInfo,
  mediaTmpDirFor,
  buildDownloadArgs,
  buildOptions,
  buildPlaylistOptions,
  normalizeEntry,
  summarizeInfo,
  killTree,
  cleanYtError,
  augmentError,
  findFfmpeg,
};
