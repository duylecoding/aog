import { buildMapFromSpec, createCanvas } from '../map-builder/ascii-map.js';
import { THEMES, TERRAIN } from '../data/terrain.js';
import { UNIT } from '../data/units.js';
import { TRINKET, MISSION_FLAGS } from '../data/trinkets.js';
import { drawPolyline, drawRoad, drawFortress, stampTiles } from './map-helpers.js';

/**
 * Act I — THE CULLING OF THE TRIBES (Missions 1–6, Difficulty 1★–2★)
 * Bandos declares the Blood Trial: break the soft rebel warlords, crush the border ambushes,
 * and steal the weapons that will forge one unstoppable Warband.
 */
export function buildAct1Missions() {
  // 1. [id=7] Tribal Reckoning (24x24 Plains, 1★ — START)
  // Puzzle: Goblin High Priest (Confuse Aura) strips +35% Watchtower & +20% Forest cover from dug-in Ogres.
  const m7 = (() => {
    const c = createCanvas(24, 24, '.');
    drawPolyline(c, [[0, 12], [6, 13], [12, 11], [18, 12], [23, 10]], '~');
    c.blob(4, 7, 2.5, 2, 'T').blob(18, 16, 2.5, 2, 'T').blob(12, 6, 2, 1.5, 'T').blob(20, 4, 2, 1.5, '^');
    c.blob(1, 16, 1.5, 1, '^');
    drawFortress(c, 15, 2, 21, 7, [[15, 4, ':'], [18, 7, ':']]);
    stampTiles(c, [
      [3, 21, 'P'], [19, 4, 'P'],
      [7, 13, '='], [8, 13, '='], [16, 12, '='], [17, 12, '='],
      [11, 10, 'O'], [15, 13, 'O'],
      [5, 18, 'V'], [10, 20, 'V'], [19, 20, 'V'],
      [3, 14, 'V'], [12, 15, 'V'], [21, 14, 'V'],
      [5, 9, 'V'], [13, 5, 'V'], [21, 8, 'V'],
    ]);
    drawRoad(c, [[3, 21], [5, 18], [7, 13], [11, 10], [15, 4], [19, 4]]);
    drawRoad(c, [[5, 18], [10, 20], [19, 20], [17, 12], [21, 8], [18, 7]]);
    drawRoad(c, [[7, 13], [5, 9], [13, 5], [15, 4]]);
    return {
      meta: {
        id: 7, mid: 7, name: 'Tribal Reckoning', df: 1, w: 24, h: 24, mpt: THEMES.PLAINS, mpsz: 0, pos: 0, flg: 0,
        ptc: [-1, 0], rwd: [UNIT.OGRE], tr: TRINKET.STRENGTH_M, mbr: 3, gt: 14, gd: 160, ach: -1, song: 0,
        objective: { kind: 'dominate', targetCount: 8 },
        dsc: 'The Blood Trial begins! Rebel warlords Bentnoze and Wartface fortify the river watchtowers. March your Goblin High Priest forward to strip their cover with Confuse Aura, then claim 8 structures to force the Ogres to kneel.',
      },
      map: buildMapFromSpec({
        name: 'Tribal Reckoning', w: 24, h: 24, theme: THEMES.PLAINS, rows: c.rows(),
        owners: [
          { x: 3, y: 21, own: 0 }, { x: 5, y: 18, own: 0 }, { x: 10, y: 20, own: 0 },
          { x: 19, y: 4, own: 1 }, { x: 11, y: 10, own: 1 }, { x: 13, y: 5, own: 1 }, { x: 21, y: 8, own: 1 },
        ],
        mods: [
          { x: 11, y: 10, name: 'Wartface Tower', ownr: 1 },
          { x: 19, y: 4, name: 'Rebel Camp', ownr: 1 },
        ],
        units: [
          { x: 4, y: 20, c: UNIT.HOBGOBLIN, o: 0 },
          { x: 5, y: 20, c: UNIT.HOBGOBLIN, o: 0 },
          { x: 6, y: 19, c: UNIT.HOBGOBLIN, o: 0 },
          { x: 4, y: 19, c: UNIT.GOBLIN_PRIEST, o: 0 },
          { x: 5, y: 19, c: UNIT.GOBLIN, o: 0 },
          { x: 6, y: 21, c: UNIT.BARBARIAN, o: 0 },
          { x: 11, y: 10, c: UNIT.OGRE, o: 1, nm: 'General Wartface', str: 22, guard: true },
          { x: 17, y: 5,  c: UNIT.HOBGOBLIN, o: 1, nm: 'General Bentnoze', str: 18 },
          { x: 15, y: 13, c: UNIT.HOBGOBLIN, o: 1, guard: true },
          { x: 14, y: 7,  c: UNIT.OGRE, o: 1 },
          { x: 8,  y: 9,  c: UNIT.HOBGOBLIN, o: 1 },
          { x: 13, y: 5,  c: UNIT.GOBLIN, o: 1 },
          { x: 20, y: 8,  c: UNIT.GOBLIN, o: 1 },
          { x: 17, y: 9,  c: UNIT.GOBLIN, o: 1 },
        ],
      }),
    };
  })();

  // 2. [id=3] Goblin's Crossing (24x24 Swamp, 1★ — Economy & Flanking across Bog of Yu'biusk)
  // Puzzle: Race for 10 bog villages across twin causeways; Waders/fast raiders flank while Ogres hold bridges.
  const m3 = (() => {
    const c = createCanvas(24, 24, '.');
    drawPolyline(c, [[12, 0], [11, 6], [13, 12], [11, 18], [12, 23]], '~');
    c.blob(6, 17, 3, 2.5, 's').blob(17, 6, 3, 2.5, 's').blob(7, 8, 2.5, 2, 's').blob(17, 15, 2.5, 2, 's');
    c.blob(2, 12, 2, 2, 'T').blob(21, 12, 2, 2, 'T');
    stampTiles(c, [
      [20, 20, 'P'], [3, 3, 'P'],
      [11, 5, '='], [11, 6, '='], [11, 17, '='], [11, 18, '='],
      [9, 6, 'O'], [14, 17, 'O'],
      [19, 16, 'V'], [16, 21, 'V'], [21, 9, 'V'], [16, 3, 'V'], [15, 11, 'V'],
      [8, 12, 'V'], [5, 20, 'V'], [3, 14, 'V'], [7, 3, 'V'], [4, 7, 'V'],
    ]);
    drawRoad(c, [[20, 20], [16, 21], [14, 17], [11, 17], [5, 20], [3, 14], [4, 7], [3, 3]]);
    drawRoad(c, [[20, 20], [19, 16], [15, 11], [21, 9], [16, 3], [11, 5], [7, 3], [3, 3]]);
    drawRoad(c, [[9, 6], [8, 12], [11, 17]]);
    return {
      meta: {
        id: 3, mid: 3, name: "Goblin's Crossing", df: 1, w: 24, h: 24, mpt: THEMES.SWAMP, mpsz: 0, pos: 0, flg: 0,
        ngb: [7, 0, 2, 9, 4, 10], ptc: [-1, 0], rwd: [UNIT.JOGRE], tr: TRINKET.WADERS, mbr: 2, gt: 15, gd: 180, ach: -1, song: 1,
        objective: { kind: 'capture_portal' },
        dsc: 'Chieftain Grish’s feral Jogre tribe controls the Bog of Yu’biusk and its twin timber causeways. Smash the eastern bridgehead with your Ogres while fast Goblins seize the bog villages to fuel your horde.',
      },
      map: buildMapFromSpec({
        name: "Goblin's Crossing", w: 24, h: 24, theme: THEMES.SWAMP, rows: c.rows(),
        owners: [
          { x: 20, y: 20, own: 0 }, { x: 19, y: 16, own: 0 }, { x: 16, y: 21, own: 0 },
          { x: 3, y: 3, own: 1 }, { x: 7, y: 3, own: 1 }, { x: 4, y: 7, own: 1 }, { x: 9, y: 6, own: 1 }, { x: 5, y: 20, own: 1 },
        ],
        mods: [
          { x: 9, y: 6, name: 'North Causeway', ownr: 1 },
          { x: 14, y: 17, name: 'South Causeway', ownr: -1 },
        ],
        units: [
          { x: 19, y: 19, c: UNIT.OGRE, o: 0 },
          { x: 18, y: 20, c: UNIT.OGRE, o: 0 },
          { x: 19, y: 18, c: UNIT.GOBLIN_PRIEST, o: 0 },
          { x: 17, y: 19, c: UNIT.HOBGOBLIN, o: 0 },
          { x: 20, y: 17, c: UNIT.GOBLIN, o: 0 },
          { x: 17, y: 21, c: UNIT.BARBARIAN, o: 0 },
          { x: 5,  y: 4,  c: UNIT.JOGRE, o: 1, nm: 'Chieftain Grish', str: 26 },
          { x: 9,  y: 6,  c: UNIT.JOGRE, o: 1, guard: true },
          { x: 8,  y: 12, c: UNIT.JOGRE, o: 1 },
          { x: 6,  y: 18, c: UNIT.HOBGOBLIN, o: 1 },
          { x: 10, y: 17, c: UNIT.HOBGOBLIN, o: 1 },
          { x: 7,  y: 5,  c: UNIT.OGRE, o: 1 },
          { x: 5,  y: 9,  c: UNIT.GOBLIN, o: 1 },
          { x: 13, y: 5,  c: UNIT.GOBLIN, o: 1 },
          { x: 15, y: 3,  c: UNIT.GOBLIN, o: 1 },
        ],
      }),
    };
  })();

  // 3. [id=2] The Sky-Hunters' Gorge (28x28 Burnt, 2★ — Anti-Air Formation Puzzle)
  // Puzzle: Armadyl's Aviansies & Owls strike from impassable canyon cliffs. Anchor Hobgoblins (Anti-Air Spear 90% Strong)!
  const m2 = (() => {
    const c = createCanvas(28, 28, '.');
    drawPolyline(c, [[6, 0], [8, 7], [5, 14], [9, 21], [7, 27]], '^', 2);
    drawPolyline(c, [[20, 0], [18, 8], [22, 15], [19, 22], [21, 27]], '^', 2);
    // Cut canyon passes through the mountain walls
    c.rect(5, 13, 9, 15, '.').rect(18, 12, 23, 14, '.').rect(19, 21, 23, 23, '.');
    drawPolyline(c, [[0, 18], [9, 17], [15, 19], [27, 17]], '~');
    drawFortress(c, 11, 2, 17, 7, [[14, 7, ':'], [11, 5, ':']]);
    stampTiles(c, [
      [14, 25, 'P'], [14, 4, 'P'],
      [13, 19, '='], [14, 19, '='], [3, 18, '='], [24, 17, '='],
      [11, 14, 'O'], [17, 11, 'O'], [14, 8, 'O'],
      [10, 24, 'V'], [18, 24, 'V'], [3, 22, 'V'], [25, 22, 'V'],
      [3, 14, 'V'], [14, 15, 'V'], [24, 12, 'V'],
      [4, 7, 'V'], [10, 5, 'V'], [18, 5, 'V'], [25, 6, 'V'],
    ]);
    drawRoad(c, [[14, 25], [14, 19], [14, 15], [14, 8], [14, 4]]);
    drawRoad(c, [[14, 25], [10, 24], [3, 22], [3, 18], [3, 14], [11, 14], [14, 15]]);
    drawRoad(c, [[14, 25], [18, 24], [25, 22], [24, 17], [24, 12], [17, 11], [14, 8]]);
    drawRoad(c, [[3, 14], [4, 7], [10, 5], [14, 4], [18, 5], [25, 6], [24, 12]]);
    return {
      meta: {
        id: 2, mid: 2, name: "The Sky-Hunters' Gorge", df: 2, w: 28, h: 28, mpt: THEMES.BURNT, mpsz: 0, pos: 0, flg: 0,
        ngb: [7, 5, 1, 9, 3], ptc: [-1, 2], rwd: [UNIT.SPEARWOMAN], tr: TRINKET.MITHRIL_PLATE, mbr: 3, gt: 16, gd: 220, ach: -1, song: 2,
        objective: { kind: 'defeat_boss' },
        dsc: 'Armadyl’s winged scouts rain death from the canyon peaks where heavy Ogres cannot climb! Anchor your Hobgoblins (Anti-Air Spear) on the road watchtowers to bait and shred Sky-Captain Kael’s air armada.',
      },
      map: buildMapFromSpec({
        name: "The Sky-Hunters' Gorge", w: 28, h: 28, theme: THEMES.BURNT, rows: c.rows(),
        owners: [
          { x: 14, y: 25, own: 0 }, { x: 10, y: 24, own: 0 }, { x: 18, y: 24, own: 0 },
          { x: 14, y: 4, own: 1 }, { x: 14, y: 8, own: 1 }, { x: 10, y: 5, own: 1 }, { x: 18, y: 5, own: 1 }, { x: 17, y: 11, own: 1 },
        ],
        mods: [
          { x: 14, y: 4, name: 'Sky-Perch Fort', ownr: 1 },
          { x: 14, y: 15, name: 'Gorge Crossroads', ownr: -1 },
        ],
        units: [
          { x: 13, y: 24, c: UNIT.HOBGOBLIN, o: 0 },
          { x: 15, y: 24, c: UNIT.HOBGOBLIN, o: 0 },
          { x: 12, y: 23, c: UNIT.HOBGOBLIN, o: 0 },
          { x: 16, y: 23, c: UNIT.HOBGOBLIN, o: 0 },
          { x: 14, y: 23, c: UNIT.JOGRE, o: 0 },
          { x: 13, y: 22, c: UNIT.OGRE, o: 0 },
          { x: 15, y: 22, c: UNIT.GOBLIN_PRIEST, o: 0 },
          { x: 14, y: 5,  c: UNIT.AVIANSIE, o: 1, nm: 'Sky-Captain Kael', str: 28, objective: true },
          { x: 8,  y: 8,  c: UNIT.AVIANSIE, o: 1 },
          { x: 20, y: 9,  c: UNIT.AVIANSIE, o: 1 },
          { x: 13, y: 11, c: UNIT.AVIANSIE, o: 1 },
          { x: 6,  y: 16, c: UNIT.OWL, o: 1 },
          { x: 22, y: 15, c: UNIT.OWL, o: 1 },
          { x: 14, y: 14, c: UNIT.OWL, o: 1 },
          { x: 14, y: 8,  c: UNIT.SARA_RANGER, o: 1, guard: true },
          { x: 17, y: 11, c: UNIT.SARA_RANGER, o: 1, guard: true },
          { x: 12, y: 6,  c: UNIT.PALADIN, o: 1 },
          { x: 16, y: 6,  c: UNIT.PALADIN, o: 1 },
        ],
      }),
    };
  })();

  // 4. [id=9] The Slug-Lord's Mire (30x30 Swamp, 2★, FOG OF WAR — Sea Slug Brainwash Race!)
  // Puzzle: Enemy Sea Slugs convert any unit dropped <= 4 HP! Burst them fast before they snowball your own tribe.
  const m9 = (() => {
    const c = createCanvas(30, 30, '.');
    c.blob(8, 10, 4, 3, 's').blob(20, 12, 4, 3, 's').blob(14, 21, 5, 3, 's').blob(22, 23, 3, 2, 'T');
    c.blob(6, 22, 3, 2, 'T').blob(15, 7, 3, 2, 'T');
    drawPolyline(c, [[0, 15], [10, 14], [19, 16], [29, 15]], '~');
    drawPolyline(c, [[15, 0], [14, 8], [16, 15]], '~');
    stampTiles(c, [
      [4, 26, 'P'], [25, 4, 'P'], [6, 5, 'P'],
      [7, 14, '='], [8, 14, '='], [18, 16, '='], [19, 16, '='], [25, 15, '='], [15, 7, '='],
      [11, 12, 'O'], [21, 14, 'O'],
      [8, 25, 'V'], [3, 20, 'V'], [15, 26, 'V'], [24, 25, 'V'],
      [12, 18, 'V'], [22, 19, 'V'], [4, 10, 'V'], [13, 8, 'V'],
      [21, 7, 'V'], [26, 10, 'V'], [11, 3, 'V'],
    ]);
    drawRoad(c, [[4, 26], [8, 25], [12, 18], [7, 14], [4, 10], [6, 5], [11, 3], [21, 7], [25, 4]]);
    drawRoad(c, [[8, 25], [15, 26], [24, 25], [22, 19], [18, 16], [21, 14], [21, 7]]);
    drawRoad(c, [[7, 14], [11, 12], [13, 8], [15, 7], [21, 7]]);
    return {
      meta: {
        id: 9, mid: 9, name: "The Slug-Lord's Mire", df: 2, w: 30, h: 30, mpt: THEMES.SWAMP, mpsz: 0, pos: 0, flg: MISSION_FLAGS.FOG_OF_WAR,
        ngb: [3, 11, 10, 2], ptc: [-1, 3], rwd: [UNIT.OGRESS], tr: TRINKET.FIREBALL, mbr: 3, gt: 18, gd: 260, ach: -1, song: 1,
        objective: { kind: 'capture_portal' },
        dsc: 'FOG OF WAR: Zamorakian Sea Slugs lurk in the marsh, brainwashing any weakened warrior (≤4 HP) to their side! Strike fast with Ogres and Spearwomen to kill the Slugs before they turn your own tribe against you.',
      },
      map: buildMapFromSpec({
        name: "The Slug-Lord's Mire", w: 30, h: 30, theme: THEMES.SWAMP, rows: c.rows(),
        owners: [
          { x: 4, y: 26, own: 0 }, { x: 8, y: 25, own: 0 }, { x: 3, y: 20, own: 0 },
          { x: 25, y: 4, own: 1 }, { x: 6, y: 5, own: 1 }, { x: 21, y: 7, own: 1 }, { x: 11, y: 12, own: 1 }, { x: 21, y: 14, own: 1 }, { x: 4, y: 10, own: 1 },
        ],
        mods: [
          { x: 6, y: 5, name: 'Spawning Pool', ownr: 1 },
          { x: 25, y: 4, name: 'Slug-Lord Sanctum', ownr: 1 },
        ],
        units: [
          { x: 5, y: 25, c: UNIT.JOGRE, o: 0 },
          { x: 6, y: 25, c: UNIT.OGRE, o: 0 },
          { x: 5, y: 24, c: UNIT.SPEARWOMAN, o: 0 },
          { x: 6, y: 24, c: UNIT.SPEARWOMAN, o: 0 },
          { x: 4, y: 24, c: UNIT.HOBGOBLIN, o: 0 },
          { x: 7, y: 26, c: UNIT.GOBLIN_PRIEST, o: 0 },
          { x: 3, y: 25, c: UNIT.OGRESS, o: 0 },
          { x: 10, y: 13, c: UNIT.SEA_SLUG, o: 1, nm: 'Brood Slug' },
          { x: 18, y: 15, c: UNIT.SEA_SLUG, o: 1 },
          { x: 12, y: 19, c: UNIT.SEA_SLUG, o: 1 },
          { x: 7,  y: 7,  c: UNIT.SEA_SLUG, o: 1 },
          { x: 23, y: 6,  c: UNIT.SEA_SLUG, o: 1, nm: 'Slug Matriarch', str: 16 },
          { x: 11, y: 12, c: UNIT.ZAM_RANGER, o: 1, guard: true },
          { x: 21, y: 14, c: UNIT.ZAM_RANGER, o: 1, guard: true },
          { x: 14, y: 11, c: UNIT.WEREWOLF, o: 1 },
          { x: 20, y: 10, c: UNIT.WEREWOLF, o: 1 },
          { x: 6,  y: 11, c: UNIT.WEREWOLF, o: 1 },
          { x: 24, y: 8,  c: UNIT.SKELETON, o: 1 },
          { x: 8,  y: 6,  c: UNIT.SKELETON, o: 1 },
        ],
      }),
    };
  })();

  // 5. [id=5] Volley of the Glade (30x30 Plains, 2★ — Ogre Shaman Smoke Cloud Puzzle!)
  // Puzzle: Elven Archers (range 2–4) hold 3 fortified Watchtowers behind a forest wall. Advance under Smoke Cloud!
  const m5 = (() => {
    const c = createCanvas(30, 30, '.');
    c.blob(5, 8, 4, 3, 'T').blob(24, 9, 4, 3, 'T').blob(6, 20, 4, 3, 'T').blob(23, 21, 4, 3, 'T');
    c.blob(14, 15, 3, 2, 'T').blob(14, 5, 3, 2, 'T');
    // Walled Elven barricade line across the upper glade with 3 gated lanes
    c.line(3, 12, 26, 12, '#');
    stampTiles(c, [
      [7, 12, 'x'], [14, 12, ':'], [15, 12, ':'], [22, 12, 'x'],
      [15, 27, 'P'], [15, 3, 'P'],
      [7, 11, 'O'], [15, 10, 'O'], [22, 11, 'O'],
      [10, 26, 'V'], [20, 26, 'V'], [4, 23, 'V'], [25, 23, 'V'],
      [9, 18, 'V'], [20, 18, 'V'], [4, 14, 'V'], [25, 14, 'V'],
      [9, 6, 'V'], [20, 6, 'V'],
    ]);
    drawRoad(c, [[15, 27], [15, 12], [15, 3]]);
    drawRoad(c, [[15, 27], [10, 26], [4, 23], [9, 18], [7, 12], [9, 6], [15, 3]]);
    drawRoad(c, [[15, 27], [20, 26], [25, 23], [20, 18], [22, 12], [20, 6], [15, 3]]);
    drawRoad(c, [[4, 14], [9, 18], [20, 18], [25, 14]]);
    return {
      meta: {
        id: 5, mid: 5, name: 'Volley of the Glade', df: 2, w: 30, h: 30, mpt: THEMES.PLAINS, mpsz: 0, pos: 0, flg: 0,
        ngb: [2, 1], ptc: [-1, 4], rwd: [UNIT.OGRE_SHAMAN], tr: TRINKET.ENTANGLE, mbr: 3, gt: 18, gd: 260, ach: -1, song: 0,
        objective: { kind: 'capture_structures', terrain: TERRAIN.TOWER, count: 3, label: 'all 3 Elven Watchtowers' },
        dsc: 'Seren’s Elven Archers hold three Watchtowers behind a timber-and-stone barricade. Marching straight into range 4 arrows is suicide—advance under your Ogre Shamans’ Smoke Clouds to blind their volleys and seize all 3 Watchtowers.',
      },
      map: buildMapFromSpec({
        name: 'Volley of the Glade', w: 30, h: 30, theme: THEMES.PLAINS, rows: c.rows(),
        owners: [
          { x: 15, y: 27, own: 0 }, { x: 10, y: 26, own: 0 }, { x: 20, y: 26, own: 0 },
          { x: 15, y: 3, own: 1 }, { x: 7, y: 11, own: 1 }, { x: 15, y: 10, own: 1 }, { x: 22, y: 11, own: 1 },
          { x: 9, y: 6, own: 1 }, { x: 20, y: 6, own: 1 },
        ],
        mods: [
          { x: 7, y: 11, name: 'West Glade Tower', ownr: 1, objective: true },
          { x: 15, y: 10, name: 'Center Gate Tower', ownr: 1, objective: true },
          { x: 22, y: 11, name: 'East Glade Tower', ownr: 1, objective: true },
        ],
        units: [
          { x: 14, y: 25, c: UNIT.OGRE_SHAMAN, o: 0 },
          { x: 16, y: 25, c: UNIT.OGRE_SHAMAN, o: 0 },
          { x: 15, y: 25, c: UNIT.JOGRE, o: 0 },
          { x: 13, y: 26, c: UNIT.OGRE, o: 0 },
          { x: 17, y: 26, c: UNIT.OGRE, o: 0 },
          { x: 12, y: 25, c: UNIT.OGRESS, o: 0 },
          { x: 18, y: 25, c: UNIT.HOBGOBLIN, o: 0 },
          { x: 15, y: 26, c: UNIT.GOBLIN_PRIEST, o: 0 },
          { x: 7,  y: 11, c: UNIT.ELF_ARCHER, o: 1, guard: true },
          { x: 15, y: 10, c: UNIT.ELF_ARCHER, o: 1, nm: 'Captain Arianwyn', str: 28, guard: true },
          { x: 22, y: 11, c: UNIT.ELF_ARCHER, o: 1, guard: true },
          { x: 14, y: 8,  c: UNIT.ELF_ARCHER, o: 1 },
          { x: 14, y: 13, c: UNIT.ELF_PIKEMEN, o: 1 },
          { x: 15, y: 13, c: UNIT.ELF_PIKEMEN, o: 1 },
          { x: 7,  y: 13, c: UNIT.ELF_PIKEMEN, o: 1 },
          { x: 22, y: 13, c: UNIT.ELF_SHIELDMAIDEN, o: 1 },
          { x: 16, y: 9,  c: UNIT.ELF_SONGSTRESS, o: 1 },
          { x: 9,  y: 16, c: UNIT.DIRE_WOLF, o: 1 },
          { x: 20, y: 16, c: UNIT.DIRE_WOLF, o: 1 },
          { x: 11, y: 8,  c: UNIT.FALCON, o: 1 },
          { x: 19, y: 8,  c: UNIT.FALCON, o: 1 },
        ],
      }),
    };
  })();

  // 6. [id=1] The Iron Tollgate (30x30 Ice, 2★ — Dwarf Cannon Siege & Mountain Flank!)
  // Puzzle: Deployed Dwarf Cannons (range 2–7) lock down the frozen valley road. Smoke + flank via eastern snow-pass!
  const m1 = (() => {
    const c = createCanvas(30, 30, '.');
    drawPolyline(c, [[0, 14], [7, 14], [9, 13]], '^', 2);
    drawPolyline(c, [[18, 13], [22, 15], [24, 14]], '^', 2);
    c.blob(5, 6, 3, 2, '^').blob(25, 22, 3, 2, 'T').blob(25, 10, 2.5, 2, 'T').blob(4, 21, 3, 2, 'T');
    drawPolyline(c, [[0, 20], [12, 19], [20, 21], [29, 19]], '~');
    drawFortress(c, 9, 10, 19, 15, [[14, 15, ':'], [14, 10, ':'], [19, 12, 'x']]);
    stampTiles(c, [
      [5, 26, 'P'], [14, 4, 'P'], [24, 5, 'P'],
      [13, 19, '='], [14, 19, '='], [25, 20, '='], [26, 20, '='],
      [11, 13, 'O'], [17, 13, 'O'],
      [9, 26, 'V'], [3, 23, 'V'], [18, 25, 'V'], [26, 24, 'V'],
      [7, 17, 'V'], [21, 17, 'V'], [27, 14, 'V'],
      [8, 7, 'V'], [20, 8, 'V'], [14, 7, 'V'],
    ]);
    drawRoad(c, [[5, 26], [9, 26], [13, 19], [14, 15], [14, 10], [14, 4]]);
    drawRoad(c, [[9, 26], [18, 25], [26, 24], [25, 20], [27, 14], [24, 5], [14, 4]]);
    drawRoad(c, [[7, 17], [13, 19], [21, 17], [25, 20]]);
    return {
      meta: {
        id: 1, mid: 1, name: 'The Iron Tollgate', df: 2, w: 30, h: 30, mpt: THEMES.ICE, mpsz: 0, pos: 0, flg: 0,
        ngb: [2, 5, 6], ptc: [-1, 5], rwd: [UNIT.CANNON], tr: TRINKET.FORTIFY, mbr: 3, gt: 20, gd: 300, ach: -1, song: 2,
        objective: { kind: 'capture_portal' },
        dsc: 'Black Guard Dwarves guard the frozen tollgate with deployed Dwarf Cannons (range 2–7) covering the main bridge! Blind their artillery with Smoke Cloud while fast Ogresses flank around the eastern pass to steal their foundry.',
      },
      map: buildMapFromSpec({
        name: 'The Iron Tollgate', w: 30, h: 30, theme: THEMES.ICE, rows: c.rows(),
        owners: [
          { x: 5, y: 26, own: 0 }, { x: 9, y: 26, own: 0 }, { x: 3, y: 23, own: 0 },
          { x: 14, y: 4, own: 1 }, { x: 24, y: 5, own: 1 }, { x: 11, y: 13, own: 1 }, { x: 17, y: 13, own: 1 },
          { x: 8, y: 7, own: 1 }, { x: 20, y: 8, own: 1 },
        ],
        mods: [
          { x: 14, y: 12, name: 'Iron Tollgate', ownr: 1 },
          { x: 24, y: 5, name: 'Cannon Foundry', ownr: 1 },
        ],
        units: [
          { x: 6, y: 25, c: UNIT.OGRE_SHAMAN, o: 0 },
          { x: 7, y: 25, c: UNIT.JOGRE, o: 0 },
          { x: 8, y: 25, c: UNIT.JOGRE, o: 0 },
          { x: 6, y: 26, c: UNIT.OGRESS, o: 0 },
          { x: 7, y: 26, c: UNIT.OGRESS, o: 0 },
          { x: 5, y: 24, c: UNIT.OGRE, o: 0 },
          { x: 4, y: 25, c: UNIT.HOBGOBLIN, o: 0 },
          { x: 8, y: 24, c: UNIT.GOBLIN_PRIEST, o: 0 },
          { x: 11, y: 13, c: UNIT.CANNON_DEPLOYED, o: 1, guard: true },
          { x: 17, y: 13, c: UNIT.CANNON_DEPLOYED, o: 1, guard: true },
          { x: 14, y: 14, c: UNIT.DWARF, o: 1, nm: 'Captain Veldaban', str: 24, guard: true },
          { x: 13, y: 12, c: UNIT.DWARF, o: 1 },
          { x: 15, y: 12, c: UNIT.DWARF, o: 1 },
          { x: 26, y: 15, c: UNIT.DWARF, o: 1 },
          { x: 14, y: 9,  c: UNIT.VOID_KNIGHT, o: 1 },
          { x: 22, y: 9,  c: UNIT.VOID_KNIGHT, o: 1 },
          { x: 9,  y: 8,  c: UNIT.VOID_KNIGHT, o: 1 },
          { x: 12, y: 6,  c: UNIT.GLIDER_GNOME, o: 1 },
          { x: 18, y: 6,  c: UNIT.GLIDER_GNOME, o: 1 },
          { x: 23, y: 11, c: UNIT.SARA_RANGER, o: 1 },
          { x: 16, y: 7,  c: UNIT.DWARF, o: 1 },
        ],
      }),
    };
  })();

  return [m7, m3, m2, m9, m5, m1];
}
