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

  // 2. [id=3] Goblin's Crossing (20x20 Swamp, df=1 — Split Pincer from E/SE vs Rebel Jogre Tribe in NW)
  const m3 = (() => {
    const c = createCanvas(20, 20, '.');
    c.blob(6, 13, 3, 2, 's').blob(13, 6, 3, 2, 's').line(10, 0, 10, 19, '~');
    c.set(10, 5, '=').set(10, 14, '=').line(3, 5, 17, 5, ':').line(3, 14, 17, 14, ':');
    c.set(17, 15, 'P').set(3, 3, 'P').set(8, 5, 'O').set(14, 14, 'V').set(6, 7, 'V').set(15, 3, 'V');
    return {
      meta: {
        id: 3, mid: 3, name: "Goblin's Crossing", df: 1, w: 20, h: 20, mpt: THEMES.SWAMP, mpsz: 0, pos: 0, flg: 0,
        ngb: [7, 0, 2, 9, 4, 10], ptc: [-1, 0], rwd: [UNIT.JOGRE], tr: TRINKET.WADERS, mbr: 2, gt: 14, gd: 120, ach: -1, song: 1,
        dsc: 'The feral Jogre tribe led by Chieftain Grish refuses Bandos’s call! Strike from the eastern marsh with your newly recruited Ogres and break the Jogres to force them into your horde.',
      },
      map: buildMapFromSpec({
        name: "Goblin's Crossing", w: 20, h: 20, theme: THEMES.SWAMP, rows: c.rows(),
        owners: [{ x: 17, y: 15, own: 0 }, { x: 14, y: 14, own: 0 }, { x: 15, y: 3, own: 0 }, { x: 3, y: 3, own: 1 }, { x: 6, y: 7, own: 1 }],
        units: [
          { x: 16, y: 14, c: UNIT.OGRE, o: 0 },
          { x: 15, y: 15, c: UNIT.OGRE, o: 0 },
          { x: 14, y: 5,  c: UNIT.HOBGOBLIN, o: 0 },
          { x: 16, y: 16, c: UNIT.GOBLIN_PRIEST, o: 0 },
          { x: 15, y: 4,  c: UNIT.BARBARIAN, o: 0 },
          { x: 8,  y: 5,  c: UNIT.JOGRE, o: 1, guard: true },
          { x: 7,  y: 8,  c: UNIT.JOGRE, o: 1 },
          { x: 4,  y: 4,  c: UNIT.JOGRE, o: 1, nm: 'Chieftain Grish', str: 24, tnk: TRINKET.STONE_ARMOUR, objective: true },
        ],
      }),
    };
  })();

  // 3. [id=2] Barrows Outskirts (20x20 Swamp, df=2 — Center Temple Breakout vs Torag's NE Ruined Fort)
  const m2 = (() => {
    const c = createCanvas(20, 20, '.');
    c.blob(4, 10, 2.5, 3, 'T').blob(15, 11, 2.5, 3, 'T').blob(9, 16, 2.5, 1.5, 's');
    c.border(13, 1, 18, 5, '#').set(13, 3, 'x').set(15, 5, 'x');
    c.set(8, 12, 'P').set(16, 3, 'P').set(10, 10, 'A').set(4, 5, 'V').set(15, 15, 'V').set(6, 15, 'V');
    return {
      meta: {
        id: 2, mid: 2, name: 'Barrows Outskirts', df: 2, w: 20, h: 20, mpt: THEMES.SWAMP, mpsz: 0, pos: 0, flg: 0,
        ngb: [7, 5, 1, 9, 3], ptc: [-1, 2], rwd: [UNIT.SPEARWOMAN], tr: -1, mbr: 2, gt: 15, gd: 160, ach: -1, song: 2,
        dsc: 'Your warband seized the central swamp Temple, but Torag the Corrupted is marching from his ruined fort! Hold the center, slay his Necromancers, and shatter Torag’s vanguard.',
      },
      map: buildMapFromSpec({
        name: 'Barrows Outskirts', w: 20, h: 20, theme: THEMES.SWAMP, rows: c.rows(),
        owners: [{ x: 8, y: 12, own: 0 }, { x: 10, y: 10, own: 0 }, { x: 6, y: 15, own: 0 }, { x: 16, y: 3, own: 1 }],
        units: [
          { x: 10, y: 10, c: UNIT.OGRE, o: 0 },
          { x: 11, y: 10, c: UNIT.JOGRE, o: 0 },
          { x: 9,  y: 11, c: UNIT.HOBGOBLIN, o: 0 },
          { x: 9,  y: 10, c: UNIT.GOBLIN_PRIEST, o: 0 },
          { x: 12, y: 6,  c: UNIT.SKELETON, o: 1 },
          { x: 13, y: 7,  c: UNIT.NECROMANCER, o: 1 },
          { x: 14, y: 4,  c: UNIT.WEREWOLF, o: 1 },
          { x: 15, y: 3,  c: UNIT.TORAG, o: 1, nm: 'Torag the Corrupted', str: 34, tnk: TRINKET.STEEL_PLATE, objective: true, guard: true },
        ],
      }),
    };
  })();

  // 4. [id=9] Misty Hollows (30x30 Swamp, df=2 — NE-to-SW Assault vs Rebel Ogress Matriarchs & Saradomin Scouts)
  const m9 = (() => {
    const c = createCanvas(30, 30, '.');
    c.blob(8, 15, 4, 3, 'T').blob(21, 14, 4, 3, 'T').blob(15, 8, 3, 2, '^').blob(15, 22, 3, 2, 's');
    c.line(3, 26, 15, 15, ':').line(15, 15, 26, 3, ':');
    c.set(26, 3, 'P').set(3, 26, 'P').set(15, 15, 'P').set(23, 10, 'V').set(6, 19, 'V').set(12, 13, 'O').set(18, 17, 'O');
    return {
      meta: {
        id: 9, mid: 9, name: 'Misty Hollows', df: 2, w: 30, h: 30, mpt: THEMES.SWAMP, mpsz: 0, pos: 0, flg: 0,
        ngb: [3, 11, 10, 2], ptc: [-1, 3], rwd: [UNIT.OGRESS], tr: -1, mbr: 2, gt: 18, gd: 220, ach: -1, song: 1,
        dsc: 'Fierce Ogress Warriors led by Matriarch Kra’goth have struck a truce with Saradomin Scouts on the southern watchtowers! Drive down from the northeast and bend the Ogresses to Bandos’s will.',
      },
      map: buildMapFromSpec({
        name: 'Misty Hollows', w: 30, h: 30, theme: THEMES.SWAMP, rows: c.rows(),
        owners: [{ x: 26, y: 3, own: 0 }, { x: 23, y: 10, own: 0 }, { x: 3, y: 26, own: 1 }, { x: 6, y: 19, own: 1 }],
        units: [
          { x: 25, y: 4,  c: UNIT.OGRE, o: 0 },
          { x: 24, y: 4,  c: UNIT.JOGRE, o: 0 },
          { x: 25, y: 5,  c: UNIT.JOGRE, o: 0 },
          { x: 26, y: 5,  c: UNIT.SPEARWOMAN, o: 0 },
          { x: 24, y: 5,  c: UNIT.GOBLIN_PRIEST, o: 0 },
          { x: 23, y: 6,  c: UNIT.HOBGOBLIN, o: 0 },
          { x: 12, y: 13, c: UNIT.SARA_RANGER, o: 1, guard: true },
          { x: 10, y: 18, c: UNIT.OWL, o: 1 },
          { x: 7,  y: 22, c: UNIT.OGRESS, o: 1, nm: "Matriarch Kra'goth", str: 26, objective: true },
          { x: 5,  y: 24, c: UNIT.OGRESS, o: 1 },
          { x: 6,  y: 25, c: UNIT.SARA_RANGER, o: 1 },
        ],
      }),
    };
  })();

  // 5. [id=5] Isafdar Ambush (30x30 Plains, df=2 — SE-to-NW Raid vs Rebel Ogre Shamans & Elven Allies)
  const m5 = (() => {
    const c = createCanvas(30, 30, '.');
    c.blob(7, 9, 4, 4, 'T').blob(20, 12, 5, 4, 'T').blob(13, 21, 4, 3, 'T');
    c.line(0, 15, 29, 15, '~').set(7, 15, '=').rect(14, 15, 16, 15, '=').set(23, 15, '=');
    c.set(26, 26, 'P').set(22, 17, 'P').set(3, 3, 'P').set(15, 8, 'A').set(22, 23, 'V').set(8, 23, 'V').set(8, 7, 'V').set(15, 13, 'O');
    return {
      meta: {
        id: 5, mid: 5, name: 'Isafdar Ambush', df: 2, w: 30, h: 30, mpt: THEMES.PLAINS, mpsz: 0, pos: 0, flg: 0,
        ngb: [2, 1], ptc: [-1, 4], rwd: [UNIT.OGRE_SHAMAN], tr: -1, mbr: 3, gt: 18, gd: 240, ach: -1, song: 3,
        dsc: 'Heretic Ogre Shamans led by Shaman Skogre fled into the western woods with Elven allies, shrouding the river bridges in smoke! Storm northwest from the marsh and reclaim the Shamans for Bandos.',
      },
      map: buildMapFromSpec({
        name: 'Isafdar Ambush', w: 30, h: 30, theme: THEMES.PLAINS, rows: c.rows(),
        owners: [{ x: 26, y: 26, own: 0 }, { x: 22, y: 23, own: 0 }, { x: 8, y: 23, own: 0 }, { x: 3, y: 3, own: 1 }, { x: 8, y: 7, own: 1 }],
        units: [
          { x: 25, y: 25, c: UNIT.OGRESS, o: 0 },
          { x: 24, y: 25, c: UNIT.OGRESS, o: 0 },
          { x: 25, y: 24, c: UNIT.JOGRE, o: 0 },
          { x: 24, y: 24, c: UNIT.JOGRE, o: 0 },
          { x: 26, y: 24, c: UNIT.HOBGOBLIN, o: 0 },
          { x: 23, y: 25, c: UNIT.SPEARWOMAN, o: 0 },
          { x: 24, y: 26, c: UNIT.GOBLIN_PRIEST, o: 0 },
          { x: 15, y: 13, c: UNIT.ELF_ARCHER, o: 1 },
          { x: 14, y: 11, c: UNIT.OGRE_SHAMAN, o: 1 },
          { x: 8,  y: 8,  c: UNIT.OGRE_SHAMAN, o: 1, nm: 'Shaman Skogre', str: 24, objective: true, guard: true },
          { x: 7,  y: 6,  c: UNIT.FALCON, o: 1 },
        ],
      }),
    };
  })();

  // 6. [id=1] Dwarven Tollgate (20x20 Ice, df=2 — North-to-South Avalanche Siege on Ice Mountain)
  const m1 = (() => {
    const c = createCanvas(20, 20, '.');
    c.rect(0, 10, 19, 11, '^').rect(4, 10, 6, 11, ':').rect(13, 10, 15, 11, ':');
    c.set(10, 2, 'P').set(10, 17, 'P').set(5, 11, 'O').set(14, 11, 'O').set(3, 6, 'V').set(16, 6, 'V');
    return {
      meta: {
        id: 1, mid: 1, name: 'Dwarven Tollgate', df: 2, w: 20, h: 20, mpt: THEMES.ICE, mpsz: 0, pos: 0, flg: 0,
        ngb: [2, 5, 6], ptc: [-1, 5], rwd: [UNIT.CANNON], tr: TRINKET.FORTIFY, mbr: 3, gt: 15, gd: 180, ach: -1, song: 4,
        dsc: 'Commander Veldaban’s Black Guard Dwarves sealed the southern Ice Mountain tollgates with a Multicannon! Crash downhill from the northern ridge using Ogre Shaman smoke to blind the artillery.',
      },
      map: buildMapFromSpec({
        name: 'Dwarven Tollgate', w: 20, h: 20, theme: THEMES.ICE, rows: c.rows(),
        owners: [{ x: 10, y: 2, own: 0 }, { x: 3, y: 6, own: 0 }, { x: 10, y: 17, own: 1 }],
        units: [
          { x: 9,  y: 3,  c: UNIT.OGRE, o: 0 },
          { x: 11, y: 3,  c: UNIT.OGRESS, o: 0 },
          { x: 10, y: 4,  c: UNIT.OGRE_SHAMAN, o: 0 },
          { x: 8,  y: 4,  c: UNIT.JOGRE, o: 0 },
          { x: 12, y: 4,  c: UNIT.HOBGOBLIN, o: 0 },
          { x: 14, y: 11, c: UNIT.DWARF, o: 1, guard: true },
          { x: 5,  y: 11, c: UNIT.DWARF, o: 1, guard: true },
          { x: 11, y: 14, c: UNIT.CANNON_DEPLOYED, o: 1, nm: 'Nulodion Cannon', str: 24, guard: true },
          { x: 10, y: 16, c: UNIT.DWARF, o: 1, nm: 'Commander Veldaban', str: 30, tnk: TRINKET.GRANITE_ARMOUR, objective: true },
        ],
      }),
    };
  })();

  return [m7, m3, m2, m9, m5, m1];
}
