'use strict';

/* Converts the original MyIDM artwork (docs/brand/logo-source.jpg) into the
 * icon master docs/brand/logo-512.png:
 *   - trims the empty margin so the folder fills the icon,
 *   - centers the artwork on a square canvas,
 *   - rounds the corners with a transparent edge (Windows/macOS app-icon look).
 *
 * Needs Electron only to decode the JPEG (no extra npm packages):
 *   node_modules\electron\dist\electron.exe scripts/prepare-logo.js
 *
 * After changing the master, regenerate the icons with: node scripts/make-icon.js
 */

const fs = require('fs');
const path = require('path');
const { app, nativeImage } = require('electron');
const { encodePNG, resizeRGBA } = require('./make-icon');

const ROOT = path.join(__dirname, '..');
const INPUT = process.argv[2] || path.join(ROOT, 'docs', 'brand', 'logo-source.jpg');
const OUTPUT = process.argv[3] || path.join(ROOT, 'docs', 'brand', 'logo-512.png');
const SIZE = 512;
const FILL = 0.86; // artwork occupies 86% of the icon; the rest is breathing room
const RADIUS = 112; // corner radius in 512-px design space (same as the old icon)
const MARGIN = 8; // transparent margin around the rounded tile

function loadRGBA(file) {
  const img = nativeImage.createFromPath(file);
  if (img.isEmpty()) throw new Error('Could not decode ' + file);
  const { width, height } = img.getSize();
  const bmp = img.toBitmap(); // BGRA on Windows/Linux, RGBA on macOS
  const bgra = process.platform === 'win32' || process.platform === 'linux';
  const rgba = Buffer.alloc(width * height * 4);
  for (let i = 0; i < rgba.length; i += 4) {
    rgba[i] = bmp[i + (bgra ? 2 : 0)];
    rgba[i + 1] = bmp[i + 1];
    rgba[i + 2] = bmp[i + (bgra ? 0 : 2)];
    rgba[i + 3] = 255;
  }
  return { width, height, data: rgba };
}

function main() {
  const src = loadRGBA(INPUT);
  const { width, height, data } = src;

  // Background colour = average of the four corners.
  const samples = [
    [0, 0],
    [width - 1, 0],
    [0, height - 1],
    [width - 1, height - 1],
  ];
  let bgR = 0;
  let bgG = 0;
  let bgB = 0;
  for (const [sx, sy] of samples) {
    const i = (sy * width + sx) * 4;
    bgR += data[i] / 4;
    bgG += data[i + 1] / 4;
    bgB += data[i + 2] / 4;
  }

  // Bounding box of everything that is clearly not background.
  const diff = (i) => Math.max(Math.abs(data[i] - bgR), Math.abs(data[i + 1] - bgG), Math.abs(data[i + 2] - bgB));
  const colCount = new Uint32Array(width);
  const rowCount = new Uint32Array(height);
  const THRESH = 40;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (diff((y * width + x) * 4) > THRESH) {
        colCount[x]++;
        rowCount[y]++;
      }
    }
  }
  const MIN_RUN = Math.max(3, Math.round(Math.min(width, height) * 0.01));
  const bounds = (counts) => {
    let first = 0;
    let last = counts.length - 1;
    while (first < last && counts[first] < MIN_RUN) first++;
    while (last > first && counts[last] < MIN_RUN) last--;
    return [first, last];
  };
  const [minX, maxX] = bounds(colCount);
  const [minY, maxY] = bounds(rowCount);
  const bw = maxX - minX + 1;
  const bh = maxY - minY + 1;
  console.log(`source ${width}x${height}, background rgb(${bgR.toFixed(0)},${bgG.toFixed(0)},${bgB.toFixed(0)})`);
  console.log(`artwork bounds x=${minX}..${maxX} y=${minY}..${maxY} (${bw}x${bh})`);

  // Square crop around the artwork with breathing room, clamped to the image.
  let side = Math.ceil(Math.max(bw, bh) / FILL);
  side = Math.min(side, width, height);
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;
  const x0 = Math.max(0, Math.min(width - side, Math.round(cx - side / 2)));
  const y0 = Math.max(0, Math.min(height - side, Math.round(cy - side / 2)));

  // Fill anything outside the source with the background colour (defensive).
  const crop = Buffer.alloc(side * side * 4);
  for (let i = 0; i < crop.length; i += 4) {
    crop[i] = Math.round(bgR);
    crop[i + 1] = Math.round(bgG);
    crop[i + 2] = Math.round(bgB);
    crop[i + 3] = 255;
  }
  for (let y = 0; y < side; y++) {
    const sy = y0 + y;
    if (sy < 0 || sy >= height) continue;
    for (let x = 0; x < side; x++) {
      const sx = x0 + x;
      if (sx < 0 || sx >= width) continue;
      data.copy(crop, (y * side + x) * 4, (sy * width + sx) * 4, (sy * width + sx) * 4 + 4);
    }
  }

  // Resample to 512 and apply the rounded-corner alpha mask.
  const out = resizeRGBA(crop, side, side, SIZE, SIZE);
  const half = SIZE / 2 - MARGIN;
  const r = RADIUS - MARGIN;
  for (let y = 0; y < SIZE; y++) {
    for (let x = 0; x < SIZE; x++) {
      const px = x + 0.5 - SIZE / 2;
      const py = y + 0.5 - SIZE / 2;
      const qx = Math.abs(px) - (half - r);
      const qy = Math.abs(py) - (half - r);
      const d = Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
      const cover = Math.max(0, Math.min(1, 0.5 - d));
      const i = (y * SIZE + x) * 4;
      out[i + 3] = Math.round(out[i + 3] * cover);
    }
  }

  fs.mkdirSync(path.dirname(OUTPUT), { recursive: true });
  fs.writeFileSync(OUTPUT, encodePNG(SIZE, SIZE, out));
  console.log('wrote', OUTPUT);
}

app.whenReady().then(() => {
  try {
    main();
    app.exit(0);
  } catch (err) {
    console.error(err && err.stack ? err.stack : err);
    app.exit(1);
  }
});
