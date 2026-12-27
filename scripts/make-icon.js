'use strict';

/* Generates the MyIDM app icon + Chrome extension icons from the master artwork
 * without any runtime dependencies.
 *
 * Master: docs/brand/logo-512.png (512x512 RGBA, rounded transparent corners).
 * Created once from the original artwork with scripts/prepare-logo.js.
 *
 * Run: node scripts/make-icon.js
 */

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

// ----------------------------------------------------------------- PNG codec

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

/** Decodes an 8-bit non-interlaced RGBA (type 6) or RGB (type 2) PNG into RGBA bytes. */
function decodePNG(buf) {
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error('Not a PNG file');
  let pos = 8;
  let width = 0;
  let height = 0;
  let colorType = 6;
  const idat = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.toString('ascii', pos + 4, pos + 8);
    const data = buf.subarray(pos + 8, pos + 8 + len);
    pos += 12 + len;
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      const bitDepth = data[8];
      colorType = data[9];
      const interlace = data[12];
      if (bitDepth !== 8 || (colorType !== 6 && colorType !== 2) || interlace !== 0) {
        throw new Error(`Unsupported PNG (depth ${bitDepth}, color type ${colorType}, interlace ${interlace})`);
      }
    } else if (type === 'IDAT') {
      idat.push(data);
    } else if (type === 'IEND') {
      break;
    }
  }
  const channels = colorType === 6 ? 4 : 3;
  const stride = width * channels;
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const pixels = Buffer.alloc(stride * height);
  let prev = Buffer.alloc(stride);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (stride + 1)];
    const line = raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1));
    const out = pixels.subarray(y * stride, (y + 1) * stride);
    for (let x = 0; x < stride; x++) {
      const a = x >= channels ? out[x - channels] : 0;
      const b = prev[x];
      const c = x >= channels ? prev[x - channels] : 0;
      let v = line[x];
      if (filter === 1) v += a;
      else if (filter === 2) v += b;
      else if (filter === 3) v += (a + b) >> 1;
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        v += pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      }
      out[x] = v & 0xff;
    }
    prev = out;
  }
  if (channels === 4) return { width, height, data: pixels };
  const rgba = Buffer.alloc(width * height * 4);
  for (let i = 0, j = 0; i < pixels.length; i += 3, j += 4) {
    rgba[j] = pixels[i];
    rgba[j + 1] = pixels[i + 1];
    rgba[j + 2] = pixels[i + 2];
    rgba[j + 3] = 255;
  }
  return { width, height, data: rgba };
}

// ----------------------------------------------------------- area resampling

const clampByte = (v) => Math.max(0, Math.min(255, Math.round(v)));

/** High-quality box/area resample (correct for large downscales), alpha-aware. */
function resizeRGBA(src, sw, sh, dw, dh) {
  if (sw === dw && sh === dh) return Buffer.from(src);
  // Horizontal pass -> premultiplied floats.
  const tmp = new Float64Array(dw * sh * 4);
  const xScale = sw / dw;
  for (let y = 0; y < sh; y++) {
    for (let dx = 0; dx < dw; dx++) {
      const x0 = dx * xScale;
      const x1 = x0 + xScale;
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      let wsum = 0;
      const sxEnd = Math.min(sw, Math.ceil(x1));
      for (let sx = Math.floor(x0); sx < sxEnd; sx++) {
        const cover = Math.min(x1, sx + 1) - Math.max(x0, sx);
        if (cover <= 0) continue;
        const i = (y * sw + sx) * 4;
        const al = src[i + 3] / 255;
        r += src[i] * al * cover;
        g += src[i + 1] * al * cover;
        b += src[i + 2] * al * cover;
        a += al * cover;
        wsum += cover;
      }
      const o = (y * dw + dx) * 4;
      tmp[o] = r / wsum;
      tmp[o + 1] = g / wsum;
      tmp[o + 2] = b / wsum;
      tmp[o + 3] = a / wsum;
    }
  }
  // Vertical pass -> unpremultiply.
  const out = Buffer.alloc(dw * dh * 4);
  const yScale = sh / dh;
  for (let dy = 0; dy < dh; dy++) {
    const y0 = dy * yScale;
    const y1 = y0 + yScale;
    const syEnd = Math.min(sh, Math.ceil(y1));
    for (let dx = 0; dx < dw; dx++) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      let wsum = 0;
      for (let sy = Math.floor(y0); sy < syEnd; sy++) {
        const cover = Math.min(y1, sy + 1) - Math.max(y0, sy);
        if (cover <= 0) continue;
        const i = (sy * dw + dx) * 4;
        r += tmp[i] * cover;
        g += tmp[i + 1] * cover;
        b += tmp[i + 2] * cover;
        a += tmp[i + 3] * cover;
        wsum += cover;
      }
      r /= wsum;
      g /= wsum;
      b /= wsum;
      a /= wsum;
      const o = (dy * dw + dx) * 4;
      if (a > 1 / 512) {
        out[o] = clampByte(r / a);
        out[o + 1] = clampByte(g / a);
        out[o + 2] = clampByte(b / a);
        out[o + 3] = clampByte(a * 255);
      }
    }
  }
  return out;
}

// ------------------------------------------------------------------- ICO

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

// ---------------------------------------------------------------- rendering

const MASTER = path.join(__dirname, '..', 'docs', 'brand', 'logo-512.png');

let masterCache = null;
function loadMaster() {
  if (!masterCache) {
    if (!fs.existsSync(MASTER)) {
      throw new Error(`Missing ${MASTER}. Create it first: node_modules\\electron\\dist\\electron.exe scripts/prepare-logo.js`);
    }
    masterCache = decodePNG(fs.readFileSync(MASTER));
  }
  return masterCache;
}

/** Returns an RGBA buffer (size x size) with the MyIDM logo. */
function renderIcon(size) {
  const m = loadMaster();
  return resizeRGBA(m.data, m.width, m.height, size, size);
}

function main() {
  const root = path.join(__dirname, '..');
  const assets = path.join(root, 'assets');
  const extIcons = path.join(root, 'extension', 'icons');
  fs.mkdirSync(assets, { recursive: true });
  fs.mkdirSync(extIcons, { recursive: true });

  fs.writeFileSync(path.join(assets, 'icon.png'), encodePNG(512, 512, renderIcon(512)));
  console.log('wrote assets/icon.png');

  const icoSizes = [16, 24, 32, 48, 64, 128, 256];
  const icoBuffers = icoSizes.map((size) => ({ size, png: encodePNG(size, size, renderIcon(size)) }));
  fs.writeFileSync(path.join(assets, 'icon.ico'), makeIco(icoBuffers));
  console.log('wrote assets/icon.ico');

  for (const size of [16, 32, 48, 128]) {
    fs.writeFileSync(path.join(extIcons, `icon${size}.png`), encodePNG(size, size, renderIcon(size)));
  }
  console.log('wrote extension/icons/icon{16,32,48,128}.png');
}

if (require.main === module) main();

module.exports = { encodePNG, decodePNG, resizeRGBA, makeIco, renderIcon, loadMaster };
