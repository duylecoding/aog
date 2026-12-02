import { describe, expect, it } from 'vitest';
import bandosRaw from '../../../../public/data/campaign-bandos.json';
import { UNIT_ID } from '@/domain/constants';
import { TERRAIN } from '@/domain/terrain';
import type { BattleState, CampaignData } from '@/domain/types';
import { computeTacticalOverlay } from '../renderer/overlays';
import {
  createBattleState, findBestMoveTileForAttack, getMoveAndAttackTargets, selectTile,
} from './index';

const BANDOS = bandosRaw as unknown as CampaignData;

function makeState(): BattleState {
  const base = createBattleState(BANDOS, BANDOS.missions[0], [0, 8, 16, 32, 58, 59, 62]);
  return {
    ...base,
    w: 14,
    h: 14,
    terrain: new Array<number>(196).fill(TERRAIN.OPEN),
    owners: new Array<number>(196).fill(-1),
    captureHp: {},
    bones: [],
    smokeTiles: {},
    fogEnabled: false,
    gold: [500, 500, 500],
    units: [],
    nextUid: 1,
    turn: 1,
    activePlayer: 0,
    numPlayers: 2,
    teams: [0, 1],
  };
}

function unit(
  uid: number,
  defId: number,
  owner: number,
  x: number,
  y: number,
  hp: number,
  extra?: Partial<BattleState['units'][number]>,
) {
  return {
    uid, defId, owner, x, y, hp, maxHp: hp, moved: false, acted: false,
    trinket: -1, flags: 0, blessed: false, cursed: false, abilityCooldown: 0, ...extra,
  };
}

describe('One-Click Move-and-Attack Engine & Overlay Preview', () => {
  it('moves a melee unit 3 tiles away into cover and attacks in one selectTile call', () => {
    const state = makeState();
    state.terrain[4 * 14 + 5] = TERRAIN.FOREST;
    state.units = [
      unit(1, UNIT_ID.PALADIN, 0, 2, 5, 10),
      unit(2, UNIT_ID.GOBLIN, 1, 5, 5, 10),
    ];
    state.selectedUid = 1;

    expect(findBestMoveTileForAttack(state, state.units[0], 5, 5)).toEqual({ x: 5, y: 4 });

    const next = selectTile(state, 5, 5);
    const paladin = next.units.find((u) => u.uid === 1)!;
    const goblin = next.units.find((u) => u.uid === 2)!;

    expect(paladin.x).toBe(5);
    expect(paladin.y).toBe(4);
    expect(paladin.moved).toBe(true);
    expect(paladin.acted).toBe(true);
    expect(goblin.hp).toBeLessThan(10);
    expect(next.activeWalk?.uid).toBe(1);
    expect(next.activeWalk?.path[next.activeWalk.path.length - 1]).toEqual({ x: 5, y: 4 });
  });

  it('tie-breaks equal terrain defense by shortest walk path', () => {
    const state = makeState();
    state.units = [
      unit(1, UNIT_ID.PALADIN, 0, 2, 5, 10),
      unit(2, UNIT_ID.GOBLIN, 1, 5, 5, 10),
    ];

    expect(findBestMoveTileForAttack(state, state.units[0], 5, 5)).toEqual({ x: 4, y: 5 });

    state.terrain[4 * 14 + 5] = TERRAIN.VILLAGE;
    expect(findBestMoveTileForAttack(state, state.units[0], 5, 5)).toEqual({ x: 5, y: 4 });
  });

  it('moves a ranged unit into [minRange..maxRange], fires in one click, and respects smokeTiles & Flying immunity', () => {
    const state = makeState();
    state.units = [
      unit(1, UNIT_ID.SARADOMIN_RANGER, 0, 1, 5, 20),
      unit(2, UNIT_ID.PALADIN, 0, 1, 9, 10),
      unit(3, UNIT_ID.GOBLIN, 1, 6, 5, 10),
      unit(4, UNIT_ID.VYREWATCH, 1, 4, 7, 30),
    ];

    // Melee Paladin cannot hit Flying Vyrewatch even within walk reach, whereas Ranger can
    expect(findBestMoveTileForAttack(state, state.units[1], 4, 7)).toBeNull();
    expect(getMoveAndAttackTargets(state, state.units[1]).map((u) => u.uid)).toEqual([]);
    expect(getMoveAndAttackTargets(state, state.units[0]).map((u) => u.uid)).toEqual([3, 4]);

    // Smoked target blocks ranged move-and-attack
    const smokedTarget: BattleState = { ...state, smokeTiles: { [5 * 14 + 6]: 2 } };
    expect(findBestMoveTileForAttack(smokedTarget, smokedTarget.units[0], 6, 5)).toBeNull();

    // Smoking only (3,5) forces Ranger to pick unsmoked (4,5) instead
    const smokedTile: BattleState = { ...state, smokeTiles: { [5 * 14 + 3]: 2 } };
    expect(findBestMoveTileForAttack(smokedTile, smokedTile.units[0], 6, 5)).toEqual({ x: 4, y: 5 });

    const next = selectTile({ ...state, selectedUid: 1 }, 6, 5);
    const ranger = next.units.find((u) => u.uid === 1)!;
    const goblin = next.units.find((u) => u.uid === 3)!;
    expect(ranger.x).toBe(3);
    expect(ranger.y).toBe(5);
    expect(ranger.acted).toBe(true);
    expect(goblin.hp).toBeLessThan(10);
  });

  it('prevents moved units from auto-moving again and blocks entangled units', () => {
    const state = makeState();
    state.units = [
      unit(1, UNIT_ID.PALADIN, 0, 2, 5, 10, { moved: true }),
      unit(2, UNIT_ID.GOBLIN, 1, 5, 5, 10),
      unit(3, UNIT_ID.PALADIN, 0, 4, 5, 10, { moved: true }),
      unit(4, UNIT_ID.PALADIN, 0, 5, 4, 10, { entangledTurns: 1 }),
    ];

    expect(findBestMoveTileForAttack(state, state.units[0], 5, 5)).toBeNull();
    expect(getMoveAndAttackTargets(state, state.units[0])).toEqual([]);
    expect(selectTile({ ...state, selectedUid: 1 }, 5, 5).selectedUid).toBe(2);

    // Moved unit that is already adjacent can still attack directly
    expect(findBestMoveTileForAttack(state, state.units[2], 5, 5)).toEqual({ x: 4, y: 5 });

    // Entangled unit cannot move or attack
    expect(findBestMoveTileForAttack(state, state.units[3], 5, 5)).toBeNull();
    expect(getMoveAndAttackTargets(state, state.units[3])).toEqual([]);
  });

  it('respects Fog of War and populates tactical overlay attackable & autoMoveTile previews', () => {
    const state = makeState();
    state.units = [
      unit(1, UNIT_ID.PALADIN, 0, 2, 5, 10),
      unit(2, UNIT_ID.GOBLIN, 1, 5, 5, 10),
      unit(3, UNIT_ID.GOBLIN, 1, 12, 12, 10),
    ];
    state.selectedUid = 1;

    const ov = computeTacticalOverlay(state, { x: 5, y: 5 });
    expect(ov.attackableIds.has(2)).toBe(true);
    expect(ov.attackableIds.has(3)).toBe(false);
    expect(ov.autoMoveTile).toEqual({ x: 4, y: 5 });
    expect(ov.previewPath[ov.previewPath.length - 1]).toEqual({ x: 4, y: 5 });

    const fogState: BattleState = {
      ...state,
      fogEnabled: true,
      units: [
        unit(1, UNIT_ID.PALADIN, 0, 0, 0, 10),
        unit(2, UNIT_ID.GOBLIN, 1, 5, 5, 10), // outside Paladin vision 5 (manhattan 10)
      ],
    };
    expect(findBestMoveTileForAttack(fogState, fogState.units[0], 5, 5)).toBeNull();
    expect(getMoveAndAttackTargets(fogState, fogState.units[0])).toEqual([]);
  });
});
