'use strict';

/* Generates the MyIDM app icon + Chrome extension icons without any dependencies.
 * Run: node scripts/make-icon.js
 */

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

// ----------------------------------------------------------------- PNG encoder

const CRC_TABLE = (() => {
  const table = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crc]);
}

function encodePNG(width, height, rgba) {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;
  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    raw[y * (stride + 1)] = 0;
    rgba.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([sig, pngChunk('IHDR', ihdr), pngChunk('IDAT', idat), pngChunk('IEND', Buffer.alloc(0))]);
}

// ------------------------------------------------------------- SDF icon shape

function roundedRectSDF(px, py, cx, cy, hw, hh, r) {
  const qx = Math.abs(px - cx) - (hw - r);
  const qy = Math.abs(py - cy) - (hh - r);
  const ax = Math.max(qx, 0);
  const ay = Math.max(qy, 0);
  return Math.hypot(ax, ay) + Math.min(Math.max(qx, qy), 0) - r;
}

function capsuleSDF(px, py, ax, ay, bx, by, r) {
  const pax = px - ax;
  const pay = py - ay;
  const bax = bx - ax;
  const bay = by - ay;
  const h = Math.max(0, Math.min(1, (pax * bax + pay * bay) / (bax * bax + bay * bay)));
  return Math.hypot(pax - bax * h, pay - bay * h) - r;
}

/** Returns an RGBA buffer (size x size) with the MyIDM logo. */
function renderIcon(size) {
  const out = Buffer.alloc(size * size * 4);
  const u = size / 512; // design space is 512 x 512
  const edge = Math.max(0.8, 1.4 * u);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const px = (x + 0.5) / u;
      const py = (y + 0.5) / u;

      // Background: rounded square with diagonal blue -> cyan gradient
      const dBg = roundedRectSDF(px, py, 256, 256, 248, 248, 112);
      const aBg = Math.max(0, Math.min(1, 0.5 - dBg / edge));
      if (aBg <= 0) continue;

      const t = Math.max(0, Math.min(1, (px + py) / 1024));
      const lift = 0.1 * Math.max(0, 1 - py / 420);
      let br = 37 + (6 - 37) * t + 255 * lift * 0.35;
      let bg = 99 + (182 - 99) * t + 255 * lift * 0.35;
      let bb = 235 + (212 - 235) * t + 255 * lift * 0.35;

      // subtle darkening towards the bottom for depth
      const depth = 0.12 * Math.max(0, (py - 300) / 212);
      br *= 1 - depth;
      bg *= 1 - depth;
      bb *= 1 - depth;

      // Foreground (white arrow + tray line)
      const shaft = capsuleSDF(px, py, 256, 120, 256, 280, 24);
      const headL = capsuleSDF(px, py, 172, 208, 256, 292, 24);
      const headR = capsuleSDF(px, py, 340, 208, 256, 292, 24);
      const tray = roundedRectSDF(px, py, 256, 386, 122, 23, 23);
      const dFg = Math.min(shaft, headL, headR, tray);
      const aFg = Math.max(0, Math.min(1, 0.5 - dFg / edge));

      // soft shadow under the arrow
      const dShadow = Math.min(shaft, headL, headR, tray);
      const shadowShift = Math.min(
        capsuleSDF(px, py, 256, 126, 256, 286, 24),
        capsuleSDF(px, py, 172, 214, 256, 298, 24),
        capsuleSDF(px, py, 340, 214, 256, 298, 24),
        roundedRectSDF(px, py, 256, 392, 122, 23, 23)
      );
      const aShadow = Math.max(0, Math.min(1, 0.5 - shadowShift / (edge * 2.2))) * 0.22;

      // composite shadow over bg
      let r = br * (1 - aShadow);
      let g = bg * (1 - aShadow);
      let b = bb * (1 - aShadow);

      // composite foreground
      r = 255 * aFg + r * (1 - aFg);
      g = 255 * aFg + g * (1 - aFg);
      b = 255 * aFg + b * (1 - aFg);
      void dShadow;

      const idx = (y * size + x) * 4;
      out[idx] = Math.max(0, Math.min(255, Math.round(r)));
      out[idx + 1] = Math.max(0, Math.min(255, Math.round(g)));
      out[idx + 2] = Math.max(0, Math.min(255, Math.round(b)));
      out[idx + 3] = Math.round(255 * aBg);
    }
  }
  return out;
}

function makeIco(pngBuffers) {
  // ICO container with PNG-compressed images (supported since Windows Vista)
  const count = pngBuffers.length;
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(count, 4);
  const entries = [];
  let offset = 6 + 16 * count;
  for (const { size, png } of pngBuffers) {
    const e = Buffer.alloc(16);
    e[0] = size >= 256 ? 0 : size;
    e[1] = size >= 256 ? 0 : size;
    e[2] = 0;
    e[3] = 0;
    e.writeUInt16LE(1, 4);
    e.writeUInt16LE(32, 6);
    e.writeUInt32LE(png.length, 8);
    e.writeUInt32LE(offset, 12);
    entries.push(e);
    offset += png.length;
  }
  return Buffer.concat([header, ...entries, ...pngBuffers.map((b) => b.png)]);
}

function main() {
  const root = path.join(__dirname, '..');
  const assets = path.join(root, 'assets');
  const extIcons = path.join(root, 'extension', 'icons');
  fs.mkdirSync(assets, { recursive: true });
  fs.mkdirSync(extIcons, { recursive: true });

  const png512 = encodePNG(512, 512, renderIcon(512));
  fs.writeFileSync(path.join(assets, 'icon.png'), png512);
  console.log('wrote assets/icon.png');

  const icoSizes = [16, 24, 32, 48, 64, 128, 256];
  const icoBuffers = icoSizes.map((size) => ({ size, png: encodePNG(size, size, renderIcon(size)) }));
  fs.writeFileSync(path.join(assets, 'icon.ico'), makeIco(icoBuffers));
  console.log('wrote assets/icon.ico');

  for (const size of [16, 32, 48, 128]) {
    const png = encodePNG(size, size, renderIcon(size));
    fs.writeFileSync(path.join(extIcons, `icon${size}.png`), png);
  }
  console.log('wrote extension/icons/icon{16,32,48,128}.png');
}

main();
