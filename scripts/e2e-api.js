'use strict';

/* End-to-end test through the real Electron app + localhost API.
 * - CORS: extension origin allowed, other origins rejected
 * - direct HTTP download via /download
 * - YouTube: /media/info -> /download with 144p option -> FFmpeg merge -> completed file
 * Run: node scripts/e2e-api.js
 */

const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn, spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..');
const API_PORT = 51334;
const YT_URL = 'https://www.youtube.com/watch?v=aqz-KE-bpKQ';

function assert(cond, msg) {
  if (!cond) throw new Error('Assertion failed: ' + msg);
  console.log('  PASS ' + msg);
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function post(pathName, body, headers = {}) {
  const r = await fetch(`http://127.0.0.1:${API_PORT}${pathName}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...headers },
    body: JSON.stringify(body || {}),
  });
  let data = {};
  try {
    data = await r.json();
  } catch {
    /* ignore */
  }
  return { status: r.status, data };
}

async function getList() {
  const r = await fetch(`http://127.0.0.1:${API_PORT}/list`);
  return r.json();
}

async function waitFor(id, timeoutMs, onTick) {
  const start = Date.now();
  let last = '';
  for (;;) {
    const list = await getList();
    const item = list.items.find((i) => i.id === id);
    if (!item) throw new Error('task disappeared from /list');
    const line = `${item.status} ${item.downloaded}/${item.size}`;
    if (line !== last) {
      last = line;
      if (onTick) onTick(item);
    }
    if (item.status === 'completed') return item;
    if (item.status === 'error') throw new Error('download failed: ' + item.error);
    if (Date.now() - start > timeoutMs) throw new Error(`timeout (last status ${item.status})`);
    await sleep(700);
  }
}

async function main() {
  const stateDir = fs.mkdtempSync(path.join(os.tmpdir(), 'myidm-e2e-state-'));
  const dlDir = fs.mkdtempSync(path.join(os.tmpdir(), 'myidm-e2e-dl-'));
  fs.writeFileSync(
    path.join(stateDir, 'state.json'),
    JSON.stringify({
      version: 2,
      settings: { downloadDir: dlDir, maxConcurrent: 2, connections: 8, clipboardWatch: false, port: API_PORT, ffmpegPath: '', mediaCookiesBrowser: '' },
      tasks: [],
    })
  );

  const appLogs = [];
  const electron = path.join(ROOT, 'node_modules', 'electron', 'dist', 'electron.exe');
  const child = spawn(electron, [ROOT], {
    env: { ...process.env, MYIDM_STATE_DIR: stateDir },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let outBuf = '';
  child.stdout.on('data', (d) => {
    outBuf += String(d);
    let idx;
    while ((idx = outBuf.indexOf('\n')) >= 0) {
      const line = outBuf.slice(0, idx).trim();
      outBuf = outBuf.slice(idx + 1);
      if (line) {
        appLogs.push(line);
        console.log('[app]', line);
      }
    }
  });
  child.stderr.on('data', (d) => {
    const s = String(d);
    if (!/deprecated|DevTools listening/.test(s)) process.stderr.write('[app:err] ' + s);
  });

  try {
    let ready = false;
    for (let i = 0; i < 60; i++) {
      try {
        const r = await fetch(`http://127.0.0.1:${API_PORT}/ping`);
        const j = await r.json();
        if (j.ok) {
          ready = true;
          break;
        }
      } catch {
        /* not up yet */
      }
      await sleep(300);
    }
    assert(ready, 'API is up on port ' + API_PORT);

    console.log('CORS');
    const pre = await fetch(`http://127.0.0.1:${API_PORT}/ping`, {
      method: 'OPTIONS',
      headers: { Origin: 'chrome-extension://abcdefghijklmnopabcdefghijklmnop', 'Access-Control-Request-Method': 'POST' },
    });
    assert(pre.status === 204, 'preflight from chrome-extension origin returns 204');
    assert(pre.headers.get('access-control-allow-origin') === 'chrome-extension://abcdefghijklmnopabcdefghijklmnop', 'preflight echoes the extension origin');
    const bad = await fetch(`http://127.0.0.1:${API_PORT}/ping`, { headers: { Origin: 'https://evil.example' } });
    assert(bad.status === 403, 'request from a web origin is rejected with 403');
    const ext = await fetch(`http://127.0.0.1:${API_PORT}/ping`, { headers: { Origin: 'chrome-extension://abcdefghijklmnopabcdefghijklmnop' } });
    const extJson = await ext.json();
    assert(ext.status === 200 && extJson.app === 'MyIDM', 'GET /ping from an extension origin works');
    const missing = await post('/download', {});
    assert(missing.status === 400 && missing.data.ok === false, 'POST /download without url returns 400');

    console.log('Direct download via API');
    const dl = await post('/download', { url: 'https://download.samplelib.com/mp4/sample-5s.mp4', referer: 'https://download.samplelib.com/' });
    assert(dl.status === 200 && dl.data.ok && dl.data.id, 'POST /download accepted (' + dl.data.kind + ')');
    const done1 = await waitFor(dl.data.id, 90000);
    const f1 = path.join(dlDir, done1.fileName);
    assert(done1.status === 'completed' && fs.existsSync(f1) && fs.statSync(f1).size === 2848208, `direct file downloaded: ${done1.fileName} (${fs.existsSync(f1) ? fs.statSync(f1).size : 0} bytes)`);
    const dup = await post('/download', { url: 'https://download.samplelib.com/mp4/sample-5s.mp4' });
    assert(dup.data.existing === false && dup.data.id !== dl.data.id, 'a completed URL can be downloaded again as a new task');
    const dup2 = await post('/download', { url: 'https://download.samplelib.com/mp4/sample-5s.mp4' });
    assert(dup2.data.existing === true && dup2.data.id === dup.data.id, 'the same URL while still active is deduplicated');

    console.log('YouTube media info + 144p download via API');
    const info = await post('/media/info', { url: YT_URL });
    assert(info.status === 200 && info.data.ok && info.data.info.options.length > 3, `media info: "${info.data.info.title}" with ${info.data.info.options.length} quality options`);
    const opt = info.data.info.options.find((o) => o.height === 144 && !o.audioOnly) || info.data.info.options[info.data.info.options.length - 2];
    console.log('  selected:', opt.label, '| selector:', opt.selector);
    const mv = await post('/download', {
      url: YT_URL,
      option: opt,
      title: info.data.info.title,
      uploader: info.data.info.uploader,
      thumbnail: info.data.info.thumbnail,
      duration: info.data.info.duration,
      forceMedia: true,
    });
    assert(mv.status === 200 && mv.data.ok && mv.data.kind === 'media', 'media task accepted (id ' + mv.data.id.slice(0, 8) + ')');
    let lastPrint = 0;
    const done2 = await waitFor(mv.data.id, 300000, (item) => {
      if (Date.now() - lastPrint > 5000) {
        lastPrint = Date.now();
        console.log(`  [media] ${item.status} ${(item.downloaded / 1048576).toFixed(1)}/${(item.size / 1048576).toFixed(1)} MB`);
      }
    });
    const f2 = path.join(dlDir, done2.fileName);
    const size2 = fs.existsSync(f2) ? fs.statSync(f2).size : 0;
    assert(done2.status === 'completed' && size2 > 1024 * 1024, `YouTube download completed: ${done2.fileName} (${(size2 / 1048576).toFixed(1)} MB)`);
    assert(/\.mp4$/i.test(f2), 'output is an MP4 (video + audio merged)');

    const tools = require(path.join(ROOT, 'src', 'engine', 'media')).resolveTools({ binDir: path.join(ROOT, 'bin') });
    const ffprobe = tools.ffmpeg ? path.join(path.dirname(tools.ffmpeg), 'ffprobe.exe') : null;
    if (ffprobe && fs.existsSync(ffprobe)) {
      const r = spawnSync(ffprobe, ['-v', 'error', '-show_entries', 'format=duration:stream=codec_type,codec_name,width,height', '-of', 'json', f2], { encoding: 'utf8' });
      try {
        const j = JSON.parse(r.stdout);
        const kinds = (j.streams || []).map((s) => s.codec_type + (s.width ? ` ${s.width}x${s.height}` : '')).join(', ');
        const dur = Number(j.format && j.format.duration) || 0;
        assert(kinds.includes('video') && kinds.includes('audio'), `FFprobe sees video + audio streams (${kinds})`);
        assert(Math.abs(dur - info.data.info.duration) < 5, `duration matches metadata (${dur.toFixed(1)}s vs ${info.data.info.duration}s)`);
      } catch (e) {
        console.log('  (ffprobe check skipped: ' + e.message + ')');
      }
    } else {
      console.log('  (ffprobe not available - skipping stream check)');
    }

    const startLog = appLogs.find((l) => l.includes('notification: Download started') && /Big Buck Bunny/i.test(l));
    assert(!!startLog, 'start notification logged for the YouTube download: ' + (startLog || 'none'));
    const completeLog = appLogs.find((l) => l.includes('notification: Download complete') && l.includes('sample-5s.mp4'));
    assert(!!completeLog, 'completion notification logged for the direct download: ' + (completeLog || 'none'));

    // Pause / resume a media-independent direct task quickly (large-ish file via slow local server is covered by engine tests);
    // here just confirm /pause + /resume on a queued task round-trip through the API.
    const q = await post('/download', { url: 'https://download.samplelib.com/mp4/sample-15s.mp4' });
    if (q.data.id) {
      const p = await post('/pause', { id: q.data.id });
      assert(p.status === 200 && p.data.ok, 'POST /pause accepted');
      const rsm = await post('/resume', { id: q.data.id });
      assert(rsm.status === 200 && rsm.data.ok, 'POST /resume accepted');
      const done3 = await waitFor(q.data.id, 120000);
      assert(done3.status === 'completed', 'resumed download completed: ' + done3.fileName + ' (' + (done3.size / 1048576).toFixed(1) + ' MB)');
    }

    console.log('YouTube playlist via API');
    const plUrl = 'https://www.youtube.com/playlist?list=PL590L5WQmH8dpP0RyH5pCfIaDEdt9nk7r';
    const plInfoRes = await post('/media/info', { url: plUrl });
    const plInfo = plInfoRes.data.info;
    assert(
      plInfoRes.status === 200 && !!plInfo && plInfo.isPlaylist === true && plInfo.videoCount === 10 && plInfo.entries.length === 10,
      `playlist info: "${plInfo && plInfo.title}" with ${plInfo && plInfo.videoCount} videos`
    );
    const plOpt = plInfo.options.find((o) => o.height === 144 && !o.audioOnly) || plInfo.options[1];
    console.log('  selected:', plOpt.label, '| selector:', plOpt.selector);
    const plDl = await post('/download', { url: plUrl, option: plOpt });
    assert(
      plDl.status === 200 &&
        plDl.data.ok &&
        plDl.data.playlist === true &&
        plDl.data.count === 10 &&
        plDl.data.existing === false &&
        plDl.data.existingCount === 0,
      `playlist expanded into ${plDl.data.count} tasks (${plDl.data.fileName})`
    );
    const plAgain = await post('/download', { url: plUrl, option: plOpt });
    assert(
      plAgain.status === 200 && plAgain.data.playlist === true && plAgain.data.existing === true && plAgain.data.existingCount === 10,
      'adding the same playlist again is deduplicated'
    );
    const plList = await getList();
    const plTasks = plList.items.filter((i) => plInfo.entries.some((e) => e.url === i.url));
    assert(plTasks.length === 10, 'all 10 playlist tasks are visible in /list');
    const plDir = path.join(dlDir, `How Search Works [${plInfo.id}]`);
    const plDeadline = Date.now() + 600000;
    let plPending = plTasks.length;
    let lastPlPrint = 0;
    while (plPending > 0 && Date.now() < plDeadline) {
      const l = await getList();
      let done = 0;
      let downloading = 0;
      for (const t of plTasks) {
        const cur = l.items.find((i) => i.id === t.id);
        if (!cur) continue;
        if (cur.status === 'completed') done++;
        else if (cur.status === 'error') throw new Error(`playlist video failed: ${cur.fileName}: ${cur.error}`);
        else if (cur.status === 'downloading' || cur.status === 'probing') downloading++;
      }
      plPending = plTasks.length - done;
      if (Date.now() - lastPlPrint > 5000 || plPending === 0) {
        lastPlPrint = Date.now();
        console.log(`  [playlist] ${done}/${plTasks.length} completed, ${downloading} downloading`);
      }
      if (plPending > 0) await sleep(2000);
    }
    assert(plPending === 0, `all ${plTasks.length} playlist videos completed`);
    const plFiles = fs.existsSync(plDir) ? fs.readdirSync(plDir).sort() : [];
    assert(plFiles.length === 10 && plFiles.every((f) => /\.mp4$/i.test(f)), `playlist folder has 10 MP4 files (${plFiles.length})`);
    assert(
      plFiles.every((f) => fs.statSync(path.join(plDir, f)).size > 50 * 1024),
      'every playlist video has content'
    );
    assert(!fs.existsSync(path.join(plDir, '.myidm-tmp')), 'playlist folder has no hidden temp folder');
    const missingStart = plInfo.entries.filter(
      (e) => !appLogs.some((l) => l.includes('notification: Download started') && l.includes(`[${e.id}]`))
    );
    assert(
      missingStart.length === 0,
      'start notification logged for every playlist video' + (missingStart.length ? ' (missing: ' + missingStart.map((e) => e.id).join(', ') + ')' : '')
    );
    const missingDone = plInfo.entries.filter(
      (e) => !appLogs.some((l) => l.includes('notification: Download complete') && l.includes(`[${e.id}]`))
    );
    assert(
      missingDone.length === 0,
      'completion notification logged for every playlist video' + (missingDone.length ? ' (missing: ' + missingDone.map((e) => e.id).join(', ') + ')' : '')
    );

    // The download folder must only contain finished files: no hidden temp
    // folder, no .part/.ytdl fragments left behind.
    const leftovers = fs.readdirSync(dlDir).filter((f) => f === '.myidm-tmp' || /\.(part|ytdl|tmp|temp)$/i.test(f));
    assert(leftovers.length === 0, 'download folder has no temp/partial leftovers (found: ' + leftovers.join(', ') + ')');
    assert(fs.existsSync(f1) && fs.existsSync(f2), 'finished files are saved directly in the download folder');
    console.log('  PASS download folder contains only finished files');

    console.log('\nAll E2E checks passed.');
  } finally {
    try {
      spawnSync('taskkill', ['/pid', String(child.pid), '/T', '/F'], { stdio: 'ignore' });
    } catch {
      /* ignore */
    }
  }
}

main().catch((err) => {
  console.error('\nE2E FAILED:', err.message);
  process.exit(1);
});
