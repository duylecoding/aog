/**
 * Jagex AoG BitReader & BitWriter implementing the named bit-tag protocol
 * (client classes bv, no, kq, ao, de, sj, mt, sa, ju, up).
 */
export class BitReader {
  constructor(buf) {
    this.buf = Buffer.from(buf);
    this.bytePos = 0;
    this.bitPos = 0;
  }
  readU8() { return this.buf[this.bytePos++]; }
  readI8() { const v = this.buf.readInt8(this.bytePos); this.bytePos += 1; return v; }
  readU16() { const v = this.buf.readUInt16BE(this.bytePos); this.bytePos += 2; return v; }
  readI32() { const v = this.buf.readInt32BE(this.bytePos); this.bytePos += 4; return v; }
  readJStr() {
    const ver = this.buf[this.bytePos++];
    if (ver !== 0) throw new Error(`Expected string version 0, got ${ver} at ${this.bytePos - 1}`);
    const start = this.bytePos;
    while (this.buf[this.bytePos] !== 0) this.bytePos++;
    const s = this.buf.subarray(start, this.bytePos).toString('latin1');
    this.bytePos++;
    return s;
  }
  enterBitMode() { this.bitPos = this.bytePos * 8; }
  exitBitMode() { this.bytePos = (this.bitPos + 7) >> 3; }

  writeBitsAt(bitOffset, n, val) {
    for (let i = n - 1; i >= 0; i--) {
      const bit = (val >>> i) & 1;
      const bIdx = bitOffset >> 3;
      const shift = 7 - (bitOffset & 7);
      if (bit) this.buf[bIdx] |= (1 << shift);
      else this.buf[bIdx] &= ~(1 << shift);
      bitOffset++;
    }
  }
  readBits(n) {
    if (n === 0) return 0;
    let byteIdx = this.bitPos >> 3;
    let bitRem = 8 - (this.bitPos & 7);
    this.bitPos += n;
    let val = 0;
    while (n > bitRem) {
      val += (this.buf[byteIdx++] & ((1 << bitRem) - 1)) << (n - bitRem);
      n -= bitRem;
      bitRem = 8;
    }
    if (n === bitRem) val += this.buf[byteIdx] & ((1 << bitRem) - 1);
    else val += (this.buf[byteIdx] >> (bitRem - n)) & ((1 << n) - 1);
    return val;
  }
  readSignedBits(n) {
    if (n === 0) return 0;
    const v = this.readBits(n);
    const half = 1 << (n - 1);
    return (v ^ half) - half;
  }
  readVarInt() {
    const sel = this.readBits(2);
    if (sel === 0) return this.readSignedBits(4);
    if (sel === 1) { const v = this.readSignedBits(14); return v >= 0 ? v + 8 : v - 8; }
    if (sel === 2) { const v = this.readSignedBits(20); return v >= 0 ? v + 8200 : v - 8200; }
    const v = this.readSignedBits(30);
    return v >= 0 ? v + 532488 : v - 532488;
  }
  readTagChar() { return this.readBits(1) === 0 ? this.readBits(4) : this.readBits(8) + 16; }
  readTagName() {
    const len = this.readBits(2) + 1;
    let s = '';
    for (let i = 0; i < len; i++) s += String.fromCharCode(this.readTagChar());
    return s;
  }
  readBitString(bitLen) {
    if (bitLen === 0) return null;
    this.exitBitMode();
    const s = this.readJStr();
    this.enterBitMode();
    return s;
  }
  unwrapField(lenStart, hdrLen, fLen) {
    if (fLen <= hdrLen) {
      this.bitPos = lenStart + hdrLen;
    } else {
      this.bitPos = lenStart + fLen;
      const saved = this.readBits(hdrLen);
      this.writeBitsAt(lenStart, hdrLen, saved);
      this.bitPos = lenStart;
    }
  }
  readTagged(bitLen, handler) {
    const end = this.bitPos + bitLen;
    while (this.bitPos < end) {
      const tag = this.readTagName();
      const lenStart = this.bitPos;
      const fLen = this.readVarInt();
      const hdrLen = this.bitPos - lenStart;
      this.unwrapField(lenStart, hdrLen, fLen);
      if (fLen > 0) handler(tag, fLen);
      this.bitPos = lenStart + hdrLen + fLen;
    }
  }
}

export class BitWriter {
  constructor(initialCap = 4096) {
    this.buf = Buffer.alloc(initialCap);
    this.bytePos = 0;
    this.bitPos = 0;
  }
  ensureBytes(n) {
    if (n <= this.buf.length) return;
    let cap = this.buf.length;
    while (cap < n) cap *= 2;
    const next = Buffer.alloc(cap);
    this.buf.copy(next);
    this.buf = next;
  }
  writeU8(v) { this.ensureBytes(this.bytePos + 1); this.buf[this.bytePos++] = v & 0xFF; }
  writeI8(v) { this.ensureBytes(this.bytePos + 1); this.buf.writeInt8(v, this.bytePos); this.bytePos += 1; }
  writeU16(v) { this.ensureBytes(this.bytePos + 2); this.buf.writeUInt16BE(v & 0xFFFF, this.bytePos); this.bytePos += 2; }
  writeI32(v) { this.ensureBytes(this.bytePos + 4); this.buf.writeInt32BE(v | 0, this.bytePos); this.bytePos += 4; }
  writeJStr(s) {
    const b = Buffer.from(s || '', 'latin1');
    this.ensureBytes(this.bytePos + b.length + 2);
    this.buf[this.bytePos++] = 0;
    b.copy(this.buf, this.bytePos);
    this.bytePos += b.length;
    this.buf[this.bytePos++] = 0;
  }
  enterBitMode() { this.bitPos = this.bytePos * 8; }
  exitBitMode() { this.bytePos = (this.bitPos + 7) >> 3; this.ensureBytes(this.bytePos); }
  writeBitAt(pos, bit) {
    const bIdx = pos >> 3;
    this.ensureBytes(bIdx + 1);
    const shift = 7 - (pos & 7);
    if (bit) this.buf[bIdx] |= (1 << shift);
    else this.buf[bIdx] &= ~(1 << shift);
  }
  readBitAt(pos) { return (this.buf[pos >> 3] >>> (7 - (pos & 7))) & 1; }
  writeBits(n, val) { for (let i = n - 1; i >= 0; i--) this.writeBitAt(this.bitPos++, (val >>> i) & 1); }
  writeSignedBits(n, val) { this.writeBits(n, val & ((1 << n) - 1)); }
  writeVarInt(val) {
    if (val >= -8 && val <= 7) { this.writeBits(2, 0); this.writeSignedBits(4, val); }
    else if (val >= -8200 && val <= 8199) { this.writeBits(2, 1); this.writeSignedBits(14, val >= 0 ? val - 8 : val + 8); }
    else if (val >= -532488 && val <= 532487) { this.writeBits(2, 2); this.writeSignedBits(20, val >= 0 ? val - 8200 : val + 8200); }
    else { this.writeBits(2, 3); this.writeSignedBits(30, val >= 0 ? val - 532488 : val + 532488); }
  }
  varIntBitLen(val) {
    if (val >= -8 && val <= 7) return 6;
    if (val >= -8200 && val <= 8199) return 16;
    if (val >= -532488 && val <= 532487) return 22;
    return 32;
  }
  writeTagChar(ch) {
    if (ch >= 0 && ch < 16) { this.writeBits(1, 0); this.writeBits(4, ch); }
    else { this.writeBits(1, 1); this.writeBits(8, (ch - 16) & 0xFF); }
  }
  writeTagName(name) {
    if (name.length < 1 || name.length > 4) throw new Error(`Invalid tag name: ${name}`);
    this.writeBits(2, name.length - 1);
    for (let i = 0; i < name.length; i++) this.writeTagChar(name.charCodeAt(i));
  }
  writeBitString(s) { this.exitBitMode(); this.writeJStr(s); this.enterBitMode(); }
  writeTaggedField(tag, writePayloadFn) {
    this.writeTagName(tag);
    const lenStart = this.bitPos;
    writePayloadFn();
    const fLen = this.bitPos - lenStart;
    const hdrLen = this.varIntBitLen(fLen);
    if (fLen === 0) { this.bitPos = lenStart; this.writeVarInt(0); return; }
    if (fLen <= hdrLen) {
      const saved = [];
      for (let i = 0; i < fLen; i++) saved.push(this.readBitAt(lenStart + i));
      this.bitPos = lenStart;
      this.writeVarInt(fLen);
      for (let i = 0; i < fLen; i++) this.writeBitAt(this.bitPos++, saved[i]);
    } else {
      const saved = [];
      for (let i = 0; i < hdrLen; i++) saved.push(this.readBitAt(lenStart + i));
      this.bitPos = lenStart;
      this.writeVarInt(fLen);
      const tailStart = lenStart + fLen;
      for (let i = 0; i < hdrLen; i++) this.writeBitAt(tailStart + i, saved[i]);
      this.bitPos = tailStart + hdrLen;
    }
  }
  toBuffer() { return Buffer.from(this.buf.subarray(0, this.bytePos)); }
}
