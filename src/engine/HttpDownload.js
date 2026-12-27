'use strict';

const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const crypto = require('crypto');
const { EventEmitter } = require('events');
const {
  DEFAULT_UA,
  sleep,
  sanitizeFilename,
  uniquePath,
  partPathFor,
  ensureTmpDir,
  cleanupTmpDir,
  requestFollowing,
  parseContentRange,
  probe,
  normalizeHeaders,
  filenameFromUrl,
} = require('./http');

const MIN_SPLIT_REMAINING = 256 * 1024; // only split a segment if more than this is left
const MIN_FILE_FOR_MULTI = 512 * 1024; // files smaller than this use one connection
const MAX_RETRIES = 8;
const UNKNOWN_END = Number.MAX_SAFE_INTEGER;

class HttpDownload extends EventEmitter {
  constructor(meta, ctx) {
    super();
    this.kind = 'http';
    this.id = meta.id || crypto.randomUUID();
    this.url = meta.url;
    this.finalUrl = meta.finalUrl || meta.url;
    this.pageUrl = meta.pageUrl || '';
    this.headers = meta.headers || {};
    this.dir = meta.dir || ctx.settings.downloadDir;
    this.fileName = meta.fileName || '';
    this.filePath = meta.filePath || '';
    // Partial data lives in <dir>/.myidm-tmp/<name>.part (hidden on Windows).
    // Tasks saved by older versions kept it next to the final file; remember
    // that path so it can be moved into the hidden folder on resume.
    this._legacyPartPath = '';
    const expectedPart = this.filePath ? partPathFor(this.dir, path.basename(this.filePath)) : '';
    if (!meta.partPath) {
      this.partPath = expectedPart;
    } else if (expectedPart && path.resolve(meta.partPath) !== path.resolve(expectedPart)) {
      this._legacyPartPath = meta.partPath;
      this.partPath = expectedPart;
    } else {
      this.partPath = meta.partPath;
    }
    this.mime = meta.mime || '';
    this.size = typeof meta.size === 'number' ? meta.size : -1;
    this.downloaded = meta.downloaded || 0;
    this.segments = Array.isArray(meta.segments) ? meta.segments.map((s) => ({ start: s.start, end: s.end, done: s.done || 0 })) : [];
    this.resumable = meta.resumable !== undefined ? !!meta.resumable : true;
    this.connections = Math.max(1, Math.min(16, Number(meta.connections) || ctx.settings.connections || 8));
    this.status = meta.status || 'queued';
    this.error = meta.error || null;
    this.speed = 0;
    this.eta = -1;
    this.addedAt = meta.addedAt || Date.now();
    this.completedAt = meta.completedAt || null;
    this.probed = !!meta.probed;
    this._requestedName = meta.requestedName || '';
    this.ctx = ctx;
    this._runToken = 0;
    this._failed = false;
    this._fd = null;
    this._runPromise = null;
    this._probeController = null;
    this._controllers = new Set();
    this._loops = 0;
    this._pending = 0;
    this._loopPromises = new Set();
    this._resolveAllDone = null;
    this.removed = false;
    this._tickBytes = this.downloaded;
    this._ema = 0;
  }

  // ---------------------------------------------------------------- lifecycle

  start() {
    if (this.status === 'probing' || this.status === 'downloading') return Promise.resolve();
    const token = ++this._runToken;
    this._failed = false;
    this.error = null;
    this.speed = 0;
    this.eta = -1;
    this._tickBytes = this.downloaded;
    this.status = this.probed ? 'downloading' : 'probing';
    this._notify();
    this._runPromise = this._run(token);
    return this._runPromise;
  }

  async pause() {
    if (this.status !== 'downloading' && this.status !== 'probing') return;
    this._runToken++;
    this._abortAll();
    if (this._probeController) {
      try {
        this._probeController.abort();
      } catch {
        /* ignore */
      }
    }
    if (this._runPromise) {
      try {
        await this._runPromise;
      } catch {
        /* ignore */
      }
    }
    this.speed = 0;
    this.eta = -1;
    if (!this.removed && this.status !== 'error' && this.status !== 'completed') this.status = 'paused';
    this._notify();
  }

  async remove(deleteFile = false) {
    this.removed = true;
    this._runToken++;
    this._abortAll();
    if (this._probeController) {
      try {
        this._probeController.abort();
      } catch {
        /* ignore */
      }
    }
    if (this._runPromise) {
      try {
        await this._runPromise;
      } catch {
        /* ignore */
      }
    }
    await this._closeFd();
    if (deleteFile) {
      if (this.partPath) await fsp.unlink(this.partPath).catch(() => {});
      if (this._legacyPartPath) await fsp.unlink(this._legacyPartPath).catch(() => {});
      if (this.filePath) await fsp.unlink(this.filePath).catch(() => {});
      cleanupTmpDir(this.dir);
    }
  }

  // ------------------------------------------------------------------ running

  async _run(token) {
    try {
      if (!this.probed) {
        const controller = new AbortController();
        this._probeController = controller;
        let p;
        try {
          p = await probe(this.url, this._requestHeaders(true), controller.signal);
        } finally {
          this._probeController = null;
        }
        if (token !== this._runToken) return;
        this.finalUrl = p.finalUrl;
        this.size = p.size;
        this.mime = p.mime || '';
        this.resumable = !!p.rangeSupported && p.size > 0;
        const name = sanitizeFilename(this._requestedName || p.filename || 'download');
        fs.mkdirSync(this.dir, { recursive: true });
        // Avoid names already claimed by another task that is still probing/starting.
        const filePath = uniquePath(this.dir, name, (candidate) => !!(this.ctx.isReserved && this.ctx.isReserved(candidate)));
        this.filePath = filePath;
        this.partPath = partPathFor(this.dir, path.basename(filePath));
        this.fileName = path.basename(filePath);
        if (this.ctx.reservePath) this.ctx.reservePath(filePath);
        this.probed = true;
        this._notify();
      }
      if (token !== this._runToken) return;

      this.status = 'downloading';
      this.error = null;
      this._notify();

      fs.mkdirSync(this.dir, { recursive: true });
      ensureTmpDir(this.dir);
      if (this._legacyPartPath) {
        // Old layout: move the .part into the hidden temp folder so the resume can continue.
        const old = this._legacyPartPath;
        this._legacyPartPath = '';
        try {
          if (fs.existsSync(old) && !fs.existsSync(this.partPath)) fs.renameSync(old, this.partPath);
          else if (fs.existsSync(old)) fs.unlinkSync(old);
        } catch {
          /* ignore: a fresh download starts if the old file cannot be moved */
        }
      }
      const existed = fs.existsSync(this.partPath);
      const fd = await fsp.open(this.partPath, existed ? 'r+' : 'w+');
      this._fd = fd;
      if (token !== this._runToken) {
        await this._closeFd();
        return;
      }

      if (!this.resumable) {
        // Single stream; cannot resume, so always start clean.
        this.downloaded = 0;
        const end = this.size > 0 ? this.size - 1 : UNKNOWN_END;
        this.segments = [{ start: 0, end, done: 0 }];
        await fd.truncate(0);
      } else {
        const st = await fd.stat();
        // If the .part file was deleted or shortened, the saved segment progress
        // no longer matches the bytes on disk: start over instead of producing a
        // file with zero-filled holes.
        if (!existed || (this.segments.length && st.size < this._maxWritten())) {
          this.segments = [];
          this.downloaded = 0;
          await fd.truncate(0);
        }
        if (!this.segments.length) this._initSegments();
        const st2 = await fd.stat();
        if (st2.size < this.size) await fd.truncate(this.size);
        this.downloaded = this._sumDone();
      }
      this._tickBytes = this.downloaded;

      this._loops = 0;
      this._pending = 0;
      const allDone = new Promise((resolve) => {
        this._resolveAllDone = resolve;
      });
      for (const seg of this.segments) {
        if (seg.start + seg.done > seg.end) continue;
        if (token !== this._runToken) break;
        this._launchLoop(seg, token);
      }
      if (this._pending === 0) this._resolveAllDone();
      await allDone;
      this._resolveAllDone = null;
      await this._closeFd();

      if (this._failed) {
        this._failed = false;
        if (token === this._runToken) {
          this.status = 'error';
          this.speed = 0;
          this.eta = -1;
          this._notify();
        }
        return;
      }
      if (token !== this._runToken) return;
      await this._finalize();
    } catch (err) {
      await this._closeFd();
      cleanupTmpDir(this.dir);
      if (this.removed) return;
      if (token === this._runToken) {
        this.error = (err && err.message) || String(err);
        this.status = 'error';
        this.speed = 0;
        this.eta = -1;
        this._abortAll();
        this._notify();
      }
    }
  }

  _initSegments() {
    const n = this._initialConnections();
    const size = this.size;
    const per = Math.floor(size / n);
    const segs = [];
    for (let i = 0; i < n; i++) {
      const start = i * per;
      const end = i === n - 1 ? size - 1 : start + per - 1;
      segs.push({ start, end, done: 0 });
    }
    this.segments = segs;
  }

  _initialConnections() {
    let c = Math.max(1, Math.min(16, Number(this.connections) || 8));
    if (this.size > 0) {
      if (this.size < MIN_FILE_FOR_MULTI) return 1;
      c = Math.min(c, Math.max(1, Math.floor(this.size / (2 * MIN_SPLIT_REMAINING))));
    }
    return Math.max(1, c);
  }

  _sumDone() {
    return this.segments.reduce((a, s) => a + Math.min(s.done, s.end - s.start + 1), 0);
  }

  /** Highest byte offset known to have been written to the .part file. */
  _maxWritten() {
    let max = 0;
    for (const s of this.segments) if (s.done > 0) max = Math.max(max, s.start + s.done);
    return max;
  }

  _launchLoop(seg, token) {
    this._loops++;
    this._pending++;
    const p = this._runSegment(seg, token)
      .catch(() => {})
      .finally(() => {
        this._loops--;
        this._pending--;
        this._loopPromises.delete(p);
        if (this._pending === 0 && this._resolveAllDone) this._resolveAllDone();
      });
    this._loopPromises.add(p);
  }

  async _runSegment(seg, token) {
    let retries = 0;
    const current = () => token === this._runToken;
    while (current()) {
      // Cooperative split: the segment's own loop performs the cut between writes.
      if (seg.splitRequested) {
        seg.splitRequested = false;
        if (seg.res && !seg.res.destroyed) seg.res.destroy();
        seg.res = null;
        const from = seg.start + seg.done;
        const oldEnd = seg.end;
        const remaining = oldEnd - from + 1;
        if (remaining > MIN_SPLIT_REMAINING && this._loops < this.connections) {
          const cut = from + Math.floor(remaining / 2);
          seg.end = cut - 1;
          const tail = { start: cut, end: oldEnd, done: 0 };
          this.segments.push(tail);
          this._launchLoop(tail, token);
        }
        retries = 0;
      }

      const from = seg.start + seg.done;
      if (from > seg.end) {
        this._onSegmentComplete(seg, token);
        return;
      }

      try {
        const res = await this._openSegment(seg, from, token);
        if (!res) return;
        if (seg.splitRequested) {
          res.destroy();
          continue;
        }
        const status = res.statusCode || 0;
        if (status === 200 && this.resumable && (seg.start !== 0 || seg.done !== 0 || this.segments.length > 1)) {
          res.destroy();
          const e = new Error('The server does not support resuming this download. Click Resume to restart it from the beginning.');
          e.fatal = true;
          e.restart = true;
          throw e;
        }
        if (status !== 206 && status !== 200) {
          res.destroy();
          const e = new Error(
            status === 416
              ? 'Requested range not satisfiable (the file may have changed on the server)'
              : `HTTP ${status} ${res.statusMessage || ''}`.trim()
          );
          if (status >= 400 && status < 500 && status !== 408 && status !== 429) e.fatal = true;
          throw e;
        }
        if (status === 206 && this.resumable) {
          const cr = parseContentRange(res.headers['content-range']);
          if (cr && cr.start !== from) {
            res.destroy();
            const e = new Error('The server returned an unexpected byte range');
            e.fatal = true;
            throw e;
          }
          if (cr && cr.total != null && this.size > 0 && cr.total !== this.size) {
            res.destroy();
            const e = new Error('The file size changed on the server. Click Resume to restart the download.');
            e.fatal = true;
            e.restart = true;
            throw e;
          }
        }
        seg.res = res;
        try {
          for await (const chunk of res) {
            if (!current() || seg.splitRequested) break;
            if (this.ctx.limiter) await this.ctx.limiter.acquire(chunk.length);
            if (!current() || seg.splitRequested) break;
            const pos = seg.start + seg.done;
            const maxLen = seg.end - pos + 1;
            if (maxLen <= 0) break;
            const len = Math.min(chunk.length, maxLen);
            await this._writeAt(chunk, pos, len);
            seg.done += len;
            this.downloaded += len;
            if (len < chunk.length) break; // reached this segment's boundary
          }
        } catch (streamErr) {
          if (current() && !seg.splitRequested) throw streamErr;
        } finally {
          seg.res = null;
          if (res && !res.destroyed) res.destroy();
        }
        if (!current()) return;
        if (seg.splitRequested) continue;
        if (seg.start + seg.done > seg.end) {
          this._onSegmentComplete(seg, token);
          return;
        }
        throw new Error('Connection closed before the download finished');
      } catch (err) {
        if (seg.res) {
          try {
            seg.res.destroy();
          } catch {
            /* ignore */
          }
          seg.res = null;
        }
        if (!current()) return;
        if (seg.splitRequested) continue;
        retries++;
        if (err.fatal || retries > MAX_RETRIES) {
          if (!err.fatal) err.message = `${err.message} (gave up after ${MAX_RETRIES} retries)`;
          if (err.restart) {
            this.resumable = false;
            this.downloaded = 0;
            this.segments = [];
          }
          this._failWith(err, token);
          return;
        }
        await sleep(Math.min(1000 * retries, 4000));
      }
    }
  }

  async _openSegment(seg, from, token) {
    const headers = { ...this._requestHeaders(), 'accept-encoding': 'identity' };
    if (this.resumable) {
      const end = seg.end === UNKNOWN_END ? '' : seg.end;
      headers.range = `bytes=${from}-${end}`;
    }
    const controller = new AbortController();
    this._controllers.add(controller);
    try {
      const r = await requestFollowing(this.url, { headers, signal: controller.signal, timeout: 45000 });
      if (token !== this._runToken || controller.signal.aborted) {
        try {
          r.res.destroy();
          r.req.destroy();
        } catch {
          /* ignore */
        }
        return null;
      }
      return r.res;
    } catch (err) {
      if (token !== this._runToken || controller.signal.aborted) return null;
      throw err;
    } finally {
      this._controllers.delete(controller);
    }
  }

  _onSegmentComplete(seg, token) {
    seg.done = seg.end - seg.start + 1;
    if (!this.resumable) return;
    // This loop is about to exit; see whether we can afford another connection.
    const activeAfter = this._loops - 1;
    if (activeAfter < 0 || activeAfter >= this.connections) return;
    let victim = null;
    let bestRem = 0;
    for (const s of this.segments) {
      if (s === seg || s.splitRequested) continue;
      const rem = s.end - (s.start + s.done) + 1;
      if (rem > bestRem) {
        bestRem = rem;
        victim = s;
      }
    }
    if (victim && bestRem > MIN_SPLIT_REMAINING * 2) {
      victim.splitRequested = true;
      if (victim.res && !victim.res.destroyed) {
        try {
          victim.res.destroy();
        } catch {
          /* ignore */
        }
      }
    }
  }

  _failWith(err, token) {
    if (token !== this._runToken || this._failed) return;
    this._failed = true;
    this.error = (err && err.message) || String(err);
    this._runToken++; // invalidate every loop
    this._abortAll();
  }

  async _writeAt(chunk, pos, len) {
    if (!this._fd) throw new Error('Download was stopped');
    await this._fd.write(chunk, 0, len, pos);
  }

  async _closeFd() {
    const fd = this._fd;
    this._fd = null;
    if (fd) {
      try {
        await fd.close();
      } catch {
        /* ignore */
      }
    }
  }

  async _finalize() {
    if (this.size <= 0) this.size = this.downloaded;
    if (this.resumable) this.downloaded = this.size;

    const reservedPath = this.filePath;
    let target = this.filePath;
    if (fs.existsSync(target)) {
      const dir = path.dirname(target);
      const ext = path.extname(target);
      const base = path.basename(target, ext);
      const taken = (p) =>
        fs.existsSync(p) ||
        fs.existsSync(p + '.part') ||
        fs.existsSync(partPathFor(dir, path.basename(p))) ||
        !!(this.ctx.isReserved && this.ctx.isReserved(p));
      let i = 1;
      while (taken(path.join(dir, `${base} (${i})${ext}`))) i++;
      target = path.join(dir, `${base} (${i})${ext}`);
    }
    let renamed = false;
    for (let attempt = 0; attempt < 4 && !renamed; attempt++) {
      try {
        await fsp.rename(this.partPath, target);
        renamed = true;
      } catch {
        await sleep(200);
      }
    }
    if (!renamed) {
      await fsp.copyFile(this.partPath, target);
      await fsp.unlink(this.partPath).catch(() => {});
    }
    this.filePath = target;
    this.fileName = path.basename(target);
    this.partPath = '';
    this._legacyPartPath = '';
    cleanupTmpDir(this.dir);
    this.status = 'completed';
    this.completedAt = Date.now();
    this.error = null;
    this.speed = 0;
    this.eta = 0;
    this.segments = [];
    // The finished file now exists on disk; release the in-memory name claim.
    if (this.ctx.releasePath) this.ctx.releasePath(reservedPath);
    if (!this.removed) this._notify();
  }

  _requestHeaders(forProbe = false) {
    const raw = { 'user-agent': DEFAULT_UA, accept: '*/*' };
    if (this.pageUrl) raw.referer = this.pageUrl;
    Object.assign(raw, normalizeHeaders(this.headers));
    if (forProbe) raw['accept-encoding'] = 'identity';
    return raw;
  }

  _abortAll() {
    for (const c of this._controllers) {
      try {
        c.abort();
      } catch {
        /* ignore */
      }
    }
    this._controllers.clear();
    for (const s of this.segments) {
      if (s.res && !s.res.destroyed) {
        try {
          s.res.destroy();
        } catch {
          /* ignore */
        }
      }
    }
  }

  _notify() {
    if (!this.removed && this.ctx.onChange) this.ctx.onChange();
  }

  // ------------------------------------------------------------- persistence

  toJSON() {
    return {
      id: this.id,
      kind: 'http',
      url: this.url,
      finalUrl: this.finalUrl,
      pageUrl: this.pageUrl,
      headers: this.headers,
      dir: this.dir,
      fileName: this.fileName,
      filePath: this.filePath,
      partPath: this.partPath,
      mime: this.mime,
      size: this.size,
      downloaded: this.downloaded,
      segments: this.segments.map((s) => ({ start: s.start, end: s.end, done: s.done })),
      resumable: this.resumable,
      connections: this.connections,
      status: this.status,
      error: this.error,
      addedAt: this.addedAt,
      completedAt: this.completedAt,
      probed: this.probed,
      requestedName: this._requestedName,
    };
  }

  toPublic(queuePos = 0) {
    let activeConns = 0;
    if (this.status === 'downloading') {
      for (const s of this.segments) if (s.start + s.done <= s.end) activeConns++;
    }
    return {
      id: this.id,
      kind: 'http',
      url: this.url,
      pageUrl: this.pageUrl || null,
      fileName: this.fileName || (this.status === 'error' ? filenameFromUrl(this.url) || this.url : 'Analyzing…'),
      filePath: this.filePath || '',
      dir: this.dir,
      size: this.size,
      downloaded: this.downloaded || 0,
      status: this.status,
      error: this.error || null,
      speed: this.speed || 0,
      eta: this.eta === undefined ? -1 : this.eta,
      connections: this.connections,
      activeConnections: activeConns,
      resumable: this.resumable,
      mime: this.mime || '',
      addedAt: this.addedAt,
      completedAt: this.completedAt || null,
      queuePos,
      probed: this.probed,
    };
  }
}

module.exports = HttpDownload;
