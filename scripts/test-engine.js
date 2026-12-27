'use strict';

/* Headless test for the download engine (no Electron needed).
 * Run: node scripts/test-engine.js
 */

const http = require('http');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const os = require('os');
const assert = require('assert');
const { execFileSync } = require('child_process');
const { DownloadEngine } = require('../src/engine/DownloadEngine');

const DATA = crypto.randomBytes(8 * 1024 * 1024 + 12345);
const DATA_HASH = crypto.createHash('sha256').update(DATA).digest('hex');
const DATA_A = crypto.randomBytes(2 * 1024 * 1024 + 777);
const DATA_B = crypto.randomBytes(2 * 1024 * 1024 + 555);
const sha256 = (buf) => crypto.createHash('sha256').update(buf).digest('hex');
const DATA_A_HASH = sha256(DATA_A);
const DATA_B_HASH = sha256(DATA_B);

function sendData(req, res, buf, { ranges = true, filename = 'test-file.bin', delay = 80, chunk = 64 * 1024, contentType = 'application/octet-stream' } = {}) {
  let start = 0;
  let end = buf.length - 1;
  let status = 200;
  res.setHeader('Content-Type', contentType);
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.setHeader('Accept-Ranges', ranges ? 'bytes' : 'none');
  if (ranges && req.headers.range) {
    const m = /bytes=(\d+)-(\d*)/.exec(req.headers.range);
    if (m) {
      start = Number(m[1]);
      end = m[2] ? Math.min(Number(m[2]), buf.length - 1) : buf.length - 1;
      if (start > end || start >= buf.length) {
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
    const len = Math.min(chunk, end - pos + 1);
    res.write(Buffer.from(buf.subarray(pos, pos + len)));
    pos += len;
    setTimeout(pump, delay);
  };
  pump();
}

const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://localhost');
  if (u.pathname === '/file.bin') return sendData(req, res, DATA);
  if (u.pathname === '/norange.bin') return sendData(req, res, DATA, { ranges: false, filename: 'no-range.bin', delay: 8 });
  if (u.pathname === '/redirect') {
    res.writeHead(302, { Location: '/file.bin' });
    return res.end();
  }
  if (u.pathname === '/slow-small.bin') return sendData(req, res, DATA.subarray(0, 300 * 1024), { filename: 'small.bin', delay: 120 });
  // Two different files that both advertise the same name (same-name concurrency test).
  if (u.pathname === '/same-a') return sendData(req, res, DATA_A, { filename: 'duplicate.bin', delay: 25 });
  if (u.pathname === '/same-b') return sendData(req, res, DATA_B, { filename: 'duplicate.bin', delay: 25 });
  res.writeHead(404, { 'Content-Type': 'text/plain' });
  res.end('not found');
});

function tmpDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

function sha256File(p) {
  return crypto.createHash('sha256').update(fs.readFileSync(p)).digest('hex');
}

function waitFor(engine, id, pred, timeoutMs, label) {
  return new Promise((resolve, reject) => {
    const start = Date.now();
    const timer = setInterval(() => {
      const t = engine.tasks.get(id);
      if (!t) return;
      if (pred(t)) {
        clearInterval(timer);
        resolve(t);
      } else if (Date.now() - start > timeoutMs) {
        clearInterval(timer);
        reject(new Error(`Timeout waiting for ${label || 'condition'} (status=${t.status}, downloaded=${t.downloaded}/${t.size}, error=${t.error})`));
      }
    }, 50);
  });
}

async function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function main() {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const port = server.address().port;
  const base = `http://127.0.0.1:${port}`;
  const results = [];
  const ok = (name) => {
    results.push(name);
    console.log('  PASS', name);
  };

  // ---------------------------------------------------------------- test 1
  {
    console.log('Test 1: multi-connection download, filename, completion');
    const dir = tmpDir('myidm-t1-');
    const stateDir = tmpDir('myidm-s1-');
    const engine = new DownloadEngine({ stateDir, binDir: path.join(__dirname, '..', 'bin'), settings: { downloadDir: dir, connections: 4 } });
    const { task } = engine.addUrl(`${base}/file.bin`);
    const t = await waitFor(engine, task.id, (x) => x.status === 'completed' || x.status === 'error', 30000, 'completion');
    assert.strictEqual(t.status, 'completed', t.error || 'not completed');
    assert.ok(fs.existsSync(t.filePath), 'file exists');
    assert.strictEqual(path.basename(t.filePath), 'test-file.bin');
    assert.strictEqual(sha256File(t.filePath), DATA_HASH, 'content hash matches');
    assert.strictEqual(t.size, DATA.length);
    assert.ok(!fs.existsSync(t.partPath), 'no leftover .part');
    assert.ok(t.connections === 4);
    ok('multi-connection download + Content-Disposition filename + integrity');
    await engine.shutdown();
  }

  // ---------------------------------------------------------------- test 2
  {
    console.log('Test 2: pause mid-download then resume');
    const dir = tmpDir('myidm-t2-');
    const stateDir = tmpDir('myidm-s2-');
    const engine = new DownloadEngine({ stateDir, binDir: path.join(__dirname, '..', 'bin'), settings: { downloadDir: dir, connections: 4 } });
    const { task } = engine.addUrl(`${base}/file.bin`);
    await waitFor(engine, task.id, (x) => x.status === 'downloading' && x.downloaded > 400 * 1024, 15000, 'some progress');
    // let the speed tracker sample a few times
    await sleep(1200);
    const speedSample = engine.tasks.get(task.id).speed;
    assert.ok(speedSample > 0, 'speed should be measured while downloading, got ' + speedSample);
    await engine.pause(task.id);
    assert.strictEqual(task.status, 'paused');
    assert.ok(fs.existsSync(task.partPath), '.part kept after pause');
    assert.ok(task.downloaded > 0 && task.downloaded < DATA.length, 'partial progress kept');
    // Resume
    engine.resume(task.id);
    const t = await waitFor(engine, task.id, (x) => x.status === 'completed' || x.status === 'error', 30000, 'completion after resume');
    assert.strictEqual(t.status, 'completed', t.error || 'not completed');
    assert.strictEqual(sha256File(t.filePath), DATA_HASH, 'content hash matches after resume');
    assert.ok(!fs.existsSync(t.partPath), 'no leftover .part');
    ok('pause keeps state, resume finishes with identical content (speed=' + speedSample + ' B/s measured)');
    await engine.shutdown();
  }

  // ---------------------------------------------------------------- test 3
  {
    console.log('Test 3: state persists across app restart');
    const dir = tmpDir('myidm-t3-');
    const stateDir = tmpDir('myidm-s3-');
    let engine = new DownloadEngine({ stateDir, binDir: path.join(__dirname, '..', 'bin'), settings: { downloadDir: dir, connections: 4 } });
    const { task } = engine.addUrl(`${base}/file.bin`);
    await waitFor(engine, task.id, (x) => x.status === 'downloading' && x.downloaded > 300 * 1024, 15000, 'some progress');
    await engine.shutdown(); // like closing the app while downloading
    assert.ok(fs.existsSync(path.join(stateDir, 'state.json')), 'state.json written');

    engine = new DownloadEngine({ stateDir, binDir: path.join(__dirname, '..', 'bin') });
    const restored = engine.tasks.get(task.id);
    assert.ok(restored, 'task restored from state');
    assert.strictEqual(restored.status, 'queued', 'restored task auto-queued');
    const t = await waitFor(engine, task.id, (x) => x.status === 'completed' || x.status === 'error', 30000, 'completion after restart');
    assert.strictEqual(t.status, 'completed', t.error || 'not completed');
    assert.strictEqual(sha256File(t.filePath), DATA_HASH, 'content hash matches after restart');
    ok('shutdown mid-download + restart resumes automatically');
    await engine.shutdown();
  }

  // ---------------------------------------------------------------- test 4
  {
    console.log('Test 4: redirect + server without Range support');
    const dir = tmpDir('myidm-t4-');
    const stateDir = tmpDir('myidm-s4-');
    const engine = new DownloadEngine({ stateDir, binDir: path.join(__dirname, '..', 'bin'), settings: { downloadDir: dir, connections: 4 } });
    const { task: t1 } = engine.addUrl(`${base}/redirect`);
    const a = await waitFor(engine, t1.id, (x) => x.status === 'completed' || x.status === 'error', 30000, 'redirect completion');
    assert.strictEqual(a.status, 'completed', a.error || '');
    assert.strictEqual(sha256File(a.filePath), DATA_HASH, 'redirect content matches');
    assert.strictEqual(a.resumable, true);

    const { task: t2 } = engine.addUrl(`${base}/norange.bin`);
    const b = await waitFor(engine, t2.id, (x) => x.status === 'completed' || x.status === 'error', 30000, 'no-range completion');
    assert.strictEqual(b.status, 'completed', b.error || '');
    assert.strictEqual(sha256File(b.filePath), DATA_HASH, 'no-range content matches');
    assert.strictEqual(b.resumable, false, 'marked non-resumable');
    ok('HTTP redirect followed + non-Range servers still download correctly');
    await engine.shutdown();
  }

  // ---------------------------------------------------------------- test 5
  {
    console.log('Test 5: errors, queue concurrency, retry');
    const dir = tmpDir('myidm-t5-');
    const stateDir = tmpDir('myidm-s5-');
    const engine = new DownloadEngine({ stateDir, binDir: path.join(__dirname, '..', 'bin'), settings: { downloadDir: dir, connections: 4, maxConcurrent: 1 } });
    const { task: bad } = engine.addUrl(`${base}/missing`);
    const a = await waitFor(engine, bad.id, (x) => x.status === 'error' || x.status === 'completed', 10000, '404 error');
    assert.strictEqual(a.status, 'error');
    assert.ok(/404/.test(a.error), 'error mentions 404: ' + a.error);

    const { task: one } = engine.addUrl(`${base}/slow-small.bin`);
    const { task: two } = engine.addUrl(`${base}/slow-small.bin?x=2`, { fileName: 'second.bin', dedupe: false });
    await sleep(300);
    assert.strictEqual(one.status, 'downloading');
    assert.strictEqual(two.status, 'queued', 'second waits for the only slot');
    await waitFor(engine, one.id, (x) => x.status === 'completed' || x.status === 'error', 20000, 'first completes');
    await waitFor(engine, two.id, (x) => x.status === 'completed' || x.status === 'error', 20000, 'second completes');
    assert.strictEqual(two.status, 'completed');
    assert.strictEqual(path.basename(two.filePath), 'second.bin');
    ok('404 reported as error; maxConcurrent=1 queues the next download');
    await engine.shutdown();
  }

  // ---------------------------------------------------------------- test 6
  {
    console.log('Test 6: speed limiter');
    const dir = tmpDir('myidm-t6-');
    const stateDir = tmpDir('myidm-s6-');
    const small = crypto.randomBytes(600 * 1024);
    // reuse server small file is only 300KB; 100KB/s limit -> ~3s expected
    const engine = new DownloadEngine({ stateDir, binDir: path.join(__dirname, '..', 'bin'), settings: { downloadDir: dir, connections: 1, speedLimitKB: 120 } });
    const start = Date.now();
    const { task } = engine.addUrl(`${base}/slow-small.bin`);
    const t = await waitFor(engine, task.id, (x) => x.status === 'completed' || x.status === 'error', 20000, 'limited completion');
    const elapsed = (Date.now() - start) / 1000;
    assert.strictEqual(t.status, 'completed', t.error || '');
    // 300KB at 120KB/s => at least ~2.1s (the server itself also delays, which only adds time)
    assert.ok(elapsed > 1.8, `limit should slow the download; elapsed=${elapsed.toFixed(2)}s`);
    ok(`speed limit honored (300 KB took ${elapsed.toFixed(2)}s at 120 KB/s cap)`);
    await engine.shutdown();
  }

  // ---------------------------------------------------------------- test 7
  {
    console.log('Test 7: resume after the .part file was deleted or truncated');
    const dir = tmpDir('myidm-t7-');
    const stateDir = tmpDir('myidm-s7-');
    const engine = new DownloadEngine({ stateDir, binDir: path.join(__dirname, '..', 'bin'), settings: { downloadDir: dir, connections: 4 } });

    const { task: a } = engine.addUrl(`${base}/file.bin`);
    await waitFor(engine, a.id, (x) => x.status === 'downloading' && x.downloaded > 400 * 1024, 15000, 'progress before delete');
    await engine.pause(a.id);
    assert.ok(fs.existsSync(a.partPath), '.part exists after pause');
    fs.unlinkSync(a.partPath); // e.g. the user or a cleanup tool removed it
    engine.resume(a.id);
    const doneA = await waitFor(engine, a.id, (x) => x.status === 'completed' || x.status === 'error', 30000, 'completion after deleted .part');
    assert.strictEqual(doneA.status, 'completed', doneA.error || '');
    assert.strictEqual(sha256File(doneA.filePath), DATA_HASH, 'hash matches after .part was deleted');

    const { task: b } = engine.addUrl(`${base}/file.bin`);
    assert.notStrictEqual(b.id, a.id, 'second download is a new task');
    await waitFor(engine, b.id, (x) => x.status === 'downloading' && x.downloaded > 400 * 1024, 15000, 'progress before truncate');
    await engine.pause(b.id);
    fs.truncateSync(b.partPath, 1024); // .part exists but is shorter than the saved progress
    engine.resume(b.id);
    const doneB = await waitFor(engine, b.id, (x) => x.status === 'completed' || x.status === 'error', 30000, 'completion after truncated .part');
    assert.strictEqual(doneB.status, 'completed', doneB.error || '');
    assert.strictEqual(sha256File(doneB.filePath), DATA_HASH, 'hash matches after .part was truncated');
    ok('deleted or truncated .part restarts cleanly and still matches the source hash');
    await engine.shutdown();
  }

  // ---------------------------------------------------------------- test 8
  {
    console.log('Test 8: requested save folder is created / validated');
    const root = tmpDir('myidm-t8-');
    const stateDir = tmpDir('myidm-s8-');
    const engine = new DownloadEngine({ stateDir, binDir: path.join(__dirname, '..', 'bin'), settings: { downloadDir: root, connections: 2 } });
    const wanted = path.join(root, 'nested', 'new folder');
    assert.ok(!fs.existsSync(wanted));
    const { task } = engine.addUrl(`${base}/slow-small.bin`, { dir: wanted });
    assert.strictEqual(task.dir, path.resolve(wanted), 'task uses the requested folder');
    assert.ok(fs.existsSync(wanted), 'requested folder was created');
    const t = await waitFor(engine, task.id, (x) => x.status === 'completed' || x.status === 'error', 20000, 'completion in new folder');
    assert.strictEqual(t.status, 'completed', t.error || '');
    assert.ok(fs.existsSync(path.join(wanted, t.fileName)), 'file saved in the requested folder');

    const blocker = path.join(root, 'not-a-folder');
    fs.writeFileSync(blocker, 'x');
    assert.throws(() => engine.addUrl(`${base}/slow-small.bin?x=1`, { dir: blocker }), /Cannot save to/);
    ok('non-existent save folder is created; a file used as a folder gives a clear error');
    await engine.shutdown();
  }

  // ---------------------------------------------------------------- test 9
  {
    console.log('Test 9: concurrent downloads with the same file name');
    const dir = tmpDir('myidm-t9-');
    const stateDir = tmpDir('myidm-s9-');
    const engine = new DownloadEngine({ stateDir, binDir: path.join(__dirname, '..', 'bin'), settings: { downloadDir: dir, connections: 4, maxConcurrent: 4 } });
    const { task: a } = engine.addUrl(`${base}/same-a`);
    const { task: b } = engine.addUrl(`${base}/same-b`);
    const [ta, tb] = await Promise.all([
      waitFor(engine, a.id, (x) => x.status === 'completed' || x.status === 'error', 30000, 'first duplicate completion'),
      waitFor(engine, b.id, (x) => x.status === 'completed' || x.status === 'error', 30000, 'second duplicate completion'),
    ]);
    assert.strictEqual(ta.status, 'completed', ta.error || '');
    assert.strictEqual(tb.status, 'completed', tb.error || '');
    const names = [path.basename(ta.filePath), path.basename(tb.filePath)].sort();
    assert.deepStrictEqual(names, ['duplicate (1).bin', 'duplicate.bin'], 'files got distinct names: ' + names.join(', '));
    const hashes = [sha256File(ta.filePath), sha256File(tb.filePath)].sort();
    assert.deepStrictEqual(hashes, [DATA_A_HASH, DATA_B_HASH].sort(), 'both files have intact, distinct content');
    assert.ok(!fs.existsSync(path.join(dir, 'duplicate.bin.part')) && !fs.existsSync(path.join(dir, 'duplicate (1).bin.part')), 'no leftover .part files');
    ok('concurrent same-name downloads are saved as duplicate.bin and duplicate (1).bin without corruption');
    await engine.shutdown();
  }

  // ---------------------------------------------------------------- test 10
  {
    console.log('Test 10: partial files stay in the hidden temp folder; legacy .part files migrate');
    const TMP_NAME = '.myidm-tmp';
    const dir = tmpDir('myidm-t10-');
    const stateDir = tmpDir('myidm-s10-');
    const engine = new DownloadEngine({ stateDir, binDir: path.join(__dirname, '..', 'bin'), settings: { downloadDir: dir, connections: 4 } });

    const { task: a } = engine.addUrl(`${base}/file.bin`);
    await waitFor(engine, a.id, (x) => x.status === 'downloading' && x.downloaded > 300 * 1024, 15000, 'progress before pause');
    await engine.pause(a.id);
    const tmpFolder = path.join(dir, TMP_NAME);
    assert.strictEqual(path.dirname(a.partPath), tmpFolder, '.part is stored in the temp folder: ' + a.partPath);
    assert.ok(fs.existsSync(a.partPath), '.part exists in the temp folder');
    assert.deepStrictEqual(fs.readdirSync(dir), [TMP_NAME], 'download folder root only contains the temp folder while paused');
    if (process.platform === 'win32') {
      const out = execFileSync('attrib', [tmpFolder], { encoding: 'utf8', windowsHide: true });
      const flags = out.replace(tmpFolder, '').trim().split(/\s+/);
      assert.ok(flags.includes('H'), 'temp folder has the Windows hidden attribute: ' + out.trim());
    }
    engine.resume(a.id);
    const done = await waitFor(engine, a.id, (x) => x.status === 'completed' || x.status === 'error', 30000, 'completion with temp folder');
    assert.strictEqual(done.status, 'completed', done.error || '');
    assert.strictEqual(sha256File(done.filePath), DATA_HASH, 'hash matches');
    assert.strictEqual(path.basename(done.filePath), 'test-file.bin');
    assert.ok(!fs.existsSync(tmpFolder), 'empty temp folder is removed after completion');
    assert.deepStrictEqual(fs.readdirSync(dir), ['test-file.bin'], 'only the finished file remains in the download folder');

    // Legacy layout (saved by v1.0.0): .part next to the final file, old partPath in state.json.
    const legacyDir = tmpDir('myidm-t10b-');
    const legacyState = tmpDir('myidm-s10b-');
    const e1 = new DownloadEngine({ stateDir: legacyState, binDir: path.join(__dirname, '..', 'bin'), settings: { downloadDir: legacyDir, connections: 4 } });
    const { task: b } = e1.addUrl(`${base}/file.bin`);
    await waitFor(e1, b.id, (x) => x.status === 'downloading' && x.downloaded > 300 * 1024, 15000, 'progress before legacy pause');
    await e1.pause(b.id);
    await e1.shutdown();
    const legacyPart = path.join(legacyDir, 'test-file.bin.part');
    fs.renameSync(b.partPath, legacyPart);
    fs.rmSync(path.join(legacyDir, TMP_NAME), { recursive: true, force: true });
    const stateFile = path.join(legacyState, 'state.json');
    const saved = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
    const savedTask = saved.tasks.find((x) => x.id === b.id);
    savedTask.partPath = legacyPart;
    savedTask.status = 'paused';
    fs.writeFileSync(stateFile, JSON.stringify(saved));

    const e2 = new DownloadEngine({ stateDir: legacyState, binDir: path.join(__dirname, '..', 'bin'), settings: { downloadDir: legacyDir, connections: 4 } });
    assert.ok(e2.tasks.get(b.id), 'legacy task restored');
    e2.resume(b.id);
    const doneB = await waitFor(e2, b.id, (x) => x.status === 'completed' || x.status === 'error', 30000, 'completion after legacy migration');
    assert.strictEqual(doneB.status, 'completed', doneB.error || '');
    assert.strictEqual(sha256File(doneB.filePath), DATA_HASH, 'hash matches after legacy .part migration');
    assert.ok(!fs.existsSync(legacyPart), 'legacy .part was moved out of the download folder');
    assert.ok(!fs.existsSync(path.join(legacyDir, TMP_NAME)), 'temp folder is removed after completion');
    assert.deepStrictEqual(fs.readdirSync(legacyDir), ['test-file.bin'], 'only the finished file remains after migration');
    ok('partial data lives in the hidden .myidm-tmp folder and legacy root .part files migrate on resume');
    await e2.shutdown();
    await engine.shutdown();
  }

  console.log(`\nAll ${results.length} engine tests passed.`);
  server.close();
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('\nTEST FAILED:', err && err.stack ? err.stack : err);
    try {
      server.close();
    } catch {
      /* ignore */
    }
    process.exit(1);
  });
