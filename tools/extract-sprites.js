import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { readZipEntries } from './binary/zip.js';
import { decompressJS5, splitGroup, parseRefTable } from './binary/js5.js';
import { crc32 } from './binary/whirlpool.js';

const DEFAULT_JAR = 'C:\\Users\\duyle\\Downloads\\fo_armiesofgielinor\\plugins\\fo_armiesofgielinor.jar';
const PNG_SIG = Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]);

function makePngChunk(type, data) {
  const chunk = Buffer.allocUnsafe(12 + data.length);
  chunk.writeUInt32BE(data.length, 0);
  chunk.write(type, 4, 4, 'ascii');
  if (data.length > 0) data.copy(chunk, 8);
  const crc = crc32(chunk.subarray(4, 8 + data.length)) >>> 0;
  chunk.writeUInt32BE(crc, 8 + data.length);
  return chunk;
}

/**
 * Encodes an RGBA pixel buffer (width * height * 4 bytes) as a valid RGBA PNG.
 */
export function encodePngRgba(width, height, rgba) {
  const ihdr = Buffer.allocUnsafe(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.allocUnsafe((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowOff = y * (stride + 1);
    raw[rowOff] = 0; // filter None
    rgba.copy(raw, rowOff + 1, y * stride, (y + 1) * stride);
  }
  const compressed = zlib.deflateSync(raw);
  return Buffer.concat([
    PNG_SIG,
    makePngChunk('IHDR', ihdr),
    makePngChunk('IDAT', compressed),
    makePngChunk('IEND', Buffer.alloc(0)),
  ]);
}

/**
 * Decodes a Jagex RS2 indexed sprite buffer into RGBA frames sized maxW x maxH.
 * Returns null if the buffer does not match the sprite layout.
 */
export function decodeRS2Sprite(buf) {
  if (!Buffer.isBuffer(buf) || buf.length < 15) return null;
  const count = buf.readUInt16BE(buf.length - 2);
  if (count === 0 || count > 1024) return null;

  const footerOff = buf.length - 2 - 5 - count * 8;
  if (footerOff < 0) return null;

  const maxW = buf.readUInt16BE(footerOff);
  const maxH = buf.readUInt16BE(footerOff + 2);
  const palSize = buf[footerOff + 4];
  if (maxW === 0 || maxH === 0 || maxW > 4096 || maxH > 4096) return null;

  const palStart = footerOff - palSize * 3;
  if (palStart < 0) return null;

  let p = footerOff + 5;
  const xOffs = new Uint16Array(count);
  const yOffs = new Uint16Array(count);
  const subWs = new Uint16Array(count);
  const subHs = new Uint16Array(count);
  for (let i = 0; i < count; i++) { xOffs[i] = buf.readUInt16BE(p); p += 2; }
  for (let i = 0; i < count; i++) { yOffs[i] = buf.readUInt16BE(p); p += 2; }
  for (let i = 0; i < count; i++) { subWs[i] = buf.readUInt16BE(p); p += 2; }
  for (let i = 0; i < count; i++) { subHs[i] = buf.readUInt16BE(p); p += 2; }

  const frames = [];
  let off = 0;
  for (let i = 0; i < count; i++) {
    if (off >= palStart) return null;
    const flags = buf[off++];
    if ((flags & ~3) !== 0) return null;

    const subW = subWs[i];
    const subH = subHs[i];
    const xOff = xOffs[i];
    const yOff = yOffs[i];
    if (xOff + subW > maxW || yOff + subH > maxH) return null;

    const pixelCount = subW * subH;
    const hasAlpha = (flags & 2) !== 0;
    const vertical = (flags & 1) !== 0;
    const needed = pixelCount * (hasAlpha ? 2 : 1);
    if (off + needed > palStart) return null;

    const idxOff = off;
    const alphaOff = off + pixelCount;
    off += needed;

    const rgba = Buffer.alloc(maxW * maxH * 4);
    for (let k = 0; k < pixelCount; k++) {
      const idx = buf[idxOff + k];
      if (idx === 0 || idx > palSize) continue;
      const sx = vertical ? Math.floor(k / subH) : (k % subW);
      const sy = vertical ? (k % subH) : Math.floor(k / subW);
      const dst = ((yOff + sy) * maxW + (xOff + sx)) * 4;
      const palOff = palStart + (idx - 1) * 3;
      rgba[dst] = buf[palOff];
      rgba[dst + 1] = buf[palOff + 1];
      rgba[dst + 2] = buf[palOff + 2];
      rgba[dst + 3] = hasAlpha ? buf[alphaOff + k] : 255;
    }
    frames.push({ width: maxW, height: maxH, subW, subH, xOff, yOff, flags, rgba });
  }

  if (off !== palStart) return null;
  return { maxW, maxH, palSize, count, frames };
}

/**
 * Parses SOF0/SOF2 JPEG dimensions for bg_*.jpg files in assetsDir.
 */
export function inspectBackgroundJpegs(assetsDir) {
  if (!fs.existsSync(assetsDir)) return [];
  const files = fs.readdirSync(assetsDir)
    .filter((f) => /^bg_\d+\.jpg$/i.test(f))
    .sort((a, b) => parseInt(a.slice(3), 10) - parseInt(b.slice(3), 10));
  const results = [];
  for (const name of files) {
    const buf = fs.readFileSync(path.join(assetsDir, name));
    let i = 2;
    let width = 0;
    let height = 0;
    while (i + 3 < buf.length && buf[i] === 0xFF) {
      const marker = buf[i + 1];
      if (marker === 0xC0 || marker === 0xC2) {
        height = buf.readUInt16BE(i + 5);
        width = buf.readUInt16BE(i + 7);
        break;
      }
      if (marker === 0xD8 || marker === 0xD9) { i += 2; continue; }
      i += 2 + buf.readUInt16BE(i + 2);
    }
    results.push({ name, id: parseInt(name.slice(3), 10), width, height, bytes: buf.length });
  }
  return results;
}

/**
 * Extracts decoded RS2 sprites from Archives 0x05 and 0x01 into outSpritesDir.
 */
export function extractSprites(byName, outSpritesDir, { includeFonts = false } = {}) {
  fs.mkdirSync(outSpritesDir, { recursive: true });
  let spriteFiles = 0;
  let totalFrames = 0;
  let skipped = 0;
  let skippedFonts = 0;
  const catalog = [];

  for (const archiveId of [0x05, 0x01]) {
    const hex = archiveId.toString(16).toUpperCase().padStart(2, '0');
    const refRaw = byName.get(`res_FF_00${hex}.dat`);
    if (!refRaw) continue;
    const ref = parseRefTable(decompressJS5(refRaw));
    const prefix = archiveId === 0x05 ? '' : `a${hex.toLowerCase()}_`;

    for (let gi = 0; gi < ref.groupCount; gi++) {
      const gid = ref.groupIds[gi];
      const ghex = gid.toString(16).toUpperCase().padStart(4, '0');
      const raw = byName.get(`res_${hex}_${ghex}.dat`);
      if (!raw) continue;

      let files;
      try {
        files = splitGroup(decompressJS5(raw), ref.fileCounts[gi]);
      } catch {
        skipped++;
        continue;
      }

      for (let fi = 0; fi < files.length; fi++) {
        const fid = ref.fileIds[gi][fi];
        const decoded = decodeRS2Sprite(files[fi]);
        if (!decoded) {
          skipped++;
          continue;
        }
        if (!includeFonts && decoded.count === 256) {
          skippedFonts++;
          continue;
        }
        spriteFiles++;
        for (let frameIdx = 0; frameIdx < decoded.frames.length; frameIdx++) {
          const frame = decoded.frames[frameIdx];
          const outName = `${prefix}g${gid}_f${fid}_${frameIdx}.png`;
          const png = encodePngRgba(frame.width, frame.height, frame.rgba);
          fs.writeFileSync(path.join(outSpritesDir, outName), png);
          totalFrames++;
        }
        catalog.push({
          archive: `0x${hex}`,
          gid,
          fid,
          frames: decoded.count,
          width: decoded.maxW,
          height: decoded.maxH,
          firstFile: `${prefix}g${gid}_f${fid}_0.png`,
        });
      }
    }
  }

  return { spriteFiles, totalFrames, skipped, skippedFonts, catalog };
}

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}`) {
  const jarPath = process.argv[2] || process.env.AOG_JAR || DEFAULT_JAR;
  const outSpritesDir = path.resolve('public/assets/sprites');
  const entries = readZipEntries(fs.readFileSync(jarPath));
  const byName = new Map(entries.map((e) => [e.name.split('/').pop(), e.data]));
  const res = extractSprites(byName, outSpritesDir);
  console.log(`Extracted ${res.totalFrames} sprite PNGs (${res.spriteFiles} sprite sets, skipped ${res.skipped} non-sprites, ${res.skippedFonts} 256-glyph fonts) into ${outSpritesDir}`);
}
