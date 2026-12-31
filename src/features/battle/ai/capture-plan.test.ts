import { describe, expect, it } from 'vitest';
import bandosRaw from '../../../../public/data/campaign-bandos.json';
import { UNIT_ID } from '@/domain/constants';
import { TERRAIN } from '@/domain/terrain';
import type { BattleState, CampaignData } from '@/domain/types';
import { createBattleState } from '@/features/battle/engine/state';
import { executeAiTurnActions } from './ai';
import { pickSummonCandidate } from './summoning';
import { TRAINED_WEIGHTS } from './weights';

const BANDOS = bandosRaw as unknown as CampaignData;

function makeArena(w = 16, h = 12): BattleState {
  const base = createBattleState(BANDOS, BANDOS.missions[0]);
  return {
    ...base,
    w,
    h,
    terrain: new Array<number>(w * h).fill(TERRAIN.OPEN),
    owners: new Array<number>(w * h).fill(-1),
    mods: [],
    bones: [],
    units: [],
    fixedArmy: false,
    gold: [200, 200],
    objective: { kind: 'eliminate_all' },
  };
}

describe('AI long-term economy, Watchtower priority, and enemy portal blocking', () => {
  it('keeps a healthy combat unit on an active enemy portal to block summoning when no allied capturer is nearby', () => {
    const state = makeArena();
    const px = 6;
    const py = 5;
    state.terrain[py * state.w + px] = TERRAIN.PORTAL;
    state.owners[py * state.w + px] = 0; // Player 0's only summoning portal!
    state.terrain[1 * state.w + 14] = TERRAIN.PORTAL;
    state.owners[1 * state.w + 14] = 1;
    state.activePlayer = 1;
    state.gold = [250, 150];
    state.units = [
      // Healthy P1 Ork standing on P0's portal (blocks P0 summoning!)
      { uid: 10, defId: UNIT_ID.ORK, owner: 1, x: px, y: py, hp: 30, maxHp: 30, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
      // Distant P1 Barbarian 10 tiles away — NOT close enough to take over the portal yet
      { uid: 11, defId: UNIT_ID.BARBARIAN, owner: 1, x: 14, y: 2, hp: 5, maxHp: 5, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
      // P0 defender far away so battle stays active
      { uid: 12, defId: UNIT_ID.PALADIN, owner: 0, x: 1, y: 10, hp: 25, maxHp: 25, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
    ];

    const next = executeAiTurnActions(state, 1, TRAINED_WEIGHTS);
    const knight = next.units.find((u) => u.uid === 10)!;
    expect(knight.x).toBe(px);
    expect(knight.y).toBe(py);
  });

  it('pulls a low-HP combat unit off an enemy portal instead of dying to 5 HP portal burn', () => {
    const state = makeArena();
    const px = 6;
    const py = 5;
    state.terrain[py * state.w + px] = TERRAIN.PORTAL;
    state.owners[py * state.w + px] = 0;
    state.activePlayer = 1;
    state.units = [
      { uid: 10, defId: UNIT_ID.ORK, owner: 1, x: px, y: py, hp: 5, maxHp: 30, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
      { uid: 12, defId: UNIT_ID.PALADIN, owner: 0, x: 1, y: 10, hp: 25, maxHp: 25, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
    ];

    const next = executeAiTurnActions(state, 1, TRAINED_WEIGHTS);
    const knight = next.units.find((u) => u.uid === 10)!;
    expect(knight.x === px && knight.y === py).toBe(false);
  });

  it('prioritizes capturing a +75g Watchtower over an equidistant +25g Village and splits 2 Barbarians across distinct towers', () => {
    const state = makeArena();
    // Place Village to the left (4,5) and Watchtower to the right (8,5) equidistant from Barbarian at (6,5)
    state.terrain[5 * state.w + 4] = TERRAIN.VILLAGE;
    state.terrain[5 * state.w + 8] = TERRAIN.TOWER;
    // Second Watchtower at (6,2) for the 2nd Barbarian to fan out to
    state.terrain[2 * state.w + 6] = TERRAIN.TOWER;
    state.activePlayer = 1;
    state.units = [
      { uid: 20, defId: UNIT_ID.BARBARIAN, owner: 1, x: 6, y: 5, hp: 5, maxHp: 5, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
      { uid: 21, defId: UNIT_ID.BARBARIAN, owner: 1, x: 6, y: 4, hp: 5, maxHp: 5, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
      { uid: 22, defId: UNIT_ID.PALADIN, owner: 0, x: 14, y: 10, hp: 25, maxHp: 25, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
    ];

    const next = executeAiTurnActions(state, 1, TRAINED_WEIGHTS);
    const b1 = next.units.find((u) => u.uid === 20)!;
    const b2 = next.units.find((u) => u.uid === 21)!;
    const occupiedTowers = new Set(
      [b1, b2]
        .filter((u) => state.terrain[u.y * state.w + u.x] === TERRAIN.TOWER)
        .map((u) => `${u.x},${u.y}`),
    );
    expect(occupiedTowers.size).toBe(2);
  });

  it('summons a 2nd Barbarian when multiple neutral Watchtowers are nearby instead of sitting idle saving gold', () => {
    const state = makeArena();
    state.terrain[5 * state.w + 2] = TERRAIN.PORTAL;
    state.owners[5 * state.w + 2] = 1;
    state.terrain[3 * state.w + 5] = TERRAIN.TOWER;
    state.terrain[7 * state.w + 5] = TERRAIN.TOWER;
    state.terrain[5 * state.w + 7] = TERRAIN.VILLAGE;
    state.turn = 2;
    state.activePlayer = 1;
    state.gold = [150, 100]; // Cannot afford 200g Ogre yet, can afford 50g Barbarian!
    state.enemyRosters = { 1: [UNIT_ID.BARBARIAN, UNIT_ID.HOBGOBLIN, UNIT_ID.OGRE] };
    state.factionRanks = { 0: { 0: 1, 1: 1, 2: 1, 3: 1, 4: 1, 5: 1 }, 1: { 0: 1, 1: 1, 2: 1, 3: 1, 4: 2, 5: 1 } };
    state.units = [
      { uid: 30, defId: UNIT_ID.BARBARIAN, owner: 1, x: 4, y: 5, hp: 5, maxHp: 5, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
      { uid: 31, defId: UNIT_ID.OGRE, owner: 1, x: 6, y: 5, hp: 20, maxHp: 20, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
      { uid: 32, defId: UNIT_ID.PALADIN, owner: 0, x: 14, y: 5, hp: 25, maxHp: 25, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
    ];

    const { pick, shouldSave } = pickSummonCandidate(state, 1, TRAINED_WEIGHTS);
    expect(shouldSave).toBe(false);
    expect(pick?.id).toBe(UNIT_ID.BARBARIAN);
  });
});
