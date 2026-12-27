'use strict';

const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const os = require('os');
const { EventEmitter } = require('events');
const HttpDownload = require('./HttpDownload');
const MediaTask = require('./MediaTask');
const SpeedLimiter = require('./SpeedLimiter');
const { sanitizeFilename } = require('./http');
const media = require('./media');

function defaultSettings(defaultDownloadDir) {
  return {
    downloadDir: defaultDownloadDir || path.join(os.homedir(), 'Downloads', 'MyIDM'),
    maxConcurrent: 3,
    connections: 8,
    speedLimitKB: 0,
    autoStart: true,
    clipboardWatch: true,
    notifyOnStart: true,
    notifyOnComplete: true,
    minimizeToTray: true,
    language: 'en',
    launchAtLogin: false,
    port: 51234,
    mediaCookiesBrowser: '',
    ffmpegPath: '',
  };
}

class DownloadEngine extends EventEmitter {
  /**
   * @param {object} opts
   * @param {string} opts.stateDir      folder where state.json is stored
   * @param {string} opts.binDir        folder containing bundled yt-dlp.exe / deno.exe
   * @param {object} [opts.settings]    initial default settings overrides
   */
  constructor({ stateDir, binDir, settings = {} }) {
    super();
    this.stateDir = stateDir;
    this.stateFile = path.join(stateDir, 'state.json');
    this.binDir = binDir;
    this.tasks = new Map();
    this.limiter = new SpeedLimiter();
    this.totalSpeed = 0;
    this._loaded = false;
    this._shuttingDown = false;
    this._saveTimer = null;
    this._saving = null;
    this._pumpScheduled = false;
    this._lastTick = Date.now();
    this._reservedPaths = new Set();

    const defaults = defaultSettings(settings.downloadDir);
    let saved = {};
    try {
      if (fs.existsSync(this.stateFile)) {
        saved = JSON.parse(fs.readFileSync(this.stateFile, 'utf8')) || {};
      }
    } catch {
      saved = {};
    }
    // State format v2: closing the window minimizes to the tray by default.
    // v1 wrote minimizeToTray=false even when the user never changed it, so migrate once.
    if ((saved.version || 1) < 2 && saved.settings && saved.settings.minimizeToTray === false) {
      saved.settings = { ...saved.settings, minimizeToTray: true };
    }
    // `settings` passed to the constructor act as defaults for a first run;
    // values saved by the user always win on later runs.
    this.settings = { ...defaults, ...settings, ...(saved.settings || {}) };
    if (saved.settings && saved.settings.downloadDir) this.settings.downloadDir = saved.settings.downloadDir;
    this._normalizeSettings();
    this.limiter.setLimit(this.settings.speedLimitKB * 1024);

    this.ctx = {
      settings: this.settings,
      limiter: this.limiter,
      onChange: () => this._onTaskChange(),
      getTools: () => this.getTools(),
      isReserved: (p) => this._reservedPaths.has(this._pathKey(p)),
      reservePath: (p) => {
        this._reservedPaths.add(this._pathKey(p));
      },
      releasePath: (p) => {
        this._reservedPaths.delete(this._pathKey(p));
      },
    };

    const savedTasks = Array.isArray(saved.tasks) ? saved.tasks : [];
    for (const meta of savedTasks) {
      try {
        let status = meta.status || 'paused';
        if (status === 'downloading' || status === 'probing') status = this.settings.autoStart ? 'queued' : 'paused';
        else if (status === 'queued' && !this.settings.autoStart) status = 'paused';
        const task = this._createTask({ ...meta, status });
        this.tasks.set(task.id, task);
        // Keep restored, unfinished HTTP downloads from colliding with new ones.
        if (task.kind === 'http' && task.probed && task.filePath && task.status !== 'completed') this.ctx.reservePath(task.filePath);
      } catch {
        /* skip corrupt entry */
      }
    }
    this._loaded = true;

    this._tickTimer = setInterval(() => this._tick(), 500);
    if (this._tickTimer.unref) this._tickTimer.unref();
    this._pumpSoon();
  }

  _normalizeSettings() {
    const s = this.settings;
    s.maxConcurrent = Math.max(1, Math.min(10, Math.round(Number(s.maxConcurrent) || 3)));
    s.connections = Math.max(1, Math.min(16, Math.round(Number(s.connections) || 8)));
    s.speedLimitKB = Math.max(0, Math.round(Number(s.speedLimitKB) || 0));
    s.port = Math.max(1024, Math.min(65535, Math.round(Number(s.port) || 51234)));
    s.downloadDir = String(s.downloadDir || defaultSettings().downloadDir);
    s.autoStart = s.autoStart !== false;
    s.clipboardWatch = s.clipboardWatch !== false;
    s.notifyOnStart = s.notifyOnStart !== false;
    s.notifyOnComplete = s.notifyOnComplete !== false;
    s.minimizeToTray = s.minimizeToTray !== false;
    s.language = s.language === 'ar' ? 'ar' : 'en';
    s.launchAtLogin = !!s.launchAtLogin;
    s.mediaCookiesBrowser = ['', 'chrome', 'edge', 'firefox', 'brave', 'opera', 'vivaldi'].includes(s.mediaCookiesBrowser)
      ? s.mediaCookiesBrowser
      : '';
    s.ffmpegPath = String(s.ffmpegPath || '');
  }

  _createTask(meta) {
    return meta.kind === 'media' ? new MediaTask(meta, this.ctx) : new HttpDownload(meta, this.ctx);
  }

  _pathKey(p) {
    const resolved = path.resolve(String(p));
    return process.platform === 'win32' || process.platform === 'darwin' ? resolved.toLowerCase() : resolved;
  }

  /** Resolves the save folder for a new task, creating it when needed. */
  _resolveDir(requested) {
    const candidate = requested ? String(requested).trim() : '';
    const dir = path.resolve(candidate || this.settings.downloadDir);
    try {
      fs.mkdirSync(dir, { recursive: true });
      if (!fs.statSync(dir).isDirectory()) throw Object.assign(new Error('not a folder'), { code: 'ENOTDIR' });
    } catch (err) {
      const reason =
        err.code === 'EEXIST' || err.code === 'ENOTDIR'
          ? 'a file with that name already exists'
          : err.code === 'EACCES' || err.code === 'EPERM'
            ? 'permission denied'
            : err.message || String(err);
      throw new Error(`Cannot save to "${dir}": ${reason}`);
    }
    return dir;
  }

  getTools() {
    return media.resolveTools({
      binDir: this.binDir,
      ffmpegPath: this.settings.ffmpegPath || '',
      mediaCookiesBrowser: this.settings.mediaCookiesBrowser || '',
    });
  }

  // ------------------------------------------------------------- public API

  addUrl(url, opts = {}) {
    const cleanUrl = String(url || '').trim();
    let u;
    try {
      u = new URL(cleanUrl);
    } catch {
      throw new Error('Please enter a valid URL');
    }
    if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new Error('Only http:// and https:// links are supported');

    const kind = opts.kind === 'media' || media.isMediaUrl(cleanUrl) ? 'media' : 'http';
    // Use the requested folder (creating it if needed). Never silently download
    // to a different folder than the one the user asked for.
    const dir = this._resolveDir(opts.dir);

    // Avoid duplicate active/paused tasks for the same URL
    if (opts.dedupe !== false) {
      for (const t of this.tasks.values()) {
        if (
          t.kind === kind &&
          t.url === cleanUrl &&
          (t.status === 'queued' || t.status === 'probing' || t.status === 'downloading' || t.status === 'paused')
        ) {
          return { task: t, existing: true };
        }
      }
    }

    let meta;
    if (kind === 'media') {
      const option = opts.option && typeof opts.option === 'object' ? opts.option : null;
      meta = {
        kind: 'media',
        url: cleanUrl,
        dir,
        option,
        formatLabel: opts.formatLabel || option?.label || '',
        title: opts.title || '',
        uploader: opts.uploader || '',
        thumbnail: opts.thumbnail || '',
        duration: opts.duration || 0,
        info: opts.info || null,
        probed: false,
        status: 'queued',
        addedAt: Date.now(),
      };
    } else {
      meta = {
        kind: 'http',
        url: cleanUrl,
        dir,
        pageUrl: opts.pageUrl || opts.referer || '',
        headers: opts.headers || {},
        requestedName: opts.fileName || '',
        connections: opts.connections || this.settings.connections,
        status: 'queued',
        addedAt: Date.now(),
      };
    }
    const task = this._createTask(meta);
    if (!this.settings.autoStart) task.status = 'paused';
    this.tasks.set(task.id, task);
    this._onTaskChange();
    return { task, existing: false };
  }

  /**
   * Expands a playlist info object into one media task per entry, all saved in
   * <base dir>/<playlist title> [<playlist id>]. Each task still downloads a
   * single video (--no-playlist) with the pre-fetched entry info, so no extra
   * per-video probe is needed.
   */
  addPlaylist(url, opts = {}) {
    const info = opts.info || {};
    const entries = Array.isArray(info.entries) ? info.entries : [];
    if (!entries.length) throw new Error('This playlist has no downloadable videos.');
    const chosen =
      opts.option && typeof opts.option === 'object' && opts.option.selector
        ? opts.option
        : (Array.isArray(info.options) && info.options.find((o) => o && o.selector)) || null;
    if (!chosen) throw new Error('No quality options are available for this playlist.');
    const option = {
      id: String(chosen.id || 'best'),
      label: String(chosen.label || 'Best quality'),
      height: chosen.height || null,
      audioOnly: !!chosen.audioOnly,
      selector: String(chosen.selector),
    };

    const baseDir = this._resolveDir(opts.dir);
    const folderName = `${sanitizeFilename(info.title || 'Playlist').slice(0, 80)} [${sanitizeFilename(info.id || 'playlist').slice(0, 48)}]`;
    const dir = this._resolveDir(path.join(baseDir, folderName));

    const tasks = [];
    let existingCount = 0;
    for (let i = 0; i < entries.length; i++) {
      const entry = entries[i];
      if (!entry || !entry.url) continue;
      const title = entry.title || `Video ${i + 1}`;
      const uploader = info.uploader || entry.uploader || '';
      const thumbnail = entry.thumbnail || info.thumbnail || '';
      const { task, existing } = this.addUrl(entry.url, {
        kind: 'media',
        dir,
        option,
        formatLabel: option.label,
        title,
        uploader,
        thumbnail,
        duration: entry.duration || 0,
        info: {
          id: entry.id || `media-${i + 1}`,
          title,
          uploader,
          thumbnail,
          duration: Number(entry.duration) || 0,
          webpageUrl: entry.url,
          extractor: info.extractor || '',
          isLive: false,
          options: [option],
        },
      });
      if (existing) existingCount++;
      tasks.push(task);
    }
    if (!tasks.length) throw new Error('This playlist has no downloadable videos.');
    return {
      tasks,
      dir,
      existing: existingCount === tasks.length,
      existingCount,
      addedCount: tasks.length - existingCount,
    };
  }

  async fetchMediaInfo(url) {
    const cleanUrl = String(url || '').trim();
    let u;
    try {
      u = new URL(cleanUrl);
    } catch {
      throw new Error('Please enter a valid URL');
    }
    if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new Error('Only http:// and https:// links are supported');
    const tools = this.getTools();
    try {
      return await media.fetchMediaInfo(cleanUrl, tools);
    } catch (err) {
      throw new Error(media.augmentError(err.message || String(err)));
    }
  }

  async pause(id) {
    const t = this.tasks.get(id);
    if (!t) return;
    if (t.status === 'queued') {
      t.status = 'paused';
      this._onTaskChange();
      return;
    }
    await t.pause();
  }

  resume(id) {
    const t = this.tasks.get(id);
    if (!t) return;
    if (t.status === 'paused' || t.status === 'error') {
      t.error = null;
      t.status = 'queued';
      this._onTaskChange();
    }
  }

  async pauseAll() {
    await Promise.allSettled(
      [...this.tasks.values()].map((t) => {
        if (t.status === 'queued') {
          t.status = 'paused';
          return null;
        }
        return t.pause();
      })
    );
    this._onTaskChange();
  }

  resumeAll() {
    for (const t of this.tasks.values()) {
      if (t.status === 'paused' || t.status === 'error') {
        t.error = null;
        t.status = 'queued';
      }
    }
    this._onTaskChange();
  }

  async remove(id, deleteFile = false) {
    const t = this.tasks.get(id);
    if (!t) return;
    this.tasks.delete(id);
    try {
      await t.remove(deleteFile);
    } catch {
      /* ignore */
    }
    if (t.filePath) this.ctx.releasePath(t.filePath);
    this._onTaskChange();
  }

  async clearCompleted(deleteFiles = false) {
    const ids = [...this.tasks.values()].filter((t) => t.status === 'completed').map((t) => t.id);
    for (const id of ids) await this.remove(id, deleteFiles);
  }

  updateSettings(patch = {}) {
    const before = { ...this.settings };
    Object.assign(this.settings, patch);
    this._normalizeSettings();
    this.limiter.setLimit(this.settings.speedLimitKB * 1024);
    this.saveNow().catch(() => {});
    this.emit('settings', this.settings, before);
    this._pumpSoon();
    return this.settings;
  }

  // ------------------------------------------------------------- scheduling

  _onTaskChange() {
    if (!this._loaded) return;
    this._saveSoon(250);
    this._pumpSoon();
    this.emit('change');
  }

  _pumpSoon() {
    if (this._pumpScheduled || this._shuttingDown) return;
    this._pumpScheduled = true;
    setImmediate(() => {
      this._pumpScheduled = false;
      this.pump();
    });
  }

  pump() {
    if (this._shuttingDown) return;
    const all = [...this.tasks.values()];
    const active = all.filter((t) => t.status === 'probing' || t.status === 'downloading').length;
    let slots = Math.max(0, (this.settings.maxConcurrent || 3) - active);
    if (slots <= 0) return;
    const queued = all.filter((t) => t.status === 'queued').sort((a, b) => a.addedAt - b.addedAt);
    for (const t of queued) {
      if (slots-- <= 0) break;
      t.start().catch(() => {});
    }
  }

  // ---------------------------------------------------------------- ticking

  _tick() {
    const now = Date.now();
    const dt = Math.max(0.05, (now - this._lastTick) / 1000);
    this._lastTick = now;
    let total = 0;
    let anyActive = false;
    for (const t of this.tasks.values()) {
      if (t.status === 'downloading') {
        anyActive = true;
        const bytes = t.downloaded || 0;
        const delta = Math.max(0, bytes - (t._tickBytes || 0));
        t._tickBytes = bytes;
        const inst = delta / dt;
        t._ema = t._ema != null && t._ema > 0 ? t._ema * 0.55 + inst * 0.45 : inst;
        t.speed = Math.round(t._ema);
        const remaining = t.size > 0 ? t.size - bytes : -1;
        if (remaining === 0) t.eta = 0;
        else if (t.speed > 50 && remaining > 0) t.eta = Math.round(remaining / t.speed);
        else t.eta = -1;
        total += t.speed;
      } else {
        t._tickBytes = t.downloaded || 0;
        t._ema = 0;
        t.speed = 0;
        if (t.status !== 'completed' && t.status !== 'error') t.eta = -1;
        if (t.status === 'probing') anyActive = true;
      }
    }
    this.totalSpeed = total;
    if (anyActive) this._saveSoon(2000);
  }

  // ------------------------------------------------------------- persistence

  _saveSoon(delay = 400) {
    if (this._shuttingDown) return;
    const at = Date.now() + delay;
    if (this._saveTimer) {
      if (at >= this._saveAt) return; // an equal or earlier save is already scheduled
      clearTimeout(this._saveTimer);
      this._saveTimer = null;
    }
    this._saveAt = at;
    this._saveTimer = setTimeout(() => {
      this._saveTimer = null;
      this._saveAt = 0;
      this.saveNow().catch(() => {});
    }, delay);
  }

  async saveNow() {
    if (this._saving) return this._saving;
    this._saving = (async () => {
      try {
        const data = JSON.stringify(
          {
            version: 2,
            savedAt: Date.now(),
            settings: this.settings,
            tasks: [...this.tasks.values()].map((t) => t.toJSON()),
          },
          null,
          1
        );
        await fsp.mkdir(this.stateDir, { recursive: true });
        const tmp = this.stateFile + '.tmp';
        await fsp.writeFile(tmp, data, 'utf8');
        try {
          await fsp.rename(tmp, this.stateFile);
        } catch {
          await fsp.writeFile(this.stateFile, data, 'utf8');
          await fsp.unlink(tmp).catch(() => {});
        }
      } catch {
        /* ignore persistence errors */
      } finally {
        this._saving = null;
      }
    })();
    return this._saving;
  }

  // ---------------------------------------------------------------- snapshot

  getSnapshot() {
    const all = [...this.tasks.values()];
    const queued = all.filter((t) => t.status === 'queued').sort((a, b) => a.addedAt - b.addedAt);
    const queuePos = new Map(queued.map((t, i) => [t.id, i + 1]));
    const items = all
      .slice()
      .sort((a, b) => b.addedAt - a.addedAt)
      .map((t) => t.toPublic(queuePos.get(t.id) || 0));
    return {
      items,
      totalSpeed: this.totalSpeed || 0,
      activeCount: all.filter((t) => t.status === 'downloading' || t.status === 'probing').length,
      queueCount: queued.length,
      settings: this.settings,
    };
  }

  async shutdown() {
    this._shuttingDown = true;
    if (this._tickTimer) clearInterval(this._tickTimer);
    if (this._saveTimer) {
      clearTimeout(this._saveTimer);
      this._saveTimer = null;
    }
    const active = [...this.tasks.values()].filter((t) => t.status === 'downloading' || t.status === 'probing' || t.status === 'queued');
    await Promise.allSettled(
      active.map((t) => {
        if (t.status === 'queued') {
          t.status = 'paused';
          return null;
        }
        return t.pause();
      })
    );
    // Tasks that were active when the app closed are saved as queued so that
    // they continue automatically the next time MyIDM starts.
    for (const t of active) {
      if (t.status === 'paused') t.status = 'queued';
    }
    if (this._saving) {
      try {
        await this._saving;
      } catch {
        /* ignore */
      }
    }
    await this.saveNow();
  }
}

module.exports = { DownloadEngine, defaultSettings };
