'use strict';

/* global myidm */

const $ = (id) => document.getElementById(id);
const api = window.myidm;

const state = {
  snap: null,
  settings: null,
  app: null,
  view: 'all',
  search: '',
  rows: new Map(),
  itemsById: new Map(),
  confirmResolver: null,
};

const els = {};
const VIEW_TITLES = {
  all: 'All Downloads',
  downloading: 'Downloading',
  queued: 'Queued & Paused',
  completed: 'Completed',
  failed: 'Failed Downloads',
  media: 'Media Downloads',
  settings: 'Settings',
};

const EMPTY_COPY = {
  all: {
    title: 'No downloads yet',
    text: 'Click New Download and paste a link — or just copy a link and MyIDM will offer to download it.',
  },
  downloading: {
    title: 'Nothing downloading',
    text: 'Start a new download and it will appear here with live speed and progress.',
  },
  queued: {
    title: 'Nothing queued or paused',
    text: 'Downloads waiting for a free slot, or paused by you, will appear here.',
  },
  completed: {
    title: 'No completed downloads yet',
    text: 'Finished downloads are kept here until you clear them.',
  },
  failed: {
    title: 'No failed downloads',
    text: 'Downloads that fail (network errors, 404, …) show up here so you can retry them.',
  },
  media: {
    title: 'No media downloads yet',
    text: 'Paste a YouTube, Facebook, Instagram, TikTok, X or Vimeo link in New Download to pick a quality and download it.',
  },
  searching: { title: 'No matches', text: 'No downloads match your search.' },
};

// ---------------------------------------------------------------- formatting

function formatBytes(n) {
  if (n === null || n === undefined || !Number.isFinite(n) || n < 0) return '—';
  if (n < 1024) return `${Math.round(n)} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let v = n / 1024;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2)} ${units[i]}`;
}

function formatSpeed(n) {
  if (!n || n <= 0) return '—';
  return `${formatBytes(n)}/s`;
}

function formatEta(sec) {
  if (sec === null || sec === undefined || !Number.isFinite(sec) || sec < 0) return '—';
  if (sec < 60) return `${Math.round(sec)}s`;
  if (sec < 3600) return `${Math.floor(sec / 60)}m ${Math.round(sec % 60)}s`;
  return `${Math.floor(sec / 3600)}h ${Math.floor((sec % 3600) / 60)}m`;
}

function formatDuration(sec) {
  if (!sec || !Number.isFinite(sec) || sec <= 0) return '';
  const s = Math.round(sec);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}` : `${m}:${String(r).padStart(2, '0')}`;
}

function formatDate(ts) {
  if (!ts) return '';
  try {
    return new Date(ts).toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

function hostOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./i, '');
  } catch {
    return '';
  }
}

function iconFor(item) {
  const name = item.fileName || '';
  const m = /\.([a-z0-9]{1,8})$/i.exec(name);
  const ext = m ? m[1].toLowerCase() : '';
  if (!ext) {
    if (item.kind === 'media') return { svg: 'i-film', cls: 'ext-media', key: 'media' };
    return { svg: 'i-link', cls: 'ext-code', key: 'link' };
  }
  const groups = {
    zip: ['zip', 'rar', '7z', 'tar', 'gz', 'bz2', 'xz', 'iso', 'cab'],
    video: ['mp4', 'mkv', 'avi', 'mov', 'wmv', 'webm', 'flv', 'm4v', 'ts', 'mpg', 'mpeg', '3gp'],
    audio: ['mp3', 'wav', 'flac', 'aac', 'ogg', 'm4a', 'wma', 'opus'],
    exe: ['exe', 'msi', 'bat', 'cmd', 'msix', 'appx', 'dmg', 'apk'],
    pdf: ['pdf'],
    doc: ['doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt', 'rtf', 'csv', 'epub', 'md'],
    img: ['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg', 'bmp', 'ico', 'psd', 'tiff'],
    code: ['js', 'ts', 'html', 'css', 'json', 'py', 'java', 'c', 'cpp', 'cs', 'php', 'xml', 'sh', 'sql'],
  };
  for (const [group, list] of Object.entries(groups)) {
    if (list.includes(ext)) return { label: ext.slice(0, 4).toUpperCase(), cls: `ext-${group}`, key: ext };
  }
  return { label: ext.slice(0, 4).toUpperCase(), cls: 'ext-generic', key: ext };
}

// -------------------------------------------------------------------- toasts

function toast(message, type = 'info', opts = {}) {
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  const msg = document.createElement('div');
  msg.className = 'toast-msg';
  msg.textContent = message;
  const actions = document.createElement('div');
  actions.className = 'toast-actions';
  for (const a of opts.actions || []) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'toast-btn' + (a.primary ? ' primary' : '');
    b.textContent = a.label;
    b.addEventListener('click', () => {
      el.remove();
      if (a.onClick) a.onClick();
    });
    actions.appendChild(b);
  }
  const close = document.createElement('button');
  close.type = 'button';
  close.className = 'toast-close';
  close.title = 'Dismiss';
  close.innerHTML = '<svg class="ico"><use href="#i-x"/></svg>';
  close.addEventListener('click', () => el.remove());
  actions.appendChild(close);
  el.append(msg, actions);
  els.toasts.appendChild(el);
  const timeout = opts.timeout !== undefined ? opts.timeout : opts.actions ? 10000 : 3400;
  if (timeout > 0) {
    setTimeout(() => {
      el.classList.add('out');
      setTimeout(() => el.remove(), 260);
    }, timeout);
  }
  while (els.toasts.children.length > 4) els.toasts.firstChild.remove();
}

// ------------------------------------------------------------------- confirm

function showConfirm({ title, message, buttons }) {
  return new Promise((resolve) => {
    if (state.confirmResolver) state.confirmResolver(null);
    state.confirmResolver = resolve;
    $('confirm-title').textContent = title || 'Are you sure?';
    $('confirm-message').textContent = message || '';
    const box = $('confirm-buttons');
    box.innerHTML = '';
    for (const b of buttons) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `btn ${b.cls || 'btn-ghost'}`;
      btn.textContent = b.label;
      btn.addEventListener('click', () => closeConfirm(b.value));
      box.appendChild(btn);
    }
    $('modal-confirm').classList.remove('hidden');
  });
}

function closeConfirm(value) {
  $('modal-confirm').classList.add('hidden');
  const resolve = state.confirmResolver;
  state.confirmResolver = null;
  if (resolve) resolve(value);
}

// --------------------------------------------------------------- snapshot/UI

function applySnapshot(snap) {
  if (!snap) return;
  state.snap = snap;
  state.settings = snap.settings;
  state.app = snap.app;
  state.itemsById = new Map(snap.items.map((i) => [i.id, i]));
  updateCounts(snap);
  updateHeaderStats(snap);
  if (state.view === 'settings') {
    updateSettingsDynamic();
  } else {
    renderList();
  }
  if (state.view === 'settings') syncSettingsInputsFromState();
}

function updateCounts(snap) {
  const c = { all: snap.items.length, downloading: 0, queued: 0, completed: 0, failed: 0, media: 0 };
  for (const it of snap.items) {
    if (it.status === 'downloading' || it.status === 'probing') c.downloading++;
    if (it.status === 'queued' || it.status === 'paused') c.queued++;
    if (it.status === 'completed') c.completed++;
    if (it.status === 'error') c.failed++;
    if (it.kind === 'media') c.media++;
  }
  for (const key of Object.keys(c)) {
    const el = $(`cnt-${key}`);
    if (!el) continue;
    el.textContent = String(c[key]);
    el.classList.toggle('zero', c[key] === 0);
  }
}

function updateHeaderStats(snap) {
  const speed = formatSpeed(snap.totalSpeed);
  $('titlebar-speed').textContent = speed;
  $('total-speed').textContent = speed;
  $('titlebar-stat').classList.toggle('live', snap.activeCount > 0);
  const dot = $('foot-dot');
  if (dot) dot.classList.toggle('live', snap.activeCount > 0);
  const parts = [];
  if (snap.activeCount > 0) parts.push(`${snap.activeCount} active`);
  if (snap.queueCount > 0) parts.push(`${snap.queueCount} queued`);
  $('active-info').textContent = parts.length ? parts.join(' • ') : 'No active downloads';
  const app = snap.app;
  if (app) {
    $('api-hint').textContent = app.apiRunning ? `Browser API: 127.0.0.1:${app.port}` : 'Browser API: offline';
  }
}

function matchView(item, view) {
  switch (view) {
    case 'downloading':
      return item.status === 'downloading' || item.status === 'probing';
    case 'queued':
      return item.status === 'queued' || item.status === 'paused';
    case 'completed':
      return item.status === 'completed';
    case 'failed':
      return item.status === 'error';
    case 'media':
      return item.kind === 'media';
    default:
      return true;
  }
}

function renderList() {
  const snap = state.snap;
  if (!snap) return;
  const q = state.search.trim().toLowerCase();
  const items = snap.items.filter((it) => {
    if (!matchView(it, state.view)) return false;
    if (!q) return true;
    return (
      (it.fileName || '').toLowerCase().includes(q) ||
      (it.url || '').toLowerCase().includes(q) ||
      (it.title || '').toLowerCase().includes(q)
    );
  });

  const empty = els.emptyState;
  if (!items.length) {
    empty.classList.remove('hidden');
    els.rows.classList.add('hidden');
    const copy = q ? EMPTY_COPY.searching : EMPTY_COPY[state.view] || EMPTY_COPY.all;
    els.emptyTitle.textContent = copy.title;
    els.emptyText.textContent = copy.text;
    els.emptyAdd.classList.toggle('hidden', !!q);
  } else {
    empty.classList.add('hidden');
    els.rows.classList.remove('hidden');
  }

  const desired = new Set(items.map((i) => i.id));
  for (const [id, refs] of state.rows) {
    if (!desired.has(id)) {
      refs.el.remove();
      state.rows.delete(id);
    }
  }

  items.forEach((item, idx) => {
    let refs = state.rows.get(item.id);
    if (!refs) {
      refs = createRow(item);
      state.rows.set(item.id, refs);
    }
    updateRow(refs, item);
    const at = els.rows.children[idx];
    if (at !== refs.el) els.rows.insertBefore(refs.el, at || null);
  });
}

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function createRow(item) {
  const root = el('div', 'row');
  root.dataset.id = item.id;

  const colFile = el('div', 'col-file');
  const icon = el('div', 'file-icon ext-generic');
  const meta = el('div', 'file-meta');
  const name = el('div', 'file-name');
  const sub = el('div', 'file-sub');
  meta.append(name, sub);
  colFile.append(icon, meta);

  const colSize = el('div', 'col-size');
  const sizeMain = el('span', 'size-main');
  const sizeSub = el('span', 'size-sub');
  colSize.append(sizeMain, sizeSub);

  const colProgress = el('div', 'col-progress');
  const progress = el('div', 'progress');
  const bar = el('div', 'bar');
  progress.appendChild(bar);
  const progressText = el('div', 'progress-text');
  const pct = el('span', 'pct');
  const status = el('span', 'status-text');
  progressText.append(pct, status);
  colProgress.append(progress, progressText);

  const colSpeed = el('div', 'col-speed');
  const colEta = el('div', 'col-eta');
  const colActions = el('div', 'col-actions');

  root.append(colFile, colSize, colProgress, colSpeed, colEta, colActions);

  return {
    el: root,
    icon,
    name,
    sub,
    sizeMain,
    sizeSub,
    bar,
    pct,
    status,
    speed: colSpeed,
    eta: colEta,
    actions: colActions,
    actionKey: '',
    iconKey: '',
  };
}

function actionsFor(item) {
  const a = [];
  if (item.status === 'downloading' || item.status === 'probing') {
    a.push({ act: 'pause', icon: 'i-pause', title: 'Pause', cls: '' });
    a.push({ act: 'remove', icon: 'i-trash', title: 'Remove', cls: 'danger' });
  } else if (item.status === 'queued') {
    a.push({ act: 'pause', icon: 'i-pause', title: 'Pause', cls: '' });
    a.push({ act: 'remove', icon: 'i-trash', title: 'Remove', cls: 'danger' });
  } else if (item.status === 'paused') {
    a.push({ act: 'resume', icon: 'i-play', title: 'Resume', cls: 'success' });
    a.push({ act: 'remove', icon: 'i-trash', title: 'Remove', cls: 'danger' });
  } else if (item.status === 'error') {
    a.push({ act: 'resume', icon: 'i-retry', title: 'Retry', cls: 'success' });
    a.push({ act: 'remove', icon: 'i-trash', title: 'Remove', cls: 'danger' });
  } else if (item.status === 'completed') {
    a.push({ act: 'open', icon: 'i-open', title: 'Open file', cls: 'success' });
    a.push({ act: 'folder', icon: 'i-folder', title: 'Show in folder', cls: '' });
    a.push({ act: 'remove', icon: 'i-trash', title: 'Remove', cls: 'danger' });
  }
  return a;
}

function updateRow(refs, item) {
  const status = item.status;
  refs.el.className = `row ${status}`;

  // icon
  const ic = iconFor(item);
  if (refs.iconKey !== ic.key) {
    refs.iconKey = ic.key;
    refs.icon.className = `file-icon ${ic.cls}`;
    if (ic.svg) refs.icon.innerHTML = `<svg class="ico"><use href="#${ic.svg}"/></svg>`;
    else refs.icon.textContent = ic.label;
  }

  const host = hostOf(item.url);
  refs.name.textContent = item.fileName || 'Analyzing…';
  refs.name.title = item.filePath || item.url;

  let subText = '';
  if (item.kind === 'media') {
    const bits = [];
    if (item.uploader) bits.push(item.uploader);
    if (item.formatLabel) bits.push(item.formatLabel);
    if (status === 'probing') bits.push('fetching media info…');
    else if (status === 'downloading' && item.phase && item.phase !== 'Downloading…') bits.push(item.phase);
    else if (status === 'completed' && item.completedAt) bits.push(formatDate(item.completedAt));
    else if (status !== 'completed') bits.push(host);
    subText = bits.filter(Boolean).join(' • ');
  } else {
    const bits = [host];
    if (status === 'probing') bits.push('analyzing link…');
    else if (status === 'downloading') {
      bits.push(item.connections > 1 ? `${Math.max(1, item.activeConnections)}/${item.connections} connections` : 'single stream');
    } else if (status === 'queued') {
      if (item.queuePos) bits.push(`queue #${item.queuePos}`);
    } else if (status === 'paused') {
      bits.push(item.resumable ? 'resumable' : 'will restart on resume');
    } else if (status === 'completed' && item.completedAt) {
      bits.push(formatDate(item.completedAt));
    }
    subText = bits.filter(Boolean).join(' • ');
  }
  refs.sub.textContent = subText;
  refs.sub.title = subText;

  // size
  const sizeKnown = item.size > 0;
  if (status === 'completed') {
    refs.sizeMain.textContent = formatBytes(item.size >= 0 ? item.size : item.downloaded);
    refs.sizeSub.textContent = '';
  } else if (sizeKnown) {
    refs.sizeMain.textContent = formatBytes(item.size);
    refs.sizeSub.textContent = item.downloaded > 0 ? `${formatBytes(item.downloaded)} done` : '';
  } else {
    refs.sizeMain.textContent = item.downloaded > 0 ? formatBytes(item.downloaded) : '—';
    refs.sizeSub.textContent = status === 'downloading' || status === 'probing' ? 'unknown size' : '';
  }

  // progress
  let pctVal = -1;
  if (sizeKnown) pctVal = Math.max(0, Math.min(100, (item.downloaded / item.size) * 100));
  else if (status === 'completed') pctVal = 100;
  const indeterminate = (status === 'downloading' || status === 'probing') && !sizeKnown;
  refs.bar.classList.toggle('indet', indeterminate);
  refs.bar.style.width = indeterminate ? '' : `${pctVal < 0 ? 0 : pctVal}%`;

  let statusText = '';
  let pctText = '';
  if (status === 'downloading') {
    statusText = item.kind === 'media' ? item.phase || 'Downloading…' : 'Downloading';
    pctText = sizeKnown ? `${pctVal.toFixed(pctVal >= 10 ? 0 : 1)}%` : '…';
  } else if (status === 'probing') {
    statusText = item.kind === 'media' ? 'Fetching media info…' : 'Analyzing link…';
    pctText = '…';
  } else if (status === 'queued') {
    statusText = item.queuePos ? `Queued #${item.queuePos}` : 'Queued';
    pctText = sizeKnown ? `${pctVal.toFixed(0)}%` : '—';
  } else if (status === 'paused') {
    statusText = 'Paused';
    pctText = sizeKnown ? `${pctVal.toFixed(pctVal >= 10 ? 0 : 1)}%` : '—';
  } else if (status === 'completed') {
    statusText = 'Completed';
    pctText = '100%';
  } else if (status === 'error') {
    statusText = item.error || 'Failed';
    pctText = sizeKnown ? `${pctVal.toFixed(0)}%` : '—';
  }
  refs.status.textContent = statusText;
  refs.status.title = status === 'error' ? item.error || '' : '';
  refs.pct.textContent = pctText;

  // speed & eta
  if (status === 'downloading') {
    refs.speed.textContent = formatSpeed(item.speed);
    refs.speed.classList.toggle('idle', !(item.speed > 0));
    refs.eta.textContent = item.eta >= 0 ? formatEta(item.eta) : '—';
  } else {
    refs.speed.textContent = '—';
    refs.speed.classList.add('idle');
    refs.eta.textContent = status === 'completed' ? 'Done' : '—';
  }

  // actions
  const actions = actionsFor(item);
  const key = actions.map((a) => a.act + a.icon).join('|');
  if (key !== refs.actionKey) {
    refs.actionKey = key;
    refs.actions.innerHTML = '';
    for (const a of actions) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `icon-btn ${a.cls}`;
      btn.dataset.act = a.act;
      btn.title = a.title;
      btn.innerHTML = `<svg class="ico"><use href="#${a.icon}"/></svg>`;
      refs.actions.appendChild(btn);
    }
  }
}

// ------------------------------------------------------------------ actions

async function handleRowAction(act, item) {
  try {
    if (act === 'pause') {
      await api.pause(item.id);
    } else if (act === 'resume') {
      await api.resume(item.id);
    } else if (act === 'open') {
      const err = await api.openFile(item.filePath);
      if (err) toast(err, 'error');
    } else if (act === 'folder') {
      const ok = await api.showInFolder(item.filePath);
      if (!ok) toast('The file or folder no longer exists.', 'error');
    } else if (act === 'remove') {
      await confirmRemove(item);
    }
  } catch (err) {
    toast(err.message || String(err), 'error');
  }
}

async function confirmRemove(item) {
  const name = item.fileName || item.url;
  if (item.status === 'completed') {
    const val = await showConfirm({
      title: 'Remove completed download?',
      message: `“${name}” is saved at:\n${item.filePath || item.dir}\n\nYou can remove it from the list only, or also delete the file from disk.`,
      buttons: [
        { label: 'Cancel', value: null, cls: 'btn-ghost' },
        { label: 'Remove from list', value: 'list', cls: 'btn-ghost' },
        { label: 'Delete file', value: 'file', cls: 'btn-danger' },
      ],
    });
    if (!val) return;
    await api.remove(item.id, val === 'file');
    if (val === 'file') toast(`Deleted “${name}”`, 'success');
  } else {
    const val = await showConfirm({
      title: 'Remove download?',
      message: `Stop and remove “${name}”? Any partially downloaded data will be deleted.`,
      buttons: [
        { label: 'Cancel', value: null, cls: 'btn-ghost' },
        { label: 'Remove', value: 'remove', cls: 'btn-danger' },
      ],
    });
    if (val !== 'remove') return;
    await api.remove(item.id, true);
    toast('Download removed', 'info', { timeout: 2000 });
  }
}

// --------------------------------------------------------------------- views

function setView(view) {
  state.view = view;
  document.querySelectorAll('.nav-item[data-view]').forEach((b) => b.classList.toggle('active', b.dataset.view === view));
  $('view-title').textContent = VIEW_TITLES[view] || 'Downloads';
  const isSettings = view === 'settings';
  $('downloads-view').classList.toggle('hidden', isSettings);
  $('settings-view').classList.toggle('hidden', !isSettings);
  $('search').closest('.search').classList.toggle('hidden', isSettings);
  $('topbar-actions').classList.toggle('hidden', isSettings);
  if (isSettings) {
    populateSettingsForm();
    updateSettingsDynamic();
  } else {
    renderList();
  }
}

// ------------------------------------------------------------------ add flow

function showAddError(msg) {
  els.addError.textContent = msg;
  els.addError.classList.remove('hidden');
}

function openAddModal(prefillUrl = '') {
  els.addError.classList.add('hidden');
  els.addUrl.value = prefillUrl || '';
  els.addDir.value = (state.settings && state.settings.downloadDir) || '';
  els.addFilename.value = '';
  els.addReferer.value = '';
  els.addCookie.value = '';
  els.addConnections.value = (state.settings && state.settings.connections) || 8;
  els.modalAdd.classList.remove('hidden');
  setTimeout(() => {
    els.addUrl.focus();
    if (prefillUrl) els.addUrl.select();
  }, 30);
}

function closeAddModal() {
  els.modalAdd.classList.add('hidden');
}

async function submitAddForm(e) {
  e.preventDefault();
  els.addError.classList.add('hidden');
  const url = els.addUrl.value.trim();
  if (!url) return showAddError('Please paste a link to download.');
  let parsed;
  try {
    parsed = new URL(url);
  } catch {
    return showAddError('That does not look like a valid link. It must start with http:// or https://');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return showAddError('Only http:// and https:// links are supported.');
  }
  const dir = els.addDir.value.trim() || (state.settings && state.settings.downloadDir);
  const isMedia = await api.isMediaUrl(url).catch(() => false);
  if (isMedia) {
    closeAddModal();
    openMediaModal(url, dir);
    return;
  }
  const opts = { dir };
  const fileName = els.addFilename.value.trim();
  if (fileName) opts.fileName = fileName;
  const referer = els.addReferer.value.trim();
  if (referer) opts.pageUrl = referer;
  const cookie = els.addCookie.value.trim();
  if (cookie) opts.headers = { cookie };
  const conns = parseInt(els.addConnections.value, 10);
  if (Number.isFinite(conns)) opts.connections = Math.max(1, Math.min(16, conns));
  els.addSubmit.disabled = true;
  try {
    const res = await api.addDownload({ url, opts });
    closeAddModal();
    toast(res.existing ? 'That link is already in your download list.' : `Added “${res.fileName || hostOf(url)}” to downloads`, res.existing ? 'info' : 'success');
    if (state.view === 'settings' || state.view === 'completed' || state.view === 'failed') setView('all');
  } catch (err) {
    showAddError(err.message || String(err));
  } finally {
    els.addSubmit.disabled = false;
  }
}

// ---------------------------------------------------------------- media flow

const media = { url: '', info: null, dir: '', seq: 0 };

function openMediaModal(url, dir) {
  const seq = ++media.seq;
  media.url = url;
  media.info = null;
  media.dir = dir || (state.settings && state.settings.downloadDir) || '';
  els.mediaLoading.classList.remove('hidden');
  els.mediaError.classList.add('hidden');
  els.mediaBody.classList.add('hidden');
  els.mediaSubmit.disabled = true;
  els.mediaDir.value = media.dir;
  els.modalMedia.classList.remove('hidden');
  const offline = state.app && state.app.tools && !state.app.tools.ffmpegOk;
  els.mediaNote.textContent = offline
    ? 'FFmpeg was not found on this PC, so video + audio cannot be merged; downloads will use single-file formats. You can set the FFmpeg path in Settings.'
    : 'Video and audio are merged automatically into MP4 with FFmpeg. Pause / resume works for media downloads too.';

  api
    .mediaInfo(url)
    .then((info) => {
      if (seq !== media.seq) return;
      media.info = info;
      renderMediaBody(info);
    })
    .catch((err) => {
      if (seq !== media.seq) return;
      els.mediaLoading.classList.add('hidden');
      els.mediaError.textContent = err.message || String(err);
      els.mediaError.classList.remove('hidden');
      els.mediaSubmit.disabled = true;
    });
}

function renderMediaBody(info) {
  els.mediaLoading.classList.add('hidden');
  els.mediaError.classList.add('hidden');
  els.mediaBody.classList.remove('hidden');

  const wrap = els.mediaThumb.closest('.media-thumb-wrap');
  if (info.thumbnail) {
    wrap.classList.remove('hidden');
    els.mediaThumb.src = info.thumbnail;
  } else {
    wrap.classList.add('hidden');
    els.mediaThumb.removeAttribute('src');
  }

  els.mediaTitle.textContent = info.title || 'Untitled media';
  const meta = [];
  if (info.uploader) meta.push(info.uploader);
  if (info.duration) meta.push(formatDuration(info.duration));
  if (info.extractor) meta.push(info.extractor);
  if (info.isLive) meta.push('LIVE');
  els.mediaMeta.textContent = meta.join(' • ');
  els.mediaUrl.textContent = info.webpageUrl || media.url;

  els.mediaQuality.innerHTML = '';
  (info.options || []).forEach((o, i) => {
    const opt = document.createElement('option');
    opt.value = String(i);
    opt.textContent = o.size ? `${o.label} — ~${formatBytes(o.size)}` : o.label;
    els.mediaQuality.appendChild(opt);
  });
  els.mediaSubmit.disabled = !(info.options && info.options.length);
}

function closeMediaModal() {
  media.seq++;
  els.modalMedia.classList.add('hidden');
}

async function submitMediaDownload() {
  const info = media.info;
  if (!info) return;
  const idx = Number(els.mediaQuality.value) || 0;
  const option = info.options[idx];
  if (!option) return;
  const dir = els.mediaDir.value.trim() || (state.settings && state.settings.downloadDir);
  els.mediaSubmit.disabled = true;
  try {
    const res = await api.addMedia({ url: media.url, info, option, dir });
    closeMediaModal();
    toast(res.existing ? 'That media is already in your download list.' : `Downloading “${info.title}” — ${option.label}`, 'success');
    if (state.view === 'settings' || state.view === 'completed' || state.view === 'failed') setView('all');
  } catch (err) {
    els.mediaError.textContent = err.message || String(err);
    els.mediaError.classList.remove('hidden');
    els.mediaSubmit.disabled = false;
  }
}

// ------------------------------------------------------------------ settings

function setVal(id, value) {
  const node = $(id);
  if (document.activeElement === node) return;
  node.value = value === undefined || value === null ? '' : String(value);
}

function populateSettingsForm() {
  const s = state.settings;
  if (!s) return;
  setVal('set-dir', s.downloadDir);
  for (const id of ['set-max-concurrent', 'set-connections', 'set-speed-limit']) {
    const node = $(id);
    if (document.activeElement !== node) node.value = s[node.dataset.setting];
  }
  setVal('set-port', s.port);
  setVal('set-cookies', s.mediaCookiesBrowser || '');
  setVal('set-ffmpeg', s.ffmpegPath || '');
  $('set-auto-start').checked = !!s.autoStart;
  $('set-clipboard').checked = s.clipboardWatch !== false;
  $('set-notify').checked = s.notifyOnComplete !== false;
  $('set-tray').checked = s.minimizeToTray !== false;
  $('set-launch').checked = !!s.launchAtLogin;
}

function syncSettingsInputsFromState() {
  // Update only non-focused fields so typing is not interrupted.
  const s = state.settings;
  if (!s || state.view !== 'settings') return;
  if (document.activeElement !== $('set-dir')) setVal('set-dir', s.downloadDir);
  if (document.activeElement !== $('set-port')) setVal('set-port', s.port);
}

function updateSettingsDynamic() {
  const app = state.app;
  if (!app) return;

  const dot = $('int-dot');
  dot.classList.toggle('ok', !!app.apiRunning);
  dot.classList.toggle('bad', !app.apiRunning);
  $('int-status').textContent = app.apiRunning
    ? `Local API running on http://127.0.0.1:${app.port}`
    : 'Local API is not running — browser integration is unavailable.';
  setVal('int-ext-path', app.extensionDir);
  $('int-ext-path').value = app.extensionDir || '';

  const tools = app.tools || {};
  const yt = $('tool-ytdlp');
  if (tools.ytdlpExists) {
    yt.textContent = `${tools.ytdlpBundled ? 'Bundled' : 'System'} • ${tools.ytdlpVersion || 'ready'}`;
    yt.className = 'ok';
  } else {
    yt.textContent = 'yt-dlp not found';
    yt.className = 'bad';
  }
  const ff = $('tool-ffmpeg');
  if (tools.ffmpegOk) {
    ff.textContent = `Found • ${tools.ffmpeg}`;
    ff.className = 'ok';
  } else {
    ff.textContent = 'Not found — merging & MP3 disabled';
    ff.className = 'bad';
  }
  const rt = $('tool-runtime');
  if (tools.deno) {
    rt.textContent = 'Deno (bundled)';
    rt.className = 'ok';
  } else if (tools.node) {
    rt.textContent = 'Node.js (system)';
    rt.className = 'ok';
  } else {
    rt.textContent = 'None — some YouTube formats may be limited';
    rt.className = 'bad';
  }
  $('about-version').textContent = `${app.name} v${app.version}`;
  $('about-data').textContent = app.dataDir;
  $('about-data').title = app.dataDir;
}

async function testApiConnection() {
  const res = $('api-test-result');
  const port = (state.app && state.app.port) || (state.settings && state.settings.port) || 51234;
  res.textContent = 'Testing…';
  res.style.color = '';
  try {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 2500);
    const r = await fetch(`http://127.0.0.1:${port}/ping`, { signal: ctrl.signal, cache: 'no-store' });
    clearTimeout(timer);
    const data = await r.json();
    if (data && data.ok && data.app === 'MyIDM') {
      res.textContent = `✓ Connected — MyIDM API v${data.version} responded on port ${data.port}`;
      res.style.color = '#86efac';
    } else {
      res.textContent = 'Unexpected response from the API';
      res.style.color = '#fca5a5';
    }
  } catch {
    res.textContent = '✗ No response. Is MyIDM running? Try restarting it.';
    res.style.color = '#fca5a5';
  }
}

// ----------------------------------------------------------------- clipboard

async function startLinkFlow(url) {
  let isMedia = false;
  try {
    isMedia = await api.isMediaUrl(url);
  } catch {
    isMedia = false;
  }
  if (isMedia) {
    openMediaModal(url);
    return;
  }
  try {
    const res = await api.addDownload({ url, opts: {} });
    toast(res.existing ? 'That link is already in your download list.' : `Added “${res.fileName || hostOf(url)}” to downloads`, res.existing ? 'info' : 'success');
    if (!['all', 'downloading', 'queued'].includes(state.view)) setView('all');
  } catch (err) {
    toast('Could not add link: ' + (err.message || err), 'error');
  }
}

// ---------------------------------------------------------------------- init

function bindEvents() {
  $('btn-add').addEventListener('click', () => openAddModal());
  $('empty-add').addEventListener('click', () => openAddModal());
  $('nav').addEventListener('click', (e) => {
    const b = e.target.closest('.nav-item[data-view]');
    if (b) setView(b.dataset.view);
  });

  $('search').addEventListener('input', (e) => {
    state.search = e.target.value;
    if (state.view !== 'settings') renderList();
  });

  $('btn-resume-all').addEventListener('click', () => api.resumeAll().catch((e) => toast(e.message, 'error')));
  $('btn-pause-all').addEventListener('click', () => api.pauseAll().catch((e) => toast(e.message, 'error')));
  $('btn-clear').addEventListener('click', async () => {
    const completed = (state.snap ? state.snap.items : []).filter((i) => i.status === 'completed');
    if (!completed.length) {
      toast('There are no completed downloads to clear.', 'info', { timeout: 2200 });
      return;
    }
    const val = await showConfirm({
      title: 'Clear completed downloads?',
      message: `Remove ${completed.length} completed download${completed.length > 1 ? 's' : ''} from the list?\n\n“Clear list” keeps the downloaded files on your computer. “Clear list + delete files” also deletes them from disk.`,
      buttons: [
        { label: 'Cancel', value: null, cls: 'btn-ghost' },
        { label: 'Clear list', value: 'list', cls: 'btn-ghost' },
        { label: 'Clear list + delete files', value: 'files', cls: 'btn-danger' },
      ],
    });
    if (!val) return;
    try {
      await api.clearCompleted(val === 'files');
      toast(val === 'files' ? 'Completed downloads and their files were deleted.' : 'Completed downloads were cleared from the list.', 'success');
    } catch (err) {
      toast(err.message || String(err), 'error');
    }
  });

  // rows (delegated)
  els.rows.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-act]');
    if (!btn) return;
    const row = btn.closest('.row');
    if (!row) return;
    const item = state.itemsById.get(row.dataset.id);
    if (item) handleRowAction(btn.dataset.act, item);
  });
  els.rows.addEventListener('dblclick', (e) => {
    const row = e.target.closest('.row');
    if (!row) return;
    const item = state.itemsById.get(row.dataset.id);
    if (!item) return;
    if (item.status === 'completed') handleRowAction('open', item);
    else if (item.status === 'paused' || item.status === 'error') handleRowAction('resume', item);
  });

  // add modal
  $('add-form').addEventListener('submit', submitAddForm);
  $('add-cancel').addEventListener('click', closeAddModal);
  $('add-close').addEventListener('click', closeAddModal);
  $('modal-add').addEventListener('mousedown', (e) => {
    if (e.target === $('modal-add')) closeAddModal();
  });
  $('add-dir-browse').addEventListener('click', async () => {
    const dir = await api.chooseDir().catch(() => null);
    if (dir) $('add-dir').value = dir;
  });

  // media modal
  $('media-cancel').addEventListener('click', closeMediaModal);
  $('media-close').addEventListener('click', closeMediaModal);
  $('modal-media').addEventListener('mousedown', (e) => {
    if (e.target === $('modal-media')) closeMediaModal();
  });
  $('media-submit').addEventListener('click', submitMediaDownload);
  $('media-dir-browse').addEventListener('click', async () => {
    const dir = await api.chooseDir().catch(() => null);
    if (dir) $('media-dir').value = dir;
  });
  els.mediaThumb.addEventListener('error', () => {
    els.mediaThumb.closest('.media-thumb-wrap').classList.add('hidden');
  });

  // confirm modal
  $('confirm-x').addEventListener('click', () => closeConfirm(null));
  $('modal-confirm').addEventListener('mousedown', (e) => {
    if (e.target === $('modal-confirm')) closeConfirm(null);
  });

  // escape closes topmost modal
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape') return;
    if (!$('modal-confirm').classList.contains('hidden')) closeConfirm(null);
    else if (!$('modal-media').classList.contains('hidden')) closeMediaModal();
    else if (!$('modal-add').classList.contains('hidden')) closeAddModal();
  });

  // settings inputs
  document.querySelectorAll('[data-setting]').forEach((input) => {
    input.addEventListener('change', async () => {
      const key = input.dataset.setting;
      let value;
      if (input.type === 'checkbox') value = input.checked;
      else if (input.type === 'number') {
        value = Number(input.value);
        if (!Number.isFinite(value)) return;
      } else value = input.value.trim();
      try {
        const next = await api.setSettings({ [key]: value });
        state.settings = next;
        toast('Settings saved', 'success', { timeout: 1500 });
        populateSettingsForm();
      } catch (err) {
        toast('Could not save setting: ' + (err.message || err), 'error');
      }
    });
  });

  $('set-dir-browse').addEventListener('click', async () => {
    const dir = await api.chooseDir().catch(() => null);
    if (!dir) return;
    try {
      state.settings = await api.setSettings({ downloadDir: dir });
      populateSettingsForm();
      toast('Download folder updated', 'success', { timeout: 1800 });
    } catch (err) {
      toast(err.message, 'error');
    }
  });
  $('set-dir-open').addEventListener('click', async () => {
    const dir = state.settings && state.settings.downloadDir;
    const err = await api.openPath(dir).catch((e) => e.message);
    if (err) toast(err, 'error');
  });
  $('set-ffmpeg-browse').addEventListener('click', async () => {
    const file = await api.chooseFile([{ name: 'Executable', extensions: ['exe'] }]).catch(() => null);
    if (!file) return;
    try {
      state.settings = await api.setSettings({ ffmpegPath: file });
      populateSettingsForm();
      updateSettingsDynamic();
      toast('FFmpeg path updated', 'success', { timeout: 1800 });
    } catch (err) {
      toast(err.message, 'error');
    }
  });
  $('btn-open-ext').addEventListener('click', async () => {
    const err = await api.openExtensionFolder().catch((e) => e.message);
    if (err) toast(err, 'error');
  });
  $('btn-copy-ext').addEventListener('click', async () => {
    const path = (state.app && state.app.extensionDir) || '';
    await api.copyText(path).catch(() => {});
    toast('Extension folder path copied', 'success', { timeout: 1800 });
  });
  $('btn-test-api').addEventListener('click', testApiConnection);
}

function cacheElements() {
  for (const id of [
    'rows', 'empty-state', 'empty-title', 'empty-text', 'empty-add', 'toasts', 'search',
    'modal-add', 'modal-media', 'modal-confirm', 'modal-media', 'add-url', 'add-dir', 'add-filename',
    'add-referer', 'add-cookie', 'add-connections', 'add-error', 'add-submit', 'add-cancel', 'add-close',
    'add-dir-browse', 'add-form', 'media-loading', 'media-error', 'media-body', 'media-thumb', 'media-title',
    'media-meta', 'media-url', 'media-quality', 'media-dir', 'media-dir-browse', 'media-submit', 'media-cancel',
    'media-close', 'media-note',
  ]) {
    const key = id.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
    els[key] = $(id);
  }
  els.emptyState = $('empty-state');
  els.emptyTitle = $('empty-title');
  els.emptyText = $('empty-text');
  els.emptyAdd = $('empty-add');
  els.modalAdd = $('modal-add');
  els.modalMedia = $('modal-media');
  els.modalConfirm = $('modal-confirm');
}

async function init() {
  cacheElements();
  bindEvents();

  api.onUpdate((snap) => applySnapshot(snap));
  api.onClipboardUrl((url) => {
    const short = url.length > 74 ? url.slice(0, 71) + '…' : url;
    toast(`Link copied: ${short}`, 'info', {
      timeout: 10000,
      actions: [{ label: 'Download', primary: true, onClick: () => startLinkFlow(url) }],
    });
  });
  api.onOpenAdd(() => openAddModal());

  try {
    const snap = await api.snapshot();
    applySnapshot(snap);
  } catch (err) {
    console.error('initial snapshot failed', err);
  }
}

document.addEventListener('DOMContentLoaded', init);
