'use strict';

/* Headless test for the yt-dlp media pipeline.
 * Run: node scripts/test-media.js
 * Uses tiny public sample files so it completes quickly.
 */

const fs = require('fs');
const path = require('path');
const os = require('os');
const assert = require('assert');
const { DownloadEngine } = require('../src/engine/DownloadEngine');
const media = require('../src/engine/media');

const SAMPLE = 'https://download.samplelib.com/mp4/sample-5s.mp4';
const PLAYLIST_URL = 'https://www.youtube.com/playlist?list=PL590L5WQmH8dpP0RyH5pCfIaDEdt9nk7r';

function tmpDir(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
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
    }, 100);
  });
}

async function main() {
  const binDir = path.join(__dirname, '..', 'bin');
  const tools = media.resolveTools({ binDir });
  console.log('tools:', { ytdlp: tools.ytdlp, ffmpeg: tools.ffmpeg, deno: tools.deno, node: tools.node });
  assert.ok(fs.existsSync(tools.ytdlp), 'bundled yt-dlp.exe exists');

  const dir = tmpDir('myidm-media-');
  const stateDir = tmpDir('myidm-media-s-');
  const engine = new DownloadEngine({ stateDir, binDir, settings: { downloadDir: dir } });

  console.log('Test 1: media info');
  const info = await engine.fetchMediaInfo(SAMPLE);
  console.log('  title:', info.title, '| options:', info.options.map((o) => o.label).join(', '));
  assert.ok(info.title, 'title present');
  assert.ok(info.options.length >= 2, 'format options present');
  assert.strictEqual(info.options[0].id, 'best');
  console.log('  PASS media info + format options');

  console.log('Test 2: yt-dlp download with progress');
  // The output template is relative and yt-dlp gets separate home/temp folders
  // so fragments and .part files stay out of the download folder.
  const probeArgs = media.buildDownloadArgs(
    { id: 'abc', dir, baseName: 'demo', url: SAMPLE, option: { audioOnly: false, selector: 'best' } },
    tools
  );
  const paths = probeArgs.filter((a, i) => probeArgs[i - 1] === '--paths');
  assert.ok(paths.includes(`home:${dir}`), 'home path passed to yt-dlp: ' + paths.join(' | '));
  assert.ok(paths.includes(`temp:${path.join(dir, '.myidm-tmp', 'abc')}`), 'temp path passed to yt-dlp: ' + paths.join(' | '));
  assert.strictEqual(probeArgs[probeArgs.indexOf('-o') + 1], 'demo.%(ext)s', 'output template is relative to home');

  const { task } = engine.addUrl(SAMPLE, { kind: 'media' });
  assert.strictEqual(task.kind, 'media');
  const t = await waitFor(engine, task.id, (x) => x.status === 'completed' || x.status === 'error', 120000, 'media completion');
  assert.strictEqual(t.status, 'completed', t.error || 'not completed');
  assert.ok(fs.existsSync(t.filePath), 'output file exists: ' + t.filePath);
  const st = fs.statSync(t.filePath);
  assert.ok(st.size > 1_000_000, 'file has content: ' + st.size);
  assert.ok(t.downloaded === st.size && t.size === st.size, 'size fields updated');
  assert.strictEqual(path.dirname(t.filePath), dir, 'finished file is saved directly in the download folder');
  assert.ok(!fs.existsSync(path.join(dir, '.myidm-tmp')), 'hidden temp folder removed after completion');
  assert.deepStrictEqual(
    fs.readdirSync(dir).filter((f) => f !== path.basename(t.filePath)),
    [],
    'no leftover partial files in the download folder'
  );
  console.log('  file:', t.filePath, '(', st.size, 'bytes ) format:', t.formatLabel);
  console.log('  PASS yt-dlp download');

  console.log('Test 3: persisted media task restores');
  await new Promise((r) => setTimeout(r, 800)); // allow the debounced state save to run
  const saved = JSON.parse(fs.readFileSync(path.join(stateDir, 'state.json'), 'utf8'));
  const savedTask = saved.tasks.find((x) => x.id === task.id);
  assert.ok(savedTask && savedTask.kind === 'media' && savedTask.status === 'completed', 'media task persisted');
  console.log('  PASS persistence');

  console.log('Test 4: playlist info');
  assert.strictEqual(media.isPlaylistUrl(PLAYLIST_URL), true, 'playlist URL detected');
  assert.strictEqual(
    media.isPlaylistUrl('https://www.youtube.com/watch?v=aqz-KE-bpKQ&list=PL590L5WQmH8dpP0RyH5pCfIaDEdt9nk7r'),
    true,
    'watch URL with list= detected'
  );
  assert.strictEqual(media.isPlaylistUrl('https://soundcloud.com/artist/sets/album'), true, 'SoundCloud set detected');
  assert.strictEqual(media.isPlaylistUrl(SAMPLE), false, 'direct file is not a playlist');
  assert.strictEqual(media.isPlaylistUrl('https://www.youtube.com/watch?v=aqz-KE-bpKQ'), false, 'single video is not a playlist');
  const plInfo = await engine.fetchMediaInfo(PLAYLIST_URL);
  console.log(
    '  playlist:',
    plInfo.title,
    '| entries:',
    plInfo.entries.length,
    '| total:',
    plInfo.totalCount,
    '| options:',
    plInfo.options.map((o) => o.label).join(', ')
  );
  assert.strictEqual(plInfo.isPlaylist, true, 'playlist flag set');
  assert.strictEqual(plInfo.videoCount, plInfo.entries.length, 'videoCount matches entries');
  assert.ok(plInfo.entries.length >= 5, 'playlist entries present: ' + plInfo.entries.length);
  assert.ok(
    plInfo.entries.every((e) => /^https:\/\/www\.youtube\.com\/watch\?v=/.test(e.url)),
    'entries have full watch URLs'
  );
  assert.ok(plInfo.entries.every((e) => e.id && e.title), 'entries have id + title');
  assert.ok(plInfo.options.length >= 3 && plInfo.options[0].id === 'best', 'generic playlist quality options');
  assert.ok(plInfo.options.some((o) => o.audioOnly && o.id === 'audio-mp3'), 'MP3 option present');
  const singleInfo = await engine.fetchMediaInfo(SAMPLE);
  assert.strictEqual(singleInfo.isPlaylist, false, 'single media is not a playlist');
  console.log('  PASS playlist info');

  await engine.shutdown();

  console.log('Test 5: playlist expansion + download');
  const plStateDir = tmpDir('myidm-media-pl-s-');
  const plBase = tmpDir('myidm-media-pl-');
  const plEngine = new DownloadEngine({
    stateDir: plStateDir,
    binDir,
    settings: { downloadDir: plBase, autoStart: false, maxConcurrent: 1 },
  });
  const opt144 = plInfo.options.find((o) => o.height === 144 && !o.audioOnly) || plInfo.options[1];
  const expanded = plEngine.addPlaylist(PLAYLIST_URL, { info: plInfo, option: opt144 });
  assert.strictEqual(expanded.tasks.length, plInfo.entries.length, 'one task per playlist entry');
  assert.strictEqual(expanded.existingCount, 0, 'all tasks are new');
  const expectedDir = path.join(plBase, `How Search Works [${plInfo.id}]`);
  assert.strictEqual(path.resolve(expanded.dir), path.resolve(expectedDir), 'playlist folder resolved: ' + expanded.dir);
  assert.ok(fs.existsSync(expectedDir), 'playlist folder exists on disk');
  assert.deepStrictEqual(
    expanded.tasks.map((t) => t.url),
    plInfo.entries.map((e) => e.url),
    'tasks follow playlist order + URLs'
  );
  assert.ok(
    expanded.tasks.every((t) => t.kind === 'media' && path.resolve(t.dir) === path.resolve(expectedDir)),
    'tasks save into playlist folder'
  );
  assert.ok(expanded.tasks.every((t) => t.status === 'paused'), 'autoStart=false keeps playlist tasks paused');
  assert.ok(
    expanded.tasks.every((t) => t.info && t.info.id === plInfo.entries.find((e) => e.url === t.url).id),
    'pre-fetched entry info attached'
  );
  const again = plEngine.addPlaylist(PLAYLIST_URL, { info: plInfo, option: opt144 });
  assert.strictEqual(again.existing, true, 'second add reports existing');
  assert.strictEqual(again.existingCount, expanded.tasks.length, 'all entries deduplicated');
  assert.deepStrictEqual(
    again.tasks.map((t) => t.id),
    expanded.tasks.map((t) => t.id),
    'dedupe returns the same tasks'
  );

  // Download only the first entry to verify pre-fetched tasks work end to end.
  const firstTask = expanded.tasks[0];
  plEngine.resume(firstTask.id);
  const donePl = await waitFor(
    plEngine,
    firstTask.id,
    (x) => x.status === 'completed' || x.status === 'error',
    300000,
    'playlist entry completion'
  );
  assert.strictEqual(donePl.status, 'completed', donePl.error || 'playlist entry not completed');
  assert.ok(fs.existsSync(donePl.filePath), 'playlist video saved: ' + donePl.filePath);
  assert.strictEqual(path.dirname(donePl.filePath), expectedDir, 'video is inside the playlist folder');
  const plSize = fs.statSync(donePl.filePath).size;
  assert.ok(plSize > 100_000, 'playlist video has content: ' + plSize);
  assert.deepStrictEqual(
    fs.readdirSync(expectedDir).filter((f) => f !== path.basename(donePl.filePath)),
    [],
    'no leftover temp files in playlist folder'
  );
  console.log('  file:', donePl.filePath, '(', plSize, 'bytes ) format:', donePl.formatLabel);
  for (const t of expanded.tasks.slice(1)) await plEngine.remove(t.id, false);
  await plEngine.shutdown();
  console.log('  PASS playlist expansion + download');

  console.log('\nAll media tests passed.');
}

main()
  .then(() => process.exit(0))
  .catch((err) => {
    console.error('\nTEST FAILED:', err && err.stack ? err.stack : err);
    process.exit(1);
  });
