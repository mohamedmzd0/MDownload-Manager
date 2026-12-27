'use strict';

const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');
const { EventEmitter } = require('events');
const { sanitizeFilename, TMP_DIR_NAME, ensureTmpDir, cleanupTmpDir } = require('./http');
const { fetchMediaInfo, buildDownloadArgs, mediaTmpDirFor, killTree, augmentError } = require('./media');

function num(s) {
  if (s === undefined || s === null) return null;
  if (s === 'NA' || s === 'None' || s === '') return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : null;
}

class MediaTask extends EventEmitter {
  constructor(meta, ctx) {
    super();
    this.kind = 'media';
    this.id = meta.id || crypto.randomUUID();
    this.url = meta.url;
    this.dir = meta.dir || ctx.settings.downloadDir;
    this.title = meta.title || '';
    this.uploader = meta.uploader || '';
    this.thumbnail = meta.thumbnail || '';
    this.duration = meta.duration || 0;
    this.fileName = meta.fileName || '';
    this.filePath = meta.filePath || '';
    this.size = typeof meta.size === 'number' ? meta.size : -1;
    this.downloaded = meta.downloaded || 0;
    this.speed = 0;
    this.eta = -1;
    this.status = meta.status || 'queued';
    this.error = meta.error || null;
    this.addedAt = meta.addedAt || Date.now();
    this.completedAt = meta.completedAt || null;
    this.option = meta.option || { id: 'best', label: 'Best quality (video + audio)', height: null, audioOnly: false, selector: null };
    this.formatLabel = meta.formatLabel || this.option.label || 'Best quality';
    this.probed = !!meta.probed;
    this.baseName = meta.baseName || '';
    this.info = meta.info || null;
    this.phase = '';
    this.ctx = ctx;
    this._runToken = 0;
    this._child = null;
    this._probeChild = null;
    this._runPromise = null;
    this._resolveRun = null;
    this._finalFile = '';
    this._phaseBase = 0;
    this._phaseLastTotal = 0;
    this._phaseDownloaded = 0;
    this._errors = [];
    this._lastLines = [];
    this.removed = false;
    this._tickBytes = this.downloaded;
    this._ema = 0;
  }

  start() {
    if (this.status === 'probing' || this.status === 'downloading') return Promise.resolve();
    const token = ++this._runToken;
    this.error = null;
    this.phase = '';
    this.speed = 0;
    this.eta = -1;
    this._finalFile = '';
    this._errors = [];
    this._lastLines = [];
    this.status = this.probed ? 'downloading' : 'probing';
    this._notify();
    this._runPromise = this._run(token);
    return this._runPromise;
  }

  async pause() {
    if (this.status !== 'probing' && this.status !== 'downloading') return;
    this._runToken++;
    this._killChildren();
    if (this._runPromise) {
      try {
        await this._runPromise;
      } catch {
        /* ignore */
      }
    }
    this.speed = 0;
    this.eta = -1;
    this.phase = '';
    if (!this.removed && this.status !== 'error' && this.status !== 'completed') this.status = 'paused';
    this._notify();
  }

  async remove(deleteFile = false) {
    this.removed = true;
    this._runToken++;
    this._killChildren();
    if (this._runPromise) {
      try {
        await this._runPromise;
      } catch {
        /* ignore */
      }
    }
    // The per-task temp folder only holds partial yt-dlp data; always discard it.
    this._cleanupTmp(true);
    if (deleteFile) {
      try {
        if (this.filePath && fs.existsSync(this.filePath)) fs.unlinkSync(this.filePath);
      } catch {
        /* ignore */
      }
      if (this.baseName) {
        try {
          for (const f of fs.readdirSync(this.dir)) {
            if (f.startsWith(this.baseName + '.') && /\.(part|ytdl|temp|tmp)(-|$)/i.test(f)) {
              fs.unlinkSync(path.join(this.dir, f));
            }
          }
        } catch {
          /* ignore */
        }
      }
    }
  }

  _killChildren() {
    if (this._probeChild) {
      killTree(this._probeChild);
      this._probeChild = null;
    }
    if (this._child) {
      killTree(this._child);
      this._child = null;
    }
  }

  /** Hidden folder where yt-dlp keeps fragments / .part / merge intermediates for this task. */
  _tmpDir() {
    return mediaTmpDirFor(this.dir, this.id);
  }

  /** Removes this task's temp folder (always when forced, else only if empty) and the hidden parent if empty. */
  _cleanupTmp(force) {
    const tmp = this._tmpDir();
    try {
      if (force) fs.rmSync(tmp, { recursive: true, force: true });
      else if (fs.existsSync(tmp) && fs.readdirSync(tmp).length === 0) fs.rmdirSync(tmp);
    } catch {
      /* ignore */
    }
    cleanupTmpDir(this.dir);
  }

  async _run(token) {
    try {
      const tools = this.ctx.getTools();
      if (!this.probed) {
        let info = this.info;
        if (!info) {
          info = await fetchMediaInfo(this.url, tools, {
            onChild: (c) => {
              this._probeChild = c;
            },
          });
          this._probeChild = null;
        }
        if (token !== this._runToken) return;
        this.info = info;
        this.title = info.title || 'video';
        this.uploader = info.uploader || '';
        this.thumbnail = info.thumbnail || '';
        this.duration = info.duration || 0;
        if (this.option && this.option.id === 'best' && Array.isArray(info.options)) {
          const best = info.options.find((o) => o.id === 'best');
          if (best) {
            this.option = { ...best };
            if (!this.formatLabel || this.formatLabel === 'Best quality') this.formatLabel = best.label;
          }
        }
        fs.mkdirSync(this.dir, { recursive: true });
        const audioOnly = !!this.option.audioOnly;
        const ext = audioOnly && tools.ffmpeg ? 'mp3' : 'mp4';
        const rawBase = `${sanitizeFilename(this.title)} [${info.id || 'media'}]`.slice(0, 120).replace(/%/g, '_');
        let uniqueBase = rawBase;
        let i = 1;
        while (this._baseExists(uniqueBase)) uniqueBase = `${rawBase} (${i++})`;
        this.baseName = uniqueBase;
        this.fileName = `${uniqueBase}.${ext}`;
        this.filePath = path.join(this.dir, this.fileName);
        this.probed = true;
        this._notify();
      }
      if (token !== this._runToken) return;

      this.status = 'downloading';
      this.error = null;
      this._phaseBase = 0;
      this._phaseLastTotal = 0;
      this._phaseDownloaded = 0;
      this.phase = 'Starting download…';
      this._notify();

      // Intermediate files go to the hidden <dir>/.myidm-tmp/<task id> folder;
      // only the finished file is moved into the download folder.
      ensureTmpDir(this.dir);
      try {
        fs.mkdirSync(this._tmpDir(), { recursive: true });
      } catch {
        /* yt-dlp reports a clear error if it cannot write there */
      }

      const args = buildDownloadArgs(this, tools);
      let child;
      try {
        child = spawn(tools.ytdlp, args, { windowsHide: true });
      } catch (err) {
        throw new Error(err.code === 'ENOENT' ? 'yt-dlp was not found on this system' : err.message);
      }
      this._child = child;

      await new Promise((resolve) => {
        this._resolveRun = resolve;
        let buf = '';
        let errBuf = '';
        child.stdout.setEncoding('utf8');
        child.stderr.setEncoding('utf8');
        child.stdout.on('data', (d) => {
          buf += d;
          let idx;
          while ((idx = buf.indexOf('\n')) >= 0) {
            this._handleLine(buf.slice(0, idx).trim(), token);
            buf = buf.slice(idx + 1);
          }
        });
        child.stderr.on('data', (d) => {
          errBuf += d;
          if (errBuf.length > 40000) errBuf = errBuf.slice(-20000);
        });
        child.on('error', (err) => {
          this._child = null;
          if (token === this._runToken) {
            this.error = err.code === 'ENOENT' ? 'yt-dlp was not found on this system' : err.message;
            this.status = 'error';
            this.speed = 0;
            this.eta = -1;
            this.phase = '';
            this._notify();
          }
          resolve();
        });
        child.on('close', async (code) => {
          this._child = null;
          if (token !== this._runToken) return resolve();
          try {
            await this._onClose(code, errBuf, token);
          } finally {
            resolve();
          }
        });
      });
    } catch (err) {
      this._probeChild = null;
      if (token !== this._runToken) return;
      this.error = (err && err.message) || String(err);
      this.status = 'error';
      this.speed = 0;
      this.eta = -1;
      this.phase = '';
      this._notify();
    } finally {
      this._resolveRun = null;
      if (this.status !== 'downloading') this._cleanupTmp(false);
    }
  }

  async _onClose(code, errBuf, token) {
    if (code === 0) {
      let out = this._finalFile ? this._finalFile.trim().replace(/^"|"$/g, '') : '';
      if (!out || !fs.existsSync(out)) {
        out = '';
        try {
          const files = fs
            .readdirSync(this.dir)
            .filter((f) => f.startsWith(this.baseName + '.') && !/\.(part|ytdl|temp|tmp)(-|$)/i.test(f))
            .map((f) => path.join(this.dir, f))
            .sort((a, b) => {
              try {
                return fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs;
              } catch {
                return 0;
              }
            });
          if (files.length) out = files[0];
        } catch {
          /* ignore */
        }
      }
      if (out && fs.existsSync(out)) {
        this.filePath = path.resolve(out);
        this.fileName = path.basename(this.filePath);
        try {
          const st = await fs.promises.stat(this.filePath);
          this.size = st.size;
          this.downloaded = st.size;
        } catch {
          /* ignore */
        }
        if (token !== this._runToken) return;
        this.status = 'completed';
        this.completedAt = Date.now();
        this.error = null;
        this.speed = 0;
        this.eta = 0;
        this.phase = '';
      } else {
        this.status = 'error';
        this.error = 'The download finished but the output file could not be found.';
        this.speed = 0;
        this.eta = -1;
        this.phase = '';
      }
    } else {
      const fromStderr = errBuf ? augmentError(this._pickError(errBuf)) : '';
      const msg = fromStderr || this._errors[this._errors.length - 1] || `yt-dlp exited with code ${code}`;
      this.error = msg;
      this.status = 'error';
      this.speed = 0;
      this.eta = -1;
      this.phase = '';
    }
    if (code === 0) this._cleanupTmp(true);
    this._notify();
  }

  _pickError(errBuf) {
    const lines = errBuf
      .replace(/\r/g, '')
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);
    const errors = lines.filter((l) => /^ERROR:/.test(l));
    if (errors.length) return errors[errors.length - 1].replace(/^ERROR:\s*/, '').slice(0, 500);
    return (lines[lines.length - 1] || '').slice(0, 500);
  }

  _handleLine(line, token) {
    if (token !== this._runToken || !line) return;

    if (line.startsWith('MYIDM_PROG ')) {
      const p = line.split(/\s+/);
      const d = num(p[1]);
      const t = num(p[2]);
      const te = num(p[3]);
      if (d === null) return;
      // A new file phase begins when the byte counter restarts (e.g. audio after video)
      if (this._phaseDownloaded > 0 && d + 4096 < this._phaseDownloaded) {
        this._phaseBase += this._phaseLastTotal || this._phaseDownloaded;
        this._phaseLastTotal = 0;
      }
      this._phaseDownloaded = d;
      const total = t && t > 0 ? t : te && te > 0 ? te : 0;
      if (t && t > 0) this._phaseLastTotal = t;
      else if (te && te > 0) this._phaseLastTotal = Math.max(this._phaseLastTotal, te);
      this.downloaded = this._phaseBase + d;
      if (total > 0) this.size = this._phaseBase + total;
      if (this.phase !== 'Downloading…') this.phase = 'Downloading…';
      return;
    }

    if (line.startsWith('MYIDM_FILE ')) {
      this._finalFile = line.slice('MYIDM_FILE '.length).trim();
      return;
    }

    // Paths inside the hidden .myidm-tmp workspace are intermediate files, not
    // the user-visible output: keep filePath pointing at the final location.
    const isTmpPath = (p) => p.toLowerCase().includes(TMP_DIR_NAME);
    let m = /^\[download\] Destination: (.+)$/.exec(line);
    if (m) {
      const p = m[1].trim();
      if (!isTmpPath(p)) this.filePath = p;
      return;
    }
    m = /^\[Merger\] Merging formats into "(.+)"$/.exec(line);
    if (m) {
      const p = m[1].replace(/"/g, '');
      if (!isTmpPath(p)) this.filePath = p;
      this.phase = 'Merging video and audio…';
      return;
    }
    m = /^\[ExtractAudio\] Destination: (.+)$/.exec(line);
    if (m) {
      const p = m[1].trim();
      if (!isTmpPath(p)) this.filePath = p;
      this.phase = 'Converting audio to MP3…';
      return;
    }
    if (/^\[(Merger|ExtractAudio|VideoConvertor|Fixup\w*|Metadata|ThumbnailsConvertor)\]/.test(line)) {
      this.phase = 'Processing…';
    }
    if (/^ERROR:/.test(line)) {
      this._errors.push(line.replace(/^ERROR:\s*/, ''));
      return;
    }
    this._lastLines.push(line);
    if (this._lastLines.length > 25) this._lastLines.shift();
  }

  _baseExists(base) {
    try {
      return fs.readdirSync(this.dir).some((f) => f.startsWith(base + '.') || f.startsWith(base + '.part') || f === base);
    } catch {
      return false;
    }
  }

  _notify() {
    if (!this.removed && this.ctx.onChange) this.ctx.onChange();
  }

  toJSON() {
    return {
      id: this.id,
      kind: 'media',
      url: this.url,
      dir: this.dir,
      title: this.title,
      uploader: this.uploader,
      thumbnail: this.thumbnail,
      duration: this.duration,
      fileName: this.fileName,
      filePath: this.filePath,
      size: this.size,
      downloaded: this.downloaded,
      status: this.status,
      error: this.error,
      addedAt: this.addedAt,
      completedAt: this.completedAt,
      option: this.option,
      formatLabel: this.formatLabel,
      probed: this.probed,
      baseName: this.baseName,
      info: this.info,
    };
  }

  toPublic(queuePos = 0) {
    return {
      id: this.id,
      kind: 'media',
      url: this.url,
      pageUrl: this.info?.webpageUrl || null,
      fileName: this.fileName || (this.title ? `${this.title}` : 'Fetching media info…'),
      filePath: this.filePath || '',
      dir: this.dir,
      size: this.size,
      downloaded: this.downloaded || 0,
      status: this.status,
      error: this.error || null,
      speed: this.speed || 0,
      eta: this.eta === undefined ? -1 : this.eta,
      connections: 4,
      activeConnections: this.status === 'downloading' ? 4 : 0,
      resumable: true,
      mime: 'video',
      addedAt: this.addedAt,
      completedAt: this.completedAt || null,
      queuePos,
      probed: this.probed,
      title: this.title,
      uploader: this.uploader,
      thumbnail: this.thumbnail,
      duration: this.duration,
      formatLabel: this.formatLabel,
      phase: this.phase || '',
    };
  }
}

module.exports = MediaTask;
