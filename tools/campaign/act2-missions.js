import { buildMapFromSpec, createCanvas } from '../map-builder/ascii-map.js';
import { THEMES, TERRAIN } from '../data/terrain.js';
import { UNIT } from '../data/units.js';
import { TRINKET } from '../data/trinkets.js';
import {
  drawPolyline, drawRoad, drawFortress, stampTiles, carveCornerVoid, carveRegion,
} from './map-helpers.js';

/**
 * Act II — THE WARPATH ACROSS GIELINOR (Missions 7–12, Difficulty 3★–4★)
 * Bandos's united Warband spills out of the mountains to claim living weapons:
 * amphibious beasts, cannon batteries, obsidian titans, and Cyclops stun-breakers.
 */
export function buildAct2Missions() {
  // 7. [id=6] Waterbirth Landing (32x26 Ice/Sea, 3★ — Jagged Archipelago & Amphibious Beachhead!)
  // Asymmetric hook: Bandos starts with NO owned portal on a southern beachhead; Mogres & Dagannoths swim open channels
  // to seize the neutral West Reef Portal while 2 Barbarian Spearwomen push the stepping-stone causeway.
  const m6 = (() => {
    const c = Object.assign(createCanvas(32, 26, '.'), { w: 32, h: 26 });
    // 1) Carve ~41% jagged Deep Sea ('W') and sea-cliff rocks ('^') FIRST
    carveCornerVoid(c, 'nw', 5, 5, 'W', 2);
    carveCornerVoid(c, 'ne', 5, 5, 'W', 3);
    carveCornerVoid(c, 'sw', 10, 8, 'W', 5);
    carveCornerVoid(c, 'se', 10, 8, 'W', 7);
    carveRegion(c, (x, y) => {
      const waveA = Math.sin(x * 0.45) * 1.1;
      const waveB = Math.cos(y * 0.5) * 0.9;
      // Southern sea channel isolating the southern beachhead (y=18..20)
      if (y >= 18 + waveA * 0.5 && y <= 20 + waveA * 0.5) return true;
      // Outer southern rim sea outside the beachhead
      if (y >= 21 && (x < 9 || x > 22)) return true;
      // West & East sea channels isolating West Reef, Central Atoll, and East Skerry
      if (y >= 8 && y <= 18 && x >= 10 + waveB * 0.5 && x <= 12 + waveB * 0.5) return true;
      if (y >= 8 && y <= 18 && x >= 20 + waveB * 0.5 && x <= 22 + waveB * 0.5) return true;
      // Northern channel separating Waterbirth Keep from the outer reefs
      if (y >= 7 + waveA * 0.4 && y <= 9 + waveA * 0.4 && (x < 28 && x > 3)) return true;
      // Jagged northern fjord bites
      if (y <= 1 && (x < 8 || x > 23)) return true;
      return false;
    }, 'W');
    // Carve rocky sea-cliff outcrops on islands
    c.blob(4, 11, 1.5, 1.2, '^').blob(27, 11, 1.5, 1.2, '^').blob(7, 3, 2, 1.2, '^').blob(24, 3, 2, 1.2, '^');

    // 2) Ensure island silhouettes & stepping-stone islets are solid passable terrain
    c.blob(16, 23, 5.5, 2.2, '.'); // Tiny southern beachhead
    c.blob(6, 13, 3.8, 3.5, '.');  // West Reef Island (neutral portal)
    c.blob(16, 14, 3.8, 3.2, '.'); // Central Watchtower Atoll
    c.blob(26, 14, 3.5, 3.2, '.'); // East Skerry Island
    c.blob(16, 4, 10.5, 3.2, '.'); // Northern Waterbirth Keep plateau
    c.blob(16, 19, 1.8, 1.1, '.'); // Stepping-stone islet between beachhead and central atoll
    // Re-stamp rocky headland cliffs
    c.set(3, 11, '^').set(4, 11, '^').set(28, 11, '^').set(27, 11, '^');
    c.set(8, 2, '^').set(9, 2, '^').set(23, 2, '^').set(24, 2, '^');

    // 3) Fortify Northern Waterbirth Keep & build strictly orthogonal stepping-stone bridges
    drawFortress(c, 12, 1, 20, 6, [[16, 6, ':'], [12, 4, 'x'], [20, 4, 'x']]);
    drawRoad(c, [[16, 24], [16, 19], [16, 14], [16, 4]]);
    drawRoad(c, [[12, 23], [16, 24], [20, 23]]);
    // Orthogonal bridge linking West Reef north into Waterbirth Keep once captured
    drawRoad(c, [[6, 13], [8, 13], [8, 6], [11, 6], [16, 4]]);
    drawRoad(c, [[16, 14], [26, 14]]);
    stampTiles(c, [
      [16, 4, 'P'], [5, 13, 'P'],
      [16, 14, 'O'], [26, 14, 'O'], [10, 4, 'O'],
      [13, 23, 'V'], [19, 23, 'V'],
      [7, 15, 'V'], [14, 15, 'V'], [25, 12, 'V'],
      [11, 6, 'V'], [21, 5, 'V'],
      [16, 21, '='], [16, 17, '='], [16, 8, '='], [16, 9, '='],
      [8, 7, '='], [8, 8, '='], [8, 9, '='],
    ]);

    return {
      meta: {
        id: 6, mid: 6, name: 'Waterbirth Landing', df: 3, w: 32, h: 26, mpt: THEMES.ICE, mpsz: 0, pos: 0, flg: 0,
        ngb: [1], ptc: [-1, 6], rwd: [UNIT.DAGANNOTH, UNIT.MOGRE], tr: TRINKET.SPIRITUAL_SHIELD, mbr: 3, gt: 20, gd: 340, ach: -1, song: 3,
        objective: { kind: 'capture_portal' },
        dsc: 'Stranded on a jagged southern beachhead with NO summoning portal! Swim your amphibious Mogres and Dagannoths straight across the freezing sea to seize the neutral West Reef Portal while two Barbarian Spearwomen fight up the stepping-stone causeway.',
      },
      map: buildMapFromSpec({
        name: 'Waterbirth Landing', w: 32, h: 26, theme: THEMES.ICE, rows: c.rows(),
        owners: [
          { x: 13, y: 23, own: 0 }, { x: 19, y: 23, own: 0 },
          { x: 16, y: 4, own: 1 }, { x: 21, y: 5, own: 1 },
        ],
        mods: [
          { x: 5, y: 13, name: 'West Reef Portal', ownr: -1 },
          { x: 16, y: 4, name: 'Waterbirth Keep', ownr: 1 },
        ],
        units: [
          // P0: Bandos Amphibious Beachhead (NO starting portal!)
          { x: 14, y: 22, c: UNIT.MOGRE, o: 0 },
          { x: 17, y: 22, c: UNIT.MOGRE, o: 0 },
          { x: 12, y: 23, c: UNIT.MOGRE, o: 0 },
          { x: 15, y: 22, c: UNIT.DAGANNOTH, o: 0 },
          { x: 18, y: 22, c: UNIT.DAGANNOTH, o: 0 },
          { x: 15, y: 23, c: UNIT.SPEARWOMAN, o: 0 },
          { x: 17, y: 23, c: UNIT.SPEARWOMAN, o: 0 },
          { x: 16, y: 23, c: UNIT.GOBLIN_PRIEST, o: 0 },
          { x: 16, y: 24, c: UNIT.HOBGOBLIN, o: 0 },
          // P1: Entrenched Fremennik / Saradomin & Waterbirth Defenders
          { x: 6,  y: 13, c: UNIT.BARBARIAN, o: 1, guard: true },
          { x: 7,  y: 14, c: UNIT.SPEARWOMAN, o: 1, guard: true },
          { x: 6,  y: 15, c: UNIT.PALADIN, o: 1 },
          { x: 16, y: 14, c: UNIT.DAGANNOTH, o: 1, nm: 'Dagannoth Prime', str: 30, guard: true },
          { x: 15, y: 15, c: UNIT.SARA_RANGER, o: 1, guard: true },
          { x: 17, y: 15, c: UNIT.MOGRE, o: 1 },
          { x: 26, y: 14, c: UNIT.DAGANNOTH, o: 1, nm: 'Dagannoth Rex', str: 28, guard: true },
          { x: 25, y: 13, c: UNIT.SPEARWOMAN, o: 1 },
          { x: 27, y: 15, c: UNIT.SEA_SLUG, o: 1 },
          { x: 14, y: 5,  c: UNIT.PALADIN, o: 1 },
          { x: 18, y: 5,  c: UNIT.SARA_RANGER, o: 1 },
          { x: 16, y: 3,  c: UNIT.MOGRE, o: 1 },
          { x: 19, y: 3,  c: UNIT.SEA_SLUG, o: 1 },
        ],
      }),
    };
  })();

  // 8. [id=10] The Cannon Line (34x24 Coastal Plateau, 3★ — Cliff-Backed Artillery Puzzle!)
  // Asymmetric hook: 8-unit Bandos artillery force (3 undeployed Dwarf Cannons + 2 Barbarians + 3 Ogre/Ork guards)
  // races 13 marching Guthixians for the 3 mid-plateau Watchtowers between northern cliffs and southern sea!
  const m10 = (() => {
    const c = Object.assign(createCanvas(34, 24, '.'), { w: 34, h: 24 });
    // 1) Carve ~31% Deep Sea south + Mountain ridge north FIRST
    carveCornerVoid(c, 'sw', 8, 4, 'W', 2);
    carveCornerVoid(c, 'se', 9, 5, 'W', 4);
    carveCornerVoid(c, 'nw', 6, 4, '^', 1);
    carveCornerVoid(c, 'ne', 6, 4, '^', 3);
    carveRegion(c, (x, y) => {
      const coastWave = Math.sin(x * 0.35) * 1.1;
      return y >= 20 + coastWave;
    }, 'W');
    carveRegion(c, (x, y) => {
      const cliffWave = Math.cos(x * 0.4) * 0.9;
      return y <= 2 + cliffWave;
    }, '^');
    // Cliff spurs dividing the plateau into 3 distinct cannon firing lanes
    c.blob(14, 7, 1.5, 1.8, '^').blob(20, 7, 1.5, 1.8, '^').blob(17, 16, 1.5, 1.3, '^');
    c.blob(9, 10, 2, 1.5, 'T').blob(24, 15, 2.2, 1.5, 'T');

    // 2) Fortify eastern Guthixian cliff camp and stamp plateau Watchtowers & Villages
    drawFortress(c, 25, 5, 32, 11, [[25, 8, ':'], [28, 11, ':']]);
    drawRoad(c, [[5, 13], [11, 12], [17, 11], [23, 9], [28, 8]]);
    drawRoad(c, [[5, 13], [11, 7], [17, 6], [23, 6], [28, 8]]);
    drawRoad(c, [[5, 13], [11, 16], [16, 14], [22, 13], [28, 11]]);
    stampTiles(c, [
      [5, 13, 'P'], [29, 8, 'P'],
      [17, 6, 'O'], [17, 11, 'O'], [16, 14, 'O'],
      [8, 15, 'V'], [10, 9, 'V'], [12, 14, 'V'],
      [22, 7, 'V'], [23, 13, 'V'], [26, 14, 'V'],
    ]);

    return {
      meta: {
        id: 10, mid: 10, name: 'The Cannon Line', df: 3, w: 34, h: 24, mpt: THEMES.PLAINS, mpsz: 0, pos: 0, flg: 0,
        ngb: [4, 9, 11, 3], ptc: [-1, 7], rwd: [UNIT.ORK], tr: TRINKET.FIRE_SHOWER, mbr: 3, gt: 20, gd: 360, ach: -1, song: 4,
        objective: { kind: 'capture_portal' },
        dsc: 'Guthix’s vanguard marches across the cliff-backed coastal plateau! With only 8 troops—3 undeployed Dwarf Cannons, 2 Barbarians, and 3 Ogre/Ork guards—sprint your Barbarians for the 3 mid-plateau watchtowers and deploy your cannon battery across the cliff lanes.',
      },
      map: buildMapFromSpec({
        name: 'The Cannon Line', w: 34, h: 24, theme: THEMES.PLAINS, rows: c.rows(),
        owners: [
          { x: 5, y: 13, own: 0 }, { x: 8, y: 15, own: 0 },
          { x: 29, y: 8, own: 1 }, { x: 26, y: 14, own: 1 },
        ],
        mods: [
          { x: 17, y: 6,  name: 'North Cliff Watchtower', ownr: -1 },
          { x: 17, y: 11, name: 'Mid-Plateau Watchtower', ownr: -1 },
          { x: 16, y: 14, name: 'Coastal Overlook', ownr: -1 },
          { x: 29, y: 8,  name: 'Cliffside Stronghold', ownr: 1 },
        ],
        units: [
          // P0: Compact 8-unit Bandos Artillery Force (3 undeployed Cannons + 2 Barbarians + 3 Ogre/Ork guards)
          { x: 8,  y: 11, c: UNIT.CANNON, o: 0 },
          { x: 9,  y: 13, c: UNIT.CANNON, o: 0 },
          { x: 8,  y: 14, c: UNIT.CANNON, o: 0 },
          { x: 10, y: 10, c: UNIT.BARBARIAN, o: 0 },
          { x: 10, y: 14, c: UNIT.BARBARIAN, o: 0 },
          { x: 9,  y: 12, c: UNIT.ORK, o: 0 },
          { x: 10, y: 12, c: UNIT.ORK, o: 0 },
          { x: 7,  y: 13, c: UNIT.OGRE, o: 0 },
          // P1: 13 Marching Guthixians racing for the mid-plateau watchtowers
          { x: 22, y: 6,  c: UNIT.WOLF, o: 1 },
          { x: 21, y: 11, c: UNIT.WOLF, o: 1 },
          { x: 21, y: 14, c: UNIT.WOLF, o: 1 },
          { x: 23, y: 9,  c: UNIT.TERRORBIRD, o: 1 },
          { x: 22, y: 13, c: UNIT.TERRORBIRD, o: 1 },
          { x: 24, y: 8,  c: UNIT.DRUID, o: 1 },
          { x: 24, y: 12, c: UNIT.DRUID, o: 1 },
          { x: 23, y: 7,  c: UNIT.DWARF, o: 1 },
          { x: 23, y: 11, c: UNIT.DWARF, o: 1 },
          { x: 26, y: 10, c: UNIT.VOID_KNIGHT, o: 1 },
          { x: 26, y: 8,  c: UNIT.VOID_KNIGHT, o: 1 },
          { x: 27, y: 9,  c: UNIT.MOSS_GIANT, o: 1 },
          { x: 28, y: 7,  c: UNIT.TORTOISE, o: 1, nm: 'Shellbreaker Tortoise', str: 42 },
        ],
      }),
    };
  })();

  // 9. [id=11] Crucible of Obsidian (30x28 Volcanic Caldera Ring, 3★ — Boss Siege!)
  // ~35% impassable volcanic peaks '^' & magma sea 'W' carving an outer ring + curved obsidian bridges
  // converging on TzTok-Jad's central caldera citadel.
  const m11 = (() => {
    const c = Object.assign(createCanvas(30, 28, '.'), { w: 30, h: 28 });
    // 1) Carve outer volcanic corner peaks ('^') and magma moat ring ('W') FIRST (~35% blocked)
    carveCornerVoid(c, 'nw', 7, 6, '^', 1);
    carveCornerVoid(c, 'ne', 7, 6, '^', 2);
    carveCornerVoid(c, 'sw', 6, 5, '^', 3);
    carveCornerVoid(c, 'se', 6, 5, '^', 4);
    carveRegion(c, (x, y) => {
      const dx = (x - 15) / 1.05;
      const dy = (y - 13.5) / 0.95;
      const dist = Math.hypot(dx, dy);
      const wobble = 0.65 * Math.sin(x * 0.5 + y * 0.35);
      // Inner magma moat separating outer ring from central caldera
      if (dist >= 6.5 + wobble * 0.3 && dist <= 8.6 + wobble * 0.3) return true;
      return false;
    }, 'W');
    // Volcanic rim ridge peaks along outer edge
    carveRegion(c, (x, y) => y === 0 || y === 27 || x === 0 || x === 29, '^');

    // 2) Central Obsidian Fortress + 4 strictly orthogonal obsidian bridges across the magma moat
    c.blob(15, 13, 5.2, 4.8, '.');
    drawFortress(c, 11, 10, 19, 17, [[15, 17, ':'], [15, 10, ':'], [11, 13, ':'], [19, 13, ':']]);
    // Orthogonal L-step bridges (2-wide / axis-aligned so ground units walk cleanly into gates)
    c.line(15, 18, 15, 22, '=').line(14, 18, 14, 22, '=');
    c.line(15, 5, 15, 9, '=').line(14, 5, 14, 9, '=');
    c.line(6, 13, 10, 13, '=').line(6, 14, 10, 14, '=');
    c.line(20, 13, 24, 13, '=').line(20, 14, 24, 14, '=');

    drawRoad(c, [[8, 24], [15, 24], [22, 24]]);
    drawRoad(c, [[15, 24], [15, 13], [15, 3]]);
    drawRoad(c, [[5, 16], [5, 13], [15, 13], [25, 13], [25, 16]]);
    drawRoad(c, [[8, 4], [15, 3], [22, 4]]);
    stampTiles(c, [
      [8, 24, 'P'], [15, 11, 'P'], [15, 13, 'A'],
      [13, 15, 'O'], [17, 15, 'O'], [15, 3, 'O'],
      [15, 24, 'V'], [22, 24, 'V'], [5, 17, 'V'], [25, 17, 'V'],
      [5, 11, 'V'], [25, 11, 'V'], [9, 4, 'V'], [21, 4, 'V'],
    ]);

    return {
      meta: {
        id: 11, mid: 11, name: 'Crucible of Obsidian', df: 3, w: 30, h: 28, mpt: THEMES.BURNT, mpsz: 0, pos: 0, flg: 0,
        ngb: [15, 9, 14, 12, 10], ptc: [-1, 8], rwd: [UNIT.TZHAAR_KET], tr: TRINKET.STONE_ARMOUR, mbr: 3, gt: 20, gd: 400, ach: -1, song: 2,
        objective: { kind: 'defeat_boss' },
        dsc: 'Volcanic peaks and a boiling magma moat ring TzTok-Jad’s obsidian caldera! Advance along the outer ash ring, cross the curved obsidian bridges, strip the fortress cover with Goblin High Priest, and fell TzTok-Jad.',
      },
      map: buildMapFromSpec({
        name: 'Crucible of Obsidian', w: 30, h: 28, theme: THEMES.BURNT, rows: c.rows(),
        owners: [
          { x: 8, y: 24, own: 0 }, { x: 15, y: 24, own: 0 }, { x: 22, y: 24, own: 0 },
          { x: 15, y: 11, own: 1 }, { x: 15, y: 13, own: 1 }, { x: 13, y: 15, own: 1 }, { x: 17, y: 15, own: 1 },
        ],
        mods: [
          { x: 15, y: 13, name: 'Obsidian Crucible', ownr: 1 },
          { x: 15, y: 3,  name: 'North Caldera Rim', ownr: -1 },
        ],
        units: [
          // P0: Bandos Warband on the southern caldera arc
          { x: 9,  y: 23, c: UNIT.ORK, o: 0 },
          { x: 10, y: 24, c: UNIT.ORK, o: 0 },
          { x: 20, y: 23, c: UNIT.ORK, o: 0 },
          { x: 18, y: 24, c: UNIT.JOGRE, o: 0 },
          { x: 14, y: 23, c: UNIT.CANNON, o: 0 },
          { x: 12, y: 24, c: UNIT.GOBLIN_PRIEST, o: 0 },
          { x: 16, y: 24, c: UNIT.OGRE_SHAMAN, o: 0 },
          { x: 7,  y: 22, c: UNIT.OGRESS, o: 0 },
          { x: 21, y: 24, c: UNIT.OGRESS, o: 0 },
          // P1: TzTok-Jad & Obsidian Fortifications
          { x: 15, y: 13, c: UNIT.TZHAAR_KET, o: 1, nm: 'TzTok-Jad', str: 44, objective: true, guard: true },
          { x: 13, y: 15, c: UNIT.ZAM_RANGER, o: 1, guard: true },
          { x: 17, y: 15, c: UNIT.ZAM_RANGER, o: 1, guard: true },
          { x: 15, y: 16, c: UNIT.TZHAAR_KET, o: 1, guard: true },
          { x: 12, y: 13, c: UNIT.TZHAAR_KET, o: 1, guard: true },
          { x: 18, y: 13, c: UNIT.TZHAAR_KET, o: 1, guard: true },
          { x: 5,  y: 13, c: UNIT.HELLHOUND, o: 1 },
          { x: 25, y: 13, c: UNIT.HELLHOUND, o: 1 },
          { x: 11, y: 4,  c: UNIT.WEREWOLF, o: 1 },
          { x: 19, y: 4,  c: UNIT.WEREWOLF, o: 1 },
        ],
      }),
    };
  })();

  // 10. [id=15] Three-Way Bloodbath (34x30 Three-Pronged Coastal Bay, 3★, 3-FACTION WAR!)
  // ~32% Deep Sea 'W' carving 3 distinct peninsulas (Bandos south, Saradomin NW, Zamorak NE)
  // converging on central Bay Watchtowers & Temple!
  const m15 = (() => {
    const c = Object.assign(createCanvas(34, 30, '.'), { w: 34, h: 30 });
    // 1) Carve 3 deep coastal bays ('W') FIRST (~32% void) to leave 3 distinct peninsulas converging on center
    carveCornerVoid(c, 'sw', 8, 9, 'W', 2);
    carveCornerVoid(c, 'se', 8, 9, 'W', 4);
    carveRegion(c, (x, y) => {
      const wave = Math.sin(y * 0.45) * 1.0;
      // North bay splitting NW and NE peninsulas
      if (y <= 8 && x >= 13 + wave * 0.5 && x <= 20 - wave * 0.5) return true;
      // West coastal cove separating NW peninsula from South peninsula
      if (x <= 8 + wave * 0.5 && y >= 15 && y <= 24) return true;
      // East coastal cove separating NE peninsula from South peninsula
      if (x >= 25 - wave * 0.5 && y >= 15 && y <= 24) return true;
      return false;
    }, 'W');
    // Coastal rock cliffs & jungle/palm clusters
    c.blob(17, 1, 2, 1.2, '^').blob(2, 19, 1.5, 1.5, '^').blob(31, 19, 1.5, 1.5, '^');
    c.blob(7, 9, 1.5, 1.5, 'T').blob(26, 9, 1.5, 1.5, 'T').blob(17, 22, 2, 1.2, 'T');

    // 2) Ensure smooth central crossroads & 3 peninsula causeways
    c.blob(17, 15, 5.5, 4.5, '.');
    drawRoad(c, [[17, 27], [17, 21], [17, 15]]);
    drawRoad(c, [[17, 27], [13, 24], [13, 18], [13, 12], [9, 9], [5, 5]]);
    drawRoad(c, [[17, 27], [21, 24], [21, 18], [21, 12], [25, 9], [28, 5]]);
    drawRoad(c, [[13, 12], [17, 15], [21, 12]]);
    drawRoad(c, [[13, 18], [17, 15], [21, 18]]);
    stampTiles(c, [
      [17, 27, 'P'], [5, 5, 'P'], [28, 5, 'P'],
      [17, 15, 'A'],
      [13, 12, 'O'], [21, 12, 'O'], [13, 18, 'O'], [21, 18, 'O'],
      [13, 25, 'V'], [21, 25, 'V'], [15, 21, 'V'], [19, 21, 'V'],
      [4, 9, 'V'], [9, 5, 'V'], [10, 10, 'V'],
      [29, 9, 'V'], [24, 5, 'V'], [23, 10, 'V'],
    ]);

    return {
      meta: {
        id: 15, mid: 15, name: 'Three-Way Bloodbath', df: 3, w: 34, h: 30, mpt: THEMES.DESERT, mpsz: 0, pos: 0, flg: 0,
        ngb: [11, 12, 16], ptc: [-1, 9, 10], team: [0, 1, 2], rwd: [UNIT.CYCLOPS], tr: TRINKET.BRIDGER, mbr: 3, gt: 20, gd: 400, ach: -1, song: 4,
        objective: { kind: 'capture_structures', terrain: TERRAIN.TOWER, count: 4, label: 'all 4 Bay Watchtowers' },
        dsc: '3-FACTION COASTAL WAR! Three narrow peninsulas—Bandos south, Saradomin northwest, and Zamorak northeast—converge on four central Bay Watchtowers. Let your rivals bleed over the causeways, stun their champions with Cyclops, and claim all 4 Watchtowers.',
      },
      map: buildMapFromSpec({
        name: 'Three-Way Bloodbath', w: 34, h: 30, theme: THEMES.DESERT, nump: 3, rows: c.rows(),
        owners: [
          { x: 17, y: 27, own: 0 }, { x: 13, y: 25, own: 0 }, { x: 21, y: 25, own: 0 },
          { x: 5, y: 5, own: 1 }, { x: 9, y: 5, own: 1 }, { x: 4, y: 9, own: 1 },
          { x: 28, y: 5, own: 2 }, { x: 24, y: 5, own: 2 }, { x: 29, y: 9, own: 2 },
        ],
        mods: [
          { x: 13, y: 12, name: 'NW Bay Watchtower', ownr: 1, objective: true },
          { x: 21, y: 12, name: 'NE Bay Watchtower', ownr: 2, objective: true },
          { x: 13, y: 18, name: 'SW Bay Watchtower', ownr: -1, objective: true },
          { x: 21, y: 18, name: 'SE Bay Watchtower', ownr: -1, objective: true },
          { x: 17, y: 15, name: 'Sunken Shoal Temple', ownr: -1 },
        ],
        units: [
          // P0: Bandos Southern Peninsula (8 units)
          { x: 17, y: 24, c: UNIT.CYCLOPS, o: 0 },
          { x: 15, y: 25, c: UNIT.ORK, o: 0 },
          { x: 19, y: 25, c: UNIT.ORK, o: 0 },
          { x: 16, y: 24, c: UNIT.TZHAAR_KET, o: 0 },
          { x: 18, y: 24, c: UNIT.OGRE_SHAMAN, o: 0 },
          { x: 14, y: 26, c: UNIT.OGRESS, o: 0 },
          { x: 20, y: 26, c: UNIT.OGRESS, o: 0 },
          { x: 17, y: 26, c: UNIT.GOBLIN_PRIEST, o: 0 },
          // P1: Saradomin Northwest Peninsula (8 units)
          { x: 6,  y: 6,  c: UNIT.UNICORN, o: 1 },
          { x: 7,  y: 5,  c: UNIT.WHITE_KNIGHT, o: 1 },
          { x: 5,  y: 7,  c: UNIT.WHITE_KNIGHT, o: 1 },
          { x: 13, y: 12, c: UNIT.SARA_RANGER, o: 1, guard: true },
          { x: 9,  y: 8,  c: UNIT.PALADIN, o: 1 },
          { x: 8,  y: 10, c: UNIT.PALADIN, o: 1 },
          { x: 10, y: 7,  c: UNIT.SARA_MAGE, o: 1 },
          { x: 7,  y: 8,  c: UNIT.PRIEST, o: 1 },
          // P2: Zamorak Northeast Peninsula (8 units)
          { x: 27, y: 6,  c: UNIT.BLACK_KNIGHT, o: 2 },
          { x: 26, y: 5,  c: UNIT.BLACK_KNIGHT, o: 2 },
          { x: 28, y: 7,  c: UNIT.HELLHOUND, o: 2 },
          { x: 24, y: 8,  c: UNIT.HELLHOUND, o: 2 },
          { x: 21, y: 12, c: UNIT.ZAM_RANGER, o: 2, guard: true },
          { x: 25, y: 10, c: UNIT.ZAM_MAGE, o: 2 },
          { x: 23, y: 7,  c: UNIT.WEREWOLF, o: 2 },
          { x: 26, y: 8,  c: UNIT.WEREWOLF, o: 2 },
        ],
      }),
    };
  })();

  // 11. [id=12] Tomb of the Six (24x34 Subterranean Catacomb Gauntlet, 4★ — Asymmetric Tomb Raid!)
  // ~35% solid mountain rock-walls '^' carving a twisting multi-chamber crypt.
  // Compact 8-unit Bandos raiding party with NO starting portal until capturing the outer crypt neutral portal,
  // + 20 pre-placed battlefield Bones while 2 Necromancers raise Skeletons behind the 4 guarded Barrows Brothers!
  const m12 = (() => {
    const c = Object.assign(createCanvas(24, 34, '.'), { w: 24, h: 34 });
    // 1) Carve ~35% subterranean cavern rock ('^') creating a twisting 4-chamber gauntlet FIRST
    carveCornerVoid(c, 'nw', 3, 3, '^', 1);
    carveCornerVoid(c, 'ne', 3, 3, '^', 2);
    carveCornerVoid(c, 'sw', 4, 4, '^', 3);
    carveCornerVoid(c, 'se', 4, 4, '^', 4);
    carveRegion(c, (x, y) => {
      // Solid outer subterranean rock walls
      if (x <= 1 || x >= 22 || y === 0 || y === 33) return true;
      // Undulating side rock shelves pinching between chambers
      if (y >= 24 && y <= 26 && (x <= 6 || x >= 16)) return true; // Entry choke
      if (y >= 16 && y <= 18 && (x <= 3 || x >= 13)) return true; // West-curving crypt bottleneck
      if (y >= 8  && y <= 10 && (x <= 10 || x >= 20)) return true; // East-curving sanctum bottleneck
      return false;
    }, '^');

    // 2) Inner crypt walls & breached gates inside the Upper Barrows Sanctum
    drawFortress(c, 5, 2, 18, 7, [[15, 7, ':'], [16, 7, ':'], [5, 5, 'x'], [18, 5, 'x']]);
    drawRoad(c, [[11, 31], [11, 25], [11, 21], [8, 17], [8, 13], [15, 9], [15, 4]]);
    drawRoad(c, [[8, 13], [16, 13], [15, 9]]);
    stampTiles(c, [
      [11, 21, 'P'], // Outer Crypt Neutral Portal!
      [11, 4, 'P'],  // Inner Barrows Portal (P1)
      [15, 4, 'A'],  // Barrows Sanctum
      [8, 13, 'O'], [16, 13, 'O'],
      [8, 22, 'V'], [15, 22, 'V'], [6, 12, 'V'], [18, 12, 'V'], [7, 4, 'V'],
    ]);

    return {
      meta: {
        id: 12, mid: 12, name: 'Tomb of the Six', df: 4, w: 24, h: 34, mpt: THEMES.SWAMP, mpsz: 0, pos: 0, flg: 0,
        ngb: [11, 15, 16, 13], ptc: [-1, 11], rwd: [UNIT.GORILLA], tr: TRINKET.SHRINE_BANDOS, mbr: 4, gt: 22, gd: 440, ach: -1, song: 1,
        objective: { kind: 'defeat_boss' },
        dsc: 'Your 8-unit elite raiding party enters the subterranean catacombs with NO starting portal! Seize the neutral Outer Crypt Portal fast, then fight through 20 bone-strewn chambers as two Necromancers raise skeletons behind Dharok, Karil, Ahrim, and Verac.',
      },
      map: buildMapFromSpec({
        name: 'Tomb of the Six', w: 24, h: 34, theme: THEMES.SWAMP, rows: c.rows(),
        owners: [
          { x: 11, y: 4, own: 1 }, { x: 15, y: 4, own: 1 }, { x: 7, y: 4, own: 1 },
        ],
        mods: [
          { x: 11, y: 21, name: 'Outer Crypt Portal', ownr: -1 },
          { x: 15, y: 4,  name: 'Barrows Sanctum', ownr: 1 },
          // 20 pre-placed battlefield Bones across the catacomb chambers for the 2 Necromancers
          { x: 10, y: 23, bones: true }, { x: 13, y: 23, bones: true },
          { x: 9,  y: 20, bones: true }, { x: 14, y: 20, bones: true },
          { x: 7,  y: 18, bones: true }, { x: 10, y: 18, bones: true },
          { x: 6,  y: 15, bones: true }, { x: 9,  y: 15, bones: true },
          { x: 12, y: 14, bones: true }, { x: 15, y: 14, bones: true },
          { x: 10, y: 12, bones: true }, { x: 14, y: 12, bones: true },
          { x: 17, y: 11, bones: true }, { x: 13, y: 10, bones: true },
          { x: 14, y: 8,  bones: true }, { x: 16, y: 8,  bones: true },
          { x: 9,  y: 6,  bones: true }, { x: 12, y: 6,  bones: true },
          { x: 14, y: 5,  bones: true }, { x: 16, y: 5,  bones: true },
        ],
        units: [
          // P0: Compact 8-unit Elite Raiding Party (NO starting portal!)
          { x: 11, y: 29, c: UNIT.CYCLOPS, o: 0 },
          { x: 10, y: 29, c: UNIT.ORK, o: 0 },
          { x: 12, y: 29, c: UNIT.ORK, o: 0 },
          { x: 11, y: 30, c: UNIT.TZHAAR_KET, o: 0 },
          { x: 10, y: 30, c: UNIT.OGRE_SHAMAN, o: 0 },
          { x: 12, y: 30, c: UNIT.GOBLIN_PRIEST, o: 0 },
          { x: 9,  y: 30, c: UNIT.BARBARIAN, o: 0 },
          { x: 13, y: 30, c: UNIT.SPEARWOMAN, o: 0 },
          // P1: 4 Guarded Barrows Brothers + 2 Necromancers + Crypt Undead
          { x: 15, y: 4,  c: UNIT.DHAROK, o: 1, nm: 'Dharok the Wretched', str: 38, objective: true, guard: true },
          { x: 11, y: 6,  c: UNIT.VERAC, o: 1, nm: 'Verac the Defiled', str: 30, objective: true, guard: true },
          { x: 8,  y: 13, c: UNIT.KARIL, o: 1, nm: 'Karil the Tainted', str: 28, objective: true, guard: true },
          { x: 16, y: 13, c: UNIT.AHRIM, o: 1, nm: 'Ahrim the Blighted', str: 28, objective: true, guard: true },
          { x: 13, y: 4,  c: UNIT.NECROMANCER, o: 1 },
          { x: 17, y: 11, c: UNIT.NECROMANCER, o: 1 },
          { x: 11, y: 20, c: UNIT.SKELETON, o: 1 },
          { x: 13, y: 21, c: UNIT.SKELETON, o: 1 },
          { x: 9,  y: 15, c: UNIT.BLACK_KNIGHT, o: 1 },
          { x: 15, y: 10, c: UNIT.BLACK_KNIGHT, o: 1 },
          { x: 14, y: 12, c: UNIT.ZAM_MAGE, o: 1 },
        ],
      }),
    };
  })();

  // 12. [id=16] Jungle Fortress (34x26 Ape Atoll Curved Peninsula, 4★, 3-FACTION ALLIED RESCUE Team:[0,1,0]!)
  // ~32% tropical ocean 'W' carving east & southwest coasts.
  // Wounded VIP King Awowogei (18/35 HP, team 0) is besieged on the jungle beach by Gnome Gliders & Battle Tortoises!
  const m16 = (() => {
    const c = Object.assign(createCanvas(34, 26, '.'), { w: 34, h: 26 });
    // 1) Carve ~32% tropical ocean ('W') along east & southwest coasts + jungle cliff ridge FIRST
    carveCornerVoid(c, 'sw', 10, 8, 'W', 2);
    carveCornerVoid(c, 'se', 6, 6, 'W', 5);
    carveCornerVoid(c, 'ne', 7, 7, 'W', 3);
    carveRegion(c, (x, y) => {
      const coastWave = Math.sin(y * 0.4) * 1.2;
      // Tropical ocean along east coast curving around Ape Atoll beach
      if (x >= 28 + coastWave && y >= 4 && y <= 23) return true;
      // Southwest bay carving into the curved peninsula
      if (x <= 8 + coastWave * 0.6 && y >= 16) return true;
      return false;
    }, 'W');
    // Jungle ridge & palm clusters
    carveCornerVoid(c, 'nw', 3, 3, '^', 1);
    c.blob(4, 12, 1.8, 1.2, '^').blob(13, 18, 2, 1.5, 'T').blob(20, 19, 2, 1.5, 'T').blob(6, 7, 2, 1.5, 'T');

    // 2) River separating Ape Atoll jungle beach from the northern Gnome-Saradomin fortress
    drawPolyline(c, [[0, 10], [8, 10], [16, 10], [26, 10]], '~');
    drawFortress(c, 7, 1, 18, 6, [[12, 6, ':'], [18, 4, ':'], [7, 4, ':']]);
    drawRoad(c, [[18, 23], [18, 18], [21, 14], [17, 10], [12, 6], [12, 3]]);
    drawRoad(c, [[18, 23], [14, 19], [11, 14], [11, 10], [12, 6]]);
    drawRoad(c, [[21, 14], [11, 14], [6, 12]]);
    stampTiles(c, [
      [18, 23, 'P'], [12, 3, 'P'], [21, 14, 'P'],
      [11, 10, '='], [17, 10, '='], [22, 10, '='],
      [20, 12, 'O'], [10, 12, 'O'], [9, 5, 'O'], [16, 5, 'O'],
      [15, 22, 'V'], [22, 22, 'V'], [15, 16, 'V'], [23, 15, 'V'],
      [6, 13, 'V'], [5, 4, 'V'], [20, 4, 'V'],
    ]);

    return {
      meta: {
        id: 16, mid: 16, name: 'Jungle Fortress', df: 4, w: 34, h: 26, mpt: THEMES.PLAINS, mpsz: 0, pos: 0, flg: 0,
        ngb: [15, 12], ptc: [-1, 13, 12], team: [0, 1, 0], rwd: [UNIT.AVIANSIE], tr: TRINKET.HEALING_WAVE, mbr: 4, gt: 22, gd: 440, ach: -1, song: 0,
        objective: { kind: 'capture_portal' },
        dsc: 'ALLIED VIP RESCUE! Wounded King Awowogei (18/35 HP) is pinned on the Ape Atoll jungle beach by diving Gnome Gliders and Battle Tortoises! Rush Bandos’s relief force up the curved peninsula, heal your Gorilla King, and storm the northern Gnome-Saradomin fortress.',
      },
      map: buildMapFromSpec({
        name: 'Jungle Fortress', w: 34, h: 26, theme: THEMES.PLAINS, nump: 3, rows: c.rows(),
        owners: [
          { x: 18, y: 23, own: 0 }, { x: 15, y: 22, own: 0 }, { x: 22, y: 22, own: 0 },
          { x: 12, y: 3, own: 1 }, { x: 9, y: 5, own: 1 }, { x: 16, y: 5, own: 1 }, { x: 5, y: 4, own: 1 },
          { x: 21, y: 14, own: 2 }, { x: 20, y: 12, own: 2 }, { x: 23, y: 15, own: 2 },
        ],
        mods: [
          { x: 21, y: 14, name: 'Ape Atoll Beachhead', ownr: 2 },
          { x: 12, y: 3,  name: 'Jungle Fortress', ownr: 1 },
        ],
        units: [
          // P0: Bandos Relief Column on the southern peninsula
          { x: 17, y: 21, c: UNIT.CYCLOPS, o: 0 },
          { x: 19, y: 21, c: UNIT.ORK, o: 0 },
          { x: 16, y: 22, c: UNIT.MOGRE, o: 0 },
          { x: 20, y: 22, c: UNIT.MOGRE, o: 0 },
          { x: 18, y: 21, c: UNIT.OGRE_SHAMAN, o: 0 },
          { x: 17, y: 22, c: UNIT.HOBGOBLIN, o: 0 },
          { x: 19, y: 22, c: UNIT.HOBGOBLIN, o: 0 },
          { x: 18, y: 22, c: UNIT.GOBLIN_PRIEST, o: 0 },
          // P2: Besieged Ape Atoll Allies (Wounded VIP King Awowogei at 18/35 HP!)
          { x: 20, y: 14, c: UNIT.GORILLA, o: 2, nm: 'King Awowogei', str: 18, max: 35, objective: true },
          { x: 20, y: 12, c: UNIT.SPEARWOMAN, o: 2, guard: true },
          { x: 19, y: 14, c: UNIT.GORILLA, o: 2, guard: true },
          { x: 22, y: 13, c: UNIT.JOGRE, o: 2 },
          // P1: Gnome Gliders, Battle Tortoises & Northern Jungle Fortress Garrison
          { x: 22, y: 8,  c: UNIT.GLIDER_GNOME, o: 1 },
          { x: 15, y: 8,  c: UNIT.GLIDER_GNOME, o: 1 },
          { x: 18, y: 8,  c: UNIT.TORTOISE, o: 1 },
          { x: 12, y: 8,  c: UNIT.TORTOISE, o: 1 },
          { x: 9,  y: 7,  c: UNIT.CENTAUR, o: 1, guard: true },
          { x: 16, y: 7,  c: UNIT.CENTAUR, o: 1, guard: true },
          { x: 11, y: 5,  c: UNIT.WHITE_KNIGHT, o: 1 },
          { x: 14, y: 5,  c: UNIT.WHITE_KNIGHT, o: 1 },
          { x: 8,  y: 4,  c: UNIT.PALADIN, o: 1 },
          { x: 16, y: 4,  c: UNIT.PALADIN, o: 1 },
          { x: 13, y: 4,  c: UNIT.PRIEST, o: 1 },
        ],
      }),
    };
  })();

  return [m6, m10, m11, m15, m12, m16];
}
