import { buildMapFromSpec, createCanvas } from '../map-builder/ascii-map.js';
import { THEMES, TERRAIN } from '../data/terrain.js';
import { UNIT } from '../data/units.js';
import { TRINKET } from '../data/trinkets.js';
import { drawPolyline, drawRoad, drawFortress, stampTiles } from './map-helpers.js';

/**
 * Act III — THE GOD WARS (Missions 13–17, Difficulty 4★–5★)
 * Bandos's Warband is complete. Crush the Dragonflight, awaken the Ourg to sunder the
 * Forinthry wall, and shatter Armadyl, Saradomin, and Zamorak in the frozen God Wars.
 */
export function buildAct3Missions() {
  // 13. [id=14] Mountain of Fire (35x35 Burnt, 4★ — Anti-Air + Cannon Crossfire vs Dragonflight!)
  // Puzzle: Elvarg, Vorkath & Vyrewatch soar over volcanic mountain rings. Pair Hobgoblins + Dagannoth (Anti-Air) with Dwarf Cannons & Smoke!
  const m14 = (() => {
    const c = createCanvas(35, 35, '.');
    // Volcanic mountain ridges framing 3 ascent valleys
    c.blob(9, 12, 4, 3, '^').blob(25, 14, 4, 3, '^').blob(17, 17, 3.5, 2.5, '^');
    c.blob(6, 23, 3, 2, '^').blob(28, 24, 3, 2, '^');
    drawPolyline(c, [[0, 21], [11, 20], [22, 22], [34, 20]], '~');
    drawFortress(c, 12, 3, 23, 9, [[17, 9, ':'], [18, 9, ':'], [12, 6, 'x'], [23, 6, 'x']]);
    stampTiles(c, [
      [6, 31, 'P'], [28, 31, 'P'], [17, 5, 'A'],
      [11, 20, '='], [12, 20, '='], [22, 22, '='], [23, 22, '='],
      [14, 10, 'O'], [21, 10, 'O'], [17, 23, 'O'],
      [11, 31, 'V'], [23, 31, 'V'], [4, 27, 'V'], [30, 27, 'V'],
      [17, 28, 'V'], [6, 17, 'V'], [28, 17, 'V'], [17, 13, 'V'],
      [7, 7, 'V'], [27, 7, 'V'], [14, 4, 'V'], [21, 4, 'V'],
    ]);
    drawRoad(c, [[6, 31], [11, 31], [17, 28], [23, 31], [28, 31]]);
    drawRoad(c, [[6, 31], [11, 20], [6, 17], [7, 7], [12, 6], [17, 5]]);
    drawRoad(c, [[28, 31], [22, 22], [28, 17], [27, 7], [23, 6], [17, 5]]);
    drawRoad(c, [[17, 28], [17, 23], [11, 20], [17, 13], [17, 9], [17, 5]]);
    return {
      meta: {
        id: 14, mid: 14, name: 'Mountain of Fire', df: 4, w: 35, h: 35, mpt: THEMES.BURNT, mpsz: 0, pos: 0, flg: 0,
        ngb: [11], ptc: [-1, 14], rwd: [UNIT.RED_DRAGON, UNIT.PORTAL_MAGE], tr: TRINKET.DRACONIC_CHANT, mbr: 4, gt: 24, gd: 500, ach: -1, song: 6,
        objective: { kind: 'eliminate_all' },
        dsc: 'Elvarg and Vorkath nest atop the volcanic caldera with a Dragonkin host! Dragons soar over the peaks—pair Hobgoblins and Dagannoth (Anti-Air) with Dwarf Cannons and Smoke Cloud to wipe out the entire Dragonflight.',
      },
      map: buildMapFromSpec({
        name: 'Mountain of Fire', w: 35, h: 35, theme: THEMES.BURNT, rows: c.rows(),
        owners: [
          { x: 6, y: 31, own: 0 }, { x: 28, y: 31, own: 0 }, { x: 11, y: 31, own: 0 }, { x: 23, y: 31, own: 0 },
          { x: 17, y: 5, own: 1 }, { x: 14, y: 10, own: 1 }, { x: 21, y: 10, own: 1 },
          { x: 7, y: 7, own: 1 }, { x: 27, y: 7, own: 1 }, { x: 14, y: 4, own: 1 }, { x: 21, y: 4, own: 1 },
        ],
        mods: [
          { x: 17, y: 5, name: 'Dragonfire Roost', ownr: 1 },
        ],
        units: [
          { x: 7,  y: 30, c: UNIT.CYCLOPS, o: 0 },
          { x: 8,  y: 30, c: UNIT.DAGANNOTH, o: 0 },
          { x: 27, y: 30, c: UNIT.DAGANNOTH, o: 0 },
          { x: 26, y: 30, c: UNIT.TZHAAR_KET, o: 0 },
          { x: 16, y: 29, c: UNIT.CANNON, o: 0 },
          { x: 18, y: 29, c: UNIT.OGRE_SHAMAN, o: 0 },
          { x: 12, y: 30, c: UNIT.HOBGOBLIN, o: 0 },
          { x: 22, y: 30, c: UNIT.HOBGOBLIN, o: 0 },
          { x: 17, y: 30, c: UNIT.GOBLIN_PRIEST, o: 0 },
          // 15-unit Dragonflight & Dragonkin garrison!
          { x: 15, y: 6,  c: UNIT.RED_DRAGON, o: 1, nm: 'Elvarg', str: 46, tnk: TRINKET.HEAVY_DHIDE },
          { x: 20, y: 6,  c: UNIT.BLUE_DRAGON, o: 1, nm: 'Vorkath', str: 48, tnk: TRINKET.WINGED_DHIDE },
          { x: 9,  y: 12, c: UNIT.VYREWATCH, o: 1 },
          { x: 25, y: 14, c: UNIT.VYREWATCH, o: 1 },
          { x: 17, y: 12, c: UNIT.VYREWATCH, o: 1 },
          { x: 14, y: 10, c: UNIT.ZAM_MAGE, o: 1, guard: true },
          { x: 21, y: 10, c: UNIT.ZAM_MAGE, o: 1, guard: true },
          { x: 17, y: 9,  c: UNIT.BLACK_DEMON, o: 1 },
          { x: 12, y: 14, c: UNIT.ZAM_RANGER, o: 1 },
          { x: 20, y: 13, c: UNIT.ZAM_RANGER, o: 1 },
          { x: 6,  y: 17, c: UNIT.HELLHOUND, o: 1 },
          { x: 28, y: 17, c: UNIT.HELLHOUND, o: 1 },
          { x: 11, y: 8,  c: UNIT.HELLHOUND, o: 1 },
          { x: 24, y: 8,  c: UNIT.HELLHOUND, o: 1 },
          { x: 17, y: 6,  c: UNIT.ZAM_MAGE, o: 1 },
        ],
      }),
    };
  })();

  // 14. [id=4] The Sundered Wall (40x40 Burnt, 4★ — Ourg Earthshaker Breakthrough!)
  // Puzzle: A massive river + mountain spine + walled Zemouregal citadel splits the 40x40 map. March your Ourg through the western mountains to crush a secret flank!
  const m4 = (() => {
    const c = createCanvas(40, 40, '.');
    // Winding Forinthry river with 3 twin-lane bridges
    drawPolyline(c, [[0, 22], [10, 21], [20, 23], [30, 21], [39, 22]], '~');
    // Western mountain spine that normally blocks flanking — OURG CRUSHES RIGHT THROUGH IT!
    drawPolyline(c, [[4, 8], [7, 13], [5, 18]], '^', 2);
    // Eastern volcanic crags
    c.blob(34, 15, 3, 2.5, '^').blob(14, 14, 2.5, 2, 'T').blob(26, 28, 3, 2, 'T').blob(11, 30, 3, 2, 'T');
    // Massive northern Zemouregal Citadel
    drawFortress(c, 10, 3, 33, 12, [[17, 12, ':'], [18, 12, ':'], [26, 12, ':'], [10, 7, '#'], [33, 8, 'x']]);
    stampTiles(c, [
      [6, 36, 'P'], [20, 36, 'P'], [14, 6, 'P'], [29, 6, 'P'], [22, 6, 'A'],
      [11, 21, '='], [12, 21, '='], [20, 23, '='], [21, 23, '='], [30, 21, '='], [31, 21, '='],
      [16, 13, 'O'], [25, 13, 'O'], [20, 19, 'O'], [11, 24, 'O'],
      [12, 35, 'V'], [28, 35, 'V'], [4, 30, 'V'], [34, 30, 'V'],
      [14, 27, 'V'], [26, 27, 'V'], [4, 24, 'V'], [35, 25, 'V'],
      [11, 17, 'V'], [28, 17, 'V'], [35, 11, 'V'], [6, 5, 'V'],
      [18, 8, 'V'], [26, 8, 'V'],
    ]);
    drawRoad(c, [[6, 36], [12, 35], [20, 36], [28, 35], [34, 30]]);
    drawRoad(c, [[6, 36], [14, 27], [11, 21], [11, 17], [17, 12], [14, 6]]);
    drawRoad(c, [[20, 36], [20, 23], [20, 19], [17, 12], [22, 6], [29, 6]]);
    drawRoad(c, [[28, 35], [26, 27], [30, 21], [28, 17], [26, 12], [29, 6]]);
    return {
      meta: {
        id: 4, mid: 4, name: 'The Sundered Wall', df: 4, w: 40, h: 40, mpt: THEMES.BURNT, mpsz: 0, pos: 0, flg: 0,
        ngb: [3, 0, 10, 8], ptc: [-1, 15], rwd: [UNIT.OURG], tr: TRINKET.FIRE_RAIN, mbr: 5, gt: 26, gd: 560, ach: -1, song: 7,
        objective: { kind: 'capture_portal' },
        dsc: 'Zemouregal’s fortress wall splits the Forinthry in half! The main gates are a meat-grinder of Black Demons and Vyrewatch—march your mighty Ourg through the western mountain ridge to flatten peaks and smash straight through the west citadel wall.',
      },
      map: buildMapFromSpec({
        name: 'The Sundered Wall', w: 40, h: 40, theme: THEMES.BURNT, rows: c.rows(),
        owners: [
          { x: 6, y: 36, own: 0 }, { x: 20, y: 36, own: 0 }, { x: 12, y: 35, own: 0 }, { x: 28, y: 35, own: 0 },
          { x: 14, y: 6, own: 1 }, { x: 29, y: 6, own: 1 }, { x: 22, y: 6, own: 1 },
          { x: 16, y: 13, own: 1 }, { x: 25, y: 13, own: 1 }, { x: 20, y: 19, own: 1 },
          { x: 18, y: 8, own: 1 }, { x: 26, y: 8, own: 1 }, { x: 11, y: 17, own: 1 }, { x: 28, y: 17, own: 1 },
        ],
        mods: [
          { x: 6, y: 13, name: 'Ourg Crush Ridge', ownr: -1 },
          { x: 22, y: 6, name: 'Forinthry Citadel', ownr: 1 },
        ],
        units: [
          { x: 5,  y: 34, c: UNIT.OURG, o: 0, nm: 'General Graardor' },
          { x: 7,  y: 35, c: UNIT.CYCLOPS, o: 0 },
          { x: 8,  y: 35, c: UNIT.ORK, o: 0 },
          { x: 19, y: 35, c: UNIT.ORK, o: 0 },
          { x: 21, y: 35, c: UNIT.TZHAAR_KET, o: 0 },
          { x: 20, y: 34, c: UNIT.OGRE_SHAMAN, o: 0 },
          { x: 18, y: 35, c: UNIT.CANNON, o: 0 },
          { x: 22, y: 35, c: UNIT.HOBGOBLIN, o: 0 },
          { x: 19, y: 34, c: UNIT.HOBGOBLIN, o: 0 },
          { x: 13, y: 34, c: UNIT.OGRESS, o: 0 },
          // Zemouregal's 17-unit fortified host!
          { x: 22, y: 6,  c: UNIT.ZEMOUREGAL, o: 1, nm: 'Zemouregal', str: 42 },
          { x: 16, y: 13, c: UNIT.ZAM_MAGE, o: 1, guard: true },
          { x: 25, y: 13, c: UNIT.ZAM_MAGE, o: 1, guard: true },
          { x: 20, y: 19, c: UNIT.ZAM_RANGER, o: 1, guard: true },
          { x: 17, y: 11, c: UNIT.BLACK_DEMON, o: 1 },
          { x: 26, y: 11, c: UNIT.BLACK_DEMON, o: 1 },
          { x: 12, y: 19, c: UNIT.BLACK_KNIGHT, o: 1 },
          { x: 30, y: 19, c: UNIT.BLACK_KNIGHT, o: 1 },
          { x: 21, y: 18, c: UNIT.BLACK_KNIGHT, o: 1 },
          { x: 15, y: 9,  c: UNIT.VYREWATCH, o: 1 },
          { x: 28, y: 9,  c: UNIT.VYREWATCH, o: 1 },
          { x: 22, y: 14, c: UNIT.VYREWATCH, o: 1 },
          { x: 16, y: 7,  c: UNIT.NECROMANCER, o: 1 },
          { x: 27, y: 7,  c: UNIT.NECROMANCER, o: 1 },
          { x: 14, y: 16, c: UNIT.HELLHOUND, o: 1 },
          { x: 27, y: 16, c: UNIT.HELLHOUND, o: 1 },
          { x: 20, y: 10, c: UNIT.BLACK_DEMON, o: 1 },
        ],
      }),
    };
  })();

  // 15. [id=0] Kree'arra's Eyrie (35x35 Ice, 5★ — Combined Arms Frozen Sky-Citadel!)
  // Complete overhaul from old 20x20 empty box: 35x35 multi-tiered frozen citadel, 17 structures, western Ourg mountain flank, anti-air valleys!
  const m0 = (() => {
    const c = createCanvas(35, 35, '.');
    // Western mountain spine (crushable by Ourg!) & eastern sheer peaks
    drawPolyline(c, [[5, 6], [6, 12], [4, 18], [6, 23]], '^', 2);
    drawPolyline(c, [[29, 7], [28, 14], [30, 21]], '^', 2);
    c.blob(14, 19, 2.5, 2, 'T').blob(22, 19, 2.5, 2, 'T').blob(10, 27, 2.5, 2, 'T').blob(25, 27, 2.5, 2, 'T');
    // Twin winding glacial rivers
    drawPolyline(c, [[0, 23], [11, 22], [18, 24], [26, 22], [34, 23]], '~');
    drawPolyline(c, [[7, 13], [17, 14], [28, 13]], '~');
    // Summit Walled Eyrie Citadel (NE-Center)
    drawFortress(c, 10, 2, 26, 10, [[17, 10, ':'], [18, 10, ':'], [10, 6, '#'], [26, 6, 'x']]);
    stampTiles(c, [
      [8, 31, 'P'], [25, 31, 'P'], [13, 5, 'P'], [23, 5, 'P'], [18, 4, 'A'],
      [11, 22, '='], [12, 22, '='], [25, 22, '='], [26, 22, '='],
      [17, 14, '='], [18, 14, '='],
      [14, 10, 'O'], [22, 10, 'O'], [18, 17, 'O'], [10, 17, 'O'],
      [14, 31, 'V'], [20, 31, 'V'], [4, 28, 'V'], [30, 28, 'V'],
      [12, 25, 'V'], [23, 25, 'V'], [10, 19, 'V'], [25, 19, 'V'],
      [12, 15, 'V'], [24, 15, 'V'], [16, 7, 'V'], [20, 7, 'V'],
    ]);
    drawRoad(c, [[8, 31], [14, 31], [20, 31], [25, 31]]);
    drawRoad(c, [[8, 31], [12, 25], [11, 22], [10, 17], [17, 14], [17, 10], [18, 4]]);
    drawRoad(c, [[25, 31], [23, 25], [25, 22], [25, 19], [18, 14], [22, 10], [23, 5]]);
    drawRoad(c, [[10, 17], [18, 17], [25, 19]]);
    drawRoad(c, [[13, 5], [18, 4], [23, 5]]);
    return {
      meta: {
        id: 0, mid: 0, name: "Kree'arra's Eyrie", df: 5, w: 35, h: 35, mpt: THEMES.ICE, mpsz: 0, pos: 0, flg: 0,
        ngb: [3, 4], ptc: [-1, 16], rwd: [UNIT.BLUE_DRAGON], tr: TRINKET.RAZORED_TALONS, mbr: 5, gt: 26, gd: 600, ach: -1, song: 8,
        objective: { kind: 'capture_portal' },
        dsc: '5★ SKY-CITADEL SIEGE! Kree’arra’s Aviansie armada rules the frozen summit. Anchor Hobgoblins & Dagannoth against diving flyers, screen the central bridge with Smoke Cloud, and smash through the western mountain spine with your Ourg to flank the Eyrie.',
      },
      map: buildMapFromSpec({
        name: "Kree'arra's Eyrie", w: 35, h: 35, theme: THEMES.ICE, rows: c.rows(),
        owners: [
          { x: 8, y: 31, own: 0 }, { x: 25, y: 31, own: 0 }, { x: 14, y: 31, own: 0 }, { x: 20, y: 31, own: 0 },
          { x: 13, y: 5, own: 1 }, { x: 23, y: 5, own: 1 }, { x: 18, y: 4, own: 1 },
          { x: 14, y: 10, own: 1 }, { x: 22, y: 10, own: 1 }, { x: 18, y: 17, own: 1 },
          { x: 16, y: 7, own: 1 }, { x: 20, y: 7, own: 1 }, { x: 12, y: 15, own: 1 }, { x: 24, y: 15, own: 1 },
        ],
        mods: [
          { x: 5, y: 12, name: 'West Cliff Flank', ownr: -1 },
          { x: 18, y: 4, name: "Kree'arra's Eyrie", ownr: 1 },
        ],
        units: [
          // P0: Bandos Combined-Arms Strike Force (9 units)
          { x: 7,  y: 29, c: UNIT.OURG, o: 0 },
          { x: 9,  y: 30, c: UNIT.HOBGOBLIN, o: 0 },
          { x: 24, y: 30, c: UNIT.HOBGOBLIN, o: 0 },
          { x: 16, y: 30, c: UNIT.DAGANNOTH, o: 0 },
          { x: 18, y: 30, c: UNIT.CANNON, o: 0 },
          { x: 17, y: 29, c: UNIT.OGRE_SHAMAN, o: 0 },
          { x: 15, y: 29, c: UNIT.GOBLIN_PRIEST, o: 0 },
          { x: 26, y: 30, c: UNIT.ORK, o: 0 },
          { x: 19, y: 29, c: UNIT.OGRESS, o: 0 },
          // P1: Armadyl's Frozen Sky-Legion (16 units!)
          { x: 18, y: 4,  c: UNIT.ICYENE, o: 1, nm: "General Kree'arra", str: 50, tnk: TRINKET.RAZORED_TALONS },
          { x: 15, y: 6,  c: UNIT.AVIANSIE, o: 1, nm: 'Wingman Skree', str: 30 },
          { x: 21, y: 6,  c: UNIT.AVIANSIE, o: 1, nm: 'Flockleader Geerin', str: 28 },
          { x: 18, y: 7,  c: UNIT.BLUE_DRAGON, o: 1, nm: 'Glacial Wyrm', str: 42 },
          { x: 14, y: 10, c: UNIT.CENTAUR, o: 1, guard: true },
          { x: 22, y: 10, c: UNIT.CENTAUR, o: 1, guard: true },
          { x: 18, y: 17, c: UNIT.SARA_RANGER, o: 1, guard: true },
          { x: 10, y: 13, c: UNIT.AVIANSIE, o: 1 },
          { x: 26, y: 13, c: UNIT.AVIANSIE, o: 1 },
          { x: 15, y: 16, c: UNIT.AVIANSIE, o: 1 },
          { x: 21, y: 16, c: UNIT.AVIANSIE, o: 1 },
          { x: 12, y: 8,  c: UNIT.ICYENE, o: 1 },
          { x: 17, y: 11, c: UNIT.WHITE_KNIGHT, o: 1 },
          { x: 19, y: 11, c: UNIT.WHITE_KNIGHT, o: 1 },
          { x: 12, y: 15, c: UNIT.SARA_RANGER, o: 1 },
          { x: 24, y: 15, c: UNIT.SARA_RANGER, o: 1 },
        ],
      }),
    };
  })();

  // 16. [id=13] Saradomin's Bastion (40x40 Plains, 5★ — Double-Walled Senntisten-Scale Fortress Siege!)
  // Puzzle: Raid outer road villages with Ogresses, shell healing Priests with Dwarf Cannons, Smoke Cloud the moat bridges, breach walls with Ourg!
  const m13 = (() => {
    const c = createCanvas(40, 40, '.');
    // Curved moat river wrapping the NE Citadel
    drawPolyline(c, [[15, 0], [16, 12], [19, 20], [28, 22], [39, 21]], '~');
    // Outer forest groves & hills
    c.blob(7, 10, 3.5, 2.5, 'T').blob(8, 24, 3.5, 2.5, 'T').blob(20, 31, 3, 2, 'T').blob(32, 30, 3, 2, 'T');
    c.blob(5, 17, 2, 2, '^').blob(34, 26, 2, 2, '^');
    // Outer Curtain Wall (NE Quadrant)
    drawFortress(c, 19, 2, 37, 19, [[19, 8, ':'], [19, 9, ':'], [26, 19, ':'], [27, 19, ':'], [33, 19, 'x']]);
    // Inner Citadel Keep around Saradomin's Temple
    drawFortress(c, 25, 3, 36, 12, [[25, 7, ':'], [30, 12, ':']]);
    stampTiles(c, [
      [5, 35, 'P'], [33, 35, 'P'], [28, 5, 'P'], [34, 9, 'P'], [31, 6, 'A'],
      [16, 8, '='], [16, 9, '='], [26, 22, '='], [27, 22, '='], [33, 21, '='], [34, 21, '='],
      [21, 8, 'O'], [24, 17, 'O'], [30, 17, 'O'], [28, 10, 'O'],
      [11, 35, 'V'], [26, 35, 'V'], [4, 29, 'V'], [36, 29, 'V'],
      [13, 28, 'V'], [24, 28, 'V'], [9, 19, 'V'], [13, 14, 'V'],
      [11, 5, 'V'], [22, 13, 'V'], [32, 15, 'V'], [22, 4, 'V'],
      [34, 4, 'V'], [19, 25, 'V'],
    ]);
    drawRoad(c, [[5, 35], [11, 35], [26, 35], [33, 35]]);
    drawRoad(c, [[5, 35], [4, 29], [9, 19], [13, 14], [16, 8], [21, 8], [25, 7], [31, 6]]);
    drawRoad(c, [[11, 35], [13, 28], [19, 25], [26, 22], [26, 19], [30, 12], [31, 6]]);
    drawRoad(c, [[33, 35], [36, 29], [33, 21], [32, 15], [34, 9]]);
    drawRoad(c, [[11, 5], [16, 8]]);
    return {
      meta: {
        id: 13, mid: 13, name: "Saradomin's Bastion", df: 5, w: 40, h: 40, mpt: THEMES.PLAINS, mpsz: 0, pos: 0, flg: 0,
        ngb: [12], ptc: [-1, 17], rwd: [UNIT.KBD], tr: TRINKET.PLATE_RUNE, mbr: 5, gt: 28, gd: 650, ach: -1, song: 9,
        objective: { kind: 'capture_structures', terrain: TERRAIN.TEMPLE, count: 1, label: "Saradomin's Citadel Temple" },
        dsc: '5★ FORTRESS SIEGE! Commander Zilyana defends a double-walled citadel across a deep river moat. Raid the outer road villages with Ogresses, shell her Priests with Dwarf Cannons, drop Smoke Cloud over the bridges, and breach the inner keep with your Ourg to claim the Citadel Temple.',
      },
      map: buildMapFromSpec({
        name: "Saradomin's Bastion", w: 40, h: 40, theme: THEMES.PLAINS, rows: c.rows(),
        owners: [
          { x: 5, y: 35, own: 0 }, { x: 33, y: 35, own: 0 }, { x: 11, y: 35, own: 0 }, { x: 26, y: 35, own: 0 },
          { x: 28, y: 5, own: 1 }, { x: 34, y: 9, own: 1 }, { x: 31, y: 6, own: 1 },
          { x: 21, y: 8, own: 1 }, { x: 24, y: 17, own: 1 }, { x: 30, y: 17, own: 1 }, { x: 28, y: 10, own: 1 },
          { x: 22, y: 13, own: 1 }, { x: 32, y: 15, own: 1 }, { x: 22, y: 4, own: 1 }, { x: 34, y: 4, own: 1 }, { x: 11, y: 5, own: 1 },
        ],
        mods: [
          { x: 31, y: 6, name: 'Citadel Temple', ownr: 1, objective: true },
          { x: 26, y: 19, name: 'South Gatehouse', ownr: 1 },
        ],
        units: [
          // P0: Bandos Siege Army (10 units)
          { x: 6,  y: 34, c: UNIT.OURG, o: 0 },
          { x: 7,  y: 34, c: UNIT.CYCLOPS, o: 0 },
          { x: 8,  y: 35, c: UNIT.ORK, o: 0 },
          { x: 32, y: 34, c: UNIT.ORK, o: 0 },
          { x: 31, y: 34, c: UNIT.TZHAAR_KET, o: 0 },
          { x: 25, y: 34, c: UNIT.CANNON, o: 0 },
          { x: 27, y: 34, c: UNIT.OGRE_SHAMAN, o: 0 },
          { x: 10, y: 34, c: UNIT.GOBLIN_PRIEST, o: 0 },
          { x: 12, y: 34, c: UNIT.OGRESS, o: 0 },
          { x: 34, y: 34, c: UNIT.OGRESS, o: 0 },
          // P1: Saradomin's 18-unit Citadel Garrison!
          { x: 31, y: 6,  c: UNIT.ICYENE, o: 1, nm: 'Commander Zilyana', str: 52, guard: true },
          { x: 28, y: 10, c: UNIT.SARA_MAGE, o: 1, guard: true },
          { x: 21, y: 8,  c: UNIT.CENTAUR, o: 1, guard: true },
          { x: 24, y: 17, c: UNIT.CENTAUR, o: 1, guard: true },
          { x: 30, y: 17, c: UNIT.SARA_RANGER, o: 1, guard: true },
          { x: 30, y: 7,  c: UNIT.PRIEST, o: 1 },
          { x: 26, y: 16, c: UNIT.PRIEST, o: 1 },
          { x: 22, y: 10, c: UNIT.PRIEST, o: 1 },
          { x: 26, y: 19, c: UNIT.WHITE_KNIGHT, o: 1 },
          { x: 27, y: 19, c: UNIT.WHITE_KNIGHT, o: 1 },
          { x: 20, y: 9,  c: UNIT.WHITE_KNIGHT, o: 1 },
          { x: 33, y: 18, c: UNIT.WHITE_KNIGHT, o: 1 },
          { x: 28, y: 14, c: UNIT.LION, o: 1 },
          { x: 24, y: 11, c: UNIT.LION, o: 1 },
          { x: 29, y: 8,  c: UNIT.ICYENE, o: 1 },
          { x: 13, y: 14, c: UNIT.UNICORN, o: 1 },
          { x: 19, y: 25, c: UNIT.PALADIN, o: 1 },
          { x: 32, y: 15, c: UNIT.SARA_MAGE, o: 1 },
        ],
      }),
    };
  })();

  // 17. [id=8] God Wars: The Seat of Bandos (40x40 Ice, 5★ — 4-FACTION GRAND FINALE!)
  // 4 walled fortress quadrants (Bandos SW, Zamorak NW, Saradomin NE, Armadyl SE) + central walled Colosseum + 34 structures + 39 starting units!
  const m8 = (() => {
    const c = createCanvas(40, 40, '.');
    // Cross-shaped mountain spines & glacial rivers separating the 4 fortress quadrants
    drawPolyline(c, [[19, 0], [20, 12]], '^', 2);
    drawPolyline(c, [[19, 27], [20, 39]], '^', 2);
    drawPolyline(c, [[0, 19], [12, 20]], '~', 1);
    drawPolyline(c, [[27, 19], [39, 20]], '~', 1);
    // 4 Walled Faction Fortress Quadrants
    drawFortress(c, 2, 28, 12, 37, [[12, 32, ':'], [7, 28, ':']]);   // SW: Bandos (You)
    drawFortress(c, 2, 2, 12, 11, [[12, 6, ':'], [7, 11, ':']]);     // NW: Zamorak
    drawFortress(c, 27, 2, 37, 11, [[27, 6, ':'], [32, 11, ':']]);   // NE: Saradomin
    drawFortress(c, 27, 28, 37, 37, [[27, 32, ':'], [32, 28, ':']]); // SE: Armadyl
    // Central Walled Colosseum ("The Seat of War")
    drawFortress(c, 15, 15, 24, 24, [[19, 15, ':'], [20, 15, ':'], [19, 24, ':'], [20, 24, ':'], [15, 19, ':'], [24, 19, ':']]);
    stampTiles(c, [
      // Portals (2 per faction = 8 total!)
      [5, 35, 'P'], [10, 31, 'P'],   // Bandos
      [5, 4, 'P'],  [10, 8, 'P'],    // Zamorak
      [34, 4, 'P'], [29, 8, 'P'],    // Saradomin
      [34, 35, 'P'], [29, 31, 'P'],  // Armadyl
      // Central Temple & 4 Arena Watchtowers
      [19, 19, 'A'],
      [13, 13, 'O'], [26, 13, 'O'], [13, 26, 'O'], [26, 26, 'O'],
      // Bridges across the E/W rivers
      [6, 19, '='], [7, 19, '='], [32, 19, '='], [33, 19, '='],
      // 20 Villages (3 per faction + 8 neutral road/arena villages)
      [5, 30, 'V'], [9, 35, 'V'], [15, 34, 'V'],
      [5, 9, 'V'],  [9, 4, 'V'],  [15, 5, 'V'],
      [34, 9, 'V'], [30, 4, 'V'], [24, 5, 'V'],
      [34, 30, 'V'], [30, 35, 'V'], [24, 34, 'V'],
      [7, 15, 'V'], [7, 24, 'V'], [32, 15, 'V'], [32, 24, 'V'],
      [15, 11, 'V'], [24, 11, 'V'], [15, 28, 'V'], [24, 28, 'V'],
    ]);
    // Outer ring highway + 4 radial spokes into the Seat of War
    drawRoad(c, [[7, 28], [7, 19], [7, 11]]);
    drawRoad(c, [[32, 28], [32, 19], [32, 11]]);
    drawRoad(c, [[12, 32], [15, 34], [15, 28], [13, 26], [19, 24], [19, 19]]);
    drawRoad(c, [[12, 6], [15, 5], [15, 11], [13, 13], [19, 15], [19, 19]]);
    drawRoad(c, [[27, 6], [24, 5], [24, 11], [26, 13], [20, 15], [19, 19]]);
    drawRoad(c, [[27, 32], [24, 34], [24, 28], [26, 26], [20, 24], [19, 19]]);
    return {
      meta: {
        id: 8, mid: 8, name: 'God Wars: Seat of War', df: 5, w: 40, h: 40, mpt: THEMES.ICE, mpsz: 0, pos: 0, flg: 0,
        ngb: [4], ptc: [-1, 18, 17, 16], team: [0, 1, 2, 3], rwd: [UNIT.KALPHITE_QUEEN], tr: TRINKET.EARTHQUAKE, mbr: 5, gt: 32, gd: 800, ach: -1, song: 10,
        objective: { kind: 'capture_portal' },
        dsc: 'GRAND FINALE — 4-FACTION GOD WARS! Bandos, Zamorak, Saradomin, and Armadyl collide around the central Seat of War. Hold your fortress choke with Cannon & Cyclops while the rival gods bleed each other, deploy a forward Portal Mage, and shatter every rival Portal!',
      },
      map: buildMapFromSpec({
        name: 'God Wars: Seat of War', w: 40, h: 40, theme: THEMES.ICE, nump: 4, rows: c.rows(),
        owners: [
          // Bandos (SW)
          { x: 5, y: 35, own: 0 }, { x: 10, y: 31, own: 0 }, { x: 5, y: 30, own: 0 }, { x: 9, y: 35, own: 0 }, { x: 15, y: 34, own: 0 },
          // Zamorak (NW)
          { x: 5, y: 4, own: 1 }, { x: 10, y: 8, own: 1 }, { x: 5, y: 9, own: 1 }, { x: 9, y: 4, own: 1 }, { x: 15, y: 5, own: 1 },
          // Saradomin (NE)
          { x: 34, y: 4, own: 2 }, { x: 29, y: 8, own: 2 }, { x: 34, y: 9, own: 2 }, { x: 30, y: 4, own: 2 }, { x: 24, y: 5, own: 2 },
          // Armadyl (SE)
          { x: 34, y: 35, own: 3 }, { x: 29, y: 31, own: 3 }, { x: 34, y: 30, own: 3 }, { x: 30, y: 35, own: 3 }, { x: 24, y: 34, own: 3 },
        ],
        mods: [
          { x: 19, y: 19, name: 'The Seat of War', ownr: -1 },
        ],
        units: [
          // P0: Bandos Warband (SW — 10 units)
          { x: 8,  y: 31, c: UNIT.OURG, o: 0, nm: 'General Graardor' },
          { x: 9,  y: 32, c: UNIT.CYCLOPS, o: 0 },
          { x: 7,  y: 30, c: UNIT.ORK, o: 0 },
          { x: 11, y: 32, c: UNIT.TZHAAR_KET, o: 0 },
          { x: 8,  y: 33, c: UNIT.CANNON, o: 0 },
          { x: 6,  y: 32, c: UNIT.OGRE_SHAMAN, o: 0 },
          { x: 7,  y: 33, c: UNIT.HOBGOBLIN, o: 0 },
          { x: 10, y: 33, c: UNIT.HOBGOBLIN, o: 0 },
          { x: 6,  y: 34, c: UNIT.PORTAL_MAGE, o: 0 },
          { x: 11, y: 30, c: UNIT.GOBLIN_PRIEST, o: 0 },
          // P1: Zamorak God Wars (NW — 10 units)
          { x: 8,  y: 7,  c: UNIT.PYRELORD, o: 1, nm: "K'ril Tsutsaroth", str: 52 },
          { x: 9,  y: 6,  c: UNIT.BLACK_DEMON, o: 1 },
          { x: 7,  y: 8,  c: UNIT.BLACK_DEMON, o: 1 },
          { x: 11, y: 6,  c: UNIT.VYREWATCH, o: 1 },
          { x: 11, y: 8,  c: UNIT.VYREWATCH, o: 1 },
          { x: 8,  y: 9,  c: UNIT.ZAM_MAGE, o: 1 },
          { x: 6,  y: 6,  c: UNIT.BLACK_KNIGHT, o: 1 },
          { x: 7,  y: 10, c: UNIT.BLACK_KNIGHT, o: 1 },
          { x: 13, y: 6,  c: UNIT.HELLHOUND, o: 1 },
          { x: 7,  y: 12, c: UNIT.HELLHOUND, o: 1 },
          // P2: Saradomin Citadel (NE — 10 units)
          { x: 31, y: 7,  c: UNIT.ICYENE, o: 2, nm: 'Commander Zilyana', str: 48 },
          { x: 30, y: 6,  c: UNIT.LION, o: 2 },
          { x: 32, y: 8,  c: UNIT.LION, o: 2 },
          { x: 28, y: 6,  c: UNIT.CENTAUR, o: 2 },
          { x: 28, y: 8,  c: UNIT.SARA_MAGE, o: 2 },
          { x: 31, y: 9,  c: UNIT.PRIEST, o: 2 },
          { x: 33, y: 6,  c: UNIT.WHITE_KNIGHT, o: 2 },
          { x: 32, y: 10, c: UNIT.WHITE_KNIGHT, o: 2 },
          { x: 26, y: 6,  c: UNIT.CENTAUR, o: 2 },
          { x: 32, y: 12, c: UNIT.WHITE_KNIGHT, o: 2 },
          // P3: Armadyl Eyrie (SE — 10 units)
          { x: 31, y: 32, c: UNIT.ICYENE, o: 3, nm: "General Kree'arra", str: 48 },
          { x: 30, y: 33, c: UNIT.BLUE_DRAGON, o: 3 },
          { x: 32, y: 31, c: UNIT.AVIANSIE, o: 3 },
          { x: 28, y: 32, c: UNIT.AVIANSIE, o: 3 },
          { x: 28, y: 30, c: UNIT.AVIANSIE, o: 3 },
          { x: 31, y: 29, c: UNIT.CENTAUR, o: 3 },
          { x: 33, y: 32, c: UNIT.SARA_RANGER, o: 3 },
          { x: 32, y: 29, c: UNIT.SARA_RANGER, o: 3 },
          { x: 26, y: 32, c: UNIT.AVIANSIE, o: 3 },
          { x: 32, y: 27, c: UNIT.OWL, o: 3 },
        ],
      }),
    };
  })();

  return [m14, m4, m0, m13, m8];
}
