#!/usr/bin/env node
// Compares Cavalry renders (from make-cavalry-script.mjs) with the Figma
// thumbnails in the cache, pixel by pixel. No dependencies: PNGs are read and
// written with node:zlib.
//
//   node scripts/fidelity/compare.mjs <cache> <out folder>
//
// Writes <out folder>/results.json and, for every component that differs,
// <out folder>/diff/<n>.png: Figma on top, Cavalry in the middle, the
// differing pixels in red at the bottom.
//
// How "no visible difference" is judged (ROADMAP v1.0: >= 90% must pass,
// "at 100% zoom"): both pictures are shrunk to twice the component's own
// size, which is what 100% zoom shows on a Retina screen (thumbnails are 128
// px high, so a 28 px component would otherwise be judged at 4.5x). The
// Figma PNG is laid over white, as Cavalry renders on a white comp. Both
// are softened by a 3x3 blur, so the two apps' different text anti-aliasing
// doesn't count but a thicker line or a heavier font does. A pixel matches when some pixel within 1 px in the other picture is within
// TOLERANCE on every channel, which forgives anti-aliasing and half-pixel
// rounding. That forgives sub-pixel text differences, but also a light
// border drawn 1 px too thick, so a second test compares how much "ink"
// each picture has (its mean distance from white per channel): a heavier
// font or a doubled border adds ink, a half-pixel shift doesn't.
// A component passes when under FAIL_SHARE of its pixels differ, its ink is
// within MAX_INK, and it placed as a single group.

import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync } from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import { fileURLToPath } from "node:url";

export const TOLERANCE = 40;      // of 255, per channel
export const FAIL_SHARE = 0.01;   // 1% of pixels
export const ZOOM = 2;            // pixels per component pixel when judging
export const MAX_INK = 0.75;      // mean level difference (of 255) per channel

// ---- PNG reading and writing (8-bit RGB/RGBA/grey, non-interlaced) ----
export function readPng(buf) {
  if (buf.readUInt32BE(0) !== 0x89504e47) throw new Error("not a PNG");
  let pos = 8, width = 0, height = 0, depth = 0, type = 0, interlace = 0;
  const idat = [];
  let palette = null, trns = null;
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const kind = buf.toString("ascii", pos + 4, pos + 8);
    const data = buf.subarray(pos + 8, pos + 8 + len);
    if (kind === "IHDR") {
      width = data.readUInt32BE(0); height = data.readUInt32BE(4);
      depth = data[8]; type = data[9]; interlace = data[12];
    } else if (kind === "PLTE") palette = data;
    else if (kind === "tRNS") trns = data;
    else if (kind === "IDAT") idat.push(data);
    else if (kind === "IEND") break;
    pos += 12 + len;
  }
  if (depth !== 8 || interlace) throw new Error(`unsupported PNG (depth ${depth}, interlace ${interlace})`);
  const channels = { 0: 1, 2: 3, 3: 1, 4: 2, 6: 4 }[type];
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const stride = width * channels;
  const out = Buffer.alloc(width * height * 4);
  let prev = Buffer.alloc(stride);
  for (let y = 0; y < height; y++) {
    const f = raw[y * (stride + 1)];
    const line = Buffer.from(raw.subarray(y * (stride + 1) + 1, (y + 1) * (stride + 1)));
    for (let i = 0; i < stride; i++) {
      const a = i >= channels ? line[i - channels] : 0;
      const b = prev[i];
      const c = i >= channels ? prev[i - channels] : 0;
      let p;
      if (f === 0) p = 0;
      else if (f === 1) p = a;
      else if (f === 2) p = b;
      else if (f === 3) p = (a + b) >> 1;
      else { const q = a + b - c, pa = Math.abs(q - a), pb = Math.abs(q - b), pc = Math.abs(q - c); p = pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      line[i] = (line[i] + p) & 255;
    }
    for (let x = 0; x < width; x++) {
      const o = (y * width + x) * 4, s = x * channels;
      if (type === 6) { out[o] = line[s]; out[o + 1] = line[s + 1]; out[o + 2] = line[s + 2]; out[o + 3] = line[s + 3]; }
      else if (type === 2) { out[o] = line[s]; out[o + 1] = line[s + 1]; out[o + 2] = line[s + 2]; out[o + 3] = 255; }
      else if (type === 0) { out[o] = out[o + 1] = out[o + 2] = line[s]; out[o + 3] = 255; }
      else if (type === 4) { out[o] = out[o + 1] = out[o + 2] = line[s]; out[o + 3] = line[s + 1]; }
      else { const k = line[s]; out[o] = palette[k * 3]; out[o + 1] = palette[k * 3 + 1]; out[o + 2] = palette[k * 3 + 2]; out[o + 3] = trns && k < trns.length ? trns[k] : 255; }
    }
    prev = line;
  }
  return { width, height, data: out };
}

const CRC = new Int32Array(256).map((_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c; });
function crc32(buf) { let c = -1; for (const b of buf) c = CRC[(c ^ b) & 255] ^ (c >>> 8); return (c ^ -1) >>> 0; }
function chunk(kind, data) {
  const head = Buffer.alloc(8); head.writeUInt32BE(data.length, 0); head.write(kind, 4, "ascii");
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])), 0);
  return Buffer.concat([head, data, crc]);
}
export function writePng({ width, height, data }) {
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(width, 0); ihdr.writeUInt32BE(height, 4); ihdr[8] = 8; ihdr[9] = 6;
  const raw = Buffer.alloc(height * (width * 4 + 1));
  for (let y = 0; y < height; y++) data.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", ihdr), chunk("IDAT", zlib.deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}

// ---- Comparing ----------------------------------------------------------
// Pure: an image laid over white (Cavalry renders on a white comp here).
export function overWhite(img) {
  const d = Buffer.from(img.data);
  for (let i = 0; i < d.length; i += 4) {
    const a = d[i + 3] / 255;
    for (let k = 0; k < 3; k++) d[i + k] = Math.round(d[i + k] * a + 255 * (1 - a));
    d[i + 3] = 255;
  }
  return { width: img.width, height: img.height, data: d };
}

function near(a, ax, ay, b, bx, by) {
  const i = (ay * a.width + ax) * 4, j = (by * b.width + bx) * 4;
  return Math.abs(a.data[i] - b.data[j]) <= TOLERANCE && Math.abs(a.data[i + 1] - b.data[j + 1]) <= TOLERANCE && Math.abs(a.data[i + 2] - b.data[j + 2]) <= TOLERANCE;
}

function matchesAround(a, x, y, b) {
  for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
    const bx = x + dx, by = y + dy;
    if (bx >= 0 && by >= 0 && bx < b.width && by < b.height && near(a, x, y, b, bx, by)) return true;
  }
  return false;
}

// Pure: an image shrunk to w x h by averaging (box filter). Returns it
// unchanged when it is already that size or smaller.
export function shrink(img, w, h) {
  w = Math.max(1, Math.round(w)); h = Math.max(1, Math.round(h));
  if (w >= img.width || h >= img.height) return img;
  const data = Buffer.alloc(w * h * 4);
  const sx = img.width / w, sy = img.height / h;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const x0 = Math.floor(x * sx), x1 = Math.max(x0 + 1, Math.floor((x + 1) * sx));
    const y0 = Math.floor(y * sy), y1 = Math.max(y0 + 1, Math.floor((y + 1) * sy));
    const sum = [0, 0, 0, 0];
    for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) {
      const i = (yy * img.width + xx) * 4;
      for (let k = 0; k < 4; k++) sum[k] += img.data[i + k];
    }
    const n = (x1 - x0) * (y1 - y0), o = (y * w + x) * 4;
    for (let k = 0; k < 4; k++) data[o + k] = Math.round(sum[k] / n);
  }
  return { width: w, height: h, data };
}

// Pure: a light 3x3 blur (weights 1-2-1), alpha left alone.
export function soften(img) {
  const { width: w, height: h, data } = img;
  const out = Buffer.from(data);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) for (let k = 0; k < 3; k++) {
    let sum = 0, n = 0;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const xx = x + dx, yy = y + dy;
      if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
      const wt = (dx ? 1 : 2) * (dy ? 1 : 2);
      sum += data[(yy * w + xx) * 4 + k] * wt; n += wt;
    }
    out[(y * w + x) * 4 + k] = Math.round(sum / n);
  }
  return { width: w, height: h, data: out };
}

// Pure: how different the two pictures' overall ink is: the largest, over
// R, G and B, of the difference in mean distance from white (0-255).
export function inkDifference(a, b) {
  const mean = (img, k) => { let s = 0; for (let i = k; i < img.data.length; i += 4) s += 255 - img.data[i]; return s / (img.width * img.height); };
  let worst = 0;
  for (let k = 0; k < 3; k++) worst = Math.max(worst, Math.abs(mean(a, k) - mean(b, k)));
  return worst;
}

// Pure: compares two same-size-ish pictures (both over white). Returns the
// share of differing pixels and a mask of them. A pixel differs when it has
// no near match within 1 px in the other picture, either way round.
export function compareImages(figma, cavalry) {
  const width = Math.min(figma.width, cavalry.width), height = Math.min(figma.height, cavalry.height);
  const mask = new Uint8Array(width * height);
  let bad = 0;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    if (!matchesAround(figma, x, y, cavalry) || !matchesAround(cavalry, x, y, figma)) { mask[y * width + x] = 1; bad++; }
  }
  const sizeOff = Math.abs(figma.width - cavalry.width) + Math.abs(figma.height - cavalry.height);
  return { width, height, mask, share: bad / (width * height), sizeOff };
}

function stack(figma, cavalry, cmp) {
  const w = Math.max(figma.width, cavalry.width), h = figma.height + cavalry.height + cmp.height;
  const data = Buffer.alloc(w * h * 4, 255);
  const put = (img, top) => { for (let y = 0; y < img.height; y++) img.data.copy(data, ((top + y) * w) * 4, y * img.width * 4, (y + 1) * img.width * 4); };
  put(figma, 0); put(cavalry, figma.height);
  const top = figma.height + cavalry.height;
  for (let y = 0; y < cmp.height; y++) for (let x = 0; x < cmp.width; x++) {
    const o = ((top + y) * w + x) * 4;
    if (cmp.mask[y * cmp.width + x]) { data[o] = 230; data[o + 1] = 40; data[o + 2] = 40; }
    else { const i = (y * cavalry.width + x) * 4; data[o] = data[o + 1] = data[o + 2] = 200 + (cavalry.data[i] >> 5); }
  }
  return { width: w, height: h, data };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [cache, out] = process.argv.slice(2);
  if (!cache || !out) { console.error("usage: node scripts/fidelity/compare.mjs <cache> <out folder>"); process.exit(2); }
  const manifest = JSON.parse(readFileSync(path.join(cache, "manifest.json"), "utf8"));
  const placed = {};
  for (const f of readdirSync(path.join(out, "cavalry")).filter((f) => /^results-\d+\.json$/.test(f))) {
    for (const r of JSON.parse(readFileSync(path.join(out, "cavalry", f), "utf8"))) placed[r.n] = r;
  }
  mkdirSync(path.join(out, "diff"), { recursive: true });
  const results = [];
  manifest.components.forEach((c, n) => {
    const r = { n, id: c.id, label: c.variant ? c.name + " / " + Object.values(c.variant).join(", ") : c.name, page: c.page, ...(placed[n] || {}) };
    const render = path.join(out, "cavalry", n + ".png");
    if (!existsSync(render) || r.error) { r.pass = false; r.problem = r.error || "not rendered"; results.push(r); return; }
    // Judge at ZOOM x the component's size (its SVG size, recorded by the render script).
    const scale = r.h ? Math.min(1, (ZOOM * r.h) / 128) : 1;
    const big = readPng(readFileSync(path.join(cache, c.thumb)));
    const ren = readPng(readFileSync(render));
    r.ink = Math.round(inkDifference(overWhite(big), overWhite(ren)) * 100) / 100;
    const figma = overWhite(shrink(big, big.width * scale, big.height * scale));
    const cavalry = overWhite(shrink(ren, ren.width * scale, ren.height * scale));
    const cmp = compareImages(soften(figma), soften(cavalry));
    r.share = Math.round(cmp.share * 10000) / 100; // percent
    r.sizeOff = cmp.sizeOff;
    r.extraRoots = (r.roots || []).length - 1;
    r.pass = cmp.share < FAIL_SHARE && r.ink < MAX_INK && r.extraRoots === 0;
    if (!r.pass) writeFileSync(path.join(out, "diff", n + ".png"), writePng(stack(figma, cavalry, cmp)));
    results.push(r);
  });
  writeFileSync(path.join(out, "results.json"), JSON.stringify(results, null, 1));
  const passed = results.filter((r) => r.pass).length;
  console.log(`${passed} of ${results.length} pass (${Math.round((passed / results.length) * 100)}%)`);
  for (const r of results.filter((x) => !x.pass).sort((a, b) => (b.share || 0) - (a.share || 0))) {
    console.log(`  #${r.n} ${r.label}: ${r.problem || r.share + "% differ, ink " + r.ink}${r.extraRoots ? `, ${r.extraRoots} extra layer(s) at comp root: ${r.roots.join(", ")}` : ""}`);
  }
}
