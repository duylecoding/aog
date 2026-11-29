/**
 * Pure-JS BZip2 stream decompressor for Jagex JS5 archives (headerless BZh1 stream).
 */
export function bunzip2(buf) {
  let pos = 0, bitBuf = 0, bitCnt = 0;
  function readBits(n) {
    while (bitCnt < n) {
      if (pos >= buf.length) throw new Error('Unexpected EOF in BZip2 stream');
      bitBuf = (bitBuf << 8) | buf[pos++];
      bitCnt += 8;
    }
    bitCnt -= n;
    return (bitBuf >>> bitCnt) & ((1 << n) - 1);
  }
  const readBit = () => readBits(1);
  const out = [];

  while (true) {
    const h1 = readBits(24), h2 = readBits(24);
    if (h1 === 0x177245 && h2 === 0x385090) break;
    if (h1 !== 0x314159 || h2 !== 0x265359) {
      throw new Error(`Invalid BZip2 block magic: ${h1.toString(16)} ${h2.toString(16)}`);
    }
    readBits(32); // block CRC
    if (readBit()) throw new Error('Randomized BZip2 blocks are unsupported');
    const origPtr = readBits(24);

    const used16 = readBits(16);
    const symMap = [];
    for (let i = 0; i < 16; i++) {
      if (used16 & (1 << (15 - i))) {
        const used = readBits(16);
        for (let j = 0; j < 16; j++) {
          if (used & (1 << (15 - j))) symMap.push(i * 16 + j);
        }
      }
    }
    const alphaSize = symMap.length + 2;
    const nGroups = readBits(3);
    const nSelectors = readBits(15);

    const selMtf = [];
    for (let i = 0; i < nSelectors; i++) {
      let c = 0;
      while (readBit() === 1) c++;
      selMtf.push(c);
    }
    const selList = Array.from({ length: nGroups }, (_, i) => i);
    const selectors = new Uint8Array(nSelectors);
    for (let i = 0; i < nSelectors; i++) {
      const idx = selMtf[i];
      const v = selList[idx];
      selList.splice(idx, 1);
      selList.unshift(v);
      selectors[i] = v;
    }

    const tables = [];
    for (let g = 0; g < nGroups; g++) {
      let len = readBits(5);
      const lens = new Uint8Array(alphaSize);
      for (let i = 0; i < alphaSize; i++) {
        while (readBit() === 1) len += readBit() === 1 ? -1 : 1;
        lens[i] = len;
      }
      let minLen = 23, maxLen = 0;
      for (let i = 0; i < alphaSize; i++) {
        if (lens[i] > maxLen) maxLen = lens[i];
        if (lens[i] < minLen) minLen = lens[i];
      }
      const limit = new Int32Array(25);
      const base = new Int32Array(25);
      const perm = new Int32Array(alphaSize);
      let pp = 0;
      for (let l = minLen; l <= maxLen; l++) {
        for (let i = 0; i < alphaSize; i++) if (lens[i] === l) perm[pp++] = i;
      }
      for (let i = 0; i < alphaSize; i++) base[lens[i] + 1]++;
      for (let i = 1; i < 25; i++) base[i] += base[i - 1];
      let vec = 0;
      for (let l = minLen; l <= maxLen; l++) {
        vec += base[l + 1] - base[l];
        limit[l] = vec - 1;
        vec <<= 1;
      }
      for (let l = minLen + 1; l <= maxLen; l++) {
        base[l] = ((limit[l - 1] + 1) << 1) - base[l];
      }
      tables.push({ minLen, limit, base, perm });
    }

    const mtf = Uint8Array.from(symMap);
    const eob = symMap.length + 1;
    const tt = [];
    let groupNo = -1, groupPos = 0, curTable = null;
    function readSym() {
      if (groupPos === 0) {
        groupNo++;
        groupPos = 50;
        curTable = tables[selectors[groupNo]];
      }
      groupPos--;
      let zn = curTable.minLen;
      let zvec = readBits(zn);
      while (zvec > curTable.limit[zn]) {
        zn++;
        zvec = (zvec << 1) | readBit();
      }
      return curTable.perm[zvec - curTable.base[zn]];
    }

    let sym = readSym();
    while (sym !== eob) {
      if (sym === 0 || sym === 1) {
        let run = 0, shift = 1;
        while (sym === 0 || sym === 1) {
          run += (sym + 1) * shift;
          shift <<= 1;
          sym = readSym();
        }
        const ch = mtf[0];
        for (let k = 0; k < run; k++) tt.push(ch);
      } else {
        const idx = sym - 1;
        const ch = mtf[idx];
        for (let k = idx; k > 0; k--) mtf[k] = mtf[k - 1];
        mtf[0] = ch;
        tt.push(ch);
        sym = readSym();
      }
    }

    const n = tt.length;
    const cftab = new Int32Array(257);
    for (let i = 0; i < n; i++) cftab[tt[i] + 1]++;
    for (let i = 1; i <= 256; i++) cftab[i] += cftab[i - 1];
    const lf = new Int32Array(n);
    for (let i = 0; i < n; i++) lf[cftab[tt[i]]++] = i;

    let tPos = lf[origPtr];
    let last = -1, runLen = 0;
    for (let i = 0; i < n; i++) {
      const ch = tt[tPos];
      tPos = lf[tPos];
      if (runLen === 4) {
        for (let k = 0; k < ch; k++) out.push(last);
        last = -1;
        runLen = 0;
      } else {
        out.push(ch);
        if (ch === last) runLen++;
        else { last = ch; runLen = 1; }
      }
    }
  }
  return Buffer.from(out);
}
