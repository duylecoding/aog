import { buildMapFromSpec, createCanvas } from '../map-builder/ascii-map.js';
import { THEMES } from '../data/terrain.js';
import { UNIT } from '../data/units.js';
import { TRINKET, MISSION_FLAGS } from '../data/trinkets.js';

/**
 * Act 3 (Missions 13–17, Difficulty 4–5): Dragonfire, God Wars Generals, and the Seat of War.
 */
export function buildAct3Missions() {
  // 13. [id=14] Dragonfire Peak (30x30 Burnt, df=4 — Elvarg & Vorkath!)
  const m14 = (() => {
    const c = createCanvas(30, 30, '.');
    c.blob(8, 8, 4, 3, '^').blob(21, 18, 4, 3, '^').blob(15, 14, 3, 2, '^');
    c.line(3, 26, 12, 16, ':').line(12, 16, 26, 3, ':').line(3, 26, 25, 25, ':');
    c.set(3, 26, 'P').set(26, 3, 'P').set(12, 16, 'P').set(7, 21, 'V').set(22, 9, 'V').set(11, 14, 'O').set(19, 12, 'O');
    return {
      meta: {
        id: 14, mid: 14, name: 'Dragonfire Peak', df: 4, w: 30, h: 30, mpt: THEMES.BURNT, mpsz: 0, pos: 0, flg: 0,
        ngb: [11], ptc: [-1, 14], rwd: [UNIT.RED_DRAGON, UNIT.PORTAL_MAGE], tr: -1, mbr: 4, gt: 22, gd: 500, ach: -1, song: 6,
        dsc: 'Elvarg and Vorkath nest atop Dragonfire Peak! Dragons soar over mountains—deploy Aviansies, Dwarf Cannons, and Cyclopes to ground both wyrms.',
      },
      map: buildMapFromSpec({
        name: 'Dragonfire Peak', w: 30, h: 30, theme: THEMES.BURNT, rows: c.rows(),
        owners: [{ x: 3, y: 26, own: 0 }, { x: 7, y: 21, own: 0 }, { x: 12, y: 16, own: 0 }, { x: 26, y: 3, own: 1 }, { x: 22, y: 9, own: 1 }],
        units: [
          { x: 4, y: 25, c: UNIT.CYCLOPS, o: 0 },
          { x: 5, y: 25, c: UNIT.TZHAAR_KET, o: 0 },
          { x: 4, y: 24, c: UNIT.AVIANSIE, o: 0 },
          { x: 5, y: 24, c: UNIT.AVIANSIE, o: 0 },
          { x: 6, y: 25, c: UNIT.CANNON, o: 0 },
          { x: 5, y: 26, c: UNIT.OGRE_SHAMAN, o: 0 },
          { x: 3, y: 24, c: UNIT.SPEARWOMAN, o: 0 },
          { x: 19, y: 12, c: UNIT.ZAM_MAGE, o: 1, guard: true },
          { x: 17, y: 10, c: UNIT.RED_DRAGON, o: 1, nm: 'Elvarg', str: 44, tnk: TRINKET.HEAVY_DHIDE, objective: true },
          { x: 21, y: 8,  c: UNIT.BLUE_DRAGON, o: 1, nm: 'Vorkath', str: 46, tnk: TRINKET.WINGED_DHIDE, objective: true },
        ],
      }),
    };
  })();

  // 14. [id=4] Crossing the Forinthry (40x40 Burnt, df=4 — Zemouregal Host!)
  const m4 = (() => {
    const c = createCanvas(40, 40, '.');
    c.line(0, 20, 39, 20, '~').rect(8, 20, 9, 20, '=').rect(20, 20, 21, 20, '=').rect(31, 20, 32, 20, '=');
    c.rect(25, 2, 37, 11, '#').rect(26, 3, 36, 10, '.').set(25, 6, 'x').set(25, 7, 'x').set(31, 11, 'x').set(32, 11, 'x');
    c.blob(14, 12, 3, 2, 'T').blob(12, 29, 3, 2, 'T');
    c.set(4, 35, 'P').set(14, 34, 'P').set(34, 5, 'P').set(28, 7, 'P').set(20, 17, 'O').set(9, 24, 'V').set(31, 24, 'V').set(20, 29, 'V');
    return {
      meta: {
        id: 4, mid: 4, name: 'Crossing the Forinthry', df: 4, w: 40, h: 40, mpt: THEMES.BURNT, mpsz: 0, pos: 0, flg: 0,
        ngb: [3, 0, 10, 8], ptc: [-1, 15], rwd: [UNIT.OURG], tr: TRINKET.FIRE_RAIN, mbr: 5, gt: 26, gd: 560, ach: -1, song: 7,
        dsc: 'Zemouregal fortifies the northern banks of the Forinthry with Black Demons and Vyrewatch! Cross the bridges, breach his citadel, and unlock the mighty Ourg.',
      },
      map: buildMapFromSpec({
        name: 'Crossing the Forinthry', w: 40, h: 40, theme: THEMES.BURNT, rows: c.rows(),
        owners: [
          { x: 4, y: 35, own: 0 }, { x: 14, y: 34, own: 0 }, { x: 9, y: 24, own: 0 },
          { x: 34, y: 5, own: 1 }, { x: 28, y: 7, own: 1 }, { x: 31, y: 24, own: 1 },
        ],
        units: [
          { x: 5, y: 34, c: UNIT.CYCLOPS, o: 0 },
          { x: 6, y: 34, c: UNIT.TZHAAR_KET, o: 0 },
          { x: 13, y: 33, c: UNIT.ORK, o: 0 },
          { x: 15, y: 33, c: UNIT.DAGANNOTH, o: 0 },
          { x: 14, y: 32, c: UNIT.AVIANSIE, o: 0 },
          { x: 6, y: 35, c: UNIT.OGRE_SHAMAN, o: 0 },
          { x: 20, y: 17, c: UNIT.BLACK_KNIGHT, o: 1, guard: true },
          { x: 24, y: 14, c: UNIT.BLACK_DEMON, o: 1 },
          { x: 29, y: 10, c: UNIT.VYREWATCH, o: 1 },
          { x: 31, y: 7,  c: UNIT.BLACK_DEMON, o: 1 },
          { x: 33, y: 6,  c: UNIT.ZEMOUREGAL, o: 1, nm: 'Zemouregal', str: 52, tnk: TRINKET.POISONED_BLADE, objective: true, guard: true },
        ],
      }),
    };
  })();

  // 15. [id=0] Kree'arra's Eyrie (20x20 Ice, df=5 — FIXED-ARMY TACTICAL PUZZLE!)
  const m0 = (() => {
    const c = createCanvas(20, 20, '.');
    c.blob(4, 9, 2, 3, '^').blob(15, 10, 2, 3, '^').line(0, 12, 19, 12, '~').set(7, 12, '=').set(12, 12, '=');
    c.set(10, 4, 'A').set(8, 6, 'O').set(12, 6, 'O').set(10, 15, 'V');
    return {
      meta: {
        id: 0, mid: 0, name: "Kree'arra's Eyrie", df: 5, w: 20, h: 20, mpt: THEMES.ICE, mpsz: 0, pos: 0, flg: MISSION_FLAGS.FIXED_ARMY,
        ngb: [3, 4], ptc: [-1, 16], rwd: [UNIT.BLUE_DRAGON], tr: -1, mbr: 0, gt: 14, gd: 420, ach: -1, song: 8,
        dsc: 'Fixed-Army Tactical Trial! No portals—command an elite strike force to slay Armadyl\'s General Kree\'arra and Wingman Skree on their frozen peaks.',
      },
      map: buildMapFromSpec({
        name: "Kree'arra's Eyrie", w: 20, h: 20, theme: THEMES.ICE, rows: c.rows(),
        owners: [{ x: 10, y: 15, own: 0 }],
        units: [
          { x: 9,  y: 16, c: UNIT.OURG, o: 0, nm: 'Graardor Vanguard', str: 56 },
          { x: 8,  y: 15, c: UNIT.CANNON, o: 0 },
          { x: 12, y: 15, c: UNIT.AVIANSIE, o: 0 },
          { x: 9,  y: 14, c: UNIT.ORK, o: 0 },
          { x: 11, y: 14, c: UNIT.GOBLIN_PRIEST, o: 0 },
          { x: 7,  y: 14, c: UNIT.SPEARWOMAN, o: 0 },
          { x: 10, y: 5,  c: UNIT.AVIANSIE, o: 1, nm: "Kree'arra", str: 54, tnk: TRINKET.RAZORED_TALONS, objective: true, guard: true },
          { x: 8,  y: 6,  c: UNIT.AVIANSIE, o: 1, nm: 'Wingman Skree', str: 30, objective: true },
          { x: 12, y: 6,  c: UNIT.AVIANSIE, o: 1, nm: 'Flockleader Geerin', str: 28 },
          { x: 7,  y: 11, c: UNIT.WHITE_KNIGHT, o: 1 },
          { x: 12, y: 11, c: UNIT.CENTAUR, o: 1 },
          { x: 9,  y: 6,  c: UNIT.SARA_RANGER, o: 1 },
        ],
      }),
    };
  })();

  // 16. [id=13] Saradomin's Bastion (40x40 Plains, df=5 — Commander Zilyana!)
  const m13 = (() => {
    const c = createCanvas(40, 40, '.');
    c.rect(24, 2, 37, 15, '#').rect(25, 3, 36, 14, '.');
    c.rect(24, 6, 24, 13, 'x').rect(26, 15, 34, 15, 'x');
    c.line(0, 22, 39, 22, '~').rect(10, 22, 11, 22, '=').rect(28, 22, 29, 22, '=');
    c.blob(16, 14, 3, 3, 'T').blob(8, 12, 3, 2, '^');
    c.set(4, 35, 'P').set(16, 35, 'P').set(20, 26, 'P').set(34, 5, 'P').set(28, 11, 'V');
    c.set(10, 28, 'V').set(28, 28, 'V').set(18, 18, 'O').set(32, 8, 'A');
    return {
      meta: {
        id: 13, mid: 13, name: "Saradomin's Bastion", df: 5, w: 40, h: 40, mpt: THEMES.PLAINS, mpsz: 0, pos: 0, flg: 0,
        ngb: [12], ptc: [-1, 17], rwd: [UNIT.KBD], tr: -1, mbr: 5, gt: 28, gd: 640, ach: -1, song: 7,
        dsc: 'Commander Zilyana leads Saradomin\'s finest Icyene, Centaurs, and Mages behind the Bastion walls! Shatter her defense to claim the King Black Dragon!',
      },
      map: buildMapFromSpec({
        name: "Saradomin's Bastion", w: 40, h: 40, theme: THEMES.PLAINS, rows: c.rows(),
        owners: [
          { x: 4, y: 35, own: 0 }, { x: 16, y: 35, own: 0 }, { x: 20, y: 26, own: 0 }, { x: 10, y: 28, own: 0 },
          { x: 34, y: 5, own: 1 }, { x: 28, y: 11, own: 1 }, { x: 28, y: 28, own: 1 },
        ],
        units: [
          { x: 5,  y: 34, c: UNIT.OURG, o: 0 },
          { x: 6,  y: 34, c: UNIT.RED_DRAGON, o: 0 },
          { x: 7,  y: 34, c: UNIT.BLUE_DRAGON, o: 0 },
          { x: 15, y: 34, c: UNIT.CYCLOPS, o: 0 },
          { x: 17, y: 34, c: UNIT.TZHAAR_KET, o: 0 },
          { x: 20, y: 25, c: UNIT.ORK, o: 0 },
          { x: 19, y: 25, c: UNIT.GOBLIN_PRIEST, o: 0 },
          { x: 16, y: 33, c: UNIT.AVIANSIE, o: 0 },
          { x: 14, y: 34, c: UNIT.OGRE_SHAMAN, o: 0 },
          { x: 18, y: 18, c: UNIT.SARA_MAGE, o: 1 },
          { x: 25, y: 14, c: UNIT.WHITE_KNIGHT, o: 1 },
          { x: 27, y: 13, c: UNIT.WHITE_KNIGHT, o: 1, nm: 'Starlight', str: 24 },
          { x: 27, y: 10, c: UNIT.CENTAUR, o: 1 },
          { x: 33, y: 8,  c: UNIT.PRIEST, o: 1 },
          { x: 28, y: 13, c: UNIT.ICYENE, o: 1, nm: 'Commander Zilyana', str: 38, tnk: TRINKET.BLESSED_RUNE, objective: true, guard: true },
        ],
      }),
    };
  })();

  // 17. [id=8] God Wars: Seat of War (40x40 Ice, df=5 — GRAND 3-WAY FINALE!)
  const m8 = (() => {
    const c = createCanvas(40, 40, '.');
    c.blob(10, 19, 3, 4, '^').blob(29, 19, 3, 4, '^').blob(19, 10, 4, 2, '^').blob(19, 29, 4, 2, '^');
    c.line(4, 35, 20, 20, ':').line(35, 4, 20, 20, ':').line(4, 4, 20, 20, ':');
    c.set(4, 35, 'P').set(10, 35, 'P').set(35, 4, 'P').set(4, 4, 'P').set(20, 20, 'A');
    c.set(16, 20, 'O').set(24, 20, 'O').set(20, 16, 'O').set(20, 24, 'O');
    c.set(14, 32, 'V').set(26, 8, 'V').set(12, 12, 'V').set(28, 30, 'V');
    return {
      meta: {
        id: 8, mid: 8, name: 'God Wars: Seat of War', df: 5, w: 40, h: 40, mpt: THEMES.ICE, mpsz: 0, pos: 0, flg: 0,
        ngb: [4], ptc: [-1, 18, 19], rwd: [UNIT.KALPHITE_QUEEN], tr: -1, mbr: 6, gt: 30, gd: 800, ach: -1, song: 8,
        dsc: 'The frozen God Wars Dungeon! Unleash General Graardor and the King Black Dragon against K\'ril Tsutsaroth and the Saradomin-Seren Coalition!',
      },
      map: buildMapFromSpec({
        name: 'God Wars: Seat of War', w: 40, h: 40, theme: THEMES.ICE, rows: c.rows(), nump: 2,
        owners: [
          { x: 4, y: 35, own: 0 }, { x: 10, y: 35, own: 0 }, { x: 14, y: 32, own: 0 },
          { x: 35, y: 4, own: 1 }, { x: 26, y: 8, own: 1 },
          { x: 4, y: 4, own: 2 }, { x: 12, y: 12, own: 2 },
        ],
        units: [
          { x: 5,  y: 34, c: UNIT.OURG, o: 0, nm: 'General Graardor', str: 60, tnk: TRINKET.GRANITE_ARMOUR },
          { x: 10, y: 34, c: UNIT.KBD, o: 0, nm: 'King Black Dragon', str: 75 },
          { x: 7,  y: 34, c: UNIT.RED_DRAGON, o: 0 },
          { x: 16, y: 24, c: UNIT.BLUE_DRAGON, o: 0 },
          { x: 9,  y: 34, c: UNIT.CYCLOPS, o: 0 },
          { x: 6,  y: 33, c: UNIT.TZHAAR_KET, o: 0 },
          { x: 8,  y: 33, c: UNIT.OGRE_SHAMAN, o: 0 },
          { x: 11, y: 34, c: UNIT.AVIANSIE, o: 0 },
          { x: 34, y: 5,  c: UNIT.BLACK_DEMON, o: 1, nm: "K'ril Tsutsaroth", str: 70, tnk: TRINKET.SHADOW_ARMOUR, objective: true, guard: true },
          { x: 32, y: 6,  c: UNIT.PYRELORD, o: 1 },
          { x: 33, y: 7,  c: UNIT.VYREWATCH, o: 1 },
          { x: 31, y: 7,  c: UNIT.ZAM_MAGE, o: 1 },
          { x: 30, y: 6,  c: UNIT.BLACK_DEMON, o: 1 },
          { x: 5,  y: 5,  c: UNIT.ICYENE, o: 2, nm: 'Commander Zilyana', str: 64, tnk: TRINKET.BLESSED_RUNE, objective: true, guard: true },
          { x: 7,  y: 6,  c: UNIT.ELF_LORD, o: 2, nm: 'Lord Iorwerth', str: 50 },
          { x: 6,  y: 7,  c: UNIT.ELF_ARCHER, o: 2 },
          { x: 8,  y: 5,  c: UNIT.CENTAUR, o: 2 },
          { x: 9,  y: 7,  c: UNIT.WHITE_KNIGHT, o: 2 },
        ],
      }),
    };
  })();

  return [m14, m4, m0, m13, m8];
}
