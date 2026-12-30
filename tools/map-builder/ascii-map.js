import { TERRAIN } from '../data/terrain.js';
import { TRINKET, UNIT_FLAGS, MOD_FLAGS } from '../data/trinkets.js';

const CHAR_TO_TERRAIN = {
  '.': TERRAIN.OPEN,
  ':': TERRAIN.TRACK,
  '^': TERRAIN.MOUNTAIN,
  'T': TERRAIN.FOREST,
  '~': TERRAIN.RIVER,
  's': TERRAIN.SWAMP,
  'W': TERRAIN.SEA,
  'P': TERRAIN.PORTAL,
  'V': TERRAIN.VILLAGE,
  'O': TERRAIN.TOWER,
  '=': TERRAIN.BRIDGE,
  'p': TERRAIN.TEMP_PORTAL,
  '#': TERRAIN.WALL,
  'x': TERRAIN.DESTROYED_WALL,
  'A': TERRAIN.TEMPLE,
  'S': TERRAIN.STANDING_STONE,
};

/**
 * Compiles a readable ASCII grid + declarative structures/units spec into an AOGv2 map object.
 */
export function buildMapFromSpec(spec) {
  const { w, h, theme, nump = 1, rows, owners = [], mods = [], units = [] } = spec;
  if (rows.length !== h) throw new Error(`Map "${spec.name || '?'}" expected ${h} rows, got ${rows.length}`);

  const tiles = new Array(w * h);
  for (let y = 0; y < h; y++) {
    const row = rows[y];
    if (row.length !== w) throw new Error(`Map "${spec.name || '?'}" row ${y} expected len ${w}, got ${row.length}`);
    for (let x = 0; x < w; x++) {
      const ch = row[x];
      const type = CHAR_TO_TERRAIN[ch];
      if (type === undefined) throw new Error(`Unknown terrain char "${ch}" at (${x},${y})`);
      tiles[y * w + x] = { type, own: -1 };
    }
  }

  for (const o of owners) {
    const idx = o.y * w + o.x;
    if (!tiles[idx]) throw new Error(`Owner out of bounds (${o.x},${o.y})`);
    tiles[idx].own = o.own;
    if (o.type !== undefined) tiles[idx].type = o.type;
  }

  for (const m of mods) {
    const idx = m.y * w + m.x;
    if (!tiles[idx]) throw new Error(`Mod out of bounds (${m.x},${m.y})`);
    if (m.type !== undefined) tiles[idx].type = m.type;
    if (m.tileOwn !== undefined) tiles[idx].own = m.tileOwn;
    let mf = m.mf ?? 0;
    if (m.name) mf |= MOD_FLAGS.NAMED;
    if (m.objective) mf |= MOD_FLAGS.OBJECTIVE;
    if (m.bones) mf |= MOD_FLAGS.BONES;
    if (m.locked) mf |= MOD_FLAGS.LOCKED;
    if (m.permanent) mf |= MOD_FLAGS.PERMANENT;
    const mod = { mf, ownr: m.ownr ?? 0, tag: m.tag ?? 0, god: m.god ?? -1 };
    if (m.name) mod.name = m.name;
    tiles[idx].mod = mod;
  }

  for (const u of units) {
    const idx = u.y * w + u.x;
    if (!tiles[idx]) throw new Error(`Unit out of bounds (${u.x},${u.y})`);
    if (tiles[idx].unit) throw new Error(`Duplicate unit at (${u.x},${u.y}) on "${spec.name || '?'}"`);
    let mf = u.mf ?? 0;
    if (u.nm) mf |= UNIT_FLAGS.NAMED;
    if (u.objective) mf |= UNIT_FLAGS.OBJECTIVE;
    if (u.guard) mf |= UNIT_FLAGS.GUARD;
    if (u.guardian) mf |= UNIT_FLAGS.GUARDIAN;
    if (u.str && u.str > 0) mf |= UNIT_FLAGS.CUSTOM_STR;
    const unit = {
      c: u.c,
      o: u.o,
      str: u.str ?? 0,
      max: u.max ?? (u.str ?? 0),
      x: u.x,
      y: u.y,
      mf,
      tag: u.tag ?? 0,
      obj: u.obj ?? 0,
      tnk: u.tnk ?? TRINKET.NONE,
    };
    if (u.nm) unit.nm = u.nm;
    tiles[idx].unit = unit;
  }

  return { ver: 2, nump, w, h, them: theme, tiles };
}

/**
 * Helper for creating procedural/stamped ASCII grids cleanly without manual 30x30 typing errors.
 */
export function createCanvas(w, h, fill = '.') {
  const grid = Array.from({ length: h }, () => Array(w).fill(fill));
  const inBounds = (x, y) => x >= 0 && y >= 0 && x < w && y < h;
  return {
    set(x, y, ch) { if (inBounds(x, y)) grid[y][x] = ch; return this; },
    get(x, y) { return inBounds(x, y) ? grid[y][x] : null; },
    rect(x0, y0, x1, y1, ch) {
      for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) {
        for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) this.set(x, y, ch);
      }
      return this;
    },
    border(x0, y0, x1, y1, ch) {
      for (let x = x0; x <= x1; x++) { this.set(x, y0, ch); this.set(x, y1, ch); }
      for (let y = y0; y <= y1; y++) { this.set(x0, y, ch); this.set(x1, y, ch); }
      return this;
    },
    line(x0, y0, x1, y1, ch, thickness = 1) {
      const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
      for (let i = 0; i <= steps; i++) {
        const cx = Math.round(x0 + ((x1 - x0) * i) / steps);
        const cy = Math.round(y0 + ((y1 - y0) * i) / steps);
        for (let dy = 0; dy < thickness; dy++) {
          for (let dx = 0; dx < thickness; dx++) this.set(cx + dx, cy + dy, ch);
        }
      }
      return this;
    },
    blob(cx, cy, rx, ry, ch) {
      for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
        for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
          const dx = (x - cx) / Math.max(rx, 0.5);
          const dy = (y - cy) / Math.max(ry, 0.5);
          if (dx * dx + dy * dy <= 1.0) this.set(x, y, ch);
        }
      }
      return this;
    },
    rows() { return grid.map(r => r.join('')); },
  };
}
