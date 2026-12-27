/* MyIDM Integration - background service worker (Manifest V3) */
importScripts('api.js');

const MEDIA_URL_RX = /\.(m3u8|mpd|mp4|m4v|webm|mkv|mov|mp3|m4a|aac|ogg|flac|wav)(\?|$)/i;
const SEGMENT_RX = /\.(ts|m4s|m4f|m4a-frag)(\?|$)/i;
const INTERCEPT_HINT_RX = /\.(crdownload|tmp)$/i;

const BG_DICTS = {
  en: {
    'menu.link': 'Download with MyIDM',
    'menu.page': 'Download this page with MyIDM',
    'err.invalidLink': 'This link cannot be sent to MyIDM (only http/https links are supported).',
    'notif.exists': 'That download is already in your MyIDM list.',
    'notif.added': 'Download added: {name}',
    'fallback.file': 'file',
  },
  ar: {
    'menu.link': 'تنزيل باستخدام MyIDM',
    'menu.page': 'تنزيل هذه الصفحة باستخدام MyIDM',
    'err.invalidLink': 'لا يمكن إرسال هذا الرابط إلى MyIDM (الروابط http/https فقط مدعومة).',
    'notif.exists': 'هذا التنزيل موجود بالفعل في قائمة MyIDM.',
    'notif.added': 'تمت إضافة التنزيل: {name}',
    'fallback.file': 'ملف',
  },
};

let uiLang = 'en';

function normalizeLang(lang) {
  return String(lang || '').toLowerCase().startsWith('ar') ? 'ar' : 'en';
}

function bt(key, vars) {
  const dict = BG_DICTS[uiLang] || BG_DICTS.en;
  let text = dict[key];
  if (text === undefined) text = BG_DICTS.en[key];
  if (text === undefined) return key;
  if (vars) {
    text = text.replace(/\{(\w+)\}/g, (match, name) =>
      vars[name] !== undefined && vars[name] !== null ? String(vars[name]) : match
    );
  }
  return text;
}

function setBgLang(lang) {
  const next = normalizeLang(lang);
  if (next === uiLang) return;
  uiLang = next;
  try {
    chrome.storage.local.set({ myidm_lang: uiLang }).catch(() => {});
  } catch {
    /* ignore */
  }
  setupContextMenus();
}

// ------------------------------------------------------------------ helpers

function notify(title, message) {
  try {
    chrome.notifications.create(
      '',
      {
        type: 'basic',
        iconUrl: chrome.runtime.getURL('icons/icon128.png'),
        title: title || 'MyIDM',
        message: String(message || '').slice(0, 220),
        silent: false,
      },
      (id) => {
        if (chrome.runtime.lastError) return;
        setTimeout(() => {
          try {
            chrome.notifications.clear(id);
          } catch {
            /* ignore */
          }
        }, 5000);
      }
    );
  } catch {
    /* ignore */
  }
}

async function sendToMyIDM(payload, source) {
  try {
    if (!MyIDM.isHttpUrl(payload.url)) {
      throw new Error(bt('err.invalidLink'));
    }
    const srv = await MyIDM.findServer(false);
    if (srv && srv.language) setBgLang(srv.language);
    const res = await MyIDM.download(payload);
    notify(
      'MyIDM',
      res.existing
        ? bt('notif.exists')
        : bt('notif.added', { name: res.fileName || MyIDM.prettyNameFromUrl(payload.url) || bt('fallback.file') })
    );
    return { ok: true, res };
  } catch (err) {
    const msg = err && err.message ? err.message : String(err);
    notify('MyIDM', msg);
    return { ok: false, error: msg };
  }
}

// ------------------------------------------------------------- context menus

function setupContextMenus() {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: 'myidm-link',
      title: bt('menu.link'),
      contexts: ['link', 'image', 'video', 'audio'],
    });
    chrome.contextMenus.create({
      id: 'myidm-page',
      title: bt('menu.page'),
      contexts: ['page'],
    });
  });
}

chrome.storage.local
  .get('myidm_lang')
  .then((stored) => {
    uiLang = normalizeLang(stored && stored.myidm_lang);
    setupContextMenus();
  })
  .catch(() => {});

chrome.runtime.onMessage.addListener((message) => {
  if (message && message.type === 'myidm:setLang') setBgLang(message.language);
});

chrome.runtime.onInstalled.addListener(() => {
  setupContextMenus();
  try {
    chrome.action.setBadgeBackgroundColor({ color: '#3b82f6' });
  } catch {
    /* ignore */
  }
});

chrome.runtime.onStartup.addListener(() => {
  setupContextMenus();
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === 'myidm-link') {
    const url = info.linkUrl || info.srcUrl || '';
    const payload = { url };
    if (tab && MyIDM.isHttpUrl(tab.url)) payload.referer = tab.url;
    else if (info.pageUrl && MyIDM.isHttpUrl(info.pageUrl)) payload.referer = info.pageUrl;
    sendToMyIDM(payload, 'context-link');
  } else if (info.menuItemId === 'myidm-page') {
    const url = info.pageUrl || (tab && tab.url) || '';
    sendToMyIDM({ url }, 'context-page');
  }
});

// --------------------------------------------- take over browser downloads

const recentIntercepts = new Map();
const pendingErase = new Set();

async function handleDownloadCreated(item) {
  try {
    const stored = await chrome.storage.local.get('intercept');
    if (stored.intercept === false) return;
    const url = item.finalUrl || item.url || '';
    if (!MyIDM.isHttpUrl(url)) return; // blob:, data:, filesystem: -> browser handles them
    if (item.byExtensionId && item.byExtensionId === chrome.runtime.id) return;
    if (INTERCEPT_HINT_RX.test(url)) return;

    const now = Date.now();
    for (const [k, t] of recentIntercepts) if (now - t > 6000) recentIntercepts.delete(k);
    if (recentIntercepts.has(url)) return;

    // Only take over if MyIDM is actually running; otherwise let the browser download normally.
    const srv = await MyIDM.findServer(false);
    if (!srv) return;
    recentIntercepts.set(url, now);

    const payload = { url };
    if (item.referrer && MyIDM.isHttpUrl(item.referrer)) payload.referer = item.referrer;

    await MyIDM.download(payload);

    pendingErase.add(item.id);
    try {
      await chrome.downloads.cancel(item.id);
    } catch {
      /* may already be finished */
    }
    try {
      await chrome.downloads.erase({ id: item.id });
      pendingErase.delete(item.id);
    } catch {
      /* onChanged will erase it once the browser marks it interrupted */
    }
  } catch (err) {
    // MyIDM refused or isn't reachable: the browser download continues untouched.
    console.warn('[MyIDM] browser download not intercepted:', err && err.message ? err.message : err);
  }
}

chrome.downloads.onCreated.addListener((item) => {
  handleDownloadCreated(item);
});

chrome.downloads.onChanged.addListener((delta) => {
  if (delta.state && delta.state.current === 'interrupted' && pendingErase.has(delta.id)) {
    pendingErase.delete(delta.id);
    chrome.downloads.erase({ id: delta.id }).catch(() => {});
  }
});

// ---------------------------------------------------- media sniffing per tab

function headerValue(headers, name) {
  if (!Array.isArray(headers)) return '';
  const h = headers.find((x) => x && x.name && x.name.toLowerCase() === name);
  return h ? String(h.value || '') : '';
}

async function clearTabMedia(tabId) {
  if (tabId < 0) return;
  await MyIDM.setTabMedia(tabId, []);
}

async function addTabMedia(tabId, entry) {
  if (tabId < 0) return;
  const list = await MyIDM.getTabMedia(tabId);
  const existingIdx = list.findIndex((m) => m.url === entry.url);
  if (existingIdx >= 0) {
    list[existingIdx] = { ...list[existingIdx], ...entry };
  } else {
    list.unshift(entry);
  }
  // keep the list tidy: newest first, no duplicates, max 12
  await MyIDM.setTabMedia(tabId, list.slice(0, 12));
}

chrome.webRequest.onBeforeRequest.addListener(
  (details) => {
    if (details.type === 'main_frame' && details.tabId >= 0) {
      clearTabMedia(details.tabId);
    }
  },
  { urls: ['<all_urls>'] }
);

chrome.webRequest.onHeadersReceived.addListener(
  (details) => {
    try {
      if (details.tabId < 0) return;
      if (details.type === 'main_frame') return; // navigating straight to a file -> browser download interception handles it
      const url = details.url || '';
      if (!MyIDM.isHttpUrl(url)) return;
      const ct = headerValue(details.responseHeaders, 'content-type').split(';')[0].trim().toLowerCase();
      const cl = Number(headerValue(details.responseHeaders, 'content-length')) || 0;

      if (SEGMENT_RX.test(url)) return;
      if (ct === 'video/mp2t' || ct === 'video/iso.segment') return; // HLS/DASH fragments
      if (/^(image|text|font)\//.test(ct)) return;

      const isHls = /mpegurl/i.test(ct) || /\.m3u8(\?|$)/i.test(url);
      const isDash = /dash\+xml/i.test(ct) || /\.mpd(\?|$)/i.test(url);
      const isMediaType = /^(video|audio)\//.test(ct);
      const looksLikeMedia = MEDIA_URL_RX.test(url);
      if (!(isHls || isDash || isMediaType || looksLikeMedia)) return;
      // Skip tiny files (tracking pixels, notification sounds, ad beacons)
      if (cl > 0 && cl < 150 * 1024) return;

      let kind = 'file';
      if (isHls || isDash) kind = 'stream';
      else if (/^audio\//.test(ct)) kind = 'audio';
      else if (/^video\//.test(ct) || /\.(mp4|m4v|webm|mkv|mov)(\?|$)/i.test(url)) kind = 'video';

      addTabMedia(details.tabId, {
        url,
        kind,
        contentType: ct,
        size: cl,
        time: Date.now(),
        pageUrl: details.initiator && MyIDM.isHttpUrl(details.initiator) ? details.initiator : '',
      });
    } catch (err) {
      console.warn('[MyIDM] sniff error', err);
    }
  },
  { urls: ['<all_urls>'] },
  ['responseHeaders']
);

chrome.tabs.onRemoved.addListener((tabId) => {
  chrome.storage.session.remove(`media_${tabId}`).catch(() => {});
});
