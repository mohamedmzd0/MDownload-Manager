/* Shared helpers for the MyIDM browser extension (service worker + popup). */
(function (root) {
  'use strict';

  const PORTS = Array.from({ length: 14 }, (_, i) => 51234 + i);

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

  function isMediaPage(url) {
    try {
      const u = new URL(url);
      if (u.protocol !== 'http:' && u.protocol !== 'https:') return false;
      const host = u.hostname.replace(/^www\./i, '');
      return MEDIA_HOST_PATTERNS.some((re) => re.test(host));
    } catch {
      return false;
    }
  }

  function isHttpUrl(url) {
    return /^https?:\/\//i.test(String(url || ''));
  }

  async function pingPort(port, timeoutMs) {
    try {
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), timeoutMs || 650);
      const r = await fetch(`http://127.0.0.1:${port}/ping`, { cache: 'no-store', signal: ctrl.signal });
      clearTimeout(timer);
      if (!r.ok) return null;
      const data = await r.json();
      if (data && data.ok && data.app === 'MyIDM') return { port, ...data };
      return null;
    } catch {
      return null;
    }
  }

  /** Finds the MyIDM desktop app's local API. Caches the port in chrome.storage.local. */
  async function findServer(forceScan) {
    let cached = null;
    try {
      const stored = await chrome.storage.local.get('myidm_port');
      cached = stored.myidm_port || null;
    } catch {
      cached = null;
    }
    if (cached && !forceScan) {
      const data = await pingPort(cached, 600);
      if (data) return data;
    }
    const results = await Promise.all(PORTS.map((p) => pingPort(p, 550)));
    const found = results.find(Boolean) || null;
    if (found) {
      try {
        await chrome.storage.local.set({ myidm_port: found.port });
      } catch {
        /* ignore */
      }
    }
    return found;
  }

  async function apiPost(path, body) {
    let srv = await findServer(false);
    if (!srv) srv = await findServer(true);
    if (!srv) throw new Error('MyIDM is not running. Open the MyIDM desktop app and try again.');
    const r = await fetch(`http://127.0.0.1:${srv.port}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body || {}),
    });
    let data = {};
    try {
      data = await r.json();
    } catch {
      data = {};
    }
    if (!r.ok || data.ok === false) throw new Error(data.error || `MyIDM API error (HTTP ${r.status})`);
    return data;
  }

  function download(payload) {
    return apiPost('/download', payload);
  }

  function mediaInfo(url) {
    return apiPost('/media/info', { url });
  }

  async function getTabMedia(tabId) {
    try {
      const key = `media_${tabId}`;
      const stored = await chrome.storage.session.get(key);
      return Array.isArray(stored[key]) ? stored[key] : [];
    } catch {
      return [];
    }
  }

  async function setTabMedia(tabId, list) {
    const key = `media_${tabId}`;
    try {
      if (list && list.length) await chrome.storage.session.set({ [key]: list });
      else await chrome.storage.session.remove(key);
    } catch {
      /* ignore */
    }
    try {
      await chrome.action.setBadgeText({ tabId, text: list && list.length ? String(Math.min(list.length, 99)) : '' });
    } catch {
      /* tab may be gone */
    }
  }

  function formatBytes(n) {
    if (!n || n <= 0) return '';
    if (n < 1024) return `${n} B`;
    const units = ['KB', 'MB', 'GB', 'TB'];
    let v = n / 1024;
    let i = 0;
    while (v >= 1024 && i < units.length - 1) {
      v /= 1024;
      i++;
    }
    return `${v >= 100 ? v.toFixed(0) : v >= 10 ? v.toFixed(1) : v.toFixed(2)} ${units[i]}`;
  }

  function prettyNameFromUrl(url) {
    try {
      const u = new URL(url);
      const seg = u.pathname.split('/').filter(Boolean).pop() || '';
      const name = decodeURIComponent(seg);
      return name || u.hostname;
    } catch {
      return '';
    }
  }

  root.MyIDM = {
    PORTS,
    isMediaPage,
    isHttpUrl,
    findServer,
    apiPost,
    download,
    mediaInfo,
    getTabMedia,
    setTabMedia,
    formatBytes,
    prettyNameFromUrl,
  };
})(typeof self !== 'undefined' ? self : this);
