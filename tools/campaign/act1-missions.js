import { buildMapFromSpec, createCanvas } from '../map-builder/ascii-map.js';
import { THEMES } from '../data/terrain.js';
import { UNIT } from '../data/units.js';
import { TRINKET } from '../data/trinkets.js';

/**
 * Act 1 (Missions 1–6, Difficulty 1–2): Uniting Bandos's tribes and breaking border garrisons.
 */
export function buildAct1Missions() {
  // 1. [id=7] Tribal Reckoning (20x20 Plains, START — ngb undefined)
  const m7 = (() => {
    const c = createCanvas(20, 20, '.');
    c.line(0, 10, 19, 10, '~');
    c.blob(3, 6, 2, 1.5, 'T').blob(16, 14, 2, 1.5, 'T').blob(10, 5, 1.5, 1, '^');
    c.line(2, 17, 5, 10, ':').line(5, 10, 10, 9, ':').line(14, 10, 17, 2, ':');
    c.set(5, 10, '=').set(14, 10, '=');
    c.set(2, 17, 'P').set(17, 2, 'P').set(10, 9, 'O').set(5, 14, 'V').set(14, 6, 'V').set(16, 16, 'V');
    return {
      meta: {
        id: 7, mid: 7, name: 'Tribal Reckoning', df: 1, w: 20, h: 20, mpt: THEMES.PLAINS, mpsz: 0, pos: 0, flg: 0,
        ptc: [-1, 0], rwd: [UNIT.OGRE], tr: -1, mbr: 3, gt: 12, gd: 100, ach: -1, song: 0,
        dsc: 'Generals Bentnoze and Wartface refuse to bow to Bandos! Seize the river bridges and crush the goblin rebels to win the Ogres to your banner.',
      },
      map: buildMapFromSpec({
        name: 'Tribal Reckoning', w: 20, h: 20, theme: THEMES.PLAINS, rows: c.rows(),
        owners: [{ x: 2, y: 17, own: 0 }, { x: 5, y: 14, own: 0 }, { x: 16, y: 16, own: 0 }, { x: 17, y: 2, own: 1 }, { x: 14, y: 6, own: 1 }],
        units: [
          { x: 3, y: 16, c: UNIT.HOBGOBLIN, o: 0 },
          { x: 4, y: 16, c: UNIT.HOBGOBLIN, o: 0 },
          { x: 4, y: 15, c: UNIT.HOBGOBLIN, o: 0 },
          { x: 3, y: 15, c: UNIT.GOBLIN_PRIEST, o: 0 },
          { x: 2, y: 15, c: UNIT.GOBLIN, o: 0 },
          { x: 15, y: 4, c: UNIT.HOBGOBLIN, o: 1, nm: 'General Bentnoze', str: 18, objective: true },
          { x: 10, y: 9, c: UNIT.OGRE, o: 1, nm: 'General Wartface', str: 22, objective: true, guard: true },
          { x: 14, y: 6, c: UNIT.GOBLIN, o: 1 },
        ],
      }),
    };
  })();

  // 2. [id=3] Goblin's Crossing (20x20 Swamp, df=1)
  const m3 = (() => {
    const c = createCanvas(20, 20, '.');
    c.blob(6, 6, 3, 2, 's').blob(13, 13, 3, 2, 's').line(9, 0, 9, 19, '~');
    c.set(9, 4, '=').set(9, 14, '=').line(2, 14, 17, 14, ':').line(2, 4, 17, 4, ':');
    c.set(2, 16, 'P').set(17, 3, 'P').set(11, 14, 'O').set(6, 12, 'V').set(13, 6, 'V').set(4, 3, 'V');
    return {
      meta: {
        id: 3, mid: 3, name: "Goblin's Crossing", df: 1, w: 20, h: 20, mpt: THEMES.SWAMP, mpsz: 0, pos: 0, flg: 0,
        ngb: [7, 0, 2, 9, 4, 10], ptc: [-1, 1], rwd: [UNIT.JOGRE], tr: TRINKET.WADERS, mbr: 2, gt: 14, gd: 120, ach: -1, song: 1,
        dsc: 'A Saradomin border garrison holds the twin marsh bridges. Use your Goblin High Priest to strip their Watchtower defense and claim the swamp.',
      },
      map: buildMapFromSpec({
        name: "Goblin's Crossing", w: 20, h: 20, theme: THEMES.SWAMP, rows: c.rows(),
        owners: [{ x: 2, y: 16, own: 0 }, { x: 6, y: 12, own: 0 }, { x: 4, y: 3, own: 0 }, { x: 17, y: 3, own: 1 }, { x: 13, y: 6, own: 1 }],
        units: [
          { x: 3, y: 15, c: UNIT.OGRE, o: 0 },
          { x: 4, y: 15, c: UNIT.OGRE, o: 0 },
          { x: 4, y: 16, c: UNIT.HOBGOBLIN, o: 0 },
          { x: 5, y: 16, c: UNIT.GOBLIN_PRIEST, o: 0 },
          { x: 3, y: 14, c: UNIT.BARBARIAN, o: 0 },
          { x: 11, y: 14, c: UNIT.PALADIN, o: 1, guard: true },
          { x: 12, y: 5, c: UNIT.SARA_RANGER, o: 1 },
          { x: 16, y: 3, c: UNIT.PALADIN, o: 1, nm: 'Captain Aldric', str: 20, tnk: TRINKET.STEEL_PLATE, objective: true },
        ],
      }),
    };
  })();

  // 3. [id=2] Barrows Outskirts (20x20 Swamp, df=2)
  const m2 = (() => {
    const c = createCanvas(20, 20, '.');
    c.blob(5, 10, 2.5, 3, 'T').blob(14, 9, 2.5, 3, 'T').blob(10, 15, 2.5, 1.5, 's');
    c.border(13, 1, 18, 5, '#').set(13, 3, 'x').set(15, 5, 'x');
    c.set(2, 17, 'P').set(16, 3, 'P').set(10, 10, 'A').set(4, 5, 'V').set(15, 14, 'V').set(8, 16, 'V');
    return {
      meta: {
        id: 2, mid: 2, name: 'Barrows Outskirts', df: 2, w: 20, h: 20, mpt: THEMES.SWAMP, mpsz: 0, pos: 0, flg: 0,
        ngb: [7, 5, 1, 9, 3], ptc: [-1, 2], rwd: [UNIT.SPEARWOMAN], tr: -1, mbr: 2, gt: 15, gd: 160, ach: -1, song: 2,
        dsc: 'Torag the Corrupted leads an undead vanguard from a ruined wall-fort! Break his Necromancers before the rotting horde overwhelms the center Temple.',
      },
      map: buildMapFromSpec({
        name: 'Barrows Outskirts', w: 20, h: 20, theme: THEMES.SWAMP, rows: c.rows(),
        owners: [{ x: 2, y: 17, own: 0 }, { x: 8, y: 16, own: 0 }, { x: 16, y: 3, own: 1 }],
        units: [
          { x: 3, y: 16, c: UNIT.OGRE, o: 0 },
          { x: 4, y: 17, c: UNIT.HOBGOBLIN, o: 0 },
          { x: 3, y: 17, c: UNIT.HOBGOBLIN, o: 0 },
          { x: 2, y: 15, c: UNIT.GOBLIN_PRIEST, o: 0 },
          { x: 10, y: 10, c: UNIT.SKELETON, o: 1 },
          { x: 12, y: 7, c: UNIT.NECROMANCER, o: 1 },
          { x: 14, y: 4, c: UNIT.WEREWOLF, o: 1 },
          { x: 15, y: 3, c: UNIT.TORAG, o: 1, nm: 'Torag the Corrupted', str: 34, tnk: TRINKET.STEEL_PLATE, objective: true, guard: true },
        ],
      }),
    };
  })();

  // 4. [id=9] Misty Hollows (30x30 Swamp, df=2)
  const m9 = (() => {
    const c = createCanvas(30, 30, '.');
    c.blob(8, 15, 4, 3, 'T').blob(21, 14, 4, 3, 'T').blob(15, 8, 3, 2, '^').blob(15, 22, 3, 2, 's');
    c.line(3, 26, 15, 15, ':').line(15, 15, 26, 3, ':');
    c.set(3, 26, 'P').set(26, 3, 'P').set(15, 15, 'P').set(6, 19, 'V').set(23, 10, 'V').set(12, 13, 'O').set(18, 17, 'O');
    return {
      meta: {
        id: 9, mid: 9, name: 'Misty Hollows', df: 2, w: 30, h: 30, mpt: THEMES.SWAMP, mpsz: 0, pos: 0, flg: 0,
        ngb: [3, 11, 10, 2], ptc: [-1, 3], rwd: [UNIT.OGRESS], tr: -1, mbr: 2, gt: 18, gd: 220, ach: -1, song: 1,
        dsc: 'Saradomin Rangers and Owls control the twin watchtowers around the Hollows Portal. Contest the center portal early and watch the skies!',
      },
      map: buildMapFromSpec({
        name: 'Misty Hollows', w: 30, h: 30, theme: THEMES.SWAMP, rows: c.rows(),
        owners: [{ x: 3, y: 26, own: 0 }, { x: 6, y: 19, own: 0 }, { x: 26, y: 3, own: 1 }, { x: 23, y: 10, own: 1 }],
        units: [
          { x: 4, y: 25, c: UNIT.OGRE, o: 0 },
          { x: 4, y: 26, c: UNIT.OGRE, o: 0 },
          { x: 5, y: 26, c: UNIT.JOGRE, o: 0 },
          { x: 3, y: 24, c: UNIT.SPEARWOMAN, o: 0 },
          { x: 5, y: 24, c: UNIT.GOBLIN_PRIEST, o: 0 },
          { x: 6, y: 25, c: UNIT.HOBGOBLIN, o: 0 },
          { x: 18, y: 17, c: UNIT.SARA_RANGER, o: 1, guard: true },
          { x: 20, y: 11, c: UNIT.OWL, o: 1 },
          { x: 22, y: 8, c: UNIT.WHITE_KNIGHT, o: 1, nm: 'Sir Gareth', str: 26, objective: true },
          { x: 25, y: 4, c: UNIT.PALADIN, o: 1 },
          { x: 24, y: 5, c: UNIT.SARA_RANGER, o: 1 },
        ],
      }),
    };
  })();

  // 5. [id=5] Isafdar Ambush (30x30 Plains, df=2)
  const m5 = (() => {
    const c = createCanvas(30, 30, '.');
    c.blob(7, 9, 4, 4, 'T').blob(20, 12, 5, 4, 'T').blob(13, 21, 4, 3, 'T');
    c.line(0, 15, 29, 15, '~').set(7, 15, '=').rect(14, 15, 16, 15, '=').set(23, 15, '=');
    c.set(3, 26, 'P').set(7, 17, 'P').set(26, 3, 'P').set(15, 8, 'A').set(8, 23, 'V').set(22, 23, 'V').set(22, 7, 'V').set(15, 13, 'O');
    return {
      meta: {
        id: 5, mid: 5, name: 'Isafdar Ambush', df: 2, w: 30, h: 30, mpt: THEMES.PLAINS, mpsz: 0, pos: 0, flg: 0,
        ngb: [2, 1], ptc: [-1, 4], rwd: [UNIT.OGRE_SHAMAN], tr: -1, mbr: 3, gt: 18, gd: 240, ach: -1, song: 3,
        dsc: 'Seren Elves led by Captain Islwyn hold three bridges into the sacred woods. Elven Archers outrange ordinary troops—use fast flankers and High Priests!',
      },
      map: buildMapFromSpec({
        name: 'Isafdar Ambush', w: 30, h: 30, theme: THEMES.PLAINS, rows: c.rows(),
        owners: [{ x: 3, y: 26, own: 0 }, { x: 8, y: 23, own: 0 }, { x: 22, y: 23, own: 0 }, { x: 26, y: 3, own: 1 }, { x: 22, y: 7, own: 1 }],
        units: [
          { x: 4, y: 25, c: UNIT.JOGRE, o: 0 },
          { x: 5, y: 25, c: UNIT.JOGRE, o: 0 },
          { x: 5, y: 24, c: UNIT.OGRESS, o: 0 },
          { x: 6, y: 24, c: UNIT.OGRESS, o: 0 },
          { x: 4, y: 24, c: UNIT.HOBGOBLIN, o: 0 },
          { x: 3, y: 24, c: UNIT.SPEARWOMAN, o: 0 },
          { x: 6, y: 26, c: UNIT.GOBLIN_PRIEST, o: 0 },
          { x: 15, y: 13, c: UNIT.ELF_ARCHER, o: 1 },
          { x: 16, y: 11, c: UNIT.ELF_PIKEMEN, o: 1 },
          { x: 15, y: 10, c: UNIT.ELF_ARCHER, o: 1, nm: 'Captain Islwyn', str: 24, tnk: TRINKET.LONGBOW, objective: true, guard: true },
          { x: 22, y: 7,  c: UNIT.FALCON, o: 1 },
        ],
      }),
    };
  })();

  // 6. [id=1] Dwarven Tollgate (20x20 Ice, df=2)
  const m1 = (() => {
    const c = createCanvas(20, 20, '.');
    c.rect(0, 7, 19, 8, '^').rect(4, 7, 6, 8, ':').rect(13, 7, 15, 8, ':');
    c.rect(10, 1, 18, 4, '.');
    c.set(2, 17, 'P').set(17, 2, 'P').set(5, 7, 'O').set(14, 7, 'O').set(3, 12, 'V').set(16, 11, 'V');
    return {
      meta: {
        id: 1, mid: 1, name: 'Dwarven Tollgate', df: 2, w: 20, h: 20, mpt: THEMES.ICE, mpsz: 0, pos: 0, flg: 0,
        ngb: [2, 5, 6], ptc: [-1, 5], rwd: [UNIT.CANNON], tr: -1, mbr: 3, gt: 15, gd: 180, ach: -1, song: 4,
        dsc: 'Black Guard Dwarves and a deployed Multicannon block the twin Ice Mountain passes! Split your assault across both passes to overrun the cannon.',
      },
      map: buildMapFromSpec({
        name: 'Dwarven Tollgate', w: 20, h: 20, theme: THEMES.ICE, rows: c.rows(),
        owners: [{ x: 2, y: 17, own: 0 }, { x: 3, y: 12, own: 0 }, { x: 17, y: 2, own: 1 }],
        units: [
          { x: 3, y: 16, c: UNIT.OGRE, o: 0 },
          { x: 4, y: 16, c: UNIT.JOGRE, o: 0 },
          { x: 5, y: 16, c: UNIT.HOBGOBLIN, o: 0 },
          { x: 3, y: 15, c: UNIT.GOBLIN_PRIEST, o: 0 },
          { x: 14, y: 7, c: UNIT.DWARF, o: 1, guard: true },
          { x: 5, y: 7, c: UNIT.DWARF, o: 1, guard: true },
          { x: 12, y: 4, c: UNIT.CANNON_DEPLOYED, o: 1, nm: 'Nulodion Cannon', str: 24, guard: true },
          { x: 16, y: 3, c: UNIT.DWARF, o: 1, nm: 'Commander Veldaban', str: 30, tnk: TRINKET.GRANITE_ARMOUR, objective: true },
        ],
      }),
    };
  })();

  return [m7, m3, m2, m9, m5, m1];
}
