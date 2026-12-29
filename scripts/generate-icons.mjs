import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function clamp(v, min = 0, max = 1) {
  return Math.max(min, Math.min(max, v));
}

function mix(a, b, t) {
  return a + (b - a) * t;
}

function sdRoundBox(px, py, cx, cy, bx, by, r) {
  const dx = Math.abs(px - cx) - bx + r;
  const dy = Math.abs(py - cy) - by + r;
  return Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - r;
}

function generateIcon(size, outPath) {
  const rows = [];
  const aa = 1.5 / size;

  for (let y = 0; y < size; y++) {
    const row = Buffer.alloc(1 + size * 4);
    row[0] = 0;
    const ny = (y + 0.5) / size;

    for (let x = 0; x < size; x++) {
      const nx = (x + 0.5) / size;
      const t = clamp(nx * 0.4 + ny * 0.8);
      let br = mix(37, 29, t);
      let bg = mix(115, 78, t);
      let bb = mix(246, 216, t);

      const glow = Math.max(0, 1 - Math.hypot(nx - 0.3, ny - 0.15) * 1.4);
      br = clamp(br + glow * 28, 0, 255);
      bg = clamp(bg + glow * 45, 0, 255);
      bb = clamp(bb + glow * 20, 0, 255);

      const cabin = sdRoundBox(nx, ny, 0.5, 0.41, 0.21, 0.11, 0.055);
      const body = sdRoundBox(nx, ny, 0.5, 0.57, 0.33, 0.105, 0.055);
      const wl = sdRoundBox(nx, ny, 0.28, 0.7, 0.06, 0.06, 0.03);
      const wr = sdRoundBox(nx, ny, 0.72, 0.7, 0.06, 0.06, 0.03);
      const carAlpha = clamp(0.5 - Math.min(cabin, body, wl, wr) / aa);

      const winAlpha = clamp(0.5 - sdRoundBox(nx, ny, 0.5, 0.415, 0.155, 0.062, 0.03) / aa);
      const hl = Math.hypot(nx - 0.27, ny - 0.57) - 0.042;
      const hr = Math.hypot(nx - 0.73, ny - 0.57) - 0.042;
      const lightAlpha = clamp(0.5 - Math.min(hl, hr) / aa);
      const grAlpha = clamp(0.5 - sdRoundBox(nx, ny, 0.5, 0.57, 0.1, 0.022, 0.015) / aa);

      let r = mix(br, 255, carAlpha);
      let g = mix(bg, 255, carAlpha);
      let b = mix(bb, 255, carAlpha);

      r = mix(r, 30, winAlpha);
      g = mix(g, 82, winAlpha);
      b = mix(b, 215, winAlpha);

      r = mix(r, 37, lightAlpha);
      g = mix(g, 99, lightAlpha);
      b = mix(b, 235, lightAlpha);

      r = mix(r, 147, grAlpha);
      g = mix(g, 197, grAlpha);
      b = mix(b, 253, grAlpha);

      const off = 1 + x * 4;
      row[off] = Math.round(r);
      row[off + 1] = Math.round(g);
      row[off + 2] = Math.round(b);
      row[off + 3] = 255;
    }
    rows.push(row);
  }

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;

  const png = Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', zlib.deflateSync(Buffer.concat(rows), { level: 9 })),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, png);
}

generateIcon(180, 'public/apple-touch-icon.png');
generateIcon(192, 'public/icon-192.png');
generateIcon(512, 'public/icon-512.png');
console.log('Icons generated in public/.');
