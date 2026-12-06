import fs from 'node:fs';
import path from 'node:path';
import { readZipEntries } from './binary/zip.js';
import { decompressJS5, splitGroup, parseRefTable } from './binary/js5.js';
import { encodePngRgba } from './extract-sprites.js';

const DEFAULT_JAR = 'C:\\Users\\duyle\\Downloads\\fo_armiesofgielinor\\plugins\\fo_armiesofgielinor.jar';

function readMUtf8(buf, start, len) {
  let out = '';
  let i = start;
  const end = start + len;
  while (i < end) {
    const c = buf[i++];
    if (c < 0x80) out += String.fromCharCode(c);
    else if ((c & 0xe0) === 0xc0) {
      const c2 = buf[i++];
      out += String.fromCharCode(((c & 0x1f) << 6) | (c2 & 0x3f));
    } else {
      const c2 = buf[i++];
      const c3 = buf[i++];
      out += String.fromCharCode(((c & 0x0f) << 12) | ((c2 & 0x3f) << 6) | (c3 & 0x3f));
    }
  }
  return out;
}

function djb2(str) {
  let h = 0;
  for (let i = 0; i < str.length; i++) h = (((h << 5) - h) + str.charCodeAt(i)) | 0;
  return h;
}

function parseRefWithNames(buf) {
  let p = 0;
  const fmt = buf[p++];
  if (fmt >= 6) p += 4;
  const hasNames = (buf[p++] & 1) !== 0;
  const gCount = buf.readUInt16BE(p);
  p += 2;
  const gids = [];
  let acc = 0;
  for (let i = 0; i < gCount; i++) {
    acc += buf.readUInt16BE(p);
    p += 2;
    gids.push(acc);
  }
  const hashToGid = new Map();
  if (hasNames) {
    for (let i = 0; i < gCount; i++) {
      hashToGid.set(buf.readInt32BE(p), gids[i]);
      p += 4;
    }
  }
  return { gCount, gids, hashToGid };
}

/** Extracts mn.m (String[90][] model names per unit ID) from client.jar */
export function extractUnitModelTable(clientJarBuf) {
  const inner = readZipEntries(clientJarBuf);
  const buf = inner.find((e) => e.name === 'mn.class').data;
  let p = 8;
  const cpCount = buf.readUInt16BE(p);
  p += 2;
  const cp = [null];
  for (let i = 1; i < cpCount; i++) {
    const tag = buf[p++];
    if (tag === 1) {
      const len = buf.readUInt16BE(p);
      p += 2;
      cp.push({ tag, v: readMUtf8(buf, p, len) });
      p += len;
    } else if (tag === 3 || tag === 4) {
      cp.push({ tag, v: buf.readInt32BE(p) });
      p += 4;
    } else if (tag === 5 || tag === 6) {
      cp.push({ tag, v: buf.readBigInt64BE(p) });
      p += 8;
      cp.push(null);
      i++;
    } else if (tag === 7 || tag === 8 || tag === 16) {
      cp.push({ tag, idx: buf.readUInt16BE(p) });
      p += 2;
    } else if (tag === 9 || tag === 10 || tag === 11 || tag === 12 || tag === 18) {
      cp.push({ tag, a: buf.readUInt16BE(p), b: buf.readUInt16BE(p + 2) });
      p += 4;
    } else if (tag === 15) {
      cp.push({ tag });
      p += 3;
    }
  }
  const str = (i) => cp[i]?.v ?? '';
  p += 6;
  p += 2 + buf.readUInt16BE(p) * 2;
  const fc = buf.readUInt16BE(p);
  p += 2;
  for (let i = 0; i < fc; i++) {
    p += 6;
    const ac = buf.readUInt16BE(p);
    p += 2;
    for (let j = 0; j < ac; j++) p += 6 + buf.readUInt32BE(p + 2);
  }
  const mc = buf.readUInt16BE(p);
  p += 2;
  let clinit = null;
  for (let i = 0; i < mc; i++) {
    const nm = str(buf.readUInt16BE(p + 2));
    p += 6;
    const ac = buf.readUInt16BE(p);
    p += 2;
    for (let j = 0; j < ac; j++) {
      const an = str(buf.readUInt16BE(p));
      const al = buf.readUInt32BE(p + 2);
      if (nm === '<clinit>' && an === 'Code') clinit = buf.subarray(p + 14, p + 14 + buf.readUInt32BE(p + 10));
      p += 6 + al;
    }
  }
  const keys = [69, 81, 116, 38, 73];
  const dec = (s) => {
    let o = '';
    for (let i = 0; i < s.length; i++) o += String.fromCharCode(s.charCodeAt(i) ^ keys[i % 5]);
    return o;
  };
  const st = [];
  let ip = 0;
  let unitModels = null;
  const zArr = [];
  while (ip < clinit.length) {
    const op = clinit[ip++];
    if (op >= 2 && op <= 8) st.push(op - 3);
    else if (op === 1) st.push(null);
    else if (op === 16) st.push(clinit.readInt8(ip++));
    else if (op === 17) { st.push(clinit.readInt16BE(ip)); ip += 2; }
    else if (op === 18) { const idx = clinit[ip++]; st.push(cp[idx]?.tag === 8 ? dec(str(cp[idx].idx)) : cp[idx]?.v ?? 0); }
    else if (op === 19) { const idx = clinit.readUInt16BE(ip); ip += 2; st.push(cp[idx]?.tag === 8 ? dec(str(cp[idx].idx)) : cp[idx]?.v ?? 0); }
    else if (op === 188) { clinit[ip++]; st.push(new Array(st.pop()).fill(0)); }
    else if (op === 189) { ip += 2; const len = st.pop(); const arr = new Array(len); if (len === 90) unitModels = arr; st.push(arr); }
    else if (op === 89) st.push(st[st.length - 1]);
    else if (op === 83 || op === 79) { const val = st.pop(), idx = st.pop(), arr = st.pop(); if (Array.isArray(arr)) arr[idx] = val; }
    else if (op === 50) { const idx = st.pop(), arr = st.pop(); st.push(Array.isArray(arr) ? arr[idx] : null); }
    else if (op === 178) { ip += 2; st.push(zArr); }
    else if (op === 179) {
      const idx = clinit.readUInt16BE(ip);
      ip += 2;
      const val = st.pop();
      const fname = str(cp[cp[idx].b].a);
      if (fname === 'z' && Array.isArray(val)) { zArr.length = 0; zArr.push(...val); }
      if (fname === 'm' && Array.isArray(val)) unitModels = val;
    } else if (op === 184 || op === 182 || op === 183 || op === 187 || op === 192) ip += 2;
    else if (op === 153 || op === 154 || (op >= 159 && op <= 164) || op === 167) ip += 2;
    else if (op === 177) break;
    else if ((op >= 21 && op <= 25) || (op >= 54 && op <= 58)) ip += 1;
    else if (op === 132) ip += 2;
  }
  return unitModels;
}

/** Extracts sf.P (int[90] skeleton/sequence-group ID per unit) from client.jar */
function extractUnitSeqGroups(clientJarBuf) {
  const inner = readZipEntries(clientJarBuf);
  const buf = inner.find((e) => e.name === 'sf.class').data;
  let p = 8;
  const cpCount = buf.readUInt16BE(p); p += 2;
  const cp = [null];
  for (let i = 1; i < cpCount; i++) {
    const tag = buf[p++];
    if (tag === 1) { const len = buf.readUInt16BE(p); p += 2; cp.push({ tag, v: readMUtf8(buf, p, len) }); p += len; }
    else if (tag === 3 || tag === 4) { cp.push({ tag, v: buf.readInt32BE(p) }); p += 4; }
    else if (tag === 5 || tag === 6) { cp.push({ tag }); p += 8; cp.push(null); i++; }
    else if (tag === 7 || tag === 8 || tag === 16) { cp.push({ tag, idx: buf.readUInt16BE(p) }); p += 2; }
    else if (tag === 9 || tag === 10 || tag === 11 || tag === 12 || tag === 18) { cp.push({ tag, a: buf.readUInt16BE(p), b: buf.readUInt16BE(p + 2) }); p += 4; }
    else if (tag === 15) { cp.push({ tag }); p += 3; }
  }
  const str = (i) => cp[i]?.v ?? '';
  p += 6; p += 2 + buf.readUInt16BE(p) * 2;
  const fc = buf.readUInt16BE(p); p += 2;
  for (let i = 0; i < fc; i++) { p += 6; const ac = buf.readUInt16BE(p); p += 2; for (let j = 0; j < ac; j++) p += 6 + buf.readUInt32BE(p + 2); }
  const mc = buf.readUInt16BE(p); p += 2;
  let clinit = null;
  for (let i = 0; i < mc; i++) {
    const nm = str(buf.readUInt16BE(p + 2)); p += 6;
    const ac = buf.readUInt16BE(p); p += 2;
    for (let j = 0; j < ac; j++) {
      const an = str(buf.readUInt16BE(p)), al = buf.readUInt32BE(p + 2);
      if (nm === '<clinit>' && an === 'Code') clinit = buf.subarray(p + 14, p + 14 + buf.readUInt32BE(p + 10));
      p += 6 + al;
    }
  }
  const st = []; let ip = 0; let result = null;
  while (ip < clinit.length) {
    const op = clinit[ip++];
    if (op >= 2 && op <= 8) st.push(op - 3);
    else if (op === 16) st.push(clinit.readInt8(ip++));
    else if (op === 17) { st.push(clinit.readInt16BE(ip)); ip += 2; }
    else if (op === 18) st.push(cp[clinit[ip++]]?.v ?? 0);
    else if (op === 19) { st.push(cp[clinit.readUInt16BE(ip)]?.v ?? 0); ip += 2; }
    else if (op === 188) { clinit[ip++]; const arr = new Array(Math.max(0, st.pop() | 0)).fill(0); if (arr.length === 90) result = arr; st.push(arr); }
    else if (op === 89) st.push(st[st.length - 1]);
    else if (op === 79) { const val = st.pop(), idx = st.pop(), arr = st.pop(); if (Array.isArray(arr)) arr[idx] = val; }
    else if (op === 179) { ip += 2; st.pop(); }
    else if (op === 178 || op === 182 || op === 183 || op === 184 || op === 187 || op === 189 || op === 192) ip += 2;
    else if (op === 153 || op === 154 || (op >= 159 && op <= 164) || op === 167) ip += 2;
    else if (op === 177) break;
    else if ((op >= 21 && op <= 25) || (op >= 54 && op <= 58)) ip += 1;
    else if (op === 132) ip += 2;
  }
  return result ?? [];
}

/** Extracts or.class String[] array mapping sf.P[uid] -> exact Archive 0x11 animation group name */
function extractSeqGroupNames(clientJarBuf) {
  const inner = readZipEntries(clientJarBuf);
  const buf = inner.find((e) => e.name === 'or.class').data;
  let p = 8;
  const cpCount = buf.readUInt16BE(p); p += 2;
  const cp = [null];
  for (let i = 1; i < cpCount; i++) {
    const tag = buf[p++];
    if (tag === 1) { const len = buf.readUInt16BE(p); p += 2; cp.push({ tag, v: readMUtf8(buf, p, len) }); p += len; }
    else if (tag === 3 || tag === 4) { cp.push({ tag, v: buf.readInt32BE(p) }); p += 4; }
    else if (tag === 5 || tag === 6) { cp.push({ tag }); p += 8; cp.push(null); i++; }
    else if (tag === 7 || tag === 8 || tag === 16) { cp.push({ tag, idx: buf.readUInt16BE(p) }); p += 2; }
    else if (tag === 9 || tag === 10 || tag === 11 || tag === 12 || tag === 18) { cp.push({ tag, a: buf.readUInt16BE(p), b: buf.readUInt16BE(p + 2) }); p += 4; }
    else if (tag === 15) { cp.push({ tag }); p += 3; }
  }
  const str = (i) => cp[i]?.v ?? '';
  p += 6; p += 2 + buf.readUInt16BE(p) * 2;
  const fc = buf.readUInt16BE(p); p += 2;
  for (let i = 0; i < fc; i++) { p += 6; const ac = buf.readUInt16BE(p); p += 2; for (let j = 0; j < ac; j++) p += 6 + buf.readUInt32BE(p + 2); }
  const mc = buf.readUInt16BE(p); p += 2;
  let clinit = null, keys = null;
  for (let i = 0; i < mc; i++) {
    const nm = str(buf.readUInt16BE(p + 2)), desc = str(buf.readUInt16BE(p + 4)); p += 6;
    const ac = buf.readUInt16BE(p); p += 2;
    for (let j = 0; j < ac; j++) {
      const an = str(buf.readUInt16BE(p)), al = buf.readUInt32BE(p + 2);
      if (an === 'Code') {
        const code = buf.subarray(p + 14, p + 14 + buf.readUInt32BE(p + 10));
        if (nm === '<clinit>') clinit = code;
        if (desc === '([C)Ljava/lang/String;') {
          const ts = code.indexOf(0xaa), ix = code.indexOf(0x82);
          if (ts >= 0 && ix > ts) {
            const aligned = ((ts + 4) & ~3) + 28;
            const ks = [];
            for (let k = aligned; k < ix; ) {
              const op = code[k++];
              if (op === 0x10) ks.push(code[k++]);
              else if (op === 0x11) { ks.push(code.readInt16BE(k) & 0xff); k += 2; }
              else if (op === 0xa7) k += 2;
              else if (op >= 0x02 && op <= 0x08) ks.push((op - 3) & 0xff);
            }
            if (ks.length === 5) keys = ks;
          }
        }
      }
      p += 6 + al;
    }
  }
  const dec = (s) => { if (!keys) return s; let o = ''; for (let i = 0; i < s.length; i++) o += String.fromCharCode(s.charCodeAt(i) ^ keys[i % 5]); return o; };
  const st = []; let ip = 0; let zArr = []; let bestArr = [];
  while (ip < clinit.length) {
    const op = clinit[ip++];
    if (op >= 2 && op <= 8) st.push(op - 3);
    else if (op === 1) st.push(null);
    else if (op === 16) st.push(clinit.readInt8(ip++));
    else if (op === 17) { st.push(clinit.readInt16BE(ip)); ip += 2; }
    else if (op === 18) { const idx = clinit[ip++]; st.push(cp[idx]?.tag === 8 ? dec(str(cp[idx].idx)) : cp[idx]?.v ?? 0); }
    else if (op === 19) { const idx = clinit.readUInt16BE(ip); ip += 2; st.push(cp[idx]?.tag === 8 ? dec(str(cp[idx].idx)) : cp[idx]?.v ?? 0); }
    else if (op === 189) { ip += 2; st.push(new Array(Math.max(0, st.pop() | 0))); }
    else if (op === 89) st.push(st[st.length - 1]);
    else if (op === 83) { const val = st.pop(), idx = st.pop(), arr = st.pop(); if (Array.isArray(arr)) arr[idx] = val; }
    else if (op === 50) { const idx = st.pop(), arr = st.pop(); st.push(Array.isArray(arr) ? arr[idx] : null); }
    else if (op === 178) { ip += 2; st.push(zArr); }
    else if (op === 179) {
      const idx = clinit.readUInt16BE(ip); ip += 2;
      const val = st.pop();
      const fn = str(cp[cp[idx].b].a);
      if (fn === 'z' && Array.isArray(val)) zArr = val;
      if (Array.isArray(val) && val.length >= 45 && val.length <= 65 && val.some((x) => x === 'human')) bestArr = val;
    }
    else if (op === 184 || op === 182 || op === 183 || op === 187 || op === 192) ip += 2;
    else if (op === 153 || op === 154 || (op >= 159 && op <= 164) || op === 167) ip += 2;
    else if (op === 177) break;
    else if ((op >= 21 && op <= 25) || (op >= 54 && op <= 58)) ip += 1;
    else if (op === 132) ip += 2;
  }
  return bestArr;
}

/** Parses first frame ID from an Archive 0x11 RS2 sequence definition */
function parseFirstSeqFrameId(buf) {
  let p = 0;
  while (p < buf.length) {
    const op = buf[p++];
    if (op === 0) break;
    if (op === 1) {
      const n = buf.readUInt16BE(p); p += 2;
      p += n * 2; // skip delays
      if (n <= 0 || p + 2 > buf.length) return -1;
      const low = buf.readUInt16BE(p);
      const high = p + n * 2 + 2 <= buf.length ? buf.readUInt16BE(p + n * 2) : 0;
      return (high << 16) | low;
    } else if (op === 2 || op === 5 || op === 6 || op === 7 || op === 8 || op === 9 || op === 10 || op === 11) {
      p += (op === 2 || op === 6 || op === 7) ? 2 : 1;
    } else if (op === 3) {
      const c = buf[p++]; p += c;
    } else if (op === 4 || op === 14 || op === 15) {
      // flag opcodes (0 bytes)
    } else if (op === 12) {
      const c = buf[p++]; p += c * 4;
    } else if (op === 13) {
      const c = buf.readUInt16BE(p); p += 2;
      for (let i = 0; i < c; i++) { const n2 = buf[p++]; if (n2 > 0) p += 3 + (n2 - 1) * 3; }
    } else {
      break;
    }
  }
  return -1;
}

/** Decodes Archive 0x0E RS2 HD skeleton (AnimBase) */
function decodeSkeleton(buf) {
  const n = buf[0];
  const types = new Uint8Array(n);
  for (let i = 0; i < n; i++) types[i] = buf[1 + i];
  let q = 1 + n * 4; // skip types[n], shadow[n], parent[n*2]
  const groups = [];
  for (let i = 0; i < n; i++) groups.push(new Uint8Array(buf[q++]));
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < groups[i].length; j++) groups[i][j] = buf[q++];
  }
  return { n, types, groups };
}

/** Applies an Archive 0x0F RS2 AnimationFrame + 0x0E skeleton pose directly onto decoded model vertices */
function applyAnimationFrame(model, frameBuf, byName) {
  if (!model.vSkins || !frameBuf || frameBuf.length < 4) return;
  const skelId = frameBuf.readUInt16BE(1);
  const count = frameBuf[3];
  const shex = skelId.toString(16).toUpperCase().padStart(4, '0');
  const skelRaw = byName.get(`res_0E_${shex}.dat`);
  if (!skelRaw) return;
  const skel = decodeSkeleton(splitGroup(decompressJS5(skelRaw), 1)[0]);

  // Group vertex indices by vSkin ID
  const skinVerts = new Map();
  for (let v = 0; v < model.vCount; v++) {
    const s = model.vSkins[v];
    let arr = skinVerts.get(s);
    if (!arr) { arr = []; skinVerts.set(s, arr); }
    arr.push(v);
  }

  const pos = { p: 4 + count };
  let ox = 0, oy = 0, oz = 0;
  for (let b = 0; b < count; b++) {
    const fl = frameBuf[4 + b];
    const type = skel.types[b];
    // CRITICAL RS2 RULE: type 0 (Set Origin) MUST still compute joint centroid even when fl === 0!
    if (fl === 0 && type !== 0) continue;
    const defVal = type === 3 ? 128 : 0;
    const dx = (fl & 1) ? readSmartSigned(frameBuf, pos) : defVal;
    const dy = (fl & 2) ? readSmartSigned(frameBuf, pos) : defVal;
    const dz = (fl & 4) ? readSmartSigned(frameBuf, pos) : defVal;
    const groups = skel.groups[b];
    if (!groups) continue;

    if (type === 0) {
      let sx = 0, sy = 0, sz = 0, cnt = 0;
      for (const g of groups) {
        const verts = skinVerts.get(g);
        if (!verts) continue;
        for (const v of verts) { sx += model.vx[v]; sy += model.vy[v]; sz += model.vz[v]; cnt++; }
      }
      if (cnt > 0) { ox = sx / cnt + dx; oy = sy / cnt + dy; oz = sz / cnt + dz; }
      else { ox = dx; oy = dy; oz = dz; }
    } else if (type === 1) {
      for (const g of groups) {
        const verts = skinVerts.get(g);
        if (!verts) continue;
        for (const v of verts) { model.vx[v] += dx; model.vy[v] += dy; model.vz[v] += dz; }
      }
    } else if (type === 2) {
      const rz = ((dz & 255) * Math.PI * 2) / 256;
      const rx = ((dx & 255) * Math.PI * 2) / 256;
      const ry = ((dy & 255) * Math.PI * 2) / 256;
      const cz = Math.cos(rz), sz = Math.sin(rz);
      const cx = Math.cos(rx), sx = Math.sin(rx);
      const cy = Math.cos(ry), sy = Math.sin(ry);
      for (const g of groups) {
        const verts = skinVerts.get(g);
        if (!verts) continue;
        for (const v of verts) {
          let x = model.vx[v] - ox, y = model.vy[v] - oy, z = model.vz[v] - oz;
          if (dz !== 0) { const nx = y * sz + x * cz; y = y * cz - x * sz; x = nx; }
          if (dx !== 0) { const ny = y * cx - z * sx; z = y * sx + z * cx; y = ny; }
          if (dy !== 0) { const nx = z * sy + x * cy; z = z * cy - x * sy; x = nx; }
          model.vx[v] = x + ox; model.vy[v] = y + oy; model.vz[v] = z + oz;
        }
      }
    } else if (type === 3) {
      for (const g of groups) {
        const verts = skinVerts.get(g);
        if (!verts) continue;
        for (const v of verts) {
          model.vx[v] = ((model.vx[v] - ox) * dx) / 128 + ox;
          model.vy[v] = ((model.vy[v] - oy) * dy) / 128 + oy;
          model.vz[v] = ((model.vz[v] - oz) * dz) / 128 + oz;
        }
      }
    }
  }
}

function readSmartSigned(buf, pos) {
  const peek = buf[pos.p];
  if (peek < 128) { pos.p += 1; return peek - 64; }
  const v = buf.readUInt16BE(pos.p);
  pos.p += 2;
  return v - 49152;
}

/** Decodes Jagex RS2 new-format (0xFFFF) 3D model into vertices + triangles + HSL colors + alpha */
export function decodeRS2Model(buf) {
  const n = buf.length;
  if (n < 23 || buf.readUInt16BE(n - 2) !== 0xFFFF) return null;

  const vCount = buf.readUInt16BE(n - 23);
  const fCount = buf.readUInt16BE(n - 21);
  const tCount = buf[n - 19];
  const hasRender = buf[n - 18];
  const prio = buf[n - 17];
  const hasAlpha = buf[n - 16];
  const hasFSkins = buf[n - 15];
  const hasFTex = buf[n - 14];
  const hasVSkins = buf[n - 13];
  const xLen = buf.readUInt16BE(n - 12);
  const yLen = buf.readUInt16BE(n - 10);
  const zLen = buf.readUInt16BE(n - 8);
  const fLen = buf.readUInt16BE(n - 6);
  const tLen = buf.readUInt16BE(n - 4);

  let off = tCount;
  const vFlagsOff = off; off += vCount;
  const fRenderOff = off; if (hasRender === 1) off += fCount;
  const fCompOff = off; off += fCount;
  if (prio === 255) off += fCount;
  if (hasFSkins === 1) off += fCount;
  const vSkinsOff = off; if (hasVSkins === 1) off += vCount;
  const fAlphaOff = off; if (hasAlpha === 1) off += fCount;
  const fIdxOff = off; off += fLen;
  const fTexOff = off; if (hasFTex === 1) off += fCount * 2;
  off += tLen;
  const fColOff = off; off += fCount * 2;
  const xOff = off; off += xLen;
  const yOff = off; off += yLen;
  const zOff = off; off += zLen;

  const vx = new Float32Array(vCount);
  const vy = new Float32Array(vCount);
  const vz = new Float32Array(vCount);
  const px = { p: xOff }, py = { p: yOff }, pz = { p: zOff };
  let cx = 0, cy = 0, cz = 0;
  for (let i = 0; i < vCount; i++) {
    const fl = buf[vFlagsOff + i];
    if (fl & 1) cx += readSmartSigned(buf, px);
    if (fl & 2) cy += readSmartSigned(buf, py);
    if (fl & 4) cz += readSmartSigned(buf, pz);
    vx[i] = cx;
    vy[i] = cy;
    vz[i] = cz;
  }

  const fa = new Int32Array(fCount);
  const fb = new Int32Array(fCount);
  const fc = new Int32Array(fCount);
  const fCol = new Uint16Array(fCount);
  const fAlpha = new Uint8Array(fCount);
  const pf = { p: fIdxOff };
  let a = 0, b = 0, c = 0, last = 0;
  for (let i = 0; i < fCount; i++) {
    const type = buf[fCompOff + i];
    if (type === 1) {
      a = readSmartSigned(buf, pf) + last; last = a;
      b = readSmartSigned(buf, pf) + last; last = b;
      c = readSmartSigned(buf, pf) + last; last = c;
    } else if (type === 2) {
      b = c; c = readSmartSigned(buf, pf) + last; last = c;
    } else if (type === 3) {
      a = c; c = readSmartSigned(buf, pf) + last; last = c;
    } else if (type === 4) {
      const tmp = a; a = b; b = tmp;
      c = readSmartSigned(buf, pf) + last; last = c;
    }
    fa[i] = a; fb[i] = b; fc[i] = c;
    fCol[i] = buf.readUInt16BE(fColOff + i * 2);
    let alpha = hasAlpha === 1 ? buf[fAlphaOff + i] : 0;
    // Skip invisible/shadow helper faces (render type 2 or 3)
    if (hasRender === 1 && (buf[fRenderOff + i] & 2) !== 0) alpha = 255;
    fAlpha[i] = alpha;
  }

  const vSkins = hasVSkins === 1 ? new Uint8Array(buf.subarray(vSkinsOff, vSkinsOff + vCount)) : null;
  return { vCount, fCount, vx, vy, vz, fa, fb, fc, fCol, fAlpha, vSkins };
}

/** Jagex 16-bit HSL (6-bit H, 3-bit S, 7-bit L) -> [r, g, b] with RuneScape 0.78 brightness gamma */
function jagexHslToRgb(hsl, shade) {
  const h = ((hsl >> 10) & 63) / 64.0 + 0.0078125;
  const s = ((hsl >> 7) & 7) / 8.0 + 0.0625;
  const rawL = (hsl & 127) / 128.0;
  const l = Math.max(0.04, Math.min(0.96, rawL * shade));

  let r = l, g = l, b = l;
  if (s > 0) {
    const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
    const p = 2 * l - q;
    const hue2rgb = (t) => {
      let tt = t;
      if (tt < 0) tt += 1;
      if (tt > 1) tt -= 1;
      if (tt < 1 / 6) return p + (q - p) * 6 * tt;
      if (tt < 0.5) return q;
      if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
      return p;
    };
    r = hue2rgb(h + 1 / 3);
    g = hue2rgb(h);
    b = hue2rgb(h - 1 / 3);
  }
  const gamma = 0.78;
  return [
    Math.min(255, Math.max(0, Math.round(Math.pow(r, gamma) * 255))),
    Math.min(255, Math.max(0, Math.round(Math.pow(g, gamma) * 255))),
    Math.min(255, Math.max(0, Math.round(Math.pow(b, gamma) * 255))),
  ];
}

/**
 * Software-renders a decoded RS2 3D model into a crisp 2x supersampled isometric RGBA sprite
 * with Z-buffer depth testing, Lambertian directional shading, and subtle 1px silhouette outline.
 */
export function renderModelToRgba(model, outSize = 96, yawDeg = 145, pitchDeg = 28) {
  const ss = outSize * 2; // 192x192 supersampled buffer
  const rgba = Buffer.alloc(ss * ss * 4);
  const zbuf = new Float32Array(ss * ss).fill(-1e9);

  // Isometric camera: yaw 145 deg (front-right SE 3/4 view) or 325 deg (back-left NW 3/4 view),
  // pitch 28 deg looking DOWN from above.
  // RS2 has -Y = UP and +Z = toward camera -> closer (+z1) projects lower (+y2) on screen!
  const yaw = (yawDeg * Math.PI) / 180;
  const pitch = (pitchDeg * Math.PI) / 180;
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const cp = Math.cos(pitch), sp = Math.sin(pitch);

  const rx = new Float32Array(model.vCount);
  const ry = new Float32Array(model.vCount);
  const rz = new Float32Array(model.vCount);

  let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
  for (let i = 0; i < model.vCount; i++) {
    const x0 = model.vx[i];
    const y0 = model.vy[i];
    const z0 = model.vz[i];
    const x1 = x0 * cy - z0 * sy;
    const z1 = x0 * sy + z0 * cy;
    const y2 = y0 * cp + z1 * sp;
    const z2 = -y0 * sp + z1 * cp;
    rx[i] = x1;
    ry[i] = y2;
    rz[i] = z2;
    if (x1 < minX) minX = x1;
    if (x1 > maxX) maxX = x1;
    if (y2 < minY) minY = y2;
    if (y2 > maxY) maxY = y2;
  }

  const spanX = Math.max(20, maxX - minX);
  const spanY = Math.max(20, maxY - minY);
  const margin = ss * 0.1;
  const usable = ss - margin * 2;
  const scale = usable / Math.max(spanX, spanY);
  const centerX = (minX + maxX) * 0.5;
  const footY = maxY; // Anchor feet near bottom of canvas!

  const sx = new Float32Array(model.vCount);
  const syArr = new Float32Array(model.vCount);
  const targetFootY = ss * 0.9;
  for (let i = 0; i < model.vCount; i++) {
    sx[i] = ss * 0.5 + (rx[i] - centerX) * scale;
    syArr[i] = targetFootY - (footY - ry[i]) * scale;
  }

  // Compute smooth per-vertex normals (authentic RS2 Gouraud shading!)
  const vnx = new Float32Array(model.vCount);
  const vny = new Float32Array(model.vCount);
  const vnz = new Float32Array(model.vCount);
  for (let i = 0; i < model.fCount; i++) {
    if (model.fAlpha[i] >= 245) continue;
    const ia = model.fa[i], ib = model.fb[i], ic = model.fc[i];
    if (ia < 0 || ib < 0 || ic < 0 || ia >= model.vCount || ib >= model.vCount || ic >= model.vCount) continue;
    const ux = rx[ib] - rx[ia], uy = ry[ib] - ry[ia], uz = rz[ib] - rz[ia];
    const vx = rx[ic] - rx[ia], vy = ry[ic] - ry[ia], vz = rz[ic] - rz[ia];
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    const nLen = Math.hypot(nx, ny, nz);
    if (nLen < 1e-5) continue;
    const inv = 1 / nLen;
    vnx[ia] += nx * inv; vny[ia] += ny * inv; vnz[ia] += nz * inv;
    vnx[ib] += nx * inv; vny[ib] += ny * inv; vnz[ib] += nz * inv;
    vnx[ic] += nx * inv; vny[ic] += ny * inv; vnz[ic] += nz * inv;
  }

  // Normalized key light (upper-left-front) + soft sky fill light
  const lx = -0.45, ly = -0.72, lz = 0.52;
  const vShade = new Float32Array(model.vCount);
  for (let i = 0; i < model.vCount; i++) {
    const len = Math.hypot(vnx[i], vny[i], vnz[i]);
    if (len < 1e-5) {
      vShade[i] = 0.85;
    } else {
      const nx = vnx[i] / len, ny = vny[i] / len, nz = vnz[i] / len;
      const key = Math.abs(nx * lx + ny * ly + nz * lz);
      const sky = Math.max(0, -ny) * 0.14;
      vShade[i] = 0.58 + key * 0.54 + sky;
    }
  }

  for (let i = 0; i < model.fCount; i++) {
    const alpha = model.fAlpha[i];
    if (alpha >= 245) continue;
    const ia = model.fa[i], ib = model.fb[i], ic = model.fc[i];
    if (ia < 0 || ib < 0 || ic < 0 || ia >= model.vCount || ib >= model.vCount || ic >= model.vCount) continue;

    // Face normal fallback blended with smooth vertex normals (prevents flat/sharp creases from washing out)
    const ux = rx[ib] - rx[ia], uy = ry[ib] - ry[ia], uz = rz[ib] - rz[ia];
    const vx = rx[ic] - rx[ia], vy = ry[ic] - ry[ia], vz = rz[ic] - rz[ia];
    const nx = uy * vz - uz * vy;
    const ny = uz * vx - ux * vz;
    const nz = ux * vy - uy * vx;
    const nLen = Math.hypot(nx, ny, nz);
    if (nLen < 1e-5) continue;
    const faceShade = 0.58 + Math.abs((nx * lx + ny * ly + nz * lz) / nLen) * 0.54;
    const s0 = vShade[ia] * 0.72 + faceShade * 0.28;
    const s1 = vShade[ib] * 0.72 + faceShade * 0.28;
    const s2 = vShade[ic] * 0.72 + faceShade * 0.28;
    const [r0, g0, b0] = jagexHslToRgb(model.fCol[i], s0);
    const [r1, g1, b1] = jagexHslToRgb(model.fCol[i], s1);
    const [r2, g2, b2] = jagexHslToRgb(model.fCol[i], s2);
    const op = (255 - alpha) / 255;

    const x0 = sx[ia], y0 = syArr[ia], z0 = rz[ia];
    const x1 = sx[ib], y1 = syArr[ib], z1 = rz[ib];
    const x2 = sx[ic], y2 = syArr[ic], z2 = rz[ic];

    const area = (x1 - x0) * (y2 - y0) - (x2 - x0) * (y1 - y0);
    if (Math.abs(area) < 0.05) continue;
    const invArea = 1 / area;

    const bx0 = Math.max(0, Math.floor(Math.min(x0, x1, x2)));
    const bx1 = Math.min(ss - 1, Math.ceil(Math.max(x0, x1, x2)));
    const by0 = Math.max(0, Math.floor(Math.min(y0, y1, y2)));
    const by1 = Math.min(ss - 1, Math.ceil(Math.max(y0, y1, y2)));

    for (let py = by0; py <= by1; py++) {
      const pyc = py + 0.5;
      for (let px = bx0; px <= bx1; px++) {
        const pxc = px + 0.5;
        const w0 = ((x1 - pxc) * (y2 - pyc) - (x2 - pxc) * (y1 - pyc)) * invArea;
        const w1 = ((x2 - pxc) * (y0 - pyc) - (x0 - pxc) * (y2 - pyc)) * invArea;
        const w2 = 1 - w0 - w1;
        if (w0 < -0.001 || w1 < -0.001 || w2 < -0.001) continue;
        const z = w0 * z0 + w1 * z1 + w2 * z2;
        const idx = py * ss + px;
        if (z <= zbuf[idx]) continue;
        const r = Math.min(255, Math.max(0, Math.round(w0 * r0 + w1 * r1 + w2 * r2)));
        const g = Math.min(255, Math.max(0, Math.round(w0 * g0 + w1 * g1 + w2 * g2)));
        const b = Math.min(255, Math.max(0, Math.round(w0 * b0 + w1 * b1 + w2 * b2)));
        const p4 = idx * 4;
        if (op >= 0.99 || rgba[p4 + 3] === 0) {
          zbuf[idx] = z;
          rgba[p4] = r;
          rgba[p4 + 1] = g;
          rgba[p4 + 2] = b;
          rgba[p4 + 3] = Math.round(op * 255);
        } else {
          // Alpha blend translucent effects (ghostly glow, wings, flames)
          const inv = 1 - op;
          rgba[p4] = Math.round(r * op + rgba[p4] * inv);
          rgba[p4 + 1] = Math.round(g * op + rgba[p4 + 1] * inv);
          rgba[p4 + 2] = Math.round(b * op + rgba[p4 + 2] * inv);
          rgba[p4 + 3] = Math.min(255, Math.round(rgba[p4 + 3] + op * (255 - rgba[p4 + 3])));
        }
      }
    }
  }

  // Downsample 2x2 box filter -> crisp anti-aliased outSize x outSize
  const out = Buffer.alloc(outSize * outSize * 4);
  for (let y = 0; y < outSize; y++) {
    for (let x = 0; x < outSize; x++) {
      let r = 0, g = 0, b = 0, a = 0, wSum = 0;
      for (let dy = 0; dy < 2; dy++) {
        for (let dx = 0; dx < 2; dx++) {
          const p4 = ((y * 2 + dy) * ss + (x * 2 + dx)) * 4;
          const pa = rgba[p4 + 3];
          a += pa;
          if (pa > 0) { r += rgba[p4] * pa; g += rgba[p4 + 1] * pa; b += rgba[p4 + 2] * pa; wSum += pa; }
        }
      }
      const o4 = (y * outSize + x) * 4;
      const outA = Math.round(a / 4);
      if (outA > 0 && wSum > 0) {
        out[o4] = Math.round(r / wSum);
        out[o4 + 1] = Math.round(g / wSum);
        out[o4 + 2] = Math.round(b / wSum);
        out[o4 + 3] = outA;
      }
    }
  }

  // Smooth anti-aliased dark silhouette rim blended UNDER the sprite (zero jagged fringe)
  const outlined = Buffer.from(out);
  const kernel = [
    [-1, -1, 0.45], [0, -1, 0.85], [1, -1, 0.45],
    [-1,  0, 0.85],                [1,  0, 0.85],
    [-1,  1, 0.45], [0,  1, 0.85], [1,  1, 0.45],
  ];
  for (let y = 1; y < outSize - 1; y++) {
    for (let x = 1; x < outSize - 1; x++) {
      const o4 = (y * outSize + x) * 4;
      const fgA = out[o4 + 3] / 255;
      if (fgA >= 0.99) continue;
      let halo = 0;
      for (const [dx, dy, wt] of kernel) {
        const na = out[((y + dy) * outSize + (x + dx)) * 4 + 3] / 255;
        if (na * wt > halo) halo = na * wt;
      }
      const rimA = Math.min(0.76, halo * 0.76);
      if (rimA <= 0.02) continue;
      // Composite fg over dark rim (14, 12, 10, rimA)
      const outA = fgA + rimA * (1 - fgA);
      if (outA > 0) {
        outlined[o4] = Math.round((out[o4] * fgA + 14 * rimA * (1 - fgA)) / outA);
        outlined[o4 + 1] = Math.round((out[o4 + 1] * fgA + 12 * rimA * (1 - fgA)) / outA);
        outlined[o4 + 2] = Math.round((out[o4 + 2] * fgA + 10 * rimA * (1 - fgA)) / outA);
        outlined[o4 + 3] = Math.round(outA * 255);
      }
    }
  }

  return outlined;
}

export function extractUnitSprites(jarPath = DEFAULT_JAR, outDir = path.resolve('public/assets/units')) {
  fs.mkdirSync(outDir, { recursive: true });
  const outer = readZipEntries(fs.readFileSync(jarPath));
  const byName = new Map(outer.map((e) => [e.name.split('/').pop(), e.data]));
  const clientJar = outer.find((e) => e.name.endsWith('client.jar')).data;

  const refC = parseRefWithNames(decompressJS5(byName.get('res_FF_000C.dat')));
  const raw11Ref = decompressJS5(byName.get('res_FF_0011.dat'));
  const ref11 = parseRefTable(raw11Ref);
  // Extract 0x11 group & file name hashes so we pick the EXACT ready animation (never death!)
  let p11 = 0; if (raw11Ref[p11++] >= 6) p11 += 4;
  const hn11 = (raw11Ref[p11++] & 1) !== 0;
  const gc11 = raw11Ref.readUInt16BE(p11); p11 += 2 + gc11 * 2;
  const g11NameToIdx = new Map();
  if (hn11) for (let i = 0; i < gc11; i++) { g11NameToIdx.set(raw11Ref.readInt32BE(p11), i); p11 += 4; }
  p11 += gc11 * 8;
  const fc11 = []; for (let i = 0; i < gc11; i++) { fc11.push(raw11Ref.readUInt16BE(p11)); p11 += 2; }
  for (let i = 0; i < gc11; i++) p11 += fc11[i] * 2;
  const f11Hashes = [];
  for (let i = 0; i < gc11; i++) {
    const arr = [];
    for (let j = 0; j < fc11[i]; j++) { arr.push(hn11 ? raw11Ref.readInt32BE(p11) : 0); if (hn11) p11 += 4; }
    f11Hashes.push(arr);
  }

  const refF = parseRefTable(decompressJS5(byName.get('res_FF_000F.dat')));
  const filesF = splitGroup(decompressJS5(byName.get('res_0F_0000.dat')), refF.fileCounts[0]);
  const fIdToIdx = new Map(refF.fileIds[0].map((fid, idx) => [fid, idx]));
  const unitModels = extractUnitModelTable(clientJar);
  const unitSeqGroups = extractUnitSeqGroups(clientJar);
  const seqGroupNames = extractSeqGroupNames(clientJar);

  const READY_SEQ_NAMES = ['ready_a', 'ready_b', 'ready_c', 'idle_a', 'ready', 'idle', 'portal'];
  const SPECIAL_READY = {
    82: ['human', 'ahrim_ready'],
    83: ['human', 'dharok_ready'],
    84: ['human', 'guthan_ready'],
    85: ['human', 'karil_ready'],
    86: ['human', 'torag_ready'],
    87: ['human', 'verac_ready'],
    88: ['zemo', 'zemouregal_ready'],
  };

  const getReadyFrameForGroup = (groupName, preferredSeqName) => {
    const gi = g11NameToIdx.get(djb2(groupName));
    if (gi === undefined) return null;
    const gid = ref11.groupIds[gi];
    const ghex = gid.toString(16).toUpperCase().padStart(4, '0');
    const raw11 = byName.get(`res_11_${ghex}.dat`);
    if (!raw11) return null;
    const seqs = splitGroup(decompressJS5(raw11), ref11.fileCounts[gi]);
    const namesToTry = preferredSeqName ? [preferredSeqName, ...READY_SEQ_NAMES] : READY_SEQ_NAMES;
    let seqIdx = -1;
    for (const nm of namesToTry) {
      const idx = f11Hashes[gi].indexOf(djb2(nm));
      if (idx >= 0) { seqIdx = idx; break; }
    }
    if (seqIdx < 0 || !seqs[seqIdx]) return null;
    const fid = parseFirstSeqFrameId(seqs[seqIdx]);
    const fidx = fIdToIdx.get(fid);
    return fidx !== undefined ? filesF[fidx] : null;
  };

  let rendered = 0;
  let posed = 0;
  const cell = 256;

  for (let uid = 0; uid < unitModels.length; uid++) {
    const names = unitModels[uid];
    if (!Array.isArray(names) || names.length === 0) continue;
    const gid = refC.hashToGid.get(djb2(names[0]));
    if (gid === undefined) continue;
    const ghex = gid.toString(16).toUpperCase().padStart(4, '0');
    const raw = splitGroup(decompressJS5(byName.get(`res_0C_${ghex}.dat`)), 1)[0];
    const model = decodeRS2Model(raw);
    if (!model) continue;

    // Resolve unit's EXACT 0x11 animation group via or[sf.P[uid]] and apply its authentic ready pose!
    const spec = SPECIAL_READY[uid];
    const grpName = spec ? spec[0] : seqGroupNames[unitSeqGroups[uid]];
    const readyFrame = grpName ? getReadyFrameForGroup(grpName, spec?.[1]) : null;
    if (readyFrame) {
      applyAnimationFrame(model, readyFrame, byName);
      posed++;
    }

    const rgba = renderModelToRgba(model, cell, 145, 28);
    fs.writeFileSync(path.join(outDir, `u_${uid}.png`), encodePngRgba(cell, cell, rgba));
    const backRgba = renderModelToRgba(model, cell, 325, 28);
    fs.writeFileSync(path.join(outDir, `u_${uid}_b.png`), encodePngRgba(cell, cell, backRgba));
    rendered++;
  }

  return { rendered, posed, outDir };
}

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}`) {
  const res = extractUnitSprites(process.argv[2] || process.env.AOG_JAR || DEFAULT_JAR);
  console.log(`Rendered ${res.rendered} official 3D RuneScape unit sprites (${res.posed} posed with RS2 ready animations!) into ${res.outDir}`);
}
