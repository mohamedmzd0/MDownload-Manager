/* MyIDM Integration - popup logic */
'use strict';

const $ = (id) => document.getElementById(id);

const ui = {};
let currentTab = null;
let online = false;
let mediaInfo = null;
let loadSeq = 0;

function formatDuration(sec) {
  if (!sec || !Number.isFinite(sec) || sec <= 0) return '';
  const s = Math.round(sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}` : `${m}:${String(r).padStart(2, '0')}`;
}

function showDone(message, isError) {
  const box = $('done-msg');
  box.textContent = message;
  box.className = `msg ${isError ? 'error' : 'done'}`;
  box.classList.remove('hidden');
  clearTimeout(showDone._timer);
  showDone._timer = setTimeout(() => box.classList.add('hidden'), isError ? 7000 : 4500);
}

function setStatus(srv) {
  online = !!srv;
  const dot = $('status-dot');
  dot.className = `dot ${online ? 'ok' : 'bad'}`;
  $('status-text').textContent = online ? `Connected :${srv.port}` : 'Not running';
  $('offline').classList.toggle('hidden', online);
}

async function refresh() {
  $('done-msg').classList.add('hidden');
  $('page-section').classList.add('hidden');
  $('sniffed-section').classList.add('hidden');
  $('status-text').textContent = 'Connecting…';
  $('status-dot').className = 'dot';

  const srv = await MyIDM.findServer(false);
  setStatus(srv);

  try {
    const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
    currentTab = tabs && tabs[0] ? tabs[0] : null;
  } catch {
    currentTab = null;
  }

  if (!online) return;
  if (!currentTab || !currentTab.url) {
    $('sniffed-section').classList.remove('hidden');
    $('sniffed-empty').classList.remove('hidden');
    $('sniffed-empty').textContent = 'This page cannot be downloaded.';
    return;
  }

  if (MyIDM.isMediaPage(currentTab.url)) {
    loadMediaPage(currentTab);
  } else {
    renderSniffed(currentTab);
  }
}

async function loadMediaPage(tab) {
  const seq = ++loadSeq;
  mediaInfo = null;
  $('page-section').classList.remove('hidden');
  $('sniffed-section').classList.add('hidden');
  $('page-url').textContent = tab.url;
  $('page-url').title = tab.url;
  $('media-info-loading').classList.remove('hidden');
  $('media-info-error').classList.add('hidden');
  $('media-info-body').classList.add('hidden');
  $('page-label').textContent = 'Media page detected';

  try {
    const res = await MyIDM.mediaInfo(tab.url);
    if (seq !== loadSeq) return;
    const info = res.info;
    mediaInfo = info;
    $('media-title').textContent = info.title || 'Untitled media';
    const meta = [];
    if (info.uploader) meta.push(info.uploader);
    if (info.duration) meta.push(formatDuration(info.duration));
    if (info.extractor) meta.push(info.extractor);
    if (info.isLive) meta.push('LIVE');
    $('media-meta').textContent = meta.join(' • ');
    const sel = $('quality');
    sel.innerHTML = '';
    (info.options || []).forEach((o, i) => {
      const opt = document.createElement('option');
      opt.value = String(i);
      opt.textContent = o.size ? `${o.label} — ~${MyIDM.formatBytes(o.size)}` : o.label;
      sel.appendChild(opt);
    });
    $('media-info-loading').classList.add('hidden');
    $('media-info-body').classList.remove('hidden');
  } catch (err) {
    if (seq !== loadSeq) return;
    $('media-info-loading').classList.add('hidden');
    $('media-info-error').textContent = err.message || String(err);
    $('media-info-error').classList.remove('hidden');
  }
}

function renderSniffed(tab) {
  const seq = ++loadSeq;
  $('page-section').classList.add('hidden');
  $('sniffed-section').classList.remove('hidden');
  $('page-label').textContent = 'Media detected on this page';

  MyIDM.getTabMedia(tab.id).then((media) => {
    if (seq !== loadSeq) return;
    const list = $('sniffed-list');
    list.innerHTML = '';
    $('sniffed-empty').classList.toggle('hidden', media.length > 0);
    $('sniffed-empty').textContent = 'No media detected yet. Start playing the video, then open this popup again.';
    for (const m of media) {
      list.appendChild(buildMediaItem(m, tab));
    }
  });
}

function buildMediaItem(m, tab) {
  const row = document.createElement('div');
  row.className = 'item';
  const info = document.createElement('div');
  info.className = 'item-info';
  const name = document.createElement('div');
  name.className = 'item-name';
  name.textContent = (MyIDM.prettyNameFromUrl(m.url) || 'media').slice(0, 64);
  name.title = m.url;
  const sub = document.createElement('div');
  sub.className = 'item-sub';
  let kindLabel = 'Media';
  if (m.kind === 'stream') kindLabel = /\.m3u8(\?|$)/i.test(m.url) ? 'HLS stream' : 'DASH stream';
  else if (m.kind === 'audio') kindLabel = 'Audio';
  else if (m.kind === 'video') kindLabel = 'Video';
  sub.textContent = [kindLabel, m.size ? MyIDM.formatBytes(m.size) : '', m.contentType].filter(Boolean).join(' • ');
  sub.title = m.url;
  info.append(name, sub);

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'btn primary small';
  btn.textContent = 'Download';
  btn.addEventListener('click', async () => {
    btn.disabled = true;
    const original = btn.textContent;
    btn.textContent = '…';
    try {
      const payload = { url: m.url };
      if (tab && MyIDM.isHttpUrl(tab.url)) payload.referer = tab.url;
      const nice = MyIDM.prettyNameFromUrl(m.url);
      if (nice && !m.kind.includes('stream')) payload.fileName = nice;
      if (m.kind === 'stream') payload.forceMedia = true;
      const res = await MyIDM.download(payload);
      showDone(res.existing ? 'Already in your MyIDM download list.' : `Added “${res.fileName || nice || 'media'}” to MyIDM.`);
    } catch (err) {
      showDone(err.message || String(err), true);
    } finally {
      btn.disabled = false;
      btn.textContent = original;
    }
  });
  row.append(info, btn);
  return row;
}

function bind() {
  $('retry').addEventListener('click', refresh);

  $('btn-media-download').addEventListener('click', async () => {
    if (!mediaInfo || !currentTab) return;
    const option = (mediaInfo.options || [])[Number($('quality').value) || 0];
    const btn = $('btn-media-download');
    btn.disabled = true;
    const original = btn.textContent;
    btn.textContent = 'Sending to MyIDM…';
    try {
      const payload = { url: currentTab.url, referer: currentTab.url };
      if (option) {
        payload.option = {
          id: option.id,
          label: option.label,
          height: option.height,
          audioOnly: !!option.audioOnly,
          selector: option.selector,
        };
      }
      payload.title = mediaInfo.title;
      payload.uploader = mediaInfo.uploader;
      payload.thumbnail = mediaInfo.thumbnail;
      payload.duration = mediaInfo.duration;
      const res = await MyIDM.download(payload);
      showDone(res.existing ? 'Already in your MyIDM download list.' : `Added “${mediaInfo.title}”${option ? ` (${option.label})` : ''} to MyIDM.`);
    } catch (err) {
      showDone(err.message || String(err), true);
    } finally {
      btn.disabled = false;
      btn.textContent = original;
    }
  });

  $('btn-page-download').addEventListener('click', async () => {
    if (!currentTab || !currentTab.url) return;
    try {
      const res = await MyIDM.download({ url: currentTab.url, referer: currentTab.url });
      showDone(res.existing ? 'Already in your MyIDM download list.' : `Added “${res.fileName || MyIDM.prettyNameFromUrl(currentTab.url) || 'page'}” to MyIDM.`);
    } catch (err) {
      showDone(err.message || String(err), true);
    }
  });

  $('intercept').addEventListener('change', async (e) => {
    try {
      await chrome.storage.local.set({ intercept: e.target.checked });
    } catch {
      /* ignore */
    }
  });

  // load intercept preference
  chrome.storage.local
    .get('intercept')
    .then((stored) => {
      $('intercept').checked = stored.intercept !== false;
    })
    .catch(() => {});
}

document.addEventListener('DOMContentLoaded', () => {
  bind();
  refresh();
});
