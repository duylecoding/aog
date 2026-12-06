import { buildMapFromSpec, createCanvas } from '../map-builder/ascii-map.js';
import { THEMES } from '../data/terrain.js';
import { UNIT } from '../data/units.js';
import { TRINKET, MISSION_FLAGS } from '../data/trinkets.js';

/**
 * Act 2 (Missions 7–12, Difficulty 3–4): Iconic RuneScape Monster Crusades.
 */
export function buildAct2Missions() {
  // 7. [id=6] Waterbirth Raid (30x30 Ice, df=3, Fog of War)
  const m6 = (() => {
    const c = createCanvas(30, 30, 'W');
    c.blob(6, 23, 5, 5, '.').blob(23, 6, 5, 5, '.').blob(15, 15, 6, 5, '.').blob(6, 7, 4, 4, '.').blob(23, 22, 4, 4, '.');
    // Orthogonal bridges (4-connected for ground units!)
    c.rect(6, 11, 6, 18, '=').rect(10, 7, 18, 7, '=').rect(10, 15, 10, 23, '=').rect(15, 10, 15, 10, '=').rect(15, 6, 18, 6, '=');
    c.rect(15, 6, 15, 11, '=').rect(11, 22, 19, 22, '=').rect(23, 11, 23, 18, '=');
    c.set(4, 24, 'P').set(24, 5, 'P').set(15, 15, 'P').set(6, 7, 'V').set(23, 22, 'V').set(13, 14, 'O');
    return {
      meta: {
        id: 6, mid: 6, name: 'Waterbirth Raid', df: 3, w: 30, h: 30, mpt: THEMES.ICE, mpsz: 0, pos: 0, flg: MISSION_FLAGS.FOG_OF_WAR,
        ngb: [1], ptc: [-1, 6], rwd: [UNIT.DAGANNOTH, UNIT.MOGRE], tr: -1, mbr: 3, gt: 20, gd: 300, ach: -1, song: 4,
        dsc: 'Dense sea fog blankets Waterbirth Island! Amphibious Dagannoths strike from the icy waves—hunt down Dagannoth Rex and claim the island.',
      },
      map: buildMapFromSpec({
        name: 'Waterbirth Raid', w: 30, h: 30, theme: THEMES.ICE, rows: c.rows(),
        owners: [{ x: 4, y: 24, own: 0 }, { x: 6, y: 7, own: 0 }, { x: 24, y: 5, own: 1 }, { x: 23, y: 22, own: 1 }],
        units: [
          { x: 5, y: 23, c: UNIT.JOGRE, o: 0 },
          { x: 6, y: 23, c: UNIT.JOGRE, o: 0 },
          { x: 5, y: 22, c: UNIT.OGRESS, o: 0 },
          { x: 4, y: 22, c: UNIT.CANNON, o: 0 },
          { x: 7, y: 24, c: UNIT.OGRE_SHAMAN, o: 0 },
          { x: 7, y: 22, c: UNIT.GOBLIN_PRIEST, o: 0 },
          { x: 14, y: 15, c: UNIT.SEA_SLUG, o: 1 },
          { x: 18, y: 14, c: UNIT.MOGRE, o: 1 },
          { x: 22, y: 8, c: UNIT.DAGANNOTH, o: 1 },
          { x: 23, y: 6, c: UNIT.DAGANNOTH, o: 1, nm: 'Dagannoth Rex', str: 42, tnk: TRINKET.GRANITE_ARMOUR, objective: true, guard: true },
        ],
      }),
    };
  })();

  // 8. [id=10] Kalphite Nest (30x30 Desert, df=3)
  const m10 = (() => {
    const c = createCanvas(30, 30, '.');
    c.blob(10, 10, 4, 3, '^').blob(20, 20, 4, 3, '^').blob(15, 15, 2, 2, 's');
    c.line(3, 26, 26, 3, ':').line(3, 26, 6, 15, ':').line(26, 3, 23, 15, ':');
    c.set(3, 26, 'P').set(26, 3, 'P').set(6, 14, 'P').set(23, 15, 'P').set(15, 4, 'V').set(14, 25, 'V').set(18, 11, 'O');
    return {
      meta: {
        id: 10, mid: 10, name: 'Kalphite Nest', df: 3, w: 30, h: 30, mpt: THEMES.DESERT, mpsz: 0, pos: 0, flg: 0,
        ngb: [4, 9, 11, 3], ptc: [-1, 7], rwd: [UNIT.ORK], tr: TRINKET.FIRE_SHOWER, mbr: 3, gt: 20, gd: 340, ach: -1, song: 5,
        dsc: 'The Kalphite Queen commands a desert hive backed by Locust swarms and Scabarite Mages! Seize the west oasis portal and bring her chitin down.',
      },
      map: buildMapFromSpec({
        name: 'Kalphite Nest', w: 30, h: 30, theme: THEMES.DESERT, rows: c.rows(),
        owners: [{ x: 3, y: 26, own: 0 }, { x: 14, y: 25, own: 0 }, { x: 26, y: 3, own: 1 }, { x: 23, y: 15, own: 1 }],
        units: [
          { x: 4, y: 25, c: UNIT.JOGRE, o: 0 },
          { x: 5, y: 26, c: UNIT.OGRESS, o: 0 },
          { x: 4, y: 24, c: UNIT.OGRE_SHAMAN, o: 0 },
          { x: 5, y: 24, c: UNIT.SPEARWOMAN, o: 0 },
          { x: 3, y: 24, c: UNIT.HOBGOBLIN, o: 0 },
          { x: 20, y: 12, c: UNIT.LOCUST, o: 1 },
          { x: 18, y: 11, c: UNIT.SCABARITE_MAGE, o: 1, guard: true },
          { x: 23, y: 7, c: UNIT.MUMMY, o: 1 },
          { x: 25, y: 4, c: UNIT.KALPHITE_QUEEN, o: 1, nm: 'The Kalphite Queen', str: 55, tnk: TRINKET.EGG_SAC, objective: true, guard: true },
        ],
      }),
    };
  })();

  // 9. [id=11] TzHaar Caldera (30x30 Burnt, df=3)
  const m11 = (() => {
    const c = createCanvas(30, 30, '.');
    c.rect(10, 10, 19, 19, '#').rect(11, 11, 18, 18, '.');
    c.set(14, 19, 'x').set(15, 19, 'x').set(14, 10, 'x').set(15, 10, 'x').set(10, 14, 'x').set(19, 14, 'x');
    c.blob(5, 14, 2, 3, '^').blob(24, 14, 2, 3, '^');
    c.set(3, 26, 'P').set(26, 3, 'P').set(15, 15, 'A').set(8, 25, 'V').set(21, 4, 'V').set(12, 12, 'O').set(17, 17, 'O');
    return {
      meta: {
        id: 11, mid: 11, name: 'TzHaar Caldera', df: 3, w: 30, h: 30, mpt: THEMES.BURNT, mpsz: 0, pos: 0, flg: 0,
        ngb: [15, 9, 14, 12, 10], ptc: [-1, 8], rwd: [UNIT.TZHAAR_KET], tr: -1, mbr: 4, gt: 20, gd: 360, ach: -1, song: 6,
        dsc: 'Inside the volcanic Fight Caves, TzTok-Jad guards the Obsidian Temple with his TzHaar-Ket! Use the breached caldera gates to flank and focus-fire Jad.',
      },
      map: buildMapFromSpec({
        name: 'TzHaar Caldera', w: 30, h: 30, theme: THEMES.BURNT, rows: c.rows(),
        owners: [{ x: 3, y: 26, own: 0 }, { x: 8, y: 25, own: 0 }, { x: 26, y: 3, own: 1 }, { x: 21, y: 4, own: 1 }],
        units: [
          { x: 4, y: 25, c: UNIT.ORK, o: 0 },
          { x: 5, y: 25, c: UNIT.ORK, o: 0 },
          { x: 6, y: 25, c: UNIT.ORK, o: 0 },
          { x: 4, y: 24, c: UNIT.DAGANNOTH, o: 0 },
          { x: 5, y: 24, c: UNIT.CANNON, o: 0 },
          { x: 6, y: 26, c: UNIT.OGRE_SHAMAN, o: 0 },
          { x: 3, y: 24, c: UNIT.GOBLIN_PRIEST, o: 0 },
          { x: 14, y: 16, c: UNIT.TZHAAR_KET, o: 1 },
          { x: 17, y: 13, c: UNIT.HELLHOUND, o: 1 },
          { x: 22, y: 8, c: UNIT.HELLHOUND, o: 1 },
          { x: 15, y: 15, c: UNIT.TZHAAR_KET, o: 1, nm: 'TzTok-Jad', str: 52, tnk: TRINKET.GRANITE_ARMOUR, objective: true, guard: true },
        ],
      }),
    };
  })();

  // 10. [id=15] Kharidian Oasis (30x30 Desert, df=3, 3-way Free-For-All!)
  const m15 = (() => {
    const c = createCanvas(30, 30, '.');
    c.blob(15, 15, 4, 4, '~').rect(14, 11, 15, 19, '=').rect(11, 14, 19, 15, '=');
    c.blob(9, 7, 2, 1.5, '^').blob(20, 22, 2, 1.5, '^');
    c.set(3, 26, 'P').set(26, 3, 'P').set(26, 26, 'P').set(3, 3, 'P');
    c.set(10, 20, 'V').set(20, 10, 'V').set(20, 20, 'V').set(15, 15, 'A');
    return {
      meta: {
        id: 15, mid: 15, name: 'Kharidian Oasis', df: 3, w: 30, h: 30, mpt: THEMES.DESERT, mpsz: 0, pos: 0, flg: 0,
        ngb: [11, 12, 16], ptc: [-1, 9, 10], rwd: [UNIT.CYCLOPS], tr: TRINKET.BRIDGER, mbr: 3, gt: 22, gd: 400, ach: -1, song: 5,
        dsc: 'Three-way battle! Menaphos Sphinxes and Zamorak Hellhounds clash over the sacred Oasis. Let them bleed each other, then sweep the center!',
      },
      map: buildMapFromSpec({
        name: 'Kharidian Oasis', w: 30, h: 30, theme: THEMES.DESERT, rows: c.rows(), nump: 2,
        owners: [{ x: 3, y: 26, own: 0 }, { x: 10, y: 20, own: 0 }, { x: 26, y: 3, own: 1 }, { x: 26, y: 26, own: 2 }],
        units: [
          { x: 4, y: 25, c: UNIT.ORK, o: 0 },
          { x: 5, y: 25, c: UNIT.TZHAAR_KET, o: 0 },
          { x: 4, y: 24, c: UNIT.DAGANNOTH, o: 0 },
          { x: 6, y: 26, c: UNIT.OGRE_SHAMAN, o: 0 },
          { x: 3, y: 24, c: UNIT.OGRESS, o: 0 },
          { x: 25, y: 5, c: UNIT.SPHINX, o: 1, nm: 'Guardian Sphinx', str: 42, objective: true, guard: true },
          { x: 23, y: 6, c: UNIT.ICTHLARIN_WARRIOR, o: 1 },
          { x: 24, y: 4, c: UNIT.BEDABIN, o: 1 },
          { x: 25, y: 24, c: UNIT.BLACK_KNIGHT, o: 2, nm: 'Chaos Captain', str: 38, objective: true, guard: true },
          { x: 24, y: 25, c: UNIT.HELLHOUND, o: 2 },
          { x: 23, y: 24, c: UNIT.ZAM_RANGER, o: 2 },
        ],
      }),
    };
  })();

  // 11. [id=12] Crypt of the Six (30x30 Swamp, df=4 — All 6 Barrows Brothers!)
  const m12 = (() => {
    const c = createCanvas(30, 30, '.');
    c.blob(8, 8, 2.5, 2, 'T').blob(22, 8, 2.5, 2, 'T').blob(15, 22, 3, 2, 's');
    c.line(3, 26, 15, 14, ':').line(15, 14, 26, 4, ':');
    c.set(3, 26, 'P').set(26, 4, 'P').set(15, 14, 'A');
    // Six hill barrows (Towers/Villages)
    c.set(11, 10, 'O').set(19, 10, 'O').set(11, 18, 'V').set(19, 18, 'V').set(15, 7, 'O').set(24, 14, 'V');
    return {
      meta: {
        id: 12, mid: 12, name: 'Crypt of the Six', df: 4, w: 30, h: 30, mpt: THEMES.SWAMP, mpsz: 0, pos: 0, flg: 0,
        ngb: [11, 15, 16, 13], ptc: [-1, 11], rwd: [UNIT.GORILLA], tr: TRINKET.SHRINE_BANDOS, mbr: 4, gt: 22, gd: 460, ach: -1, song: 2,
        dsc: 'All six Barrows Brothers rise from their mounds! Lure Dharok and Verac off high ground, silence Ahrim quickly, and shatter the crypt.',
      },
      map: buildMapFromSpec({
        name: 'Crypt of the Six', w: 30, h: 30, theme: THEMES.SWAMP, rows: c.rows(),
        owners: [{ x: 3, y: 26, own: 0 }, { x: 11, y: 18, own: 0 }, { x: 26, y: 4, own: 1 }],
        units: [
          { x: 4, y: 25, c: UNIT.CYCLOPS, o: 0 },
          { x: 5, y: 25, c: UNIT.ORK, o: 0 },
          { x: 4, y: 24, c: UNIT.TZHAAR_KET, o: 0 },
          { x: 6, y: 25, c: UNIT.OGRESS, o: 0 },
          { x: 6, y: 26, c: UNIT.DAGANNOTH, o: 0 },
          { x: 5, y: 26, c: UNIT.OGRE_SHAMAN, o: 0 },
          { x: 3, y: 24, c: UNIT.GOBLIN_PRIEST, o: 0 },
          { x: 11, y: 10, c: UNIT.DHAROK, o: 1, nm: 'Dharok', str: 30, tnk: TRINKET.ADAMANT_PLATE, objective: true },
          { x: 19, y: 10, c: UNIT.GUTHAN, o: 1, nm: 'Guthan', str: 30, tnk: TRINKET.TRIMMED_RUNE, objective: true },
          { x: 15, y: 7,  c: UNIT.AHRIM,  o: 1, nm: 'Ahrim',  str: 24, tnk: TRINKET.INFINITY_HAT, objective: true, guard: true },
          { x: 19, y: 18, c: UNIT.KARIL,  o: 1, nm: 'Karil',  str: 24, tnk: TRINKET.SHADOW_ARMOUR, objective: true },
          { x: 23, y: 7,  c: UNIT.TORAG,  o: 1, nm: 'Torag',  str: 30, tnk: TRINKET.ADAMANT_PLATE, objective: true },
          { x: 24, y: 6,  c: UNIT.VERAC,  o: 1, nm: 'Verac',  str: 28, tnk: TRINKET.TRIMMED_RUNE, objective: true },
        ],
      }),
    };
  })();

  // 12. [id=16] Ape Atoll Siege (30x30 Plains, df=4, 2v1 ALLIED BATTLE!)
  const m16 = (() => {
    const c = createCanvas(30, 30, '.');
    c.blob(8, 12, 4, 4, 'T').blob(20, 18, 4, 4, 'T').line(0, 15, 29, 15, '~');
    c.set(6, 15, '=').set(15, 15, '=').set(24, 15, '=');
    c.set(3, 26, 'P').set(26, 26, 'P').set(15, 3, 'P').set(15, 9, 'P').set(7, 21, 'V').set(22, 21, 'V').set(15, 13, 'O');
    return {
      meta: {
        id: 16, mid: 16, name: 'Ape Atoll Siege', df: 4, w: 30, h: 30, mpt: THEMES.PLAINS, mpsz: 0, pos: 0, flg: 0,
        ngb: [15, 12], ptc: [-1, 13, 12], team: [0, 1, 0], rwd: [UNIT.AVIANSIE], tr: -1, mbr: 4, gt: 20, gd: 440, ach: -1, song: 3,
        dsc: 'Allied Battle! Join King Awowogei\'s Gorilla Warband against an overwhelming Saradomin & Gnome invasion force of Battle Tortoises and Gliders!',
      },
      map: buildMapFromSpec({
        name: 'Ape Atoll Siege', w: 30, h: 30, theme: THEMES.PLAINS, rows: c.rows(), nump: 2,
        owners: [
          { x: 3, y: 26, own: 0 }, { x: 7, y: 21, own: 0 },
          { x: 15, y: 3, own: 1 }, { x: 15, y: 9, own: 1 },
          { x: 26, y: 26, own: 2 }, { x: 22, y: 21, own: 2 },
        ],
        units: [
          { x: 4, y: 25, c: UNIT.CYCLOPS, o: 0 },
          { x: 5, y: 25, c: UNIT.ORK, o: 0 },
          { x: 4, y: 24, c: UNIT.DAGANNOTH, o: 0 },
          { x: 6, y: 26, c: UNIT.OGRESS, o: 0 },
          { x: 3, y: 24, c: UNIT.SPEARWOMAN, o: 0 },
          { x: 25, y: 25, c: UNIT.GORILLA, o: 2, nm: 'King Awowogei', str: 36 },
          { x: 24, y: 25, c: UNIT.GORILLA, o: 2 },
          { x: 25, y: 24, c: UNIT.JOGRE, o: 2 },
          { x: 15, y: 13, c: UNIT.TORTOISE, o: 1, guard: true },
          { x: 13, y: 9,  c: UNIT.CENTAUR, o: 1 },
          { x: 17, y: 9,  c: UNIT.GLIDER_GNOME, o: 1 },
          { x: 15, y: 5,  c: UNIT.WHITE_KNIGHT, o: 1 },
          { x: 16, y: 4,  c: UNIT.TORTOISE, o: 1, nm: 'Siege Tortoise', str: 48, tnk: TRINKET.PLATE_RUNE },
        ],
      }),
    };
  })();

  return [m6, m10, m11, m15, m12, m16];
}
