/* MyIDM Integration - popup logic */
'use strict';

const $ = (id) => document.getElementById(id);

const ui = {};
let currentTab = null;
let online = false;
let mediaInfo = null;
let loadSeq = 0;

const POPUP_DICTS = {
  en: {
    'status.connecting': 'Connecting…',
    'status.connected': 'Connected :{port}',
    'status.offline': 'Not running',
    'offline.title': 'MyIDM desktop app is not running.',
    'offline.desc': 'Start MyIDM on your PC, then try again.',
    'offline.retry': 'Retry connection',
    'page.detected': 'Media page detected',
    'page.cannot': 'This page cannot be downloaded.',
    'media.loading': 'Fetching available qualities…',
    'media.quality': 'Quality',
    'media.download': 'Download with MyIDM',
    'media.downloadPlaylist': 'Download playlist ({n})',
    'media.sending': 'Sending to MyIDM…',
    'media.untitled': 'Untitled media',
    'media.playlist': 'Playlist',
    'media.videos': '{n} videos',
    'media.total': '{dur} total',
    'media.live': 'LIVE',
    'sniffed.title': 'Media detected on this page',
    'sniffed.empty': 'No media detected yet. Start playing the video, then open this popup again.',
    'sniffed.sendPage': 'Send this page link to MyIDM',
    'footer.intercept': 'Take over browser downloads',
    'kind.media': 'Media',
    'kind.hls': 'HLS stream',
    'kind.dash': 'DASH stream',
    'kind.audio': 'Audio',
    'kind.video': 'Video',
    'kind.file': 'File',
    'act.download': 'Download',
    'done.exists': 'Already in your MyIDM download list.',
    'done.added': 'Added “{name}” to MyIDM.',
    'done.playlistExists': 'That playlist is already in your MyIDM download list.',
    'done.playlistQueued': 'Queued {which} from “{title}”{label} in MyIDM.',
    'count.videos': '{n} videos',
    'count.of': '{a} of {b} videos',
    'fallback.media': 'media',
    'fallback.page': 'page',
  },
  ar: {
    'status.connecting': 'جارٍ الاتصال…',
    'status.connected': 'متصل :{port}',
    'status.offline': 'لا يعمل',
    'offline.title': 'تطبيق MyIDM لا يعمل.',
    'offline.desc': 'شغّل MyIDM على جهازك ثم حاول مرة أخرى.',
    'offline.retry': 'إعادة محاولة الاتصال',
    'page.detected': 'تم اكتشاف صفحة وسائط',
    'page.cannot': 'لا يمكن تنزيل هذه الصفحة.',
    'media.loading': 'جارٍ جلب الجودات المتاحة…',
    'media.quality': 'الجودة',
    'media.download': 'تنزيل باستخدام MyIDM',
    'media.downloadPlaylist': 'تنزيل قائمة التشغيل ({n})',
    'media.sending': 'جارٍ الإرسال إلى MyIDM…',
    'media.untitled': 'وسائط بلا عنوان',
    'media.playlist': 'قائمة تشغيل',
    'media.videos': '{n} فيديو',
    'media.total': 'الإجمالي {dur}',
    'media.live': 'مباشر',
    'sniffed.title': 'وسائط مكتشفة في هذه الصفحة',
    'sniffed.empty': 'لم تُكتشف وسائط بعد. ابدأ تشغيل الفيديو ثم افتح هذه النافذة مجددًا.',
    'sniffed.sendPage': 'إرسال رابط هذه الصفحة إلى MyIDM',
    'footer.intercept': 'تولي تنزيلات المتصفح',
    'kind.media': 'وسائط',
    'kind.hls': 'بث HLS',
    'kind.dash': 'بث DASH',
    'kind.audio': 'صوت',
    'kind.video': 'فيديو',
    'kind.file': 'ملف',
    'act.download': 'تنزيل',
    'done.exists': 'موجود بالفعل في قائمة تنزيلات MyIDM.',
    'done.added': 'تمت إضافة «{name}» إلى MyIDM.',
    'done.playlistExists': 'قائمة التشغيل موجودة بالفعل في قائمة تنزيلات MyIDM.',
    'done.playlistQueued': 'تمت إضافة {which} من «{title}»{label} إلى MyIDM.',
    'count.videos': '{n} فيديو',
    'count.of': '{a} من {b} فيديو',
    'fallback.media': 'وسائط',
    'fallback.page': 'صفحة',
  },
};

let popupLang = 'en';

function normalizeLang(lang) {
  return String(lang || '').toLowerCase().startsWith('ar') ? 'ar' : 'en';
}

function pt(key, vars) {
  const dict = POPUP_DICTS[popupLang] || POPUP_DICTS.en;
  let text = dict[key];
  if (text === undefined) text = POPUP_DICTS.en[key];
  if (text === undefined) return key;
  if (vars) {
    text = text.replace(/\{(\w+)\}/g, (match, name) =>
      vars[name] !== undefined && vars[name] !== null ? String(vars[name]) : match
    );
  }
  return text;
}

function applyPopupLang(lang) {
  popupLang = normalizeLang(lang);
  document.documentElement.lang = popupLang;
  document.documentElement.dir = popupLang === 'ar' ? 'rtl' : 'ltr';
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    el.textContent = pt(el.getAttribute('data-i18n'));
  });
}

function countPhrase(added, count) {
  return added < count ? pt('count.of', { a: added, b: count }) : pt('count.videos', { n: count });
}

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
  $('status-text').textContent = online ? pt('status.connected', { port: srv.port }) : pt('status.offline');
  $('offline').classList.toggle('hidden', online);
}

async function refresh() {
  $('done-msg').classList.add('hidden');
  $('page-section').classList.add('hidden');
  $('sniffed-section').classList.add('hidden');
  $('status-text').textContent = pt('status.connecting');
  $('status-dot').className = 'dot';

  const srv = await MyIDM.findServer(false);
  if (srv && srv.language) {
    const nextLang = normalizeLang(srv.language);
    if (nextLang !== popupLang) {
      applyPopupLang(nextLang);
      try {
        await chrome.runtime.sendMessage({ type: 'myidm:setLang', language: nextLang });
      } catch {
        /* background may be inactive */
      }
    }
  }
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
    $('sniffed-empty').textContent = pt('page.cannot');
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
  $('page-label').textContent = pt('page.detected');

  try {
    const res = await MyIDM.mediaInfo(tab.url);
    if (seq !== loadSeq) return;
    const info = res.info;
    mediaInfo = info;
    $('media-title').textContent = info.title || pt('media.untitled');
    const meta = [];
    if (info.isPlaylist) {
      const count = info.videoCount || (info.entries || []).length;
      meta.push(pt('media.playlist'));
      meta.push(pt('media.videos', { n: count }));
      if (info.duration) meta.push(pt('media.total', { dur: formatDuration(info.duration) }));
    } else {
      if (info.uploader) meta.push(info.uploader);
      if (info.duration) meta.push(formatDuration(info.duration));
    }
    if (info.extractor) meta.push(info.extractor);
    if (info.isLive) meta.push(pt('media.live'));
    $('media-meta').textContent = meta.join(' • ');
    $('btn-media-download').textContent = info.isPlaylist
      ? pt('media.downloadPlaylist', { n: info.videoCount || (info.entries || []).length })
      : pt('media.download');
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
  $('page-label').textContent = pt('sniffed.title');

  MyIDM.getTabMedia(tab.id).then((media) => {
    if (seq !== loadSeq) return;
    const list = $('sniffed-list');
    list.innerHTML = '';
    $('sniffed-empty').classList.toggle('hidden', media.length > 0);
    $('sniffed-empty').textContent = pt('sniffed.empty');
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
  name.textContent = (MyIDM.prettyNameFromUrl(m.url) || pt('fallback.media')).slice(0, 64);
  name.title = m.url;
  const sub = document.createElement('div');
  sub.className = 'item-sub';
  let kindLabel = pt('kind.media');
  if (m.kind === 'stream') kindLabel = /\.m3u8(\?|$)/i.test(m.url) ? pt('kind.hls') : pt('kind.dash');
  else if (m.kind === 'audio') kindLabel = pt('kind.audio');
  else if (m.kind === 'video') kindLabel = pt('kind.video');
  else if (m.kind === 'file') kindLabel = pt('kind.file');
  sub.textContent = [kindLabel, m.size ? MyIDM.formatBytes(m.size) : '', m.contentType].filter(Boolean).join(' • ');
  sub.title = m.url;
  info.append(name, sub);

  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'btn primary small';
  btn.textContent = pt('act.download');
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
      showDone(
        res.existing
          ? pt('done.exists')
          : pt('done.added', { name: res.fileName || nice || pt('fallback.media') })
      );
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
    btn.textContent = pt('media.sending');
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
      if (res.playlist) {
        const count = res.count || 0;
        const added = typeof res.addedCount === 'number' ? res.addedCount : Math.max(0, count - (res.existingCount || 0));
        showDone(
          res.existing
            ? pt('done.playlistExists')
            : pt('done.playlistQueued', {
                which: countPhrase(added, count),
                title: mediaInfo.title,
                label: option ? ` (${option.label})` : '',
              })
        );
      } else {
        showDone(
          res.existing
            ? pt('done.exists')
            : pt('done.added', {
                name: `${mediaInfo.title}${option ? ` (${option.label})` : ''}`,
              })
        );
      }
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
      showDone(
        res.existing
          ? pt('done.exists')
          : pt('done.added', {
              name: res.fileName || MyIDM.prettyNameFromUrl(currentTab.url) || pt('fallback.page'),
            })
      );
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
  applyPopupLang(navigator.language);
  bind();
  refresh();
});
