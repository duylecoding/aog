import { BitReader, BitWriter } from './bitstream.js';

const MISSION_INT_FIELDS = ['id', 'flg', 'pos', 'w', 'h', 'mid', 'mpsz', 'mpt', 'mbr', 'tr', 'df', 'gt', 'gd', 'ach', 'song'];
const MISSION_STR_FIELDS = ['name', 'key', 'dsc'];
const MISSION_ARR_FIELDS = ['ngb', 'ptc', 'rwd', 'team'];
const UNIT_INT_FIELDS = ['c', 'o', 'str', 'max', 'x', 'y', 'mf', 'tag', 'obj', 'tnk'];

function readIntArrayNull(r) {
  const n = r.readU8();
  if (n === 0) return null;
  const arr = [];
  for (let i = 0; i < n; i++) arr.push(r.readU8());
  return arr;
}
function readIntArray(r) {
  const n = r.readU8();
  const arr = [];
  for (let i = 0; i < n; i++) arr.push(r.readU8());
  return arr;
}
function readIntArrayBit(r) {
  const n = r.readVarInt();
  const arr = [];
  for (let i = 0; i < n; i++) arr.push(r.readVarInt());
  return arr;
}

export function parseCampaign(buf) {
  const r = new BitReader(buf);
  const camp = {
    name: r.readJStr(),
    godId: r.readU8(),
    leader: r.readJStr(),
    desc: r.readJStr(),
    startingUnits: readIntArrayNull(r),
    factions: [],
    items: [],
    missions: [],
  };
  const factionCount = r.readU8();
  for (let i = 0; i < factionCount; i++) {
    const f = {
      id: r.readU8(),
      name: r.readJStr(),
      units: readIntArrayNull(r),
      coatA: [],
      coatB: [],
      equip: [],
      extra: [],
      items: [],
    };
    for (let k = 0; k < 6; k++) { f.coatA.push(r.readI8()); f.coatB.push(r.readI8()); }
    for (let k = 0; k < 6; k++) f.equip.push(r.readU8());
    f.extra = readIntArray(r);
    camp.factions[f.id] = f;
  }
  const itemCount = r.readU8();
  for (let i = 0; i < itemCount; i++) {
    const it = { id: r.readU8(), name: r.readJStr(), iconOrVal: r.readU16(), factions: [] };
    const cnt = r.readU8();
    for (let k = 0; k < cnt; k++) {
      const fid = r.readU8();
      it.factions.push(fid);
      if (camp.factions[fid]) camp.factions[fid].items.push(it);
    }
    camp.items.push(it);
  }
  const missionCount = r.readU8();
  for (let i = 0; i < missionCount; i++) {
    const bitLen = r.readI32();
    r.enterBitMode();
    const m = {};
    if (bitLen > 0) {
      r.readTagged(bitLen, (tag, fLen) => {
        if (MISSION_STR_FIELDS.includes(tag)) m[tag] = r.readBitString(fLen);
        else if (MISSION_ARR_FIELDS.includes(tag)) m[tag] = readIntArrayBit(r);
        else m[tag] = r.readVarInt();
      });
    }
    r.exitBitMode();
    camp.missions.push(m);
  }
  return camp;
}

export function encodeCampaign(camp) {
  const w = new BitWriter(8192);
  w.writeJStr(camp.name);
  w.writeU8(camp.godId);
  w.writeJStr(camp.leader);
  w.writeJStr(camp.desc);
  if (!camp.startingUnits || camp.startingUnits.length === 0) w.writeU8(0);
  else { w.writeU8(camp.startingUnits.length); for (const u of camp.startingUnits) w.writeU8(u); }

  const facs = camp.factions.filter(Boolean);
  w.writeU8(facs.length);
  for (const f of facs) {
    w.writeU8(f.id);
    w.writeJStr(f.name);
    if (!f.units || f.units.length === 0) w.writeU8(0);
    else { w.writeU8(f.units.length); for (const u of f.units) w.writeU8(u); }
    for (let k = 0; k < 6; k++) { w.writeI8(f.coatA?.[k] ?? 0); w.writeI8(f.coatB?.[k] ?? 0); }
    for (let k = 0; k < 6; k++) w.writeU8(f.equip?.[k] ?? 0);
    const extra = f.extra || [];
    w.writeU8(extra.length);
    for (const v of extra) w.writeU8(v);
  }

  const items = camp.items || [];
  w.writeU8(items.length);
  for (const it of items) {
    w.writeU8(it.id);
    w.writeJStr(it.name);
    w.writeU16(it.iconOrVal);
    w.writeU8(it.factions.length);
    for (const fid of it.factions) w.writeU8(fid);
  }

  w.writeU8(camp.missions.length);
  for (const m of camp.missions) {
    const lenPos = w.bytePos;
    w.writeI32(0);
    w.enterBitMode();
    const startBit = w.bitPos;
    for (const k of MISSION_INT_FIELDS) {
      if (m[k] !== undefined) w.writeTaggedField(k, () => w.writeVarInt(m[k]));
    }
    for (const k of MISSION_STR_FIELDS) {
      if (m[k] !== undefined && m[k] !== null) w.writeTaggedField(k, () => w.writeBitString(m[k]));
    }
    for (const k of MISSION_ARR_FIELDS) {
      if (m[k] !== undefined && m[k] !== null) {
        w.writeTaggedField(k, () => {
          w.writeVarInt(m[k].length);
          for (const v of m[k]) w.writeVarInt(v);
        });
      }
    }
    const bitLen = w.bitPos - startBit;
    w.exitBitMode();
    w.buf.writeInt32BE(bitLen, lenPos);
  }
  return w.toBuffer();
}

export function parseAOGMap(buf) {
  if (buf.subarray(0, 3).toString('ascii') !== 'AOG') throw new Error('Invalid AOG map magic');
  const r = new BitReader(buf);
  r.bytePos = 4;
  const bitLen = r.readI32();
  r.enterBitMode();
  const map = { ver: buf[3], tiles: [] };
  r.readTagged(bitLen, (tag) => {
    if (tag === 'map') {
      const count = r.readVarInt();
      for (let i = 0; i < count; i++) {
        r.readTagName();
        const lStart = r.bitPos;
        const tLen = r.readVarInt();
        const hLen = r.bitPos - lStart;
        r.unwrapField(lStart, hLen, tLen);
        const tile = {};
        if (tLen > 0) {
          r.readTagged(tLen, (tt, tfLen) => {
            if (tt === 'unit') {
              const u = {};
              r.readTagged(tfLen, (ut, ufLen) => {
                u[ut] = ut === 'nm' ? r.readBitString(ufLen) : r.readVarInt();
              });
              tile.unit = u;
            } else if (tt === 'mod') {
              const mod = {};
              r.readTagged(tfLen, (mt, mfLen) => {
                mod[mt] = mt === 'name' ? r.readBitString(mfLen) : r.readVarInt();
              });
              tile.mod = mod;
            } else {
              tile[tt] = r.readVarInt();
            }
          });
        }
        map.tiles.push(tile);
        r.bitPos = lStart + hLen + tLen;
      }
    } else {
      map[tag] = r.readVarInt();
    }
  });
  return map;
}

export function encodeAOGMap(map) {
  const w = new BitWriter(32768);
  w.writeU8(0x41); w.writeU8(0x4F); w.writeU8(0x47); w.writeU8(2);
  const lenPos = w.bytePos;
  w.writeI32(0);
  w.enterBitMode();
  const startBit = w.bitPos;
  w.writeTaggedField('nump', () => w.writeVarInt(map.nump));
  w.writeTaggedField('w', () => w.writeVarInt(map.w));
  w.writeTaggedField('h', () => w.writeVarInt(map.h));
  w.writeTaggedField('them', () => w.writeVarInt(map.them));
  w.writeTaggedField('map', () => {
    w.writeVarInt(map.tiles.length);
    for (const t of map.tiles) {
      w.writeTaggedField('t', () => {
        if (t.type !== undefined) w.writeTaggedField('type', () => w.writeVarInt(t.type));
        if (t.own !== undefined) w.writeTaggedField('own', () => w.writeVarInt(t.own));
        if (t.mod) {
          w.writeTaggedField('mod', () => {
            if (t.mod.name != null) w.writeTaggedField('name', () => w.writeBitString(t.mod.name));
            for (const k of ['mf', 'ownr', 'tag', 'god']) {
              if (t.mod[k] !== undefined) w.writeTaggedField(k, () => w.writeVarInt(t.mod[k]));
            }
          });
        }
        if (t.unit) {
          w.writeTaggedField('unit', () => {
            for (const k of UNIT_INT_FIELDS) {
              if (t.unit[k] !== undefined) w.writeTaggedField(k, () => w.writeVarInt(t.unit[k]));
            }
            if (t.unit.nm != null) w.writeTaggedField('nm', () => w.writeBitString(t.unit.nm));
          });
        }
      });
    }
  });
  const bitLen = w.bitPos - startBit;
  w.exitBitMode();
  w.buf.writeInt32BE(bitLen, lenPos);
  return w.toBuffer();
}
