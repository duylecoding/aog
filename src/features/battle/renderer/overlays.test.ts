import { describe, expect, it } from 'vitest';
import bandosRaw from '../../../../public/data/campaign-bandos.json';
import { UNIT_ID } from '@/domain/constants';
import { TERRAIN } from '@/domain/terrain';
import type { BattleState, CampaignData } from '@/domain/types';
import { createBattleState } from '@/features/battle/engine';
import { computeTacticalOverlay } from './overlays';

const BANDOS = bandosRaw as unknown as CampaignData;

function makeSandbox(overrides: Partial<BattleState> = {}): BattleState {
  const base = createBattleState(BANDOS, BANDOS.missions[0]);
  return {
    ...base,
    w: 10,
    h: 10,
    terrain: new Array<number>(100).fill(TERRAIN.OPEN),
    owners: new Array<number>(100).fill(-1),
    units: [
      { uid: 1, defId: UNIT_ID.PALADIN, owner: 0, x: 2, y: 2, hp: 10, maxHp: 10, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
      { uid: 2, defId: UNIT_ID.PALADIN, owner: 1, x: 5, y: 5, hp: 10, maxHp: 10, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
    ],
    ...overrides,
  };
}

describe('computeTacticalOverlay', () => {
  it('Hotseat Player 2 turn computes move & attack overlays for Player 2 selected unit', () => {
    const state = makeSandbox({
      humanPlayers: [0, 1],
      activePlayer: 1,
      selectedUid: 2,
      units: [
        { uid: 1, defId: UNIT_ID.PALADIN, owner: 0, x: 5, y: 6, hp: 10, maxHp: 10, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
        { uid: 2, defId: UNIT_ID.PALADIN, owner: 1, x: 5, y: 5, hp: 10, maxHp: 10, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
      ],
    });
    const ov = computeTacticalOverlay(state, null, undefined, null);
    expect(ov.walkingGrid).not.toBeNull();
    expect(ov.walkingGrid!.costs.size).toBeGreaterThan(5);
    expect(ov.attackableIds.has(1)).toBe(true);
    expect(ov.enemyThreat).toBeNull();
  });
});
