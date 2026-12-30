import { buildMapFromSpec, createCanvas } from '../map-builder/ascii-map.js';
import { THEMES, TERRAIN } from '../data/terrain.js';
import { UNIT } from '../data/units.js';
import { TRINKET, MISSION_FLAGS } from '../data/trinkets.js';
import { drawPolyline, drawRoad, drawFortress, stampTiles, carveCornerVoid, carveRegion } from './map-helpers.js';

function makeCanvas(w, h, fill = '.') {
  const c = createCanvas(w, h, fill);
  c.w = w;
  c.h = h;
  return c;
}

/**
 * Act I — THE CULLING OF THE TRIBES (Missions 1–6, Difficulty 1★–2★)
 * Bandos declares the Blood Trial: break the soft rebel warlords, crush the border ambushes,
 * and steal the weapons that will forge one unstoppable Warband.
 */
export function buildAct1Missions() {
  // 1. [id=7] Tribal Reckoning (28x20 Plains, 1★ — L-Shaped Mountain Gorge)
  // Asymmetric setup: Wounded frontline Goblins (3–4/5 HP) hold a forward ridge; heal/screen with Goblin High Priest
  // and race Bentnoze's rebels for 8 structures across the gorge.
  const m7 = (() => {
    const c = makeCanvas(28, 20, '.');
    // Carve NW & SE mountain massifs first (~30% blocked) into an L-shaped diagonal gorge
    carveCornerVoid(c, 'nw', 11.5, 8.5, '^', 1);
    carveCornerVoid(c, 'se', 11.5, 8.5, '^', 2);

    // Winding gorge river between the two mountain walls
    drawPolyline(c, [[9, 6], [11, 8], [14, 10], [17, 11], [19, 13]], '~');
    c.blob(5, 11, 2, 1.5, 'T').blob(15, 4, 2, 1.5, 'T').blob(22, 9, 2, 1.5, 'T');

    // Rebel fortress in the NE valley
    drawFortress(c, 20, 1, 26, 6, [[20, 3, ':'], [23, 6, ':']]);

    stampTiles(c, [
      [3, 17, 'P'], [24, 3, 'P'],
      [11, 8, '='], [12, 8, '='], [15, 10, '='], [16, 10, '='],
      [12, 7, 'O'], [18, 7, 'O'],
      [5, 17, 'V'], [2, 13, 'V'], [7, 15, 'V'], [9, 11, 'V'],
      [13, 13, 'V'], [15, 4, 'V'], [18, 2, 'V'], [16, 8, 'V'], [22, 8, 'V'],
    ]);
    drawRoad(c, [[3, 17], [5, 17], [7, 15], [11, 8], [12, 7], [15, 4], [20, 3], [24, 3]]);
    drawRoad(c, [[7, 15], [9, 11], [13, 13], [15, 10], [16, 8], [18, 7], [22, 8], [23, 6]]);
    drawRoad(c, [[3, 17], [2, 13], [5, 11], [9, 11]]);

    return {
      meta: {
        id: 7, mid: 7, name: 'Tribal Reckoning', df: 1, w: 28, h: 20, mpt: THEMES.PLAINS, mpsz: 0, pos: 0, flg: 0,
        ptc: [-1, 0], rwd: [UNIT.OGRE], tr: TRINKET.STRENGTH_M, mbr: 3, gt: 14, gd: 160, ach: -1, song: 0,
        objective: { kind: 'dominate', targetCount: 8 },
        dsc: 'The Blood Trial begins! Your battered Goblin vanguard clings to a forward ridge in the mountain gorge while Bentnoze and Wartface fortify the river towers. Rally your Goblin High Priest to strip their cover with Confuse Aura and claim 8 structures.',
      },
      map: buildMapFromSpec({
        name: 'Tribal Reckoning', w: 28, h: 20, theme: THEMES.PLAINS, rows: c.rows(),
        owners: [
          { x: 3, y: 17, own: 0 }, { x: 5, y: 17, own: 0 },
          { x: 24, y: 3, own: 1 },
        ],
        mods: [
          { x: 12, y: 7, name: 'Wartface Tower', ownr: -1 },
          { x: 24, y: 3, name: 'Rebel Camp', ownr: 1 },
        ],
        units: [
          // Wounded frontline Goblins holding the forward ridge + support & raiders (8 units)
          { x: 9,  y: 12, c: UNIT.GOBLIN, o: 0, str: 3, max: 5 },
          { x: 10, y: 13, c: UNIT.GOBLIN, o: 0, str: 4, max: 5 },
          { x: 8,  y: 14, c: UNIT.GOBLIN, o: 0, str: 3, max: 5 },
          { x: 7,  y: 14, c: UNIT.GOBLIN_PRIEST, o: 0 },
          { x: 6,  y: 16, c: UNIT.HOBGOBLIN, o: 0 },
          { x: 4,  y: 16, c: UNIT.HOBGOBLIN, o: 0 },
          { x: 5,  y: 15, c: UNIT.BARBARIAN, o: 0 },
          { x: 4,  y: 17, c: UNIT.BARBARIAN, o: 0 },
          // Wartface & Bentnoze's entrenched rebels (6 units)
          { x: 12, y: 7,  c: UNIT.OGRE, o: 1, nm: 'General Wartface', str: 20, guard: true },
          { x: 22, y: 4,  c: UNIT.HOBGOBLIN, o: 1, nm: 'General Bentnoze', str: 16 },
          { x: 18, y: 7,  c: UNIT.HOBGOBLIN, o: 1, guard: true },
          { x: 15, y: 6,  c: UNIT.HOBGOBLIN, o: 1 },
          { x: 16, y: 9,  c: UNIT.GOBLIN, o: 1 },
          { x: 21, y: 7,  c: UNIT.GOBLIN, o: 1 },
        ],
      }),
    };
  })();

  // 2. [id=3] Goblin's Crossing (28x22 Swamp, 1★ — Coastal Swamp Headland)
  // Asymmetric crossings: Narrow northern stone bridge vs wide southern marsh ford across a tidal swamp river.
  // Bandos's 6 mobile raiders challenge 7 entrenched swamp defenders.
  const m3 = (() => {
    const c = makeCanvas(28, 22, '.');
    // Carve deep SW & NE bays + west coastal cove (~32% Deep Sea)
    carveCornerVoid(c, 'sw', 10.5, 9.5, 'W', 3);
    carveCornerVoid(c, 'ne', 11.5, 9.5, 'W', 4);
    carveRegion(c, (x, y) => x <= 5 && y >= 7 && y <= 14 && x + 1.2 * Math.sin(y * 0.7) < 4.5, 'W');

    // Winding swamp river splitting the NW headland from the SE headland
    drawPolyline(c, [[16, 4], [14, 7], [13, 10], [11, 13], [9, 16]], '~');
    // Wide southern marsh ford breaking the river (passable by all ground troops) + swamp terrain
    c.blob(11, 13, 2, 1.5, 's');
    c.blob(7, 7, 2.5, 1.5, 's').blob(19, 15, 2.5, 1.5, 's');
    c.blob(21, 11, 2, 1.5, 'T').blob(6, 3, 2, 1.5, 'T');

    stampTiles(c, [
      [23, 18, 'P'], [4, 4, 'P'],
      [14, 7, '='], // Narrow northern stone bridge
      [12, 6, 'O'], [14, 14, 'O'],
      [20, 18, 'V'], [24, 13, 'V'], [17, 17, 'V'], [17, 11, 'V'],
      [12, 16, 'V'], [8, 9, 'V'], [9, 3, 'V'], [3, 7, 'V'],
    ]);
    drawRoad(c, [[23, 18], [20, 18], [17, 17], [17, 11], [14, 7], [12, 6], [9, 3], [4, 4]]);
    drawRoad(c, [[17, 17], [14, 14], [12, 16]]);
    drawRoad(c, [[8, 9], [3, 7], [4, 4]]);
    drawRoad(c, [[12, 6], [8, 9]]);

    return {
      meta: {
        id: 3, mid: 3, name: "Goblin's Crossing", df: 1, w: 28, h: 22, mpt: THEMES.SWAMP, mpsz: 0, pos: 0, flg: 0,
        ngb: [7, 0, 2, 9, 4, 10], ptc: [-1, 0], rwd: [UNIT.JOGRE], tr: TRINKET.WADERS, mbr: 2, gt: 15, gd: 180, ach: -1, song: 1,
        objective: { kind: 'capture_portal' },
        dsc: 'Chieftain Grish’s feral Jogre tribe guards a tidal swamp headland with two asymmetric crossings: a narrow stone bridge in the north and a wide, boggy marsh ford in the south. Strike with your mobile raiders and claim the bog villages to fuel your horde.',
      },
      map: buildMapFromSpec({
        name: "Goblin's Crossing", w: 28, h: 22, theme: THEMES.SWAMP, rows: c.rows(),
        owners: [
          { x: 23, y: 18, own: 0 }, { x: 20, y: 18, own: 0 },
          { x: 4, y: 4, own: 1 },
        ],
        mods: [
          { x: 12, y: 6, name: 'North Bridgehead', ownr: -1 },
          { x: 14, y: 14, name: 'South Marsh Ford', ownr: -1 },
        ],
        units: [
          // 6 mobile Bandos raiders
          { x: 22, y: 17, c: UNIT.OGRE, o: 0 },
          { x: 21, y: 18, c: UNIT.HOBGOBLIN, o: 0 },
          { x: 22, y: 18, c: UNIT.HOBGOBLIN, o: 0 },
          { x: 20, y: 17, c: UNIT.BARBARIAN, o: 0 },
          { x: 23, y: 16, c: UNIT.BARBARIAN, o: 0 },
          { x: 22, y: 19, c: UNIT.GOBLIN_PRIEST, o: 0 },
          // 7 entrenched swamp defenders
          { x: 5,  y: 5,  c: UNIT.JOGRE, o: 1, nm: 'Chieftain Grish', str: 24 },
          { x: 12, y: 6,  c: UNIT.OGRE, o: 1, guard: true },
          { x: 10, y: 12, c: UNIT.OGRE, o: 1, guard: true },
          { x: 11, y: 8,  c: UNIT.HOBGOBLIN, o: 1 },
          { x: 9,  y: 11, c: UNIT.HOBGOBLIN, o: 1 },
          { x: 7,  y: 5,  c: UNIT.GOBLIN, o: 1 },
          { x: 8,  y: 8,  c: UNIT.GOBLIN, o: 1 },
        ],
      }),
    };
  })();

  // 3. [id=2] The Sky-Hunters' Gorge (32x24 Burnt, 2★ — Diagonal Canyon Switchback)
  // Asymmetric aerial ambush: Aviansies & Sky-Hunter Boss (objective: true) perch on mountain cliffs overlooking
  // a jagged S-shaped switchback while Bandos's Hobgoblins & Barbarians fight up the canyon road.
  const m2 = (() => {
    const c = makeCanvas(32, 24, '.');
    // Carve NE & SW mountain corners + jagged internal spurs (~37% impassable '^') into an S-shaped gorge
    carveCornerVoid(c, 'sw', 11.5, 9.5, '^', 5);
    carveCornerVoid(c, 'ne', 11.5, 9.5, '^', 6);
    carveRegion(c, (x, y) => x <= 13 && y >= 8 && y <= 11 && x + 0.6 * Math.sin(y * 0.9) <= 12.5, '^');
    carveRegion(c, (x, y) => x >= 19 && y >= 13 && y <= 16 && x - 0.6 * Math.cos(y * 0.9) >= 19.5, '^');

    // Canyon stream in the central bend + NW Sky-Perch Fort
    drawPolyline(c, [[13, 13], [16, 12], [18, 12]], '~');
    drawFortress(c, 3, 2, 10, 7, [[10, 5, ':'], [7, 7, ':']]);
    c.set(8, 2, '^'); // Cliff perch on the fort's northern rim for Sky-Captain Kael (reachable from inside fort)

    stampTiles(c, [
      [27, 20, 'P'], [5, 4, 'P'],
      [15, 12, '='], [16, 12, '='],
      [13, 17, 'O'], [15, 10, 'O'], [14, 5, 'O'],
      [24, 21, 'V'], [28, 17, 'V'], [20, 19, 'V'], [16, 20, 'V'],
      [13, 14, 'V'], [19, 10, 'V'], [12, 5, 'V'], [3, 14, 'V'],
    ]);
    drawRoad(c, [[27, 20], [24, 21], [20, 19], [16, 20], [13, 17], [15, 12], [15, 10], [19, 10], [14, 5], [10, 5], [5, 4]]);
    drawRoad(c, [[27, 20], [28, 17], [20, 19]]);
    drawRoad(c, [[13, 17], [13, 14], [3, 14]]);

    return {
      meta: {
        id: 2, mid: 2, name: "The Sky-Hunters' Gorge", df: 2, w: 32, h: 24, mpt: THEMES.BURNT, mpsz: 0, pos: 0, flg: 0,
        ngb: [7, 5, 1, 9, 3], ptc: [-1, 2], rwd: [UNIT.SPEARWOMAN], tr: TRINKET.MITHRIL_PLATE, mbr: 3, gt: 16, gd: 220, ach: -1, song: 2,
        objective: { kind: 'defeat_boss' },
        dsc: 'Armadyl’s winged scouts perch atop sheer switchback cliffs above a jagged canyon road! March your Anti-Air Hobgoblins and Barbarians up the S-shaped gorge, secure the watchtowers, and bring down Sky-Captain Kael.',
      },
      map: buildMapFromSpec({
        name: "The Sky-Hunters' Gorge", w: 32, h: 24, theme: THEMES.BURNT, rows: c.rows(),
        owners: [
          { x: 27, y: 20, own: 0 }, { x: 24, y: 21, own: 0 }, { x: 28, y: 17, own: 0 },
          { x: 5, y: 4, own: 1 },
        ],
        mods: [
          { x: 5, y: 4, name: 'Sky-Perch Fort', ownr: 1 },
          { x: 15, y: 10, name: 'Gorge Switchback', ownr: -1 },
        ],
        units: [
          // Bandos canyon assault squad: Hobgoblins + Barbarians + Ogre + Priest
          { x: 25, y: 19, c: UNIT.HOBGOBLIN, o: 0 },
          { x: 26, y: 19, c: UNIT.HOBGOBLIN, o: 0 },
          { x: 25, y: 20, c: UNIT.HOBGOBLIN, o: 0 },
          { x: 24, y: 19, c: UNIT.HOBGOBLIN, o: 0 },
          { x: 26, y: 21, c: UNIT.BARBARIAN, o: 0 },
          { x: 28, y: 19, c: UNIT.BARBARIAN, o: 0 },
          { x: 27, y: 18, c: UNIT.OGRE, o: 0 },
          { x: 26, y: 20, c: UNIT.GOBLIN_PRIEST, o: 0 },
          // Cliff-perched Flyers + canyon defenders
          { x: 8,  y: 2,  c: UNIT.AVIANSIE, o: 1, nm: 'Sky-Captain Kael', str: 28, objective: true },
          { x: 11, y: 9,  c: UNIT.AVIANSIE, o: 1 },
          { x: 20, y: 14, c: UNIT.OWL, o: 1 },
          { x: 22, y: 8,  c: UNIT.OWL, o: 1 },
          { x: 14, y: 5,  c: UNIT.SARA_RANGER, o: 1, guard: true },
          { x: 6,  y: 5,  c: UNIT.PALADIN, o: 1 },
          { x: 9,  y: 5,  c: UNIT.PALADIN, o: 1 },
          { x: 14, y: 12, c: UNIT.BARBARIAN, o: 1 },
          { x: 15, y: 17, c: UNIT.BARBARIAN, o: 1 },
        ],
      }),
    };
  })();

  // 4. [id=9] The Slug-Lord's Mire (32x26 Swamp, 2★, FOG OF WAR — Crescent Swamp Archipelago)
  // Bold asymmetric start: Bandos starts with NO owned portal (must seize nearby neutral Sunken Marsh Portal T1–2!)
  // + 3 Sea Slugs + 4 Bandos ambushers vs 12 entrenched Zamorakians (GUARD on inner sanctum guards).
  const m9 = (() => {
    const c = makeCanvas(32, 26, '.');
    // Carve Deep Sea ('W') around SE bay, central lagoon & wavy sea channels (~35% blocked) into a crescent swamp archipelago
    carveCornerVoid(c, 'se', 12, 10.5, 'W', 7);
    carveCornerVoid(c, 'nw', 4, 3.5, 'W', 11);
    carveRegion(c, (x, y) => x >= 15 && x <= 23 && y >= 15 && y <= 24 && Math.hypot((x - 19) / 4.2, (y - 19.5) / 5) <= 1, 'W');
    // Organic 1-to-2 tile sea channels separating the 5 crescent marsh islands
    carveRegion(c, (x, y) => (y === 15 || y === 16) && x >= 0 && x <= 14, 'W');
    carveRegion(c, (x, y) => (y === 7 || y === 8) && x >= 0 && x <= 31, 'W');
    carveRegion(c, (x, y) => (x === 9 || x === 10) && y >= 17 && y <= 25, 'W');
    carveRegion(c, (x, y) => (x === 10 || x === 11) && y >= 9 && y <= 14, 'W');
    carveRegion(c, (x, y) => (x === 21 || x === 22) && y >= 9 && y <= 14, 'W');
    carveRegion(c, (x, y) => (x === 15 || x === 16) && y >= 0 && y <= 6, 'W');

    c.blob(5, 20, 2.5, 1.5, 's').blob(5, 11, 2, 1.5, 's').blob(16, 11, 3, 2, 's').blob(26, 12, 2.5, 1.5, 's');
    c.blob(6, 4, 2.5, 1.5, 'T').blob(24, 4, 2.5, 1.5, 'T');

    // Causeways & structures
    stampTiles(c, [
      // Neutral Turn 1-2 Sunken Marsh Portal + 2 Zamorakian portals (NO Bandos starting portal!)
      [13, 20, 'P'], [6, 4, 'P'], [27, 4, 'P'],
      // Narrow 2-tile causeway bridges linking the archipelago across the channels
      [9, 19, '='], [10, 19, '='],
      [6, 15, '='], [6, 16, '='],
      [7, 7, '='], [7, 8, '='],
      [10, 12, '='], [11, 12, '='],
      [21, 12, '='], [22, 12, '='],
      [25, 7, '='], [25, 8, '='],
      [15, 4, '='], [16, 4, '='],
      [16, 11, 'O'], [25, 12, 'O'],
      [4, 19, 'V'], [13, 18, 'V'], [5, 11, 'V'], [14, 13, 'V'],
      [27, 10, 'V'], [19, 10, 'V'], [12, 4, 'V'], [21, 4, 'V'],
    ]);
    drawRoad(c, [[5, 20], [9, 19], [10, 19], [13, 20], [13, 18]]);
    drawRoad(c, [[5, 20], [4, 19], [6, 16], [6, 15], [5, 11], [10, 12], [11, 12], [16, 11], [21, 12], [22, 12], [25, 12], [27, 10], [25, 8], [25, 7], [27, 4]]);
    drawRoad(c, [[5, 11], [7, 8], [7, 7], [6, 4], [12, 4], [15, 4], [16, 4], [21, 4], [27, 4]]);

    return {
      meta: {
        id: 9, mid: 9, name: "The Slug-Lord's Mire", df: 2, w: 32, h: 26, mpt: THEMES.SWAMP, mpsz: 0, pos: 0, flg: MISSION_FLAGS.FOG_OF_WAR,
        ngb: [3, 11, 10, 2], ptc: [-1, 3], rwd: [UNIT.OGRESS], tr: TRINKET.FIREBALL, mbr: 3, gt: 18, gd: 260, ach: -1, song: 1,
        objective: { kind: 'capture_portal' },
        dsc: 'FOG OF WAR: Stranded on a crescent swamp archipelago with no summoning portal! Rush the causeway on Turn 1 to seize the neutral Sunken Marsh Portal, swim your 3 allied Sea Slugs across the channels to brainwash weakened foes, and purge the Zamorakian sanctums.',
      },
      map: buildMapFromSpec({
        name: "The Slug-Lord's Mire", w: 32, h: 26, theme: THEMES.SWAMP, rows: c.rows(),
        owners: [
          { x: 4, y: 19, own: 0 },
          { x: 6, y: 4, own: 1 }, { x: 27, y: 4, own: 1 },
        ],
        mods: [
          { x: 13, y: 20, name: 'Sunken Marsh Portal', ownr: -1 },
          { x: 6, y: 4, name: 'Spawning Pool', ownr: 1 },
          { x: 27, y: 4, name: 'Slug-Lord Sanctum', ownr: 1 },
        ],
        units: [
          // Bold asymmetric start: 3 Sea Slugs + 4 Bandos ambushers (7 units, NO starting portal)
          { x: 6, y: 19, c: UNIT.SEA_SLUG, o: 0 },
          { x: 7, y: 20, c: UNIT.SEA_SLUG, o: 0 },
          { x: 5, y: 21, c: UNIT.SEA_SLUG, o: 0 },
          { x: 7, y: 19, c: UNIT.JOGRE, o: 0 },
          { x: 5, y: 19, c: UNIT.OGRE, o: 0 },
          { x: 6, y: 18, c: UNIT.HOBGOBLIN, o: 0 },
          { x: 4, y: 20, c: UNIT.GOBLIN_PRIEST, o: 0 },
          // 12 entrenched Zamorakians (GUARD on inner sanctum & tower guards)
          { x: 26, y: 5,  c: UNIT.SEA_SLUG, o: 1, nm: 'Slug Matriarch', str: 16, guard: true },
          { x: 24, y: 5,  c: UNIT.ZAM_RANGER, o: 1, guard: true },
          { x: 28, y: 5,  c: UNIT.NECROMANCER, o: 1, guard: true },
          { x: 8,  y: 5,  c: UNIT.ZAM_RANGER, o: 1, guard: true },
          { x: 16, y: 11, c: UNIT.ZAM_RANGER, o: 1, guard: true },
          { x: 25, y: 12, c: UNIT.ZAM_RANGER, o: 1, guard: true },
          { x: 14, y: 12, c: UNIT.SEA_SLUG, o: 1, nm: 'Brood Slug' },
          { x: 20, y: 13, c: UNIT.SEA_SLUG, o: 1 },
          { x: 7,  y: 11, c: UNIT.WEREWOLF, o: 1 },
          { x: 18, y: 10, c: UNIT.WEREWOLF, o: 1 },
          { x: 23, y: 5,  c: UNIT.WEREWOLF, o: 1 },
          { x: 10, y: 5,  c: UNIT.SKELETON, o: 1 },
        ],
      }),
    };
  })();

  // 5. [id=5] Volley of the Glade (34x22 Plains, 2★ — Narrow Wooded Crescent Valley)
  // Wounded vanguard + Ogre Shaman Smoke Cloud push: 2 front Ogres/Jogres start wounded (12–16 HP) backed by
  // 2 Ogre Shamans + Hobgoblins + 2 Barbarians charging 3 objective Elven Watchtowers (2 outer neutral, center Elven).
  const m5 = (() => {
    const c = makeCanvas(34, 22, '.');
    // Carve north & south mountain cliffs framing a narrow wooded crescent valley (~30% blocked)
    carveRegion(c, (x, y) => {
      const center = 12.2 - 3.8 * Math.sin((x / 33) * Math.PI);
      const halfWidth = 7.1 + 0.6 * Math.cos(x * 0.45);
      return Math.abs(y - center) > halfWidth;
    }, '^');

    // Wooded glade pockets inside the crescent
    c.blob(12, 7, 2.5, 1.5, 'T').blob(13, 13, 2.5, 1.5, 'T').blob(25, 8, 2, 1.5, 'T').blob(26, 14, 2, 1.5, 'T');

    // Curved Elven timber-and-stone barricade at x=21 with 3 gated lanes
    for (let y = 0; y < 22; y++) {
      if (c.get(21, y) !== '^') c.set(21, y, '#');
    }
    stampTiles(c, [
      [21, 7, 'x'], [21, 10, ':'], [21, 11, ':'], [21, 14, 'x'],
      [3, 12, 'P'], [30, 12, 'P'],
      [20, 7, 'O'], [22, 10, 'O'], [20, 14, 'O'],
      [5, 10, 'V'], [6, 15, 'V'], [10, 9, 'V'], [11, 13, 'V'],
      [16, 7, 'V'], [16, 13, 'V'], [26, 10, 'V'], [27, 14, 'V'],
    ]);
    drawRoad(c, [[3, 12], [5, 10], [10, 9], [16, 7], [20, 7], [21, 7], [26, 10], [30, 12]]);
    drawRoad(c, [[3, 12], [11, 13], [21, 10], [22, 10], [26, 10]]);
    drawRoad(c, [[6, 15], [11, 13], [16, 13], [20, 14], [21, 14], [27, 14], [30, 12]]);

    return {
      meta: {
        id: 5, mid: 5, name: 'Volley of the Glade', df: 2, w: 34, h: 22, mpt: THEMES.PLAINS, mpsz: 0, pos: 0, flg: 0,
        ngb: [2, 1], ptc: [-1, 4], rwd: [UNIT.OGRE_SHAMAN], tr: TRINKET.ENTANGLE, mbr: 3, gt: 18, gd: 260, ach: -1, song: 0,
        objective: { kind: 'capture_structures', terrain: TERRAIN.TOWER, count: 3, label: 'all 3 Elven Watchtowers' },
        dsc: 'Your vanguard Ogres stagger back bloodied from an Elven ambush in a narrow wooded crescent valley! Screen your wounded brutes with Ogre Shaman Smoke Clouds, swat patrolling Falcons with Hobgoblins, and seize all 3 Watchtowers.',
      },
      map: buildMapFromSpec({
        name: 'Volley of the Glade', w: 34, h: 22, theme: THEMES.PLAINS, rows: c.rows(),
        owners: [
          { x: 3, y: 12, own: 0 }, { x: 5, y: 10, own: 0 }, { x: 6, y: 15, own: 0 },
          { x: 30, y: 12, own: 1 }, { x: 22, y: 10, own: 1 },
        ],
        mods: [
          { x: 20, y: 7, name: 'North Glade Tower', ownr: -1, objective: true },
          { x: 22, y: 10, name: 'Center Gate Tower', ownr: 1, objective: true },
          { x: 20, y: 14, name: 'South Glade Tower', ownr: -1, objective: true },
        ],
        units: [
          // Wounded frontline Ogres/Jogres + 2 Ogre Shamans + Hobgoblins + 2 Barbarians
          { x: 10, y: 10, c: UNIT.JOGRE, o: 0, str: 16, max: 25 },
          { x: 9,  y: 12, c: UNIT.OGRE, o: 0, str: 13, max: 20 },
          { x: 7,  y: 11, c: UNIT.OGRE_SHAMAN, o: 0 },
          { x: 6,  y: 13, c: UNIT.OGRE_SHAMAN, o: 0 },
          { x: 8,  y: 10, c: UNIT.HOBGOBLIN, o: 0 },
          { x: 7,  y: 13, c: UNIT.HOBGOBLIN, o: 0 },
          { x: 5,  y: 12, c: UNIT.BARBARIAN, o: 0 },
          { x: 4,  y: 14, c: UNIT.BARBARIAN, o: 0 },
          // GUARD Elven Archers + Falcons + barricade defenders
          { x: 20, y: 7,  c: UNIT.ELF_ARCHER, o: 1, guard: true },
          { x: 22, y: 10, c: UNIT.ELF_ARCHER, o: 1, nm: 'Captain Arianwyn', str: 24, guard: true },
          { x: 20, y: 14, c: UNIT.ELF_ARCHER, o: 1, guard: true },
          { x: 15, y: 8,  c: UNIT.FALCON, o: 1 },
          { x: 17, y: 12, c: UNIT.FALCON, o: 1 },
          { x: 21, y: 11, c: UNIT.ELF_PIKEMEN, o: 1 },
          { x: 22, y: 8,  c: UNIT.ELF_SHIELDMAIDEN, o: 1 },
          { x: 26, y: 12, c: UNIT.DIRE_WOLF, o: 1 },
        ],
      }),
    };
  })();

  // 6. [id=1] The Iron Tollgate (26x34 Ice, 2★ — Tall Alpine Fjord Ascent)
  // West coast icy Deep Sea + east sheer mountain ridge (~35% void). Main bridge choke held by Deployed Dwarf Cannon
  // + Captain Veldaban (mf=28), plus a 1-tile mountain pass on the east flank opening a backdoor into the Cannon Foundry!
  const m1 = (() => {
    const c = makeCanvas(26, 34, '.');
    // Carve icy west Deep Sea coast + sheer eastern mountain ridge (~36% blocked)
    carveRegion(c, (x, y) => x < 3.4 + 1.5 * Math.sin(y * 0.25) + 0.7 * Math.cos(y * 0.6), 'W');
    carveCornerVoid(c, 'nw', 6.5, 5.5, 'W', 8);
    carveCornerVoid(c, 'sw', 6.5, 5.5, 'W', 9);
    carveRegion(c, (x, y) => x > 22 - 1.4 * Math.sin(y * 0.28) - 0.6 * Math.cos(y * 0.55), '^');
    carveCornerVoid(c, 'se', 6.5, 6, '^', 10);
    // East mountain spur creating a 1-tile-wide mountain pass at x=19 (y=12..19) into the Cannon Foundry
    c.rect(17, 13, 25, 18, '^');
    c.rect(19, 12, 19, 20, ':'); // 1-tile-wide eastern mountain pass!

    // Fjord river across mid-map + Iron Tollgate Fortress + Foundry wall backdoor
    drawPolyline(c, [[5, 20], [11, 19], [16, 20]], '~');
    drawFortress(c, 8, 12, 16, 17, [[11, 17, ':'], [12, 17, ':'], [12, 12, ':'], [16, 14, 'x']]);
    // Foundry defense wall on south approach, breached on the east pass backdoor
    c.rect(17, 10, 20, 10, '#');
    c.set(19, 10, 'x'); // Backdoor breach from the 1-tile mountain pass into the Cannon Foundry!
    c.blob(7, 25, 2, 2, 'T').blob(16, 24, 2, 1.5, 'T').blob(9, 7, 2, 1.5, 'T');

    stampTiles(c, [
      [12, 30, 'P'], [12, 4, 'P'],
      [11, 19, '='], [12, 19, '='],
      [10, 15, 'O'], [14, 15, 'O'],
      [9, 29, 'V'], [15, 29, 'V'], [7, 24, 'V'], [15, 24, 'V'],
      [18, 22, 'V'], [8, 9, 'V'], [15, 8, 'V'], [19, 8, 'V'],
    ]);
    drawRoad(c, [[12, 30], [11, 24], [11, 19], [11, 17], [12, 12], [12, 4]]);
    drawRoad(c, [[12, 30], [15, 29], [15, 24], [18, 22], [19, 20], [19, 10], [19, 8], [15, 8], [12, 4]]);
    drawRoad(c, [[9, 29], [7, 24], [11, 19]]);
    drawRoad(c, [[8, 9], [12, 12]]);

    return {
      meta: {
        id: 1, mid: 1, name: 'The Iron Tollgate', df: 2, w: 26, h: 34, mpt: THEMES.ICE, mpsz: 0, pos: 0, flg: 0,
        ngb: [2, 5, 6], ptc: [-1, 5], rwd: [UNIT.CANNON], tr: TRINKET.FORTIFY, mbr: 3, gt: 20, gd: 300, ach: -1, song: 2,
        objective: { kind: 'capture_portal' },
        dsc: 'Black Guard Dwarves hold a frozen alpine fjord with a deployed Dwarf Cannon (range 2–7) and Captain Veldaban locking down the main bridge! Blind their artillery with Smoke Cloud or smash through the 1-tile eastern mountain pass to raid the Cannon Foundry backdoor.',
      },
      map: buildMapFromSpec({
        name: 'The Iron Tollgate', w: 26, h: 34, theme: THEMES.ICE, rows: c.rows(),
        owners: [
          { x: 12, y: 30, own: 0 }, { x: 9, y: 29, own: 0 }, { x: 15, y: 29, own: 0 },
          { x: 12, y: 4, own: 1 }, { x: 10, y: 15, own: 1 },
        ],
        mods: [
          { x: 12, y: 14, name: 'Iron Tollgate', ownr: -1 },
          { x: 19, y: 8, name: 'Cannon Foundry', ownr: -1 },
        ],
        units: [
          { x: 11, y: 28, c: UNIT.OGRE_SHAMAN, o: 0 },
          { x: 12, y: 28, c: UNIT.JOGRE, o: 0 },
          { x: 13, y: 28, c: UNIT.JOGRE, o: 0 },
          { x: 14, y: 29, c: UNIT.OGRESS, o: 0 },
          { x: 15, y: 28, c: UNIT.OGRESS, o: 0 },
          { x: 10, y: 29, c: UNIT.OGRE, o: 0 },
          { x: 10, y: 28, c: UNIT.HOBGOBLIN, o: 0 },
          { x: 13, y: 29, c: UNIT.GOBLIN_PRIEST, o: 0 },
          { x: 14, y: 30, c: UNIT.BARBARIAN, o: 0 },
          // Main bridge choke: Deployed Cannon + Captain Veldaban (mf = 28) + Cannon Foundry undeployed Cannon
          { x: 10, y: 15, c: UNIT.CANNON_DEPLOYED, o: 1, guard: true },
          { x: 19, y: 8,  c: UNIT.CANNON, o: 1 },
          { x: 12, y: 16, c: UNIT.DWARF, o: 1, nm: 'Captain Veldaban', str: 22, guard: true },
          { x: 12, y: 14, c: UNIT.DWARF, o: 1 },
          { x: 19, y: 15, c: UNIT.DWARF, o: 1 },
          { x: 12, y: 10, c: UNIT.VOID_KNIGHT, o: 1 },
          { x: 16, y: 9,  c: UNIT.DWARF, o: 1 },
          { x: 10, y: 6,  c: UNIT.GLIDER_GNOME, o: 1 },
          { x: 14, y: 6,  c: UNIT.SARA_RANGER, o: 1 },
        ],
      }),
    };
  })();

  return [m7, m3, m2, m9, m5, m1];
}
