'use strict';

const { sleep } = require('./http');

/**
 * Simple leaky-bucket speed limiter shared by every active download.
 * limit === 0 means unlimited.
 */
class SpeedLimiter {
  constructor() {
    this.limit = 0;
    this._nextAt = 0;
  }

  setLimit(bytesPerSecond) {
    const n = Number(bytesPerSecond);
    this.limit = Number.isFinite(n) && n > 0 ? n : 0;
    if (!this.limit) this._nextAt = 0;
  }

  async acquire(bytes) {
    if (!this.limit) return;
    const now = Date.now();
    if (this._nextAt < now) this._nextAt = now;
    this._nextAt += (bytes / this.limit) * 1000;
    const wait = this._nextAt - Date.now();
    if (wait > 4) await sleep(Math.min(wait, 15000));
  }
}

module.exports = SpeedLimiter;
