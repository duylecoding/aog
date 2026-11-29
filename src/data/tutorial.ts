import type { CampaignData, MissionDef } from '../types/game';

export interface TutorialStep {
  id: string;
  title: string;
  tip: string;
}

export const TUTORIAL_STEPS: TutorialStep[] = [
  {
    id: 'select-grid',
    title: '1. Select Unit & Walking Grid',
    tip: 'Click your Hobgoblin, Goblin High Priest, or Saradomin Ranger to view their emerald green walking grid and movement range.',
  },
  {
    id: 'bridge-village',
    title: '2. Cross Bridge & Capture Village',
    tip: 'Move onto the neutral Village (west) or Watchtower (north of the river) to capture it for +Gold income and +12% God Power.',
  },
  {
    id: 'attack-preview',
    title: '3. Attack & Combat Preview',
    tip: 'Advance on the Goblin guarding the bridge. Hover an enemy in red range to inspect Combat Preview before clicking to strike.',
  },
  {
    id: 'curse-summon',
    title: '4. Support Curse & Portal Summon',
    tip: 'Use your Goblin High Priest within range 2 to cast War Curse (-defense), or click your Portal to summon reinforcements with Gold.',
  },
  {
    id: 'end-turn-victory',
    title: '5. End Turn & Claim Victory',
    tip: 'Press End Turn to collect Gold and let the enemy move, then cross the river bridge and defeat the Enemy Captain to win!',
  },
];

// 14x14 handcrafted training map: River at y=6 with Bridge at x=6..7, Village at (4,8), Watchtower at (9,5), Portals at (2,11) & (11,2)
const TUTORIAL_TERRAIN: number[] = [
  0, 0, 0, 0, 0, 0,  0,  0, 0, 0, 0, 0, 0, 0,
  0, 0, 3, 3, 0, 0,  0,  0, 0, 0, 0, 0, 0, 0,
  0, 0, 3, 0, 0, 0,  0,  0, 1, 1, 1, 7, 0, 0,
  0, 0, 0, 0, 0, 0,  0,  0, 1, 0, 0, 0, 0, 0,
  0, 0, 0, 0, 0, 0,  0,  1, 1, 0, 0, 0, 0, 0,
  2, 2, 0, 0, 0, 0,  0,  1, 0, 9, 0, 0, 2, 2,
  4, 4, 4, 4, 4, 4, 10, 10, 4, 4, 4, 4, 4, 4,
  0, 0, 0, 0, 0, 0,  1,  0, 0, 0, 3, 3, 0, 0,
  0, 0, 3, 3, 8, 0,  1,  0, 0, 0, 3, 0, 0, 0,
  0, 0, 0, 0, 1, 1,  1,  0, 0, 0, 0, 0, 0, 0,
  0, 0, 1, 1, 1, 0,  0,  0, 0, 0, 0, 0, 0, 0,
  0, 0, 7, 0, 0, 0,  0,  0, 0, 0, 0, 0, 0, 0,
  0, 0, 0, 0, 0, 0,  0,  0, 0, 0, 0, 0, 0, 0,
  0, 0, 0, 0, 0, 0,  0,  0, 0, 0, 0, 0, 0, 0,
];

export const TUTORIAL_MISSION: MissionDef = {
  id: 900,
  mid: 900,
  name: 'River Crossing Skirmish (Tutorial)',
  desc: 'Master movement, structure capture, ranged fire, support curses, and portal summoning on a focused 14×14 training battlefield.',
  difficulty: 1,
  w: 14,
  h: 14,
  theme: 0,
  neighbors: [],
  participants: [-1, 0],
  rewards: [],
  trinket: -1,
  flags: 0,
  goldTurnTarget: 8,
  goldDamageTarget: 60,
  map: {
    w: 14,
    h: 14,
    theme: 0,
    numPlayers: 2,
    terrain: TUTORIAL_TERRAIN,
    owners: [
      [2, 11, 0],
      [11, 2, 1],
    ],
    mods: [],
    units: [
      { c: 53, o: 0, str: 0, max: 0, x: 3, y: 10, mf: 0, tag: 0, obj: 0, tnk: -1 },
      { c: 57, o: 0, str: 0, max: 0, x: 4, y: 10, mf: 0, tag: 0, obj: 0, tnk: -1 },
      { c: 16, o: 0, str: 0, max: 0, x: 5, y: 10, mf: 0, tag: 0, obj: 0, tnk: -1 },
      { c: 52, o: 1, str: 0, max: 0, x: 6, y: 7, mf: 0, tag: 0, obj: 0, tnk: -1 },
      { c: 52, o: 1, str: 0, max: 0, x: 8, y: 4, mf: 0, tag: 0, obj: 0, tnk: -1 },
      { c: 8, o: 1, str: 20, max: 20, x: 10, y: 3, mf: 21, tag: 0, obj: 0, tnk: -1, nm: 'Enemy Captain' },
    ],
  },
};

export const TUTORIAL_CAMPAIGN: CampaignData = {
  id: 'tutorial',
  order: 99,
  official: false,
  name: 'War Academy (Tutorial)',
  godId: 4,
  leader: 'War Instructor',
  desc: 'Interactive tactical training covering movement, captures, combat preview, support curses, and portal summoning.',
  startingUnits: [52, 57, 53, 16],
  factions: [{ id: 0, name: 'Training Garrison', units: [52] }],
  missions: [TUTORIAL_MISSION],
};
