import { buildMapFromSpec, createCanvas } from '../map-builder/ascii-map.js';
import { THEMES, TERRAIN } from '../data/terrain.js';
import { UNIT } from '../data/units.js';
import { TRINKET } from '../data/trinkets.js';
import {
  drawPolyline, drawRoad, drawFortress, stampTiles, carveCornerVoid, carveRegion,
} from './map-helpers.js';

/**
 * Act III — THE GOD WARS (Missions 13–17, Difficulty 4★–5★)
 * Bandos's Warband is complete. Crush the Dragonflight, awaken the Ourg to sunder the
 * Forinthry wall, and shatter Armadyl, Saradomin, and Zamorak in the frozen God Wars.
 */
export function buildAct3Missions() {
  const makeCanvas = (w, h, fill = '.') => Object.assign(createCanvas(w, h, fill), { w, h });

  // 13. [id=14] Mountain of Fire (36x26 Burnt, 4★ — Craggy Volcanic Dragon Ridge!)
  // Asymmetric dragon-hunt: 7 elite Bandos dragon-slayers hunting King Black Dragon + Elvarg & Vorkath across high volcanic spires.
  const m14 = (() => {
    const c = makeCanvas(36, 26, '.');
    // Carve voids FIRST: ~35% magma sea 'W' & jagged volcanic ridges '^' carving 3 cliff corridors
    carveCornerVoid(c, 'nw', 10, 9, 'W', 1);
    carveCornerVoid(c, 'se', 11, 8, 'W', 2);
    carveCornerVoid(c, 'sw', 5, 4, '^', 3);
    carveCornerVoid(c, 'ne', 6, 4, '^', 4);
    carveRegion(c, (x, y) => {
      const w1 = x >= 13 && x <= 16 && y >= 9 && y <= 15;
      const w2 = x >= 21 && x <= 24 && y >= 11 && y <= 17;
      const w3 = x >= 7 && x <= 10 && y >= 10 && y <= 13;
      const nCrag = x >= 14 && x <= 18 && y >= 2 && y <= 6;
      const sCrag = x >= 20 && x <= 25 && y >= 21 && y <= 25;
      const rim = (y === 0 && (x < 18 || x > 29)) || (x === 35 && y > 10);
      return w1 || w2 || w3 || nCrag || sCrag || rim;
    }, '^');
    // Winding magma river across the mid-ridge with 2 stone bridges
    drawPolyline(c, [[4, 17], [12, 16], [19, 16], [26, 17]], '~');
    // Dragonfire Roost caldera wall in the NE plateau
    drawFortress(c, 22, 3, 29, 9, [[22, 6, ':'], [25, 9, ':'], [26, 9, ':'], [29, 6, 'x']]);
    stampTiles(c, [
      [9, 22, 'P'], // 1 staging portal for Bandos
      [25, 6, 'A'], // Dragonfire Roost
      [12, 16, '='], [19, 16, '='],
      [11, 12, 'O'], [19, 12, 'O'], [26, 11, 'O'], // High volcanic spires (neutral)
      [13, 23, 'V'], [6, 19, 'V'], [16, 20, 'V'], [21, 19, 'V'],
      [12, 8, 'V'], [19, 8, 'V'], [28, 12, 'V'], [21, 4, 'V'],
    ]);
    drawRoad(c, [[9, 22], [13, 23], [16, 20], [19, 16], [19, 12], [19, 8], [22, 6], [25, 6]]);
    drawRoad(c, [[9, 22], [6, 19], [12, 16], [11, 12], [12, 8], [19, 8]]);
    drawRoad(c, [[16, 20], [21, 19], [26, 17], [28, 12], [26, 11], [25, 9], [25, 6]]);
    return {
      meta: {
        id: 14, mid: 14, name: 'Mountain of Fire', df: 4, w: 36, h: 26, mpt: THEMES.BURNT, mpsz: 0, pos: 0, flg: 0,
        ngb: [11], ptc: [-1, 14], rwd: [UNIT.RED_DRAGON, UNIT.PORTAL_MAGE], tr: TRINKET.DRACONIC_CHANT, mbr: 4, gt: 24, gd: 500, ach: -1, song: 6,
        objective: { kind: 'eliminate_all' },
        dsc: 'King Black Dragon, Elvarg, and Vorkath nest across craggy volcanic spires above a churning magma ridge! Lead 7 elite Bandos dragon-slayers—Cyclops, Hobgoblins, Spearwomen, Ogre Shaman, and Ork—up the cliff corridors to wipe out the Dragonflight.',
      },
      map: buildMapFromSpec({
        name: 'Mountain of Fire', w: 36, h: 26, theme: THEMES.BURNT, rows: c.rows(),
        owners: [
          { x: 9, y: 22, own: 0 }, { x: 13, y: 23, own: 0 },
          { x: 25, y: 6, own: 1 },
        ],
        mods: [
          { x: 25, y: 6, name: 'Dragonfire Roost', ownr: 1 },
          { x: 11, y: 12, name: 'West Ash Spire', ownr: -1 },
          { x: 19, y: 12, name: 'Caldera Spire', ownr: -1 },
          { x: 26, y: 11, name: 'East Magma Spire', ownr: -1 },
        ],
        units: [
          // 7 elite Bandos dragon-slayers
          { x: 10, y: 21, c: UNIT.CYCLOPS, o: 0 },
          { x: 9,  y: 21, c: UNIT.HOBGOBLIN, o: 0 },
          { x: 11, y: 22, c: UNIT.HOBGOBLIN, o: 0 },
          { x: 8,  y: 21, c: UNIT.SPEARWOMAN, o: 0 },
          { x: 12, y: 22, c: UNIT.SPEARWOMAN, o: 0 },
          { x: 10, y: 23, c: UNIT.OGRE_SHAMAN, o: 0 },
          { x: 11, y: 21, c: UNIT.ORK, o: 0 },
          // Dragonflight & volcanic spire guardians
          { x: 25, y: 6,  c: UNIT.KBD, o: 1, nm: 'King Black Dragon', str: 60, tnk: TRINKET.DRACONIC_CHANT },
          { x: 19, y: 8,  c: UNIT.RED_DRAGON, o: 1, nm: 'Elvarg', str: 40, tnk: TRINKET.HEAVY_DHIDE },
          { x: 27, y: 7,  c: UNIT.BLUE_DRAGON, o: 1, nm: 'Vorkath', str: 40, tnk: TRINKET.WINGED_DHIDE },
          { x: 11, y: 12, c: UNIT.ZAM_MAGE, o: 1, guard: true },
          { x: 19, y: 12, c: UNIT.ZAM_RANGER, o: 1, guard: true },
          { x: 26, y: 11, c: UNIT.VYREWATCH, o: 1 },
          { x: 17, y: 10, c: UNIT.HELLHOUND, o: 1 },
          { x: 23, y: 7,  c: UNIT.HELLHOUND, o: 1 },
          { x: 22, y: 6,  c: UNIT.BLACK_DEMON, o: 1, guard: true },
        ],
      }),
    };
  })();

  // 14. [id=4] The Sundered Wall (38x26 Burnt, 4★ — Curved Coastal Fortress Breach!)
  // Asymmetric siege: 1 beachhead portal + 9 Bandos raiders assaulting a 14-unit GUARD Zamorakian wall with 14 Bones & contested West Breach Portal.
  const m4 = (() => {
    const c = makeCanvas(38, 26, '.');
    // Carve voids FIRST: ~30% Deep Sea 'W' along west/north cliffs + SE craggy headland '^'
    carveCornerVoid(c, 'nw', 14, 10, 'W', 3);
    carveCornerVoid(c, 'ne', 8, 5, 'W', 5);
    carveCornerVoid(c, 'se', 9, 6, '^', 4);
    carveRegion(c, (x, y) => {
      const northCliff = y <= 2 && x >= 10 && x <= 32;
      const westCliff = x <= 3 && y >= 6 && y <= 20;
      return northCliff || westCliff;
    }, 'W');
    carveRegion(c, (x, y) => (x >= 5 && x <= 8 && y >= 13 && y <= 15) || (x >= 33 && y >= 19), '^');
    // Winding coastal river moat with 2 bridges
    drawPolyline(c, [[3, 17], [14, 16], [25, 17], [36, 16]], '~');
    // Curved/stepped northern Zamorakian Citadel Wall
    drawFortress(c, 16, 4, 34, 12, [[16, 7, 'x'], [16, 8, 'x'], [20, 12, ':'], [21, 12, ':'], [27, 12, ':'], [28, 12, 'x']]);
    stampTiles(c, [
      [10, 22, 'P'], // Bandos Beachhead Portal
      [13, 8, 'P'],  // Contested neutral West Breach Portal
      [30, 7, 'P'],  // Zamorakian Citadel Portal
      [26, 6, 'A'],  // Forinthry Citadel
      [13, 16, '='], [25, 17, '='],
      [18, 13, 'O'], [25, 13, 'O'], [21, 18, 'O'],
      [7, 23, 'V'], [15, 23, 'V'], [18, 21, 'V'], [26, 21, 'V'],
      [9, 19, 'V'], [11, 11, 'V'], [20, 8, 'V'], [28, 9, 'V'],
      [23, 5, 'V'], [32, 14, 'V'],
    ]);
    drawRoad(c, [[7, 23], [10, 22], [15, 23], [18, 21], [26, 21]]);
    drawRoad(c, [[10, 22], [9, 19], [13, 16], [11, 11], [13, 8], [16, 8], [20, 8], [26, 6], [30, 7]]);
    drawRoad(c, [[18, 21], [21, 18], [25, 17], [25, 13], [27, 12], [28, 9], [30, 7]]);
    drawRoad(c, [[18, 13], [20, 12], [20, 8]]);
    return {
      meta: {
        id: 4, mid: 4, name: 'The Sundered Wall', df: 4, w: 38, h: 26, mpt: THEMES.BURNT, mpsz: 0, pos: 0, flg: 0,
        ngb: [3, 0, 10, 8], ptc: [-1, 15], rwd: [UNIT.OURG], tr: TRINKET.FIRE_RAIN, mbr: 5, gt: 26, gd: 560, ach: -1, song: 7,
        objective: { kind: 'capture_portal' },
        dsc: 'Zemouregal’s coastal fortress wall bars the Forinthry cliffs! From a single beachhead portal, lead 9 Bandos raiders across the sea-moat, seize the contested West Breach Portal, and smash through a 14-unit GUARD Zamorakian wall littered with battlefield bones.',
      },
      map: buildMapFromSpec({
        name: 'The Sundered Wall', w: 38, h: 26, theme: THEMES.BURNT, rows: c.rows(),
        owners: [
          { x: 10, y: 22, own: 0 }, { x: 7, y: 23, own: 0 }, { x: 15, y: 23, own: 0 },
          { x: 30, y: 7, own: 1 }, { x: 26, y: 6, own: 1 }, { x: 23, y: 5, own: 1 }, { x: 28, y: 9, own: 1 },
        ],
        mods: [
          { x: 13, y: 8, name: 'West Breach Portal', ownr: -1 },
          { x: 26, y: 6, name: 'Forinthry Citadel', ownr: 1 },
          // 14 pre-placed battlefield Bones along the breached wall
          { x: 14, y: 7, mf: 8 }, { x: 15, y: 7, mf: 8 }, { x: 15, y: 9, mf: 8 }, { x: 17, y: 9, mf: 8 },
          { x: 17, y: 11, mf: 8 }, { x: 19, y: 11, mf: 8 }, { x: 21, y: 11, mf: 8 }, { x: 23, y: 11, mf: 8 },
          { x: 26, y: 11, mf: 8 }, { x: 28, y: 11, mf: 8 }, { x: 29, y: 11, mf: 8 }, { x: 20, y: 13, mf: 8 },
          { x: 22, y: 13, mf: 8 }, { x: 27, y: 13, mf: 8 },
        ],
        units: [
          // 9 Bandos raiders (including Barbarian + Spearwoman)
          { x: 9,  y: 21, c: UNIT.OURG, o: 0, nm: 'General Graardor' },
          { x: 11, y: 21, c: UNIT.CYCLOPS, o: 0 },
          { x: 12, y: 22, c: UNIT.ORK, o: 0 },
          { x: 10, y: 20, c: UNIT.TZHAAR_KET, o: 0 },
          { x: 13, y: 22, c: UNIT.CANNON, o: 0 },
          { x: 8,  y: 22, c: UNIT.OGRE_SHAMAN, o: 0 },
          { x: 11, y: 22, c: UNIT.HOBGOBLIN, o: 0 },
          { x: 9,  y: 22, c: UNIT.BARBARIAN, o: 0 },
          { x: 12, y: 21, c: UNIT.SPEARWOMAN, o: 0 },
          // 14-unit fortified GUARD Zamorakian wall
          { x: 26, y: 6,  c: UNIT.ZEMOUREGAL, o: 1, nm: 'Zemouregal', str: 36 },
          { x: 22, y: 7,  c: UNIT.NECROMANCER, o: 1 },
          { x: 29, y: 7,  c: UNIT.NECROMANCER, o: 1 },
          { x: 18, y: 9,  c: UNIT.BLACK_DEMON, o: 1, guard: true },
          { x: 27, y: 10, c: UNIT.BLACK_DEMON, o: 1, guard: true },
          { x: 19, y: 6,  c: UNIT.VYREWATCH, o: 1 },
          { x: 31, y: 9,  c: UNIT.VYREWATCH, o: 1 },
          { x: 18, y: 13, c: UNIT.ZAM_MAGE, o: 1, guard: true },
          { x: 25, y: 13, c: UNIT.ZAM_MAGE, o: 1, guard: true },
          { x: 21, y: 18, c: UNIT.ZAM_RANGER, o: 1, guard: true },
          { x: 20, y: 11, c: UNIT.ZAM_RANGER, o: 1, guard: true },
          { x: 17, y: 8,  c: UNIT.BLACK_KNIGHT, o: 1, guard: true },
          { x: 24, y: 11, c: UNIT.BLACK_KNIGHT, o: 1, guard: true },
          { x: 28, y: 11, c: UNIT.BLACK_KNIGHT, o: 1, guard: true },
        ],
      }),
    };
  })();

  // 15. [id=0] Kree'arra's Eyrie (36x28 Ice, 5★ — Sky-Cliff Archipelago!)
  // ~38% sheer abyss 'W' & jagged peaks '^' separating 5 perched sky-islands linked by narrow bridges.
  // Dual win condition (defeat_boss): General Kree'arra (objective) OR Eyrie Portal (objective), with outer Sky-Staging Portal neutral.
  const m0 = (() => {
    const c = makeCanvas(36, 28, '.');
    // Carve voids FIRST: carve outer corners & abyss channels, leaving 5 perched sky-islands (~38% blocked)
    carveCornerVoid(c, 'nw', 5, 4, 'W', 2);
    carveCornerVoid(c, 'se', 6, 4, 'W', 5);
    carveRegion(c, (x, y) => {
      const inSw = Math.hypot((x - 7) / 9.2, (y - 22) / 6.3) <= 1;
      const inNw = Math.hypot((x - 7) / 7.2, (y - 8.5) / 5.7) <= 1;
      const inCenter = Math.hypot((x - 18) / 7.8, (y - 16) / 6.1) <= 1;
      const inSe = Math.hypot((x - 28.5) / 7.4, (y - 20) / 5.7) <= 1;
      const inNe = Math.hypot((x - 27) / 10.2, (y - 6) / 6.8) <= 1;
      const abyssCut =
        (x >= 12 && x <= 13 && y >= 10 && y <= 23 && y !== 19) ||
        (y >= 10 && y <= 11 && x >= 15 && x <= 25 && x !== 21) ||
        (x >= 23 && x <= 24 && y >= 14 && y <= 24 && y !== 18) ||
        (y >= 14 && y <= 15 && x <= 11 && x !== 7);
      if (abyssCut) return true;
      return !(inSw || inNw || inCenter || inSe || inNe);
    }, 'W');
    // Jagged ice-cliff peaks framing island rims
    carveRegion(c, (x, y) => {
      const nwPeak = (x >= 2 && x <= 5 && y >= 5 && y <= 7);
      const sePeak = (x >= 30 && x <= 33 && y >= 21 && y <= 24);
      const nePeak = (x >= 33 && y <= 5);
      const swPeak = (x <= 2 && y >= 23);
      return nwPeak || sePeak || nePeak || swPeak;
    }, '^');
    // Narrow sky-bridges linking the 5 perched islands across the abyss
    c.line(7, 13, 7, 18, '=');
    c.line(12, 19, 14, 19, '=');
    c.line(11, 12, 14, 14, '=');
    c.line(22, 18, 25, 18, '=');
    c.line(21, 10, 21, 13, '=');
    c.line(28, 10, 28, 16, '=');
    // Summit Walled Eyrie Citadel (NE Island)
    drawFortress(c, 22, 2, 32, 9, [[22, 6, ':'], [26, 9, ':'], [27, 9, ':']]);
    stampTiles(c, [
      [7, 23, 'P'],  // Bandos Sky-Landing Portal
      [18, 16, 'P'], // Outer Sky-Staging Portal (neutral)
      [24, 5, 'P'],  // Inner Eyrie Portal (objective)
      [28, 5, 'A'],  // Kree'arra's Eyrie
      [8, 10, 'O'], [15, 15, 'O'], [27, 19, 'O'], [25, 7, 'O'],
      [4, 21, 'V'], [10, 24, 'V'], [6, 11, 'V'], [20, 18, 'V'],
      [18, 13, 'V'], [29, 18, 'V'], [23, 7, 'V'], [30, 7, 'V'],
    ]);
    drawRoad(c, [[4, 21], [7, 23], [10, 24]]);
    drawRoad(c, [[7, 23], [7, 18], [7, 13], [8, 10], [11, 12], [14, 14], [15, 15], [18, 16]]);
    drawRoad(c, [[7, 23], [12, 19], [14, 19], [18, 16], [22, 18], [27, 19], [28, 16], [28, 10], [27, 9], [28, 5]]);
    drawRoad(c, [[18, 16], [18, 13], [21, 13], [21, 10], [22, 6], [24, 5], [28, 5]]);
    return {
      meta: {
        id: 0, mid: 0, name: "Kree'arra's Eyrie", df: 5, w: 36, h: 28, mpt: THEMES.ICE, mpsz: 0, pos: 0, flg: 0,
        ngb: [3, 4], ptc: [-1, 16], rwd: [UNIT.BLUE_DRAGON], tr: TRINKET.RAZORED_TALONS, mbr: 5, gt: 26, gd: 600, ach: -1, song: 8,
        objective: { kind: 'defeat_boss' },
        dsc: '5★ SKY-CLIFF ARCHIPELAGO! Narrow bridges span a sheer abyss between perched sky-islands. Anchor Hobgoblins, Spearwomen & Dagannoth with your Ourg, Dwarf Cannon & Ogre Shaman against Kree’arra’s diving flock, contest the outer Sky-Staging Portal, and slay General Kree’arra or capture the inner Eyrie Portal!',
      },
      map: buildMapFromSpec({
        name: "Kree'arra's Eyrie", w: 36, h: 28, theme: THEMES.ICE, rows: c.rows(),
        owners: [
          { x: 7, y: 23, own: 0 }, { x: 4, y: 21, own: 0 }, { x: 10, y: 24, own: 0 },
          { x: 24, y: 5, own: 1 }, { x: 28, y: 5, own: 1 }, { x: 23, y: 7, own: 1 }, { x: 30, y: 7, own: 1 },
        ],
        mods: [
          { x: 28, y: 5, name: "Kree'arra's Eyrie", ownr: 1 },
          { x: 24, y: 5, name: 'Eyrie Portal', ownr: 1, objective: true },
          { x: 18, y: 16, name: 'Sky-Staging Portal', ownr: -1 },
        ],
        units: [
          // P0: Bandos Strike Force (Ourg, 2 Hobgoblins, 2 Spearwomen, Dwarf Cannon, Dagannoths, Ogre Shaman)
          { x: 7,  y: 21, c: UNIT.OURG, o: 0 },
          { x: 8,  y: 21, c: UNIT.HOBGOBLIN, o: 0 },
          { x: 9,  y: 22, c: UNIT.HOBGOBLIN, o: 0 },
          { x: 6,  y: 22, c: UNIT.SPEARWOMAN, o: 0 },
          { x: 10, y: 22, c: UNIT.SPEARWOMAN, o: 0 },
          { x: 8,  y: 23, c: UNIT.CANNON, o: 0 },
          { x: 5,  y: 22, c: UNIT.DAGANNOTH, o: 0 },
          { x: 9,  y: 23, c: UNIT.DAGANNOTH, o: 0 },
          { x: 7,  y: 22, c: UNIT.OGRE_SHAMAN, o: 0 },
          // P1: Kree'arra's flying flock & Eyrie citadel guards
          { x: 28, y: 5,  c: UNIT.ICYENE, o: 1, nm: "General Kree'arra", str: 44, objective: true, tnk: TRINKET.RAZORED_TALONS },
          { x: 25, y: 4,  c: UNIT.AVIANSIE, o: 1, nm: 'Wingman Skree', str: 26 },
          { x: 29, y: 7,  c: UNIT.AVIANSIE, o: 1, nm: 'Flockleader Geerin', str: 24 },
          { x: 26, y: 7,  c: UNIT.BLUE_DRAGON, o: 1, nm: 'Glacial Wyrm', str: 36 },
          { x: 15, y: 15, c: UNIT.AVIANSIE, o: 1 },
          { x: 27, y: 19, c: UNIT.AVIANSIE, o: 1 },
          { x: 8,  y: 10, c: UNIT.OWL, o: 1 },
          { x: 18, y: 13, c: UNIT.OWL, o: 1 },
          { x: 22, y: 6,  c: UNIT.CENTAUR, o: 1, guard: true },
          { x: 26, y: 9,  c: UNIT.CENTAUR, o: 1, guard: true },
          { x: 23, y: 6,  c: UNIT.SARA_RANGER, o: 1, guard: true },
          { x: 27, y: 9,  c: UNIT.WHITE_KNIGHT, o: 1, guard: true },
        ],
      }),
    };
  })();

  // 16. [id=13] Saradomin's Bastion (38x28 Plains, 5★ — 3-Layer Coastal Citadel!)
  // Conquest of Hallowvale-inspired asymmetric siege: compact 5-unit Bandos vanguard + 1 Portal racing outer towers vs roving Owls/Unicorn scouts before breaking the mid-wall for Citadel Temple.
  const m13 = (() => {
    const c = makeCanvas(38, 28, '.');
    // Carve voids FIRST: ~28% Deep Sea 'W' & coastal cliffs '^'
    carveCornerVoid(c, 'nw', 14, 11, 'W', 2);
    carveCornerVoid(c, 'se', 11, 9, 'W', 5);
    carveRegion(c, (x, y) => {
      const nwShelf = x <= 2 && y <= 17;
      const seCliff = x >= 23 && y >= 24;
      const nBluff = x >= 13 && x <= 17 && y <= 5;
      const sBluff = x >= 3 && x <= 5 && y >= 14 && y <= 17;
      const swTip = x <= 1 && y >= 25;
      return nwShelf || seCliff || nBluff || sBluff || swTip;
    }, '^');
    // Curved river moat separating the outer coast from the NE Citadel
    drawPolyline(c, [[16, 0], [17, 10], [19, 17], [27, 18], [37, 17]], '~');
    // Layer 2: Outer Curtain Wall (NE Quadrant)
    drawFortress(c, 20, 3, 35, 15, [[20, 10, ':'], [25, 15, ':'], [26, 15, ':']]);
    // Layer 3: Inner Citadel Keep around Saradomin's Temple
    drawFortress(c, 26, 4, 34, 11, [[26, 7, ':'], [30, 11, ':']]);
    stampTiles(c, [
      [5, 23, 'P'],  // Bandos Beachhead Portal
      [32, 8, 'P'],  // Saradomin Citadel Portal
      [30, 6, 'A'],  // Citadel Temple (objective)
      [17, 10, '='], [25, 18, '='],
      [12, 20, 'O'], [19, 23, 'O'], [22, 13, 'O'], [28, 9, 'O'],
      [8, 25, 'V'], [14, 24, 'V'], [6, 17, 'V'], [14, 14, 'V'],
      [24, 21, 'V'], [22, 5, 'V'], [31, 14, 'V'], [28, 4, 'V'],
    ]);
    drawRoad(c, [[5, 23], [8, 25], [14, 24], [19, 23], [24, 21]]);
    drawRoad(c, [[5, 23], [6, 17], [12, 20], [14, 14], [17, 10], [20, 10], [22, 13], [26, 7], [30, 6]]);
    drawRoad(c, [[19, 23], [25, 18], [25, 15], [30, 11], [30, 6], [32, 8]]);
    return {
      meta: {
        id: 13, mid: 13, name: "Saradomin's Bastion", df: 5, w: 38, h: 28, mpt: THEMES.PLAINS, mpsz: 0, pos: 0, flg: 0,
        ngb: [12], ptc: [-1, 17], rwd: [UNIT.KBD], tr: TRINKET.PLATE_RUNE, mbr: 5, gt: 28, gd: 650, ach: -1, song: 9,
        objective: { kind: 'capture_structures', terrain: TERRAIN.TEMPLE, count: 1, label: "Saradomin's Citadel Temple" },
        dsc: '5★ 3-LAYER COASTAL CITADEL! From a compact 5-unit beachhead vanguard, race your Barbarians to seize outer coastal towers while fending off roving Owls and Unicorn scouts—then crack the White Knight & Monk curtain wall to claim Commander Zilyana’s Citadel Temple!',
      },
      map: buildMapFromSpec({
        name: "Saradomin's Bastion", w: 38, h: 28, theme: THEMES.PLAINS, rows: c.rows(),
        owners: [
          { x: 5, y: 23, own: 0 }, { x: 8, y: 25, own: 0 },
          { x: 32, y: 8, own: 1 }, { x: 30, y: 6, own: 1 }, { x: 28, y: 4, own: 1 }, { x: 22, y: 5, own: 1 },
        ],
        mods: [
          { x: 30, y: 6, name: 'Citadel Temple', ownr: 1, objective: true },
          { x: 12, y: 20, name: 'West Coast Tower', ownr: -1 },
          { x: 19, y: 23, name: 'South Cove Tower', ownr: -1 },
        ],
        units: [
          // P0: Compact 5-unit beachhead vanguard (2 Barbarians, Ork, Hobgoblin, Ogre Shaman)
          { x: 6, y: 22, c: UNIT.BARBARIAN, o: 0 },
          { x: 7, y: 23, c: UNIT.BARBARIAN, o: 0 },
          { x: 6, y: 24, c: UNIT.ORK, o: 0 },
          { x: 5, y: 22, c: UNIT.HOBGOBLIN, o: 0 },
          { x: 4, y: 23, c: UNIT.OGRE_SHAMAN, o: 0 },
          // P1 Layer 1: Roving Saradomin Owls & Unicorn scouts
          { x: 12, y: 20, c: UNIT.OWL, o: 1 },
          { x: 14, y: 14, c: UNIT.OWL, o: 1 },
          { x: 19, y: 23, c: UNIT.UNICORN, o: 1 },
          { x: 15, y: 18, c: UNIT.UNICORN, o: 1 },
          // P1 Layer 2: Mid-wall White Knights, Monks, Rangers & Centaur
          { x: 20, y: 10, c: UNIT.WHITE_KNIGHT, o: 1, guard: true },
          { x: 25, y: 15, c: UNIT.WHITE_KNIGHT, o: 1, guard: true },
          { x: 22, y: 13, c: UNIT.MONK, o: 1, guard: true },
          { x: 26, y: 14, c: UNIT.MONK, o: 1 },
          { x: 23, y: 9,  c: UNIT.SARA_RANGER, o: 1, guard: true },
          { x: 21, y: 7,  c: UNIT.CENTAUR, o: 1, guard: true },
          // P1 Layer 3: Inner Citadel Keep led by Commander Zilyana
          { x: 30, y: 6,  c: UNIT.ICYENE, o: 1, nm: 'Commander Zilyana', str: 46, guard: true },
          { x: 28, y: 9,  c: UNIT.SARA_MAGE, o: 1, guard: true },
          { x: 31, y: 7,  c: UNIT.PRIEST, o: 1, guard: true },
          { x: 29, y: 8,  c: UNIT.WHITE_KNIGHT, o: 1, guard: true },
        ],
      }),
    };
  })();

  // 17. [id=8] God Wars: Seat of War (40x34 Ice, 5★ — Jagged Glacial Basin!)
  // ~28% impassable ice-cliffs '^' & frozen fjord 'W' carving 4 distinct asymmetric God valleys (Bandos SW, Saradomin NW, Zamorak NE, Armadyl SE)
  // converging on the Neutral Center Portal, with 3 Optional Neutral Guardians (KBD, Ancient Ent, Pyrelord) in cliff-rimmed side vaults.
  const m8 = (() => {
    const c = makeCanvas(40, 34, '.');
    // Carve voids FIRST: outer glacier corners, frozen E/W fjords, asymmetric valley ridges, and 3 cliff-rimmed Guardian vaults
    carveCornerVoid(c, 'nw', 7, 5, '^', 1);
    carveCornerVoid(c, 'ne', 7, 5, '^', 2);
    carveCornerVoid(c, 'sw', 7, 5, '^', 3);
    carveCornerVoid(c, 'se', 7, 5, '^', 4);
    carveRegion(c, (x, y) => {
      const westFjord = x <= 3 && y >= 12 && y <= 21;
      const eastFjord = x >= 36 && y >= 12 && y <= 21;
      return westFjord || eastFjord;
    }, 'W');
    carveRegion(c, (x, y) => {
      // North Guardian Vault (center-north cliff ring around x=18..22, y=2..6, entrance at x=20,y=7..8)
      const nVault = (x >= 16 && x <= 24 && y <= 6) && !(x >= 19 && x <= 21 && y >= 3 && y <= 6);
      const nDoor = x === 20 && (y === 6 || y === 7);
      // South Guardian Vault (center-south cliff ring around x=18..22, y=27..31, entrance at x=20,y=26..27)
      const sVault = (x >= 16 && x <= 24 && y >= 27) && !(x >= 19 && x <= 21 && y >= 27 && y <= 30);
      const sDoor = x === 20 && (y === 26 || y === 27);
      // West Guardian Vault (around x=4..8, y=15..18, entrance east at x=9,y=17)
      const wVault = (x >= 4 && x <= 9 && y >= 14 && y <= 19) && !(x >= 5 && x <= 8 && y >= 15 && y <= 18);
      const wDoor = x === 9 && (y === 16 || y === 17);
      // Asymmetric East glacier spur, basin rim & valley dividers
      const eSpur = x >= 29 && x <= 35 && y >= 14 && y <= 19;
      const nwDivider = x >= 11 && x <= 14 && y >= 10 && y <= 12;
      const neDivider = x >= 25 && x <= 28 && y >= 10 && y <= 12;
      const swDivider = x >= 11 && x <= 14 && y >= 21 && y <= 23;
      const seDivider = x >= 25 && x <= 28 && y >= 21 && y <= 23;
      const rim = (y === 0 || y === 33) && (x <= 15 || x >= 25);
      if (nDoor || sDoor || wDoor) return false;
      return nVault || sVault || wVault || eSpur || nwDivider || neDivider || swDivider || seDivider || rim;
    }, '^');
    // Frozen river arms with bridges separating outer flanks
    drawPolyline(c, [[9, 13], [14, 15]], '~');
    drawPolyline(c, [[26, 15], [30, 13]], '~');
    // Central Colosseum ("The Seat of War")
    drawFortress(c, 16, 13, 24, 20, [[20, 13, ':'], [20, 20, ':'], [16, 16, ':'], [24, 17, ':']]);
    stampTiles(c, [
      // 1 Home Portal per God + 1 Contested Neutral Center Portal
      [8, 27, 'P'],  // Bandos Home Portal (SW)
      [8, 6, 'P'],   // Saradomin Home Portal (NW)
      [31, 6, 'P'],  // Zamorak Home Portal (NE)
      [31, 27, 'P'], // Armadyl Home Portal (SE)
      [20, 16, 'P'], // Neutral Center Portal
      // 3 Cliff-Rimmed Guardian Vault Temples
      [20, 4, 'A'],  // North Vault (King Black Dragon)
      [6, 17, 'A'],  // West Vault (Ancient Ent)
      [20, 29, 'A'], // South Vault (Pyrelord)
      // Bridges & Arena Watchtowers
      [11, 14, '='], [28, 14, '='],
      [15, 13, 'O'], [25, 13, 'O'], [15, 20, 'O'], [25, 20, 'O'],
      // Valley & road Villages
      [5, 25, 'V'], [11, 29, 'V'], [13, 25, 'V'],
      [5, 8, 'V'],  [11, 4, 'V'],  [13, 8, 'V'],
      [34, 8, 'V'], [28, 4, 'V'],  [26, 8, 'V'],
      [34, 25, 'V'], [28, 29, 'V'], [26, 25, 'V'],
      [13, 17, 'V'], [27, 17, 'V'], [20, 10, 'V'], [20, 23, 'V'],
    ]);
    drawRoad(c, [[8, 27], [13, 25], [15, 20], [16, 16], [20, 16]]);
    drawRoad(c, [[8, 6], [13, 8], [15, 13], [16, 16]]);
    drawRoad(c, [[31, 6], [26, 8], [25, 13], [24, 17], [20, 16]]);
    drawRoad(c, [[31, 27], [26, 25], [25, 20], [24, 17]]);
    drawRoad(c, [[20, 4], [20, 10], [20, 13]]);
    drawRoad(c, [[20, 20], [20, 23], [20, 29]]);
    drawRoad(c, [[6, 17], [13, 17], [16, 16]]);
    return {
      meta: {
        id: 8, mid: 8, name: 'God Wars: Seat of War', df: 5, w: 40, h: 34, mpt: THEMES.ICE, mpsz: 0, pos: 0, flg: 0,
        ngb: [4], ptc: [-1, 18, 17, 16, 20], team: [0, 1, 2, 3, 4], rwd: [UNIT.KALPHITE_QUEEN], tr: TRINKET.EARTHQUAKE, mbr: 5, gt: 32, gd: 800, ach: -1, song: 10,
        objective: { kind: 'capture_portal' },
        dsc: 'GRAND FINALE — JAGGED GLACIAL BASIN! Four asymmetric God valleys—Bandos SW, Saradomin NW, Zamorak NE, Armadyl SE—converge on the Neutral Center Portal. Detour into 3 cliff-rimmed side vaults to slay Optional Neutral Guardians (King Black Dragon, Ancient Ent, Pyrelord) for +250 Gold & an Army Blessing!',
      },
      map: buildMapFromSpec({
        name: 'God Wars: Seat of War', w: 40, h: 34, theme: THEMES.ICE, nump: 5, rows: c.rows(),
        owners: [
          // Bandos (SW — 1 Home Portal + 3 Villages)
          { x: 8, y: 27, own: 0 }, { x: 5, y: 25, own: 0 }, { x: 11, y: 29, own: 0 }, { x: 13, y: 25, own: 0 },
          // Zamorak (NE — 1 Home Portal + 3 Villages)
          { x: 31, y: 6, own: 1 }, { x: 34, y: 8, own: 1 }, { x: 28, y: 4, own: 1 }, { x: 26, y: 8, own: 1 },
          // Saradomin (NW — 1 Home Portal + 3 Villages)
          { x: 8, y: 6, own: 2 }, { x: 5, y: 8, own: 2 }, { x: 11, y: 4, own: 2 }, { x: 13, y: 8, own: 2 },
          // Armadyl (SE — 1 Home Portal + 3 Villages)
          { x: 31, y: 27, own: 3 }, { x: 34, y: 25, own: 3 }, { x: 28, y: 29, own: 3 }, { x: 26, y: 25, own: 3 },
        ],
        mods: [
          { x: 20, y: 16, name: 'Neutral Center Portal', ownr: -1 },
          { x: 20, y: 4, name: 'North Dragon Vault', ownr: -1 },
          { x: 6, y: 17, name: 'West Ancient Vault', ownr: -1 },
          { x: 20, y: 29, name: 'South Ember Vault', ownr: -1 },
        ],
        units: [
          // P0: Bandos Warband (SW)
          { x: 9,  y: 26, c: UNIT.OURG, o: 0, nm: 'General Graardor' },
          { x: 10, y: 27, c: UNIT.CYCLOPS, o: 0 },
          { x: 8,  y: 25, c: UNIT.ORK, o: 0 },
          { x: 11, y: 26, c: UNIT.TZHAAR_KET, o: 0 },
          { x: 9,  y: 28, c: UNIT.CANNON, o: 0 },
          { x: 7,  y: 26, c: UNIT.OGRE_SHAMAN, o: 0 },
          { x: 7,  y: 28, c: UNIT.HOBGOBLIN, o: 0 },
          { x: 10, y: 28, c: UNIT.HOBGOBLIN, o: 0 },
          { x: 6,  y: 27, c: UNIT.PORTAL_MAGE, o: 0 },
          { x: 12, y: 25, c: UNIT.GOBLIN_PRIEST, o: 0 },
          { x: 12, y: 26, c: UNIT.BARBARIAN, o: 0 },
          // P1: Zamorak God Wars (NE)
          { x: 30, y: 7,  c: UNIT.PYRELORD, o: 1, nm: "K'ril Tsutsaroth", str: 50 },
          { x: 29, y: 6,  c: UNIT.BLACK_DEMON, o: 1 },
          { x: 31, y: 8,  c: UNIT.BLACK_DEMON, o: 1 },
          { x: 28, y: 7,  c: UNIT.VYREWATCH, o: 1 },
          { x: 29, y: 8,  c: UNIT.VYREWATCH, o: 1 },
          { x: 30, y: 9,  c: UNIT.ZAM_MAGE, o: 1 },
          { x: 32, y: 6,  c: UNIT.BLACK_KNIGHT, o: 1 },
          { x: 32, y: 8,  c: UNIT.BLACK_KNIGHT, o: 1 },
          { x: 27, y: 6,  c: UNIT.HELLHOUND, o: 1 },
          { x: 28, y: 9,  c: UNIT.BARBARIAN, o: 1 },
          // P2: Saradomin Citadel (NW)
          { x: 9,  y: 7,  c: UNIT.ICYENE, o: 2, nm: 'Commander Zilyana', str: 46 },
          { x: 10, y: 6,  c: UNIT.LION, o: 2 },
          { x: 8,  y: 8,  c: UNIT.LION, o: 2 },
          { x: 11, y: 7,  c: UNIT.CENTAUR, o: 2 },
          { x: 10, y: 8,  c: UNIT.SARA_MAGE, o: 2 },
          { x: 9,  y: 9,  c: UNIT.PRIEST, o: 2 },
          { x: 7,  y: 6,  c: UNIT.WHITE_KNIGHT, o: 2 },
          { x: 7,  y: 8,  c: UNIT.WHITE_KNIGHT, o: 2 },
          { x: 12, y: 6,  c: UNIT.CENTAUR, o: 2 },
          { x: 11, y: 9,  c: UNIT.BARBARIAN, o: 2 },
          // P3: Armadyl Eyrie (SE)
          { x: 30, y: 26, c: UNIT.ICYENE, o: 3, nm: "General Kree'arra", str: 46 },
          { x: 29, y: 27, c: UNIT.BLUE_DRAGON, o: 3 },
          { x: 31, y: 25, c: UNIT.AVIANSIE, o: 3 },
          { x: 28, y: 26, c: UNIT.AVIANSIE, o: 3 },
          { x: 29, y: 25, c: UNIT.AVIANSIE, o: 3 },
          { x: 30, y: 24, c: UNIT.CENTAUR, o: 3 },
          { x: 32, y: 27, c: UNIT.SARA_RANGER, o: 3 },
          { x: 32, y: 25, c: UNIT.SARA_RANGER, o: 3 },
          { x: 27, y: 27, c: UNIT.AVIANSIE, o: 3 },
          { x: 28, y: 24, c: UNIT.BARBARIAN, o: 3 },
          // P4: 3 Optional Neutral Guardians (cliff-rimmed side vaults)
          { x: 20, y: 4,  c: UNIT.KBD, o: 4, nm: 'King Black Dragon', str: 55, guard: true, guardian: true },
          { x: 6,  y: 17, c: UNIT.ENT, o: 4, nm: 'Ancient Ent', str: 44, guard: true, guardian: true },
          { x: 20, y: 29, c: UNIT.PYRELORD, o: 4, nm: 'Ashen Pyrelord', str: 44, guard: true, guardian: true },
        ],
      }),
    };
  })();

  return [m14, m4, m0, m13, m8];
}
