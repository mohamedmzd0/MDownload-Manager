'use strict';

const http = require('http');
const media = require('../engine/media');

const MAX_BODY = 2 * 1024 * 1024;

function isAllowedOrigin(origin) {
  if (!origin) return true; // native apps / curl have no Origin
  return /^(chrome|moz|edge|safari-web)-extension:\/\//i.test(origin);
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > MAX_BODY) {
        reject(new Error('Request body too large'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(new Error('Invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, status, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

/**
 * Local HTTP API used by the MyIDM browser extension.
 * Binds to 127.0.0.1 only.
 */
async function startApiServer({ engine, port = 51234, version = '1.0.0', onPort = null, log = () => {} }) {
  const handler = async (req, res) => {
    const origin = req.headers.origin;
    if (isAllowedOrigin(origin)) {
      if (origin) {
        res.setHeader('Access-Control-Allow-Origin', origin);
        res.setHeader('Vary', 'Origin');
      }
      res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
      res.setHeader('Access-Control-Allow-Private-Network', 'true');
      res.setHeader('Access-Control-Max-Age', '600');
    } else {
      return sendJson(res, 403, { ok: false, error: 'Origin not allowed' });
    }
    if (req.method === 'OPTIONS') {
      res.writeHead(204);
      return res.end();
    }

    let u;
    try {
      u = new URL(req.url, 'http://127.0.0.1');
    } catch {
      return sendJson(res, 400, { ok: false, error: 'Bad request' });
    }
    const pathName = u.pathname.replace(/\/+$/, '') || '/';

    try {
      if (req.method === 'GET' && pathName === '/ping') {
        return sendJson(res, 200, {
          ok: true,
          app: 'MyIDM',
          version,
          port: actualPort,
          active: engine.getSnapshot().activeCount,
          language: engine.settings.language || 'en',
        });
      }

      if (req.method === 'GET' && pathName === '/list') {
        const snap = engine.getSnapshot();
        return sendJson(res, 200, {
          ok: true,
          totalSpeed: snap.totalSpeed,
          items: snap.items.map((i) => ({
            id: i.id,
            kind: i.kind,
            url: i.url,
            fileName: i.fileName,
            size: i.size,
            downloaded: i.downloaded,
            status: i.status,
            speed: i.speed,
            eta: i.eta,
            error: i.error,
          })),
        });
      }

      if (req.method === 'POST' && pathName === '/media/info') {
        const body = await readJson(req);
        if (!body.url) return sendJson(res, 400, { ok: false, error: 'Missing "url"' });
        const info = await engine.fetchMediaInfo(body.url);
        return sendJson(res, 200, { ok: true, info });
      }

      if (req.method === 'POST' && pathName === '/download') {
        const body = await readJson(req);
        if (!body.url || typeof body.url !== 'string') return sendJson(res, 400, { ok: false, error: 'Missing "url"' });
        const opts = {};
        if (body.forceMedia) opts.kind = 'media';
        if (body.fileName && typeof body.fileName === 'string') opts.fileName = body.fileName.slice(0, 200);
        const referer = body.referer || body.pageUrl;
        if (referer && typeof referer === 'string' && /^https?:\/\//i.test(referer)) opts.pageUrl = referer;
        if (body.userAgent && typeof body.userAgent === 'string') opts.headers = { ...(opts.headers || {}), 'user-agent': body.userAgent };
        if (body.cookie && typeof body.cookie === 'string') opts.headers = { ...(opts.headers || {}), cookie: body.cookie };
        if (body.option && typeof body.option === 'object' && body.option.selector) {
          opts.option = {
            id: String(body.option.id || 'best'),
            label: String(body.option.label || 'Best quality'),
            height: body.option.height || null,
            audioOnly: !!body.option.audioOnly,
            selector: String(body.option.selector),
          };
          opts.formatLabel = opts.option.label;
        }
        if (body.title) opts.title = String(body.title);
        if (body.uploader) opts.uploader = String(body.uploader);
        if (body.thumbnail && /^https?:\/\//i.test(body.thumbnail)) opts.thumbnail = String(body.thumbnail);
        if (body.duration) opts.duration = Number(body.duration) || 0;
        if (typeof body.dir === 'string' && body.dir.trim()) opts.dir = body.dir.trim();

        // Playlist link: expand into one media task per video (saved in a
        // playlist subfolder). If yt-dlp reports a single video instead (e.g. a
        // watch URL whose list is unavailable), fall through to a normal task.
        if (media.isMediaUrl(body.url) && media.isPlaylistUrl(body.url)) {
          let info = null;
          try {
            info = await engine.fetchMediaInfo(body.url);
          } catch {
            info = null;
          }
          if (info && info.isPlaylist) {
            const expanded = engine.addPlaylist(body.url, { info, option: opts.option || null, dir: opts.dir });
            log(
              `[api] playlist requested: ${body.url} -> ${expanded.tasks.length} task(s)${expanded.existingCount ? ` (${expanded.existingCount} existing)` : ''}`
            );
            return sendJson(res, 200, {
              ok: true,
              id: expanded.tasks[0] ? expanded.tasks[0].id : null,
              kind: 'media',
              existing: expanded.existing,
              playlist: true,
              count: expanded.tasks.length,
              existingCount: expanded.existingCount,
              fileName: info.title || 'Playlist',
            });
          }
          if (info && info.options && info.options.length) {
            opts.kind = 'media';
            if (!opts.option) {
              opts.option = info.options[0];
              opts.formatLabel = opts.option.label;
            }
            if (!opts.title) opts.title = info.title || '';
            if (!opts.uploader) opts.uploader = info.uploader || '';
            if (!opts.thumbnail) opts.thumbnail = info.thumbnail || '';
            if (!opts.duration) opts.duration = info.duration || 0;
            if (!opts.info) opts.info = info;
          }
        }

        const { task, existing } = engine.addUrl(body.url, opts);
        log(`[api] download requested: ${body.url} (${task.kind}) -> ${task.id}${existing ? ' (existing)' : ''}`);
        return sendJson(res, 200, {
          ok: true,
          id: task.id,
          kind: task.kind,
          existing: !!existing,
          fileName: task.fileName || opts.fileName || '',
        });
      }

      if (req.method === 'POST' && pathName === '/pause') {
        const body = await readJson(req);
        if (!body.id) return sendJson(res, 400, { ok: false, error: 'Missing "id"' });
        await engine.pause(body.id);
        return sendJson(res, 200, { ok: true });
      }

      if (req.method === 'POST' && pathName === '/resume') {
        const body = await readJson(req);
        if (!body.id) return sendJson(res, 400, { ok: false, error: 'Missing "id"' });
        engine.resume(body.id);
        return sendJson(res, 200, { ok: true });
      }

      return sendJson(res, 404, { ok: false, error: 'Not found' });
    } catch (err) {
      return sendJson(res, 500, { ok: false, error: (err && err.message) || String(err) });
    }
  };

  let actualPort = port;
  const server = http.createServer((req, res) => {
    handler(req, res).catch((err) => {
      try {
        sendJson(res, 500, { ok: false, error: (err && err.message) || String(err) });
      } catch {
        /* ignore */
      }
    });
  });

  const tryListen = (p) =>
    new Promise((resolve, reject) => {
      const onError = (err) => {
        server.removeListener('listening', onListening);
        reject(err);
      };
      const onListening = () => {
        server.removeListener('error', onError);
        resolve();
      };
      server.once('error', onError);
      server.once('listening', onListening);
      server.listen(p, '127.0.0.1');
    });

  let lastErr = null;
  for (let i = 0; i < 12; i++) {
    const p = Math.min(65535, port + i);
    try {
      await tryListen(p);
      actualPort = p;
      lastErr = null;
      break;
    } catch (err) {
      lastErr = err;
      if (err.code !== 'EADDRINUSE' && err.code !== 'EACCES') break;
    }
  }
  if (lastErr) throw lastErr;
  log(`[api] MyIDM browser API listening on http://127.0.0.1:${actualPort}`);
  if (onPort) onPort(actualPort);

  return {
    server,
    port: actualPort,
    close: () =>
      new Promise((resolve) => {
        try {
          server.close(() => resolve());
        } catch {
          resolve();
        }
      }),
  };
}

module.exports = { startApiServer };
