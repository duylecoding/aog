import { buildMapFromSpec, createCanvas } from '../map-builder/ascii-map.js';
import { THEMES, TERRAIN } from '../data/terrain.js';
import { UNIT } from '../data/units.js';
import { TRINKET } from '../data/trinkets.js';
import { drawPolyline, drawRoad, drawFortress, stampTiles } from './map-helpers.js';

/**
 * Act II — THE WARPATH ACROSS GIELINOR (Missions 7–12, Difficulty 3★–4★)
 * Bandos's united Warband spills out of the mountains to claim living weapons:
 * amphibious beasts, cannon batteries, obsidian titans, and Cyclops stun-breakers.
 */
export function buildAct2Missions() {
  // 7. [id=6] Waterbirth Landing (30x30 Ice/Sea, 3★ — Amphibious Island Assault!)
  // Puzzle: Deep sea channels isolate two flank islands. Swim Mogres & Dagannoth behind enemy lines while pushing the central bridge!
  const m6 = (() => {
    const c = createCanvas(30, 30, 'W');
    // Southern Bandos landing shore
    c.blob(15, 26, 13, 4.5, '.');
    // Western flank island
    c.blob(6, 14, 5, 5, '.').blob(5, 14, 2, 1.5, '^');
    // Central main citadel island
    c.blob(15, 13, 6, 5, '.');
    // Eastern flank island
    c.blob(24, 15, 4.5, 4.5, '.').blob(25, 16, 1.5, 1.5, 'T');
    // Northern Waterbirth Keep
    c.blob(15, 4, 12, 4, '.').blob(5, 4, 2, 1.5, '^').blob(25, 4, 2, 1.5, '^');
    drawFortress(c, 11, 2, 19, 6, [[15, 6, ':'], [11, 4, 'x'], [19, 4, 'x']]);
    // Only the central spine has bridges; outer islands require Amphibious swim!
    c.line(15, 18, 15, 22, '=').line(15, 6, 15, 8, '=');
    stampTiles(c, [
      [15, 27, 'P'], [15, 4, 'P'], [6, 11, 'P'],
      [15, 13, 'O'], [23, 14, 'O'], [8, 4, 'O'],
      [9, 26, 'V'], [21, 26, 'V'], [15, 23, 'V'],
      [5, 16, 'V'], [12, 14, 'V'], [18, 14, 'V'], [24, 13, 'V'],
      [9, 5, 'V'], [21, 5, 'V'], [24, 6, 'V'],
    ]);
    drawRoad(c, [[9, 26], [15, 27], [21, 26]]);
    drawRoad(c, [[15, 27], [15, 23], [15, 13], [15, 4]]);
    drawRoad(c, [[12, 14], [15, 13], [18, 14]]);
    drawRoad(c, [[9, 5], [15, 4], [21, 5], [24, 6]]);
    return {
      meta: {
        id: 6, mid: 6, name: 'Waterbirth Landing', df: 3, w: 30, h: 30, mpt: THEMES.ICE, mpsz: 0, pos: 0, flg: 0,
        ngb: [1], ptc: [-1, 6], rwd: [UNIT.DAGANNOTH, UNIT.MOGRE], tr: TRINKET.SPIRITUAL_SHIELD, mbr: 3, gt: 20, gd: 340, ach: -1, song: 3,
        objective: { kind: 'capture_portal' },
        dsc: 'Waterbirth’s frozen archipelago is cut off by deep sea! Only your amphibious Mogres can swim the open channels to seize the flank islands while your Dwarf Cannon and Ogres hammer the central bridgehead.',
      },
      map: buildMapFromSpec({
        name: 'Waterbirth Landing', w: 30, h: 30, theme: THEMES.ICE, rows: c.rows(),
        owners: [
          { x: 15, y: 27, own: 0 }, { x: 9, y: 26, own: 0 }, { x: 21, y: 26, own: 0 },
          { x: 15, y: 4, own: 1 }, { x: 6, y: 11, own: 1 }, { x: 15, y: 13, own: 1 }, { x: 23, y: 14, own: 1 },
          { x: 9, y: 5, own: 1 }, { x: 21, y: 5, own: 1 }, { x: 8, y: 4, own: 1 },
        ],
        mods: [
          { x: 6, y: 11, name: 'West Reef Portal', ownr: 1 },
          { x: 15, y: 4, name: 'Waterbirth Keep', ownr: 1 },
        ],
        units: [
          { x: 12, y: 25, c: UNIT.MOGRE, o: 0 },
          { x: 18, y: 25, c: UNIT.MOGRE, o: 0 },
          { x: 14, y: 25, c: UNIT.CANNON, o: 0 },
          { x: 16, y: 25, c: UNIT.OGRE_SHAMAN, o: 0 },
          { x: 15, y: 24, c: UNIT.JOGRE, o: 0 },
          { x: 13, y: 26, c: UNIT.HOBGOBLIN, o: 0 },
          { x: 17, y: 26, c: UNIT.GOBLIN_PRIEST, o: 0 },
          { x: 15, y: 26, c: UNIT.OGRESS, o: 0 },
          { x: 15, y: 13, c: UNIT.DAGANNOTH, o: 1, nm: 'Dagannoth Prime', str: 34, guard: true },
          { x: 14, y: 15, c: UNIT.DAGANNOTH, o: 1 },
          { x: 16, y: 15, c: UNIT.DAGANNOTH, o: 1 },
          { x: 7,  y: 12, c: UNIT.MOGRE, o: 1, nm: 'Dagannoth Rex', str: 32 },
          { x: 7,  y: 15, c: UNIT.SEA_SLUG, o: 1 },
          { x: 23, y: 14, c: UNIT.DAGANNOTH, o: 1, guard: true },
          { x: 24, y: 13, c: UNIT.SEA_SLUG, o: 1 },
          { x: 13, y: 5,  c: UNIT.MOGRE, o: 1 },
          { x: 17, y: 5,  c: UNIT.MOGRE, o: 1 },
          { x: 8,  y: 4,  c: UNIT.DAGANNOTH, o: 1, guard: true },
          { x: 15, y: 5,  c: UNIT.DAGANNOTH, o: 1 },
          { x: 12, y: 12, c: UNIT.MOGRE, o: 1 },
          { x: 18, y: 12, c: UNIT.SEA_SLUG, o: 1 },
        ],
      }),
    };
  })();

  // 8. [id=10] The Cannon Line (30x30 Desert, 3★ — The 3-Turret Placement Puzzle!)
  // Puzzle: Massive 18-unit Kalphite Swarm pours through 3 canyon passes. Deploy your 3 Dwarf Cannons on the ridge chokepoints!
  const m10 = (() => {
    const c = createCanvas(30, 30, '.');
    // Mountain ridge across y=17..19 with exactly 3 narrow choke passes (x=6, x=15, x=24)
    c.rect(0, 17, 29, 19, '^');
    c.rect(5, 17, 7, 19, '.').rect(14, 17, 16, 19, '.').rect(23, 17, 25, 19, '.');
    // Secondary canyon rocks in the north
    c.blob(10, 9, 2.5, 2, '^').blob(20, 9, 2.5, 2, '^');
    drawFortress(c, 11, 2, 19, 6, [[15, 6, ':'], [11, 4, ':'], [19, 4, ':']]);
    stampTiles(c, [
      [15, 27, 'P'], [15, 4, 'P'], [25, 4, 'P'],
      [6, 20, 'O'], [15, 20, 'O'], [24, 20, 'O'],
      [9, 26, 'V'], [21, 26, 'V'], [4, 24, 'V'], [26, 24, 'V'],
      [6, 14, 'V'], [15, 14, 'V'], [24, 14, 'V'],
      [5, 8, 'V'], [15, 9, 'V'], [25, 8, 'V'],
    ]);
    drawRoad(c, [[15, 27], [15, 20], [15, 14], [15, 9], [15, 4]]);
    drawRoad(c, [[15, 27], [9, 26], [6, 20], [6, 14], [5, 8], [11, 4]]);
    drawRoad(c, [[15, 27], [21, 26], [24, 20], [24, 14], [25, 8], [25, 4]]);
    drawRoad(c, [[6, 14], [15, 14], [24, 14]]);
    return {
      meta: {
        id: 10, mid: 10, name: 'The Cannon Line', df: 3, w: 30, h: 30, mpt: THEMES.DESERT, mpsz: 0, pos: 0, flg: 0,
        ngb: [4, 9, 11, 3], ptc: [-1, 7], rwd: [UNIT.ORK], tr: TRINKET.FIRE_SHOWER, mbr: 3, gt: 20, gd: 360, ach: -1, song: 4,
        objective: { kind: 'capture_portal' },
        dsc: 'A massive Kalphite swarm pours toward Bandos’s desert ridge! You have 3 Dwarf Cannons and a thin front line—deploy your cannons at the 3 watchtower chokepoints to shred the swarm, then counter-push into the hive.',
      },
      map: buildMapFromSpec({
        name: 'The Cannon Line', w: 30, h: 30, theme: THEMES.DESERT, rows: c.rows(),
        owners: [
          { x: 15, y: 27, own: 0 }, { x: 9, y: 26, own: 0 }, { x: 21, y: 26, own: 0 },
          { x: 6, y: 20, own: 0 }, { x: 15, y: 20, own: 0 }, { x: 24, y: 20, own: 0 },
          { x: 15, y: 4, own: 1 }, { x: 25, y: 4, own: 1 }, { x: 5, y: 8, own: 1 }, { x: 15, y: 9, own: 1 }, { x: 25, y: 8, own: 1 },
        ],
        mods: [
          { x: 6, y: 20, name: 'West Cannon Ridge', ownr: 0 },
          { x: 15, y: 20, name: 'Center Cannon Ridge', ownr: 0 },
          { x: 24, y: 20, name: 'East Cannon Ridge', ownr: 0 },
          { x: 15, y: 4, name: 'Kalphite Hive', ownr: 1 },
        ],
        units: [
          { x: 6,  y: 22, c: UNIT.CANNON, o: 0 },
          { x: 15, y: 22, c: UNIT.CANNON, o: 0 },
          { x: 24, y: 22, c: UNIT.CANNON, o: 0 },
          { x: 6,  y: 20, c: UNIT.JOGRE, o: 0 },
          { x: 15, y: 20, c: UNIT.JOGRE, o: 0 },
          { x: 24, y: 20, c: UNIT.JOGRE, o: 0 },
          { x: 14, y: 21, c: UNIT.HOBGOBLIN, o: 0 },
          { x: 16, y: 21, c: UNIT.OGRE_SHAMAN, o: 0 },
          { x: 15, y: 23, c: UNIT.GOBLIN_PRIEST, o: 0 },
          // Massive 17-unit desert swarm!
          { x: 6,  y: 15, c: UNIT.LOCUST, o: 1 },
          { x: 7,  y: 14, c: UNIT.LOCUST, o: 1 },
          { x: 15, y: 15, c: UNIT.LOCUST, o: 1 },
          { x: 16, y: 14, c: UNIT.LOCUST, o: 1 },
          { x: 24, y: 15, c: UNIT.LOCUST, o: 1 },
          { x: 23, y: 14, c: UNIT.LOCUST, o: 1 },
          { x: 5,  y: 12, c: UNIT.MUMMY, o: 1 },
          { x: 14, y: 12, c: UNIT.MUMMY, o: 1 },
          { x: 16, y: 12, c: UNIT.MUMMY, o: 1 },
          { x: 25, y: 12, c: UNIT.MUMMY, o: 1 },
          { x: 6,  y: 10, c: UNIT.CROCODILE, o: 1 },
          { x: 24, y: 10, c: UNIT.CROCODILE, o: 1 },
          { x: 14, y: 9,  c: UNIT.SCABARITE_MAGE, o: 1 },
          { x: 16, y: 9,  c: UNIT.SCABARITE_MAGE, o: 1 },
          { x: 15, y: 5,  c: UNIT.KALPHITE_QUEEN, o: 1, nm: 'Kalphite Broodmother', str: 46 },
          { x: 24, y: 6,  c: UNIT.SCABARITE_MAGE, o: 1 },
          { x: 12, y: 5,  c: UNIT.MUMMY, o: 1 },
        ],
      }),
    };
  })();

  // 9. [id=11] Crucible of Obsidian (30x30 Burnt, 3★ — Volcanic Citadel & High Priest Siege!)
  // Puzzle: TzHaar-Ket juggernauts (35 HP) fortify an obsidian ring-fortress. Strip their +35% Temple/Tower cover with High Priest!
  const m11 = (() => {
    const c = createCanvas(30, 30, '.');
    // Volcanic moat ring around the central caldera
    c.blob(15, 13, 8, 7, '~').blob(15, 13, 6, 5, '.');
    drawFortress(c, 11, 9, 19, 17, [[15, 17, ':'], [11, 13, ':'], [19, 13, ':'], [15, 9, ':']]);
    // 4 bridges across the volcanic moat
    c.line(15, 18, 15, 20, '=').line(15, 6, 15, 8, '=').line(7, 13, 10, 13, '=').line(20, 13, 23, 13, '=');
    c.blob(4, 5, 3, 2, '^').blob(26, 5, 3, 2, '^').blob(4, 22, 2.5, 2, '^').blob(26, 22, 2.5, 2, '^');
    stampTiles(c, [
      [5, 27, 'P'], [25, 27, 'P'], [15, 11, 'P'], [15, 13, 'A'],
      [13, 15, 'O'], [17, 15, 'O'], [15, 5, 'O'],
      [10, 27, 'V'], [20, 27, 'V'], [15, 24, 'V'],
      [4, 17, 'V'], [26, 17, 'V'], [5, 11, 'V'], [25, 11, 'V'],
      [9, 4, 'V'], [21, 4, 'V'], [15, 2, 'V'],
    ]);
    drawRoad(c, [[5, 27], [10, 27], [15, 24], [20, 27], [25, 27]]);
    drawRoad(c, [[15, 24], [15, 17], [15, 13], [15, 5], [15, 2]]);
    drawRoad(c, [[5, 27], [4, 17], [5, 11], [7, 13], [11, 13]]);
    drawRoad(c, [[25, 27], [26, 17], [25, 11], [23, 13], [19, 13]]);
    drawRoad(c, [[5, 11], [9, 4], [15, 5], [21, 4], [25, 11]]);
    return {
      meta: {
        id: 11, mid: 11, name: 'Crucible of Obsidian', df: 3, w: 30, h: 30, mpt: THEMES.BURNT, mpsz: 0, pos: 0, flg: 0,
        ngb: [15, 9, 14, 12, 10], ptc: [-1, 8], rwd: [UNIT.TZHAAR_KET], tr: TRINKET.STONE_ARMOUR, mbr: 3, gt: 20, gd: 400, ach: -1, song: 2,
        objective: { kind: 'defeat_boss' },
        dsc: 'Bandos tests his new Orks in the volcanic crucible! TzTok-Jad and his obsidian TzHaar-Ket hold the central Temple citadel. Seize the outer ring villages, strip their fortress cover with Goblin High Priest, and fell TzTok-Jad.',
      },
      map: buildMapFromSpec({
        name: 'Crucible of Obsidian', w: 30, h: 30, theme: THEMES.BURNT, rows: c.rows(),
        owners: [
          { x: 5, y: 27, own: 0 }, { x: 25, y: 27, own: 0 }, { x: 10, y: 27, own: 0 }, { x: 20, y: 27, own: 0 },
          { x: 15, y: 11, own: 1 }, { x: 15, y: 13, own: 1 }, { x: 13, y: 15, own: 1 }, { x: 17, y: 15, own: 1 },
          { x: 15, y: 5, own: 1 }, { x: 9, y: 4, own: 1 }, { x: 21, y: 4, own: 1 },
        ],
        mods: [
          { x: 15, y: 13, name: 'Obsidian Crucible', ownr: 1 },
          { x: 15, y: 5, name: 'Caldera Overlook', ownr: 1 },
        ],
        units: [
          { x: 6,  y: 26, c: UNIT.ORK, o: 0 },
          { x: 7,  y: 26, c: UNIT.ORK, o: 0 },
          { x: 24, y: 26, c: UNIT.ORK, o: 0 },
          { x: 23, y: 26, c: UNIT.JOGRE, o: 0 },
          { x: 15, y: 25, c: UNIT.CANNON, o: 0 },
          { x: 14, y: 26, c: UNIT.GOBLIN_PRIEST, o: 0 },
          { x: 16, y: 26, c: UNIT.OGRE_SHAMAN, o: 0 },
          { x: 12, y: 26, c: UNIT.OGRESS, o: 0 },
          { x: 18, y: 26, c: UNIT.OGRESS, o: 0 },
          { x: 15, y: 13, c: UNIT.TZHAAR_KET, o: 1, nm: 'TzTok-Jad', str: 52, objective: true, guard: true },
          { x: 13, y: 15, c: UNIT.ZAM_RANGER, o: 1, guard: true },
          { x: 17, y: 15, c: UNIT.ZAM_RANGER, o: 1, guard: true },
          { x: 15, y: 16, c: UNIT.TZHAAR_KET, o: 1 },
          { x: 12, y: 13, c: UNIT.TZHAAR_KET, o: 1 },
          { x: 18, y: 13, c: UNIT.TZHAAR_KET, o: 1 },
          { x: 15, y: 10, c: UNIT.TZHAAR_KET, o: 1 },
          { x: 15, y: 5,  c: UNIT.ZAM_RANGER, o: 1, guard: true },
          { x: 6,  y: 12, c: UNIT.HELLHOUND, o: 1 },
          { x: 24, y: 12, c: UNIT.HELLHOUND, o: 1 },
          { x: 11, y: 6,  c: UNIT.HELLHOUND, o: 1 },
          { x: 19, y: 6,  c: UNIT.HELLHOUND, o: 1 },
          { x: 14, y: 12, c: UNIT.TZHAAR_KET, o: 1 },
        ],
      }),
    };
  })();

  // 10. [id=15] Three-Way Bloodbath (30x30 Desert, 3★, 3-FACTION FREE-FOR-ALL!)
  // Puzzle: Cyclops (Paralyzing Gaze) + 3-way timing — let Menaphos & Zamorak bleed each other over the 4 Oasis Watchtowers!
  const m15 = (() => {
    const c = createCanvas(30, 30, '.');
    // Central Oasis lake with 4 bridge approaches
    c.blob(15, 15, 4, 3.5, '~').blob(15, 15, 2, 1.5, '.');
    c.blob(5, 15, 2, 2, 'T').blob(25, 15, 2, 2, 'T').blob(15, 5, 2, 2, '^').blob(15, 25, 2, 1.5, 'T');
    stampTiles(c, [
      [15, 27, 'P'], [4, 4, 'P'], [25, 4, 'P'],
      [15, 11, '='], [15, 12, '='], [15, 18, '='], [15, 19, '='],
      [11, 15, '='], [12, 15, '='], [18, 15, '='], [19, 15, '='],
      [11, 11, 'O'], [19, 11, 'O'], [11, 19, 'O'], [19, 19, 'O'],
      [15, 15, 'A'],
      [9, 26, 'V'], [21, 26, 'V'], [4, 21, 'V'], [25, 21, 'V'],
      [5, 10, 'V'], [24, 10, 'V'], [9, 4, 'V'], [20, 4, 'V'],
      [4, 15, 'V'], [25, 15, 'V'],
    ]);
    drawRoad(c, [[15, 27], [9, 26], [4, 21], [4, 15], [5, 10], [4, 4], [9, 4], [11, 11]]);
    drawRoad(c, [[15, 27], [21, 26], [25, 21], [25, 15], [24, 10], [25, 4], [20, 4], [19, 11]]);
    drawRoad(c, [[11, 11], [15, 11], [19, 11], [19, 15], [19, 19], [15, 19], [11, 19], [11, 15], [11, 11]]);
    drawRoad(c, [[15, 27], [15, 19], [15, 15], [15, 11]]);
    return {
      meta: {
        id: 15, mid: 15, name: 'Three-Way Bloodbath', df: 3, w: 30, h: 30, mpt: THEMES.DESERT, mpsz: 0, pos: 0, flg: 0,
        ngb: [11, 12, 16], ptc: [-1, 9, 10], team: [0, 1, 2], rwd: [UNIT.CYCLOPS], tr: TRINKET.BRIDGER, mbr: 3, gt: 20, gd: 400, ach: -1, song: 4,
        objective: { kind: 'capture_structures', terrain: TERRAIN.TOWER, count: 4, label: 'all 4 Oasis Watchtowers' },
        dsc: '3-FACTION WAR! Menaphos and Zamorak Raiders clash over the Kharidian Oasis. Let them bleed each other on the bridges, stun their champions with your Cyclops’s Paralyzing Gaze, and claim all 4 Oasis Watchtowers.',
      },
      map: buildMapFromSpec({
        name: 'Three-Way Bloodbath', w: 30, h: 30, theme: THEMES.DESERT, nump: 3, rows: c.rows(),
        owners: [
          { x: 15, y: 27, own: 0 }, { x: 9, y: 26, own: 0 }, { x: 21, y: 26, own: 0 },
          { x: 4, y: 4, own: 1 }, { x: 9, y: 4, own: 1 }, { x: 5, y: 10, own: 1 }, { x: 11, y: 11, own: 1 },
          { x: 25, y: 4, own: 2 }, { x: 20, y: 4, own: 2 }, { x: 24, y: 10, own: 2 }, { x: 19, y: 11, own: 2 },
        ],
        mods: [
          { x: 11, y: 11, name: 'NW Oasis Tower', ownr: 1, objective: true },
          { x: 19, y: 11, name: 'NE Oasis Tower', ownr: 2, objective: true },
          { x: 11, y: 19, name: 'SW Oasis Tower', ownr: -1, objective: true },
          { x: 19, y: 19, name: 'SE Oasis Tower', ownr: -1, objective: true },
        ],
        units: [
          // P0: Bandos (8 units)
          { x: 15, y: 25, c: UNIT.CYCLOPS, o: 0 },
          { x: 13, y: 26, c: UNIT.ORK, o: 0 },
          { x: 17, y: 26, c: UNIT.ORK, o: 0 },
          { x: 14, y: 25, c: UNIT.TZHAAR_KET, o: 0 },
          { x: 16, y: 25, c: UNIT.OGRE_SHAMAN, o: 0 },
          { x: 12, y: 26, c: UNIT.OGRESS, o: 0 },
          { x: 18, y: 26, c: UNIT.OGRESS, o: 0 },
          { x: 15, y: 26, c: UNIT.GOBLIN_PRIEST, o: 0 },
          // P1: Menaphos (8 units)
          { x: 5,  y: 5,  c: UNIT.SPHINX, o: 1 },
          { x: 6,  y: 6,  c: UNIT.ICTHLARIN_WARRIOR, o: 1 },
          { x: 7,  y: 5,  c: UNIT.ICTHLARIN_WARRIOR, o: 1 },
          { x: 11, y: 11, c: UNIT.BEDABIN, o: 1, guard: true },
          { x: 8,  y: 8,  c: UNIT.BEDABIN, o: 1 },
          { x: 6,  y: 9,  c: UNIT.MUMMY, o: 1 },
          { x: 10, y: 7,  c: UNIT.SCABARITE_MAGE, o: 1 },
          { x: 7,  y: 11, c: UNIT.MENAPHITE_THUG, o: 1 },
          // P2: Zamorak Raiders (8 units)
          { x: 24, y: 5,  c: UNIT.BLACK_KNIGHT, o: 2 },
          { x: 23, y: 6,  c: UNIT.BLACK_KNIGHT, o: 2 },
          { x: 22, y: 5,  c: UNIT.HELLHOUND, o: 2 },
          { x: 20, y: 8,  c: UNIT.HELLHOUND, o: 2 },
          { x: 19, y: 11, c: UNIT.ZAM_RANGER, o: 2, guard: true },
          { x: 23, y: 9,  c: UNIT.ZAM_MAGE, o: 2 },
          { x: 21, y: 7,  c: UNIT.WEREWOLF, o: 2 },
          { x: 22, y: 11, c: UNIT.WEREWOLF, o: 2 },
        ],
      }),
    };
  })();

  // 11. [id=12] Tomb of the Six (30x30 Swamp, 4★ — Anti-Necromancer Blitz vs Barrows Brothers!)
  // Puzzle: 3 Necromancers raise Skeletons from every corpse while Dharok, Karil, Ahrim & Verac guard the walled graveyard!
  const m12 = (() => {
    const c = createCanvas(30, 30, '.');
    c.blob(6, 16, 3.5, 2.5, 's').blob(23, 16, 3.5, 2.5, 's').blob(15, 21, 3, 2, 's');
    c.blob(4, 9, 2.5, 2, 'T').blob(25, 9, 2.5, 2, 'T');
    // Walled Barrows Necropolis with 3 breached graveyard gates
    drawFortress(c, 5, 3, 24, 15, [[14, 15, ':'], [15, 15, ':'], [5, 10, 'x'], [24, 10, 'x'], [10, 15, 'x'], [19, 15, 'x']]);
    // Inner crypt walls
    c.line(11, 3, 11, 9, '#').line(18, 3, 18, 9, '#');
    c.set(11, 7, ':').set(18, 7, ':');
    stampTiles(c, [
      [15, 27, 'P'], [14, 5, 'P'], [7, 5, 'P'], [22, 5, 'P'],
      [14, 10, 'A'], [9, 13, 'O'], [20, 13, 'O'],
      [9, 26, 'V'], [21, 26, 'V'], [4, 22, 'V'], [25, 22, 'V'],
      [10, 19, 'V'], [19, 19, 'V'], [3, 13, 'V'], [26, 13, 'V'],
      [8, 8, 'V'], [21, 8, 'V'],
    ]);
    drawRoad(c, [[15, 27], [15, 15], [14, 10], [14, 5]]);
    drawRoad(c, [[15, 27], [9, 26], [4, 22], [3, 13], [5, 10], [8, 8], [7, 5]]);
    drawRoad(c, [[15, 27], [21, 26], [25, 22], [26, 13], [24, 10], [21, 8], [22, 5]]);
    drawRoad(c, [[8, 8], [14, 10], [21, 8]]);
    return {
      meta: {
        id: 12, mid: 12, name: 'Tomb of the Six', df: 4, w: 30, h: 30, mpt: THEMES.SWAMP, mpsz: 0, pos: 0, flg: 0,
        ngb: [11, 15, 16, 13], ptc: [-1, 11], rwd: [UNIT.GORILLA], tr: TRINKET.SHRINE_BANDOS, mbr: 4, gt: 22, gd: 440, ach: -1, song: 1,
        objective: { kind: 'defeat_boss' },
        dsc: 'The Barrows Brothers rise inside a walled necropolis while Necromancers reanimate every fallen warrior! Snipe the Necromancers fast with Ogresses, stun Dharok with your Cyclops, blind Ahrim & Karil with Smoke Cloud, and shatter the undead champions.',
      },
      map: buildMapFromSpec({
        name: 'Tomb of the Six', w: 30, h: 30, theme: THEMES.SWAMP, rows: c.rows(),
        owners: [
          { x: 15, y: 27, own: 0 }, { x: 9, y: 26, own: 0 }, { x: 21, y: 26, own: 0 },
          { x: 14, y: 5, own: 1 }, { x: 7, y: 5, own: 1 }, { x: 22, y: 5, own: 1 },
          { x: 14, y: 10, own: 1 }, { x: 9, y: 13, own: 1 }, { x: 20, y: 13, own: 1 }, { x: 8, y: 8, own: 1 }, { x: 21, y: 8, own: 1 },
        ],
        mods: [
          { x: 14, y: 10, name: 'Barrows Crypt', ownr: 1 },
        ],
        units: [
          { x: 14, y: 25, c: UNIT.CYCLOPS, o: 0 },
          { x: 16, y: 25, c: UNIT.TZHAAR_KET, o: 0 },
          { x: 15, y: 25, c: UNIT.ORK, o: 0 },
          { x: 13, y: 26, c: UNIT.ORK, o: 0 },
          { x: 17, y: 26, c: UNIT.OGRE_SHAMAN, o: 0 },
          { x: 12, y: 25, c: UNIT.OGRESS, o: 0 },
          { x: 18, y: 25, c: UNIT.OGRESS, o: 0 },
          { x: 15, y: 26, c: UNIT.GOBLIN_PRIEST, o: 0 },
          { x: 14, y: 26, c: UNIT.CANNON, o: 0 },
          // Barrows Brothers + Necromancer bone-engine (15 enemies!)
          { x: 14, y: 10, c: UNIT.DHAROK, o: 1, nm: 'Dharok the Wretched', str: 44, objective: true },
          { x: 9,  y: 13, c: UNIT.KARIL, o: 1, nm: 'Karil the Tainted', str: 32, objective: true, guard: true },
          { x: 20, y: 13, c: UNIT.AHRIM, o: 1, nm: 'Ahrim the Blighted', str: 32, objective: true, guard: true },
          { x: 15, y: 7,  c: UNIT.VERAC, o: 1, nm: 'Verac the Defiled', str: 34, objective: true },
          { x: 13, y: 8,  c: UNIT.NECROMANCER, o: 1 },
          { x: 8,  y: 7,  c: UNIT.NECROMANCER, o: 1 },
          { x: 21, y: 7,  c: UNIT.NECROMANCER, o: 1 },
          { x: 14, y: 14, c: UNIT.BLACK_KNIGHT, o: 1 },
          { x: 15, y: 14, c: UNIT.BLACK_KNIGHT, o: 1 },
          { x: 10, y: 16, c: UNIT.SKELETON, o: 1 },
          { x: 19, y: 16, c: UNIT.SKELETON, o: 1 },
          { x: 6,  y: 11, c: UNIT.SKELETON, o: 1 },
          { x: 23, y: 11, c: UNIT.SKELETON, o: 1 },
          { x: 12, y: 12, c: UNIT.ZAM_MAGE, o: 1 },
          { x: 17, y: 12, c: UNIT.ZAM_MAGE, o: 1 },
        ],
      }),
    };
  })();

  // 12. [id=16] Jungle Fortress (30x30 Plains, 4★, 3-FACTION ALLIED RESCUE Team:[0,1,0]!)
  // Puzzle: Your Bandos Gorilla/Jogre allies (P2) are besieged inside a river-moated island fort! Swim Mogres + Smoke Cloud to relieve them!
  const m16 = (() => {
    const c = createCanvas(30, 30, '.');
    c.blob(5, 20, 3.5, 2.5, 'T').blob(25, 20, 3.5, 2.5, 'T').blob(5, 9, 3, 2, 'T').blob(25, 9, 3, 2, 'T');
    // River bisecting the jungle around the central Ape Atoll fortress
    drawPolyline(c, [[0, 16], [9, 15], [15, 19], [21, 15], [29, 16]], '~');
    drawFortress(c, 11, 9, 19, 15, [[15, 15, ':'], [15, 9, ':'], [11, 12, ':'], [19, 12, ':']]);
    stampTiles(c, [
      [15, 27, 'P'], [4, 4, 'P'], [25, 4, 'P'], [15, 12, 'P'],
      [7, 15, '='], [8, 15, '='], [15, 19, '='], [22, 15, '='], [23, 15, '='],
      [13, 11, 'O'], [17, 11, 'O'], [8, 8, 'O'], [22, 8, 'O'],
      [9, 26, 'V'], [21, 26, 'V'], [4, 23, 'V'], [25, 23, 'V'],
      [10, 21, 'V'], [20, 21, 'V'], [4, 11, 'V'], [25, 11, 'V'],
      [11, 4, 'V'], [19, 4, 'V'],
    ]);
    drawRoad(c, [[15, 27], [15, 19], [15, 12], [15, 4]]);
    drawRoad(c, [[15, 27], [9, 26], [10, 21], [7, 15], [4, 11], [4, 4], [11, 4]]);
    drawRoad(c, [[15, 27], [21, 26], [20, 21], [22, 15], [25, 11], [25, 4], [19, 4]]);
    drawRoad(c, [[4, 11], [11, 12], [19, 12], [25, 11]]);
    return {
      meta: {
        id: 16, mid: 16, name: 'Jungle Fortress', df: 4, w: 30, h: 30, mpt: THEMES.PLAINS, mpsz: 0, pos: 0, flg: 0,
        ngb: [15, 12], ptc: [-1, 13, 12], team: [0, 1, 0], rwd: [UNIT.AVIANSIE], tr: TRINKET.HEALING_WAVE, mbr: 4, gt: 22, gd: 440, ach: -1, song: 0,
        objective: { kind: 'capture_portal' },
        dsc: 'ALLIED RESCUE! Your Gorilla vanguard is trapped inside the walled jungle fortress while Saradomin and Gnome siege engines close in from both flanks! Swim Mogres across the moat and drop Smoke Cloud on the bridges to break the siege.',
      },
      map: buildMapFromSpec({
        name: 'Jungle Fortress', w: 30, h: 30, theme: THEMES.PLAINS, nump: 3, rows: c.rows(),
        owners: [
          { x: 15, y: 27, own: 0 }, { x: 9, y: 26, own: 0 }, { x: 21, y: 26, own: 0 },
          { x: 4, y: 4, own: 1 }, { x: 25, y: 4, own: 1 }, { x: 11, y: 4, own: 1 }, { x: 19, y: 4, own: 1 },
          { x: 8, y: 8, own: 1 }, { x: 22, y: 8, own: 1 }, { x: 4, y: 11, own: 1 }, { x: 25, y: 11, own: 1 },
          { x: 15, y: 12, own: 2 }, { x: 13, y: 11, own: 2 }, { x: 17, y: 11, own: 2 },
        ],
        mods: [
          { x: 15, y: 12, name: 'Ape Citadel', ownr: 2 },
        ],
        units: [
          // P0: Bandos Relief Column (8 units)
          { x: 14, y: 25, c: UNIT.CYCLOPS, o: 0 },
          { x: 16, y: 25, c: UNIT.ORK, o: 0 },
          { x: 12, y: 25, c: UNIT.MOGRE, o: 0 },
          { x: 18, y: 25, c: UNIT.MOGRE, o: 0 },
          { x: 15, y: 25, c: UNIT.OGRE_SHAMAN, o: 0 },
          { x: 13, y: 26, c: UNIT.HOBGOBLIN, o: 0 },
          { x: 17, y: 26, c: UNIT.HOBGOBLIN, o: 0 },
          { x: 15, y: 26, c: UNIT.GOBLIN_PRIEST, o: 0 },
          // P2: Besieged Gorilla Allies (5 units)
          { x: 15, y: 13, c: UNIT.GORILLA, o: 2, nm: 'King Awowogei', str: 28 },
          { x: 13, y: 11, c: UNIT.SPEARWOMAN, o: 2, guard: true },
          { x: 17, y: 11, c: UNIT.SPEARWOMAN, o: 2, guard: true },
          { x: 12, y: 12, c: UNIT.GORILLA, o: 2 },
          { x: 18, y: 12, c: UNIT.JOGRE, o: 2 },
          // P1: Saradomin & Gnome Besiegers (15 units!)
          { x: 8,  y: 8,  c: UNIT.CENTAUR, o: 1, guard: true },
          { x: 22, y: 8,  c: UNIT.CENTAUR, o: 1, guard: true },
          { x: 9,  y: 12, c: UNIT.TORTOISE, o: 1 },
          { x: 21, y: 12, c: UNIT.TORTOISE, o: 1 },
          { x: 15, y: 7,  c: UNIT.TORTOISE, o: 1 },
          { x: 13, y: 8,  c: UNIT.WHITE_KNIGHT, o: 1 },
          { x: 17, y: 8,  c: UNIT.WHITE_KNIGHT, o: 1 },
          { x: 6,  y: 12, c: UNIT.WHITE_KNIGHT, o: 1 },
          { x: 24, y: 12, c: UNIT.WHITE_KNIGHT, o: 1 },
          { x: 7,  y: 6,  c: UNIT.GLIDER_GNOME, o: 1 },
          { x: 23, y: 6,  c: UNIT.GLIDER_GNOME, o: 1 },
          { x: 15, y: 5,  c: UNIT.GLIDER_GNOME, o: 1 },
          { x: 10, y: 6,  c: UNIT.PALADIN, o: 1 },
          { x: 20, y: 6,  c: UNIT.PALADIN, o: 1 },
          { x: 14, y: 6,  c: UNIT.PRIEST, o: 1 },
        ],
      }),
    };
  })();

  return [m6, m10, m11, m15, m12, m16];
}
