import { UNIT_CAPABILITY, UNIT_ID } from './constants';
import type { GodId, UnitDef, UnitRole } from './types';

export const ROLES = {
  SKIRMISH: 0,
  MELEE: 1,
  RANGED: 2,
  MAGE: 3,
  FLYING: 4,
  SUPPORT: 5,
  STATIC: 6,
  TITAN: 7,
} as const;

export const ROLE_NAMES: Record<UnitRole, string> = {
  0: 'Skirmisher',
  1: 'Melee',
  2: 'Ranged',
  3: 'Mage',
  4: 'Flying',
  5: 'Support',
  6: 'Static',
  7: 'Titan',
};

export const UNIT_FLAGS = {
  OBJECTIVE: 1,
  NAMED: 4,
  GUARD: 8,
  CUSTOM_STR: 16,
  GUARDIAN: 32, // Optional neutral lair boss: only defends its post, grants +250 Gold & Army Blessing when slain
} as const;

type RawUnitTuple = [
  string, UnitRole, GodId, number, number, number, number, number, number, number, number, number, number, number
];

const RAW_UNITS: Record<number, RawUnitTuple> = {
  0:  ['Barbarian',            0, -1, 1, 6,  5, 5, 1, 1,   50, 0,  512,  0, 19],
  1:  ['Aviansie',             4, -1, 2, 6, 20, 7, 1, 1,  400, 0,    0,  0, -1],
  2:  ['Gorilla',              1, -1, 2, 4, 20, 3, 1, 1,  250, 0,    0,  0, -1],
  3:  ['Barbarian Spearwoman', 2, -1, 3, 6,  7, 3, 2, 3,  125, 0,  512,  0, 19],
  4:  ['Red Dragon',           4, -1, 5, 6, 40, 7, 1, 2,  750, 2,    0,  0, 11],
  5:  ['TzHaar-Ket',           1, -1, 4, 4, 35, 3, 1, 1,  300, 1,    0,  0, -1],
  6:  ['Dagannoth',            1, -1, 4, 6, 30, 3, 1, 1,  400, 0, 6144,  0, 21],
  7:  ['Portal Mage',          5, -1, 5, 7,  5, 3, 1, 1,  200, 0, 1152,  0, -1],
  8:  ['Paladin',              1,  0, 1, 6, 10, 5, 1, 1,  100, 0,    0,  0, -1],
  9:  ['Saradomin Owl',        4,  0, 1, 6,  5, 7, 1, 1,  100, 0,    0,  0, -1],
  10: ['Monk',                 5,  0, 1, 6, 10, 3, 1, 1,  150, 0,   38,  0,  0],
  11: ['Saradomin Mage',       3,  0, 3, 3, 20, 3, 3, 5,  250, 0,    0,  0, -1],
  12: ['White Knight',         1,  0, 2, 5, 25, 3, 1, 1,  250, 0,    0,  0, -1],
  13: ['Unicorn',              0,  0, 3, 8, 30, 3, 1, 1,  350, 0,    0,  0, -1],
  14: ['Centaur Bowman',       2,  0, 4, 9, 25, 5, 1, 3,  300, 0,    0,  3, -1],
  15: ['Lion',                 1,  0, 3, 4, 40, 3, 1, 1,  350, 0,    0,  3, -1],
  16: ['Saradomin Ranger',     2,  0, 2, 6, 20, 5, 2, 3,  200, 0,    0,  2, -1],
  17: ['Priest',               5,  0, 4, 6, 20, 3, 1, 1,  300, 0, 1030,  4, 22],
  18: ['Icyene',               4,  0, 5, 8, 40, 7, 1, 3,  800, 1,    0,  5, 11],
  19: ['Werewolf',             1,  1, 1, 6, 10, 5, 1, 1,  100, 0,    0,  0, -1],
  20: ['Skeleton',             0,  1, 1, 5, 15, 1, 1, 1,  100, 0,  256,  0, 18],
  21: ['Necromancer',          5,  1, 1, 6, 10, 3, 1, 1,  150, 0,    8,  0,  2],
  22: ['Zamorak Mage',         3,  1, 3, 3, 20, 3, 3, 5,  250, 0,    0,  0, -1],
  23: ['Black Knight',         1,  1, 2, 5, 25, 3, 1, 1,  250, 0,    0,  0, -1],
  24: ['Black Demon',          1,  1, 4, 4, 50, 3, 1, 1,  450, 1,    0,  0, -1],
  25: ['Zamorak Ranger',       2,  1, 2, 6, 20, 5, 2, 3,  200, 0,    0,  2, -1],
  26: ['Hellhound',            0,  1, 3, 8, 30, 3, 1, 1,  350, 0,    0,  3, -1],
  27: ['Sea Slug',             0,  1, 3, 3, 10, 1, 1, 1,  100, 0, 4097,  3,  9],
  28: ['Vyrewatch',            4,  1, 4, 6, 30, 7, 1, 3,  600, 0,    0,  4, 11],
  29: ['Pyrelord',             7,  1, 5, 3, 50, 3, 1, 1,  750, 0,    0,  5, 13],
  30: ['Mounted Terrorbird',   0,  2, 2,10, 15, 5, 1, 1,  200, 0,    0,  0, -1],
  31: ['Wolf',                 0,  2, 1, 8, 10, 5, 1, 1,  150, 0,    0,  0, -1],
  32: ['Druid',                5,  2, 1, 6, 10, 3, 1, 1,  150, 0,   20,  0,  1],
  33: ['Black Guard Dwarf',    1,  2, 2, 4, 20, 3, 1, 1,  175, 0,    0,  0, -1],
  34: ['Dwarf Cannon',         1,  2, 3, 4, 10, 3, 1, 1,  250, 0, 1024,  3, -1],
  35: ['Moss Giant',           1,  2, 4, 4, 40, 5, 1, 1,  400, 1,    0,  0, -1],
  36: ['Void Knight',          1,  2, 2, 6, 25, 5, 1, 1,  250, 0,    0,  2, -1],
  37: ['Battle Tortoise',      1,  2, 4, 3, 45, 5, 1, 1,  400, 1,    0,  4, -1],
  38: ['Glider Gnome',         4,  2, 3,10, 20, 7, 1, 1,  450, 0,    0,  0, -1],
  39: ['Jade Vine',            5,  2, 4, 1,  5, 1, 1, 2,  100, 0, 1025,  4,  8],
  40: ['Ent',                  7,  2, 5, 4, 45, 3, 1, 1,  700, 0,    1,  5, 14],
  41: ['Falcon',               4,  3, 2,10,  5, 7, 1, 1,  150, 0,    0,  0, -1],
  42: ['Black Bear',           0,  3, 1, 5, 15, 3, 1, 1,  150, 0,    0,  0, -1],
  43: ['Elf Songstress',       5,  3, 3, 6, 20, 5, 1, 1,  300, 0,    0, 12,  5],
  44: ['Elf Shieldmaiden',     1,  3, 3, 6, 30, 5, 1, 1,  300, 0,    0,  0, -1],
  45: ['Grenwall',             0,  3, 3, 6,  8, 3, 1, 1,   50, 0,    0, 12, -1],
  46: ['Dire Wolf',            0,  3, 2, 8, 20, 5, 1, 1,  250, 0,    0,  0, -1],
  47: ['Elven Pikemen',        1,  3, 2, 6, 25, 5, 1, 1,  250, 0,    0,  0, -1],
  48: ['Elven Archer',         2,  3, 2, 6, 25, 5, 2, 4,  300, 0,    0,  8, -1],
  49: ['Elf Lord',             1,  3, 4, 6, 40, 5, 1, 1,  400, 0,    0, 16, -1],
  50: ['Elf Lady',             0,  3, 4, 8, 35, 5, 1, 1,  400, 0,    0,  0, -1],
  51: ['Shadow Creature',      1,  3, 5, 6, 25, 3, 1, 1,  750, 0,    1, 20,  7],
  52: ['Goblin',               1,  4, 1, 5,  5, 5, 1, 1,   50, 0,    0,  0, -1],
  53: ['Goblin High Priest',   5,  4, 1, 5, 10, 5, 1, 1,  150, 0,    0,  0,  3],
  54: ['Ogre',                 1,  4, 1, 3, 20, 3, 1, 1,  175, 1,    0,  0, -1],
  55: ['Jogre',                1,  4, 2, 4, 25, 3, 1, 1,  225, 1,    0,  0, -1],
  56: ['Mogre',                1,  4, 4, 4, 30, 3, 1, 1,  300, 1, 4096, 16, 20],
  57: ['Hobgoblin',            1,  4, 2, 6, 15, 4, 1, 1,  150, 0, 2048, 12, 10],
  58: ['Ogre Shaman',          5,  4, 3, 3, 20, 3, 1, 1,  300, 1,    0, 12, 16],
  59: ['Cyclops',              1,  4, 3, 3, 40, 5, 1, 1,  500, 1,    0,  0,  4],
  60: ['Ork',                  1,  4, 4, 5, 30, 5, 1, 1,  275, 0,    0,  0, -1],
  61: ['Ogress',               1,  4, 3, 7, 20, 3, 1, 1,  200, 1,    0, 12, -1],
  62: ['Ourg',                 7,  4, 5, 3, 55, 5, 1, 1,  800, 2,    0, 20, 12],
  63: ['Kalphite Queen',       5,  5, 4, 3, 50, 4, 1, 1,  600, 2,    0, 16, 17],
  64: ['Jackal',               0,  5, 1, 6, 15, 3, 1, 1,  150, 0,    0,  0, -1],
  65: ['Mummy',                1,  5, 3, 3, 35, 2, 1, 1,  300, 0,  320,  0, 18],
  66: ['Locust',               4,  5, 2, 7, 10, 7, 1, 1,  200, 0,   65,  8,  6],
  67: ['Bedabin Nomad',        2,  5, 2, 6, 20, 7, 2, 3,  200, 0,    0,  0, -1],
  68: ['Menaphite Thug',       1,  5, 1, 6, 10, 3, 1, 1,  100, 0,    0,  0, -1],
  69: ['Warrior of Icthlarin', 1,  5, 2, 6, 25, 5, 1, 1,  250, 0,    0,  8, -1],
  70: ['Crocodile',            0,  5, 1, 3, 20, 3, 1, 1,  200, 0, 4096,  0, 20],
  71: ['Scabarite Mage',       3,  5, 3, 4, 30, 5, 3, 5,  450, 0,   64, 12,  6],
  72: ['Sphinx',               5,  5, 4, 6, 25, 4, 1, 1,  350, 1,    1,  0, -1],
  73: ['Elemental of Elidinis',7,  5, 5, 3, 45, 5, 1, 1,  700, 1,    1, 20, 15],
  74: ['King Black Dragon',    4, -1, 5, 6, 99, 7, 1, 3, 2000, 2,    0,  0, 11],
  75: ['Dwarf Cannon (Deployed)',2,2, 3, 4, 20, 3, 2, 7,  250, 0, 1024,  3, -1],
  81: ['Blue Dragon',          4, -1, 5, 6, 40, 7, 1, 2,  750, 2,    0,  0, 11],
  82: ['Ahrim',                3,  0, 3, 3, 30, 3, 3, 5,  250, 2,    0,  0, -1],
  83: ['Dharok',               1,  2, 2, 6, 40, 5, 1, 1,  250, 2,    0,  2, -1],
  84: ['Guthan',               1,  0, 2, 6, 45, 5, 1, 1,  250, 2,    0,  0, -1],
  85: ['Karil',                2,  0, 2, 6, 30, 5, 2, 3,  200, 2,    0,  2, -1],
  86: ['Torag',                1,  2, 2, 6, 45, 5, 1, 1,  250, 2,    0,  2, -1],
  87: ['Verac',                1,  0, 4, 5, 30, 5, 1, 1,  275, 2,    0,  0, -1],
  88: ['Zemouregal',           5,  1, 1, 6, 30, 3, 1, 1,  150, 2,    8,  0,  2],
};

const ABILITY_META: Record<number, { name: string; desc: string }> = {
  0:  { name: 'Heal & Bury Bones', desc: 'Heals adjacent allies +3 str/turn and buries adjacent Bones (+1 permanent max str).' },
  1:  { name: "Nature's Might", desc: 'Passively grants +5 bonus strength to adjacent allies each turn (decays -1/turn) and cures poison & curses.' },
  2:  { name: 'Reanimate Dead', desc: 'Automatically raises adjacent Bones into free Skeletons and restores HP lost to passive Undead Decay on adjacent Skeletons (does not heal battle damage).' },
  3:  { name: 'Confuse Aura', desc: 'Strips all terrain defense bonuses from enemies within 2 tiles.' },
  4:  { name: 'Paralyzing Gaze', desc: 'Paralyzes enemies within 2 tiles for 1 turn (2-turn cooldown).' },
  5:  { name: 'Battle Hymn', desc: 'Blesses adjacent allies (+20% damage).' },
  6:  { name: 'Desert Swarm', desc: 'Desert-hardened fighter forged in the Kharidian sands.' },
  7:  { name: 'Shadow Cloak', desc: 'Phases through cover, ignoring 50% of the target\'s terrain defense bonus.' },
  8:  { name: 'Root Snare', desc: 'Lashes enemies from 1–2 tiles away and entangles targets on hit for 1 turn.' },
  9:  { name: 'Brainwash', desc: 'Converts weakened non-boss enemies (≤ 4 HP) to your side on hit.' },
  10: { name: 'Anti-Air Spear', desc: 'Ground warrior capable of intercepting Flying units with 90% Strong advantage.' },
  11: { name: 'Dragonfire', desc: 'Scorches target from range, ignoring terrain defense.' },
  12: { name: 'Earthshaker', desc: 'Crushes Mountains into Open Plains when stepping onto them and breaches Fortress Walls.' },
  13: { name: 'Inferno', desc: 'Deals 20% splash flame damage to enemies adjacent to the target.' },
  14: { name: 'Root Mend', desc: 'Regenerates +4 strength at the start of every turn.' },
  15: { name: 'Tidal Grace', desc: 'Regenerates +3 strength at the start of every turn on River or Sea tiles.' },
  16: { name: 'Smoke Cloud', desc: 'Creates a 3×3 smoke screen for 2 turns that blocks ranged attacks into or out of smoked tiles.' },
  17: { name: 'Chitin Armor', desc: 'Takes 15% reduced damage from all strikes.' },
  18: { name: 'Undead Decay', desc: 'Loses 1 strength per turn unless healed by an adjacent Necromancer.' },
  20: { name: 'Amphibious', desc: 'Crosses rivers and sea tiles effortlessly.' },
  21: { name: 'Spined Volley', desc: 'Amphibious warrior that intercepts Flying units with 90% Strong advantage.' },
  22: { name: 'Divine Grace', desc: 'Heals adjacent allies and removes curses.' },
};

export const UNITS: Record<number, UnitDef> = Object.fromEntries(
  Object.entries(RAW_UNITS).map(([id, r]) => {
    const ab = ABILITY_META[r[13]];
    return [
      Number(id),
      {
        id: Number(id),
        name: r[0],
        role: r[1],
        god: r[2],
        level: r[3],
        speed: r[4],
        maxStr: r[5],
        vision: r[6],
        minRange: r[7],
        maxRange: r[8],
        cost: r[9],
        size: r[10],
        flags: r[11],
        rankReq: r[12],
        abilityId: r[13],
        abilityName: ab?.name,
        abilityDesc: ab?.desc,
      },
    ];
  }),
);

export function getUnitDef(id: number): UnitDef {
  return UNITS[id] ?? UNITS[UNIT_ID.GOBLIN];
}

/** Authentic AoG: only units with CAPTURES_STRUCTURES (Barbarian, Barbarian Spearwoman) can capture structures. */
export function canUnitCapture(defOrId: UnitDef | number): boolean {
  const def = typeof defOrId === 'number' ? getUnitDef(defOrId) : defOrId;
  return (def.flags & UNIT_CAPABILITY.CAPTURES_STRUCTURES) !== 0;
}

/** Authentic AoG: Flying units can only be targeted by Ranged, Mages, Flyers, Anti-Air (Hobgoblin, Dagannoth), or Deployed Cannons. */
export function canUnitHitFlying(defOrId: UnitDef | number): boolean {
  const def = typeof defOrId === 'number' ? getUnitDef(defOrId) : defOrId;
  return (
    def.role === ROLES.RANGED ||
    def.role === ROLES.MAGE ||
    def.role === ROLES.FLYING ||
    (def.flags & UNIT_CAPABILITY.ANTI_AIR) !== 0 ||
    def.id === UNIT_ID.DWARF_CANNON_DEPLOYED
  );
}
