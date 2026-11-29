import zlib from 'node:zlib';
import { bunzip2 } from './bzip2.js';
import { crc32, whirlpool } from './whirlpool.js';

export function decompressJS5(buf) {
  const type = buf.readUInt8(0);
  const compLen = buf.readUInt32BE(1);
  if (type === 0) return buf.subarray(5, 5 + compLen);
  if (type === 1) return bunzip2(buf.subarray(9, 9 + compLen));
  if (type === 2) return zlib.gunzipSync(buf.subarray(9, 9 + compLen));
  throw new Error(`Unsupported JS5 compression type: ${type}`);
}

export function packJS5Container(data, compress = true, trailerVersion = null) {
  let body;
  if (!compress) {
    const hdr = Buffer.alloc(5);
    hdr[0] = 0;
    hdr.writeUInt32BE(data.length, 1);
    body = Buffer.concat([hdr, data]);
  } else {
    const gz = zlib.gzipSync(data);
    const hdr = Buffer.alloc(9);
    hdr[0] = 2;
    hdr.writeUInt32BE(gz.length, 1);
    hdr.writeUInt32BE(data.length, 5);
    body = Buffer.concat([hdr, gz]);
  }
  if (trailerVersion !== null) {
    const ver = Buffer.alloc(2);
    ver.writeUInt16BE(trailerVersion & 0xFFFF, 0);
    return Buffer.concat([body, ver]);
  }
  return body;
}

export function splitGroup(data, fileCount) {
  if (fileCount === 1) return [data];
  const chunks = data[data.length - 1];
  let off = data.length - 1 - chunks * fileCount * 4;
  const sizes = new Int32Array(fileCount);
  const chunkSizes = Array.from({ length: chunks }, () => new Int32Array(fileCount));
  for (let c = 0; c < chunks; c++) {
    let delta = 0;
    for (let f = 0; f < fileCount; f++) {
      delta += data.readInt32BE(off);
      off += 4;
      chunkSizes[c][f] = delta;
      sizes[f] += delta;
    }
  }
  const files = Array.from({ length: fileCount }, (_, f) => Buffer.alloc(sizes[f]));
  const writePos = new Int32Array(fileCount);
  let readPos = 0;
  for (let c = 0; c < chunks; c++) {
    for (let f = 0; f < fileCount; f++) {
      const sz = chunkSizes[c][f];
      data.copy(files[f], writePos[f], readPos, readPos + sz);
      writePos[f] += sz;
      readPos += sz;
    }
  }
  return files;
}

export function packGroup(subfiles) {
  if (subfiles.length === 1) return subfiles[0];
  const footer = Buffer.alloc(subfiles.length * 4 + 1);
  let prev = 0;
  for (let i = 0; i < subfiles.length; i++) {
    footer.writeInt32BE(subfiles[i].length - prev, i * 4);
    prev = subfiles[i].length;
  }
  footer[subfiles.length * 4] = 1;
  return Buffer.concat([...subfiles, footer]);
}

export function parseRefTable(data) {
  let off = 0;
  const proto = data.readUInt8(off++);
  const rev = proto >= 6 ? data.readInt32BE((off += 4) - 4) : 0;
  const flags = data.readUInt8(off++);
  const named = (flags & 1) !== 0;
  const hasWhirlpool = (flags & 2) !== 0;
  const readIdx = () => {
    if (proto >= 7) {
      if (data[off] & 0x80) { const v = data.readInt32BE(off) & 0x7FFFFFFF; off += 4; return v; }
      const v = data.readUInt16BE(off); off += 2; return v;
    }
    const v = data.readUInt16BE(off); off += 2; return v;
  };
  const groupCount = readIdx();
  const groupIds = [];
  let acc = 0;
  for (let i = 0; i < groupCount; i++) { acc += readIdx(); groupIds.push(acc); }
  const groupNames = [];
  if (named) for (let i = 0; i < groupCount; i++) { groupNames.push(data.readInt32BE(off)); off += 4; }
  const groupCrcs = [];
  for (let i = 0; i < groupCount; i++) { groupCrcs.push(data.readInt32BE(off)); off += 4; }
  const groupWhirlpools = [];
  if (hasWhirlpool) {
    for (let i = 0; i < groupCount; i++) { groupWhirlpools.push(Buffer.from(data.subarray(off, off + 64))); off += 64; }
  }
  const groupVersions = [];
  for (let i = 0; i < groupCount; i++) { groupVersions.push(data.readInt32BE(off)); off += 4; }
  const fileCounts = [];
  for (let i = 0; i < groupCount; i++) fileCounts.push(readIdx());
  const fileIds = [];
  for (let i = 0; i < groupCount; i++) {
    const ids = [];
    let fAcc = 0;
    for (let j = 0; j < fileCounts[i]; j++) { fAcc += readIdx(); ids.push(fAcc); }
    fileIds.push(ids);
  }
  const fileNames = [];
  if (named) {
    for (let i = 0; i < groupCount; i++) {
      const names = [];
      for (let j = 0; j < fileCounts[i]; j++) { names.push(data.readInt32BE(off)); off += 4; }
      fileNames.push(names);
    }
  }
  return { proto, rev, flags, groupCount, groupIds, groupNames, groupCrcs, groupWhirlpools, groupVersions, fileCounts, fileIds, fileNames };
}

export function encodeRefTable(ref) {
  const parts = [];
  const wU8 = v => { const b = Buffer.alloc(1); b[0] = v; parts.push(b); };
  const wU16 = v => { const b = Buffer.alloc(2); b.writeUInt16BE(v, 0); parts.push(b); };
  const wI32 = v => { const b = Buffer.alloc(4); b.writeInt32BE(v, 0); parts.push(b); };
  wU8(ref.proto);
  if (ref.proto >= 6) wI32(ref.rev);
  wU8(ref.flags);
  wU16(ref.groupCount);
  let prevG = 0;
  for (let i = 0; i < ref.groupCount; i++) { wU16(ref.groupIds[i] - prevG); prevG = ref.groupIds[i]; }
  if (ref.flags & 1) for (let i = 0; i < ref.groupCount; i++) wI32(ref.groupNames[i]);
  for (let i = 0; i < ref.groupCount; i++) wI32(ref.groupCrcs[i]);
  if (ref.flags & 2) for (let i = 0; i < ref.groupCount; i++) parts.push(ref.groupWhirlpools[i]);
  for (let i = 0; i < ref.groupCount; i++) wI32(ref.groupVersions[i]);
  for (let i = 0; i < ref.groupCount; i++) wU16(ref.fileCounts[i]);
  for (let i = 0; i < ref.groupCount; i++) {
    let prevF = 0;
    for (let j = 0; j < ref.fileCounts[i]; j++) { wU16(ref.fileIds[i][j] - prevF); prevF = ref.fileIds[i][j]; }
  }
  if (ref.flags & 1) {
    for (let i = 0; i < ref.groupCount; i++) {
      for (let j = 0; j < ref.fileCounts[i]; j++) wI32(ref.fileNames[i][j]);
    }
  }
  return Buffer.concat(parts);
}

/**
 * Updates res_FF_00FF.dat entry for `archiveId` with new ref-table bytes & version,
 * and recomputes the top-level Whirlpool-512 digest checked by client dd.class.
 */
export function updateMasterIndex(masterBuf, archiveId, refTableContainerBuf, newVersion) {
  const out = Buffer.from(masterBuf);
  const bodyLen = out.readUInt32BE(1);
  const body = out.subarray(5, 5 + bodyLen);
  const count = body[0];
  const off = 1 + archiveId * 72;
  body.writeInt32BE(crc32(refTableContainerBuf), off);
  body.writeInt32BE(newVersion, off + 4);
  whirlpool(refTableContainerBuf).copy(body, off + 8);
  const topHash = whirlpool(body.subarray(0, 1 + count * 72));
  body[1 + count * 72] = 10;
  topHash.copy(body, 1 + count * 72 + 1);
  return out;
}
