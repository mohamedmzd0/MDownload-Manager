'use strict';

/* Visual smoke test: runs the real Electron app against local test servers,
 * adds a few downloads through the public API and saves a screenshot.
 * Run: node scripts/smoke-ui.js [outPng] [smokeJsFile]
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { spawn } = require('child_process');

const ROOT = path.join(__dirname, '..');
const OUT = process.argv[2] || path.join(os.tmpdir(), 'opencode', 'myidm-rows.png');
const SMOKE_JS = process.argv[3] || '';
const API_PORT = 51333;
const SERVER_PORT = 8123;

const FILE_A = crypto.randomBytes(2 * 1024 * 1024); // finishes quickly
const FILE_B = crypto.randomBytes(24 * 1024 * 1024); // long download
const FILE_C = crypto.randomBytes(12 * 1024 * 1024); // will be queued/paused

function serve(req, res, buf, { delay, filename }) {
  let start = 0;
  let end = buf.length - 1;
  let status = 200;
  res.setHeader('Content-Type', 'application/octet-stream');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.setHeader('Accept-Ranges', 'bytes');
  if (req.headers.range) {
    const m = /bytes=(\d+)-(\d*)/.exec(req.headers.range);
    if (m) {
      start = Number(m[1]);
      end = m[2] ? Math.min(Number(m[2]), buf.length - 1) : buf.length - 1;
      if (start >= buf.length) {
        res.writeHead(416, { 'Content-Range': `bytes */${buf.length}` });
        return res.end();
      }
      status = 206;
      res.setHeader('Content-Range', `bytes ${start}-${end}/${buf.length}`);
    }
  }
  res.setHeader('Content-Length', end - start + 1);
  res.writeHead(status);
  let pos = start;
  let stopped = false;
  req.on('close', () => (stopped = true));
  res.on('close', () => (stopped = true));
  const pump = () => {
    if (stopped || res.destroyed) return;
    if (pos > end) return res.end();
    const len = Math.min(64 * 1024, end - pos + 1);
    res.write(Buffer.from(buf.subarray(pos, pos + len)));
    pos += len;
    setTimeout(pump, delay);
  };
  pump();
}

const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://localhost');
  if (u.pathname === '/fast.bin') return serve(req, res, FILE_A, { delay: 6, filename: 'sample-report.zip' });
  if (u.pathname === '/slow.bin') return serve(req, res, FILE_B, { delay: 55, filename: 'training-video-1080p.mp4' });
  if (u.pathname === '/queued.bin') return serve(req, res, FILE_C, { delay: 55, filename: 'photos-backup.rar' });
  if (u.pathname === '/missing.zip') {
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    return res.end('not found');
  }
  res.writeHead(404);
  res.end();
});

async function postJson(port, pathName, body) {
  const r = await fetch(`http://127.0.0.1:${port}${pathName}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body || {}),
  });
  return r.json();
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function main() {
  await new Promise((r) => server.listen(SERVER_PORT, '127.0.0.1', r));
  const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'myidm-smoke-state-'));
  const dlDir = fs.mkdtempSync(path.join(os.tmpdir(), 'myidm-smoke-dl-'));
  fs.writeFileSync(
    path.join(stateDir, 'state.json'),
    JSON.stringify({
      version: 1,
      settings: {
        downloadDir: dlDir,
        maxConcurrent: 2,
        connections: 8,
        speedLimitKB: 0,
        autoStart: true,
        clipboardWatch: false,
        minimizeToTray: false,
        port: API_PORT,
        mediaCookiesBrowser: '',
        ffmpegPath: '',
      },
      tasks: [],
    })
  );

  // Pre-seed a completed + failed item so the screenshot also shows finished rows
  const electron = path.join(ROOT, 'node_modules', 'electron', 'dist', 'electron.exe');
  const env = {
    ...process.env,
    MYIDM_SMOKE: '1',
    MYIDM_SMOKE_OUT: OUT,
    MYIDM_SMOKE_DELAY: process.env.SMOKE_DELAY || '9000',
    MYIDM_STATE_DIR: stateDir,
  };
  if (SMOKE_JS) env.MYIDM_SMOKE_JS = SMOKE_JS;
  const child = spawn(electron, [ROOT], { env, stdio: ['ignore', 'pipe', 'pipe'] });
  child.stdout.on('data', (d) => process.stdout.write(`[electron] ${d}`));
  child.stderr.on('data', (d) => {
    const s = String(d);
    if (!/deprecated|DevTools listening/.test(s)) process.stderr.write(`[electron:err] ${s}`);
  });
  child.on('exit', () => server.close());

  // wait for API
  let ready = false;
  for (let i = 0; i < 40; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${API_PORT}/ping`);
      const d = await r.json();
      if (d.ok) {
        ready = true;
        break;
      }
    } catch {
      /* not yet */
    }
    await sleep(250);
  }
  if (!ready) throw new Error('API did not come up');

  const base = `http://127.0.0.1:${SERVER_PORT}`;
  await postJson(API_PORT, '/download', { url: `${base}/missing.zip` });
  await sleep(1200);
  await postJson(API_PORT, '/download', { url: `${base}/queued.bin` });
  const second = await postJson(API_PORT, '/download', { url: `${base}/slow.bin` });
  await sleep(1500);
  await postJson(API_PORT, '/pause', { id: second.id });
  await postJson(API_PORT, '/download', { url: `${base}/fast.bin` });
  // add another slow one to keep one actively downloading at screenshot time
  await sleep(300);
  await postJson(API_PORT, '/download', { url: `${base}/slow.bin?copy=2` });
  console.log('seeded downloads; waiting for screenshot...');
  await new Promise((resolve) => child.on('exit', resolve));
  console.log('out:', OUT);
}

main().catch((err) => {
  console.error('smoke failed:', err);
  try {
    server.close();
  } catch {
    /* ignore */
  }
  process.exit(1);
});
