#!/usr/bin/env node
/**
 * Deterministic PNG icon generator for KUMITE Scoreboard.
 * Rasterizes the exact KUMITE angular-K polygon geometry using 4x4 MSAA
 * supersampling and writes standard RGBA PNG files to public/.
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const PUBLIC_DIR = path.resolve(process.cwd(), 'public');

const COLORS = {
  bg: [0x10, 0x12, 0x16, 255],
  border: [0x26, 0x2b, 0x35, 255],
  stem: [0xf4, 0xf6, 0xf9, 255],
  aka: [0xe6, 0x39, 0x2e, 255],
  ao: [0x1d, 0x6f, 0xe8, 255],
  transparent: [0, 0, 0, 0],
};

// Polygons in 512x512 coordinate space matching public/favicon.svg
const STEM_POLY = [
  [104, 96],
  [184, 96],
  [184, 416],
  [104, 416],
];
const AKA_POLY = [
  [204, 244],
  [334, 96],
  [420, 96],
  [278, 244],
];
const AO_POLY = [
  [204, 268],
  [278, 268],
  [420, 416],
  [334, 416],
];

function pointInPoly(x, y, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0];
    const yi = poly[i][1];
    const xj = poly[j][0];
    const yj = poly[j][1];
    const intersect =
      yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

function sdRoundedRect(x, y, cx, cy, hw, hh, r) {
  const qx = Math.abs(x - cx) - hw + r;
  const qy = Math.abs(y - cy) - hh + r;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
}

function sampleIcon(u, v, { maskable = false, square = false }) {
  // u, v in [0, 512]
  if (maskable) {
    // Full-bleed dark background; transform artwork into central 65.625% safe zone
    const gx = (u - 88) / 0.65625;
    const gy = (v - 88) / 0.65625;
    if (pointInPoly(gx, gy, STEM_POLY)) return COLORS.stem;
    if (pointInPoly(gx, gy, AKA_POLY)) return COLORS.aka;
    if (pointInPoly(gx, gy, AO_POLY)) return COLORS.ao;
    return COLORS.bg;
  }

  if (!square) {
    const outerDist = sdRoundedRect(u, v, 256, 256, 256, 256, 88);
    if (outerDist > 0) return COLORS.transparent;
    const borderOuter = sdRoundedRect(u, v, 256, 256, 247, 247, 81);
    const borderInner = sdRoundedRect(u, v, 256, 256, 237, 237, 71);
    if (borderOuter <= 0 && borderInner > 0) return COLORS.border;
  } else {
    // Apple Touch Icon: full-bleed square canvas (iOS applies its own squircle mask)
    const gx = (u - 44) / 0.828125;
    const gy = (v - 44) / 0.828125;
    if (pointInPoly(gx, gy, STEM_POLY)) return COLORS.stem;
    if (pointInPoly(gx, gy, AKA_POLY)) return COLORS.aka;
    if (pointInPoly(gx, gy, AO_POLY)) return COLORS.ao;
    return COLORS.bg;
  }

  if (pointInPoly(u, v, STEM_POLY)) return COLORS.stem;
  if (pointInPoly(u, v, AKA_POLY)) return COLORS.aka;
  if (pointInPoly(u, v, AO_POLY)) return COLORS.ao;
  return COLORS.bg;
}

// CRC32 table for PNG chunks
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  const combined = Buffer.concat([typeBuf, data]);
  crcBuf.writeUInt32BE(crc32(combined), 0);
  return Buffer.concat([lenBuf, combined, crcBuf]);
}

function encodePng(width, height, rgba) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // color type RGBA
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // interlace

  const stride = width * 4 + 1;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    raw[y * stride] = 0; // filter type None
    rgba.copy(raw, y * stride + 1, y * width * 4, (y + 1) * width * 4);
  }
  const compressed = zlib.deflateSync(raw, { level: 9 });

  return Buffer.concat([
    sig,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

function renderIcon(size, opts) {
  const rgba = Buffer.alloc(size * size * 4);
  const samples = 4;
  const invSamples2 = 1 / (samples * samples);
  const scale = 512 / size;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let r = 0;
      let g = 0;
      let b = 0;
      let a = 0;
      for (let sy = 0; sy < samples; sy++) {
        for (let sx = 0; sx < samples; sx++) {
          const u = (x + (sx + 0.5) / samples) * scale;
          const v = (y + (sy + 0.5) / samples) * scale;
          const c = sampleIcon(u, v, opts);
          const alpha = c[3] / 255;
          r += c[0] * alpha;
          g += c[1] * alpha;
          b += c[2] * alpha;
          a += c[3];
        }
      }
      const outA = a * invSamples2;
      const idx = (y * size + x) * 4;
      if (outA > 0) {
        const norm = 255 / a;
        rgba[idx] = Math.round(r * norm);
        rgba[idx + 1] = Math.round(g * norm);
        rgba[idx + 2] = Math.round(b * norm);
        rgba[idx + 3] = Math.round(outA);
      } else {
        rgba[idx] = 0;
        rgba[idx + 1] = 0;
        rgba[idx + 2] = 0;
        rgba[idx + 3] = 0;
      }
    }
  }
  return encodePng(size, size, rgba);
}

const TARGETS = [
  { file: 'favicon-32x32.png', size: 32, opts: {} },
  { file: 'apple-touch-icon.png', size: 180, opts: { square: true } },
  { file: 'pwa-192x192.png', size: 192, opts: {} },
  { file: 'pwa-512x512.png', size: 512, opts: {} },
  { file: 'pwa-maskable-512x512.png', size: 512, opts: { maskable: true } },
];

fs.mkdirSync(PUBLIC_DIR, { recursive: true });
for (const target of TARGETS) {
  const png = renderIcon(target.size, target.opts);
  fs.writeFileSync(path.join(PUBLIC_DIR, target.file), png);
  console.log(`Generated public/${target.file} (${target.size}x${target.size}, ${png.length} bytes)`);
}
