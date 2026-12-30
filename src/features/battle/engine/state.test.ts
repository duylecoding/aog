import { describe, expect, it } from 'vitest';
import bandosRaw from '../../../../public/data/campaign-bandos.json';
import guthixRaw from '../../../../public/data/campaign-guthix.json';
import saradominRaw from '../../../../public/data/campaign-saradomin.json';
import zamorakRaw from '../../../../public/data/campaign-zamorak.json';
import { UNIT_ID } from '@/domain/constants';
import { TERRAIN } from '@/domain/terrain';
import type { BattleState, CampaignData } from '@/domain/types';
import { endPlayerTurn } from '../ai';
import {
  attackUnit, computeWalkingGrid, createBattleState, facingFromDelta,
  getAttackableTargets, moveUnit, selectTile, summonUnitAtPortal,
} from './index';

const BANDOS = bandosRaw as unknown as CampaignData;
const SARADOMIN = saradominRaw as unknown as CampaignData;
const GUTHIX = guthixRaw as unknown as CampaignData;
const ZAMORAK = zamorakRaw as unknown as CampaignData;

function findOwnedPortal(state: BattleState, owner: number): { x: number; y: number } {
  const idx = state.terrain.findIndex((t, i) => (t === TERRAIN.PORTAL || t === TERRAIN.TEMP_PORTAL) && state.owners[i] === owner);
  expect(idx).toBeGreaterThanOrEqual(0);
  return { x: idx % state.w, y: Math.floor(idx / state.w) };
}

function makeSandbox(): BattleState {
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
    gold: [500, 500, 500],
    units: [],
    nextUid: 1,
    turn: 1,
    activePlayer: 0,
    numPlayers: 2,
    teams: [0, 1],
  };
}

function mkUnit(uid: number, defId: number, owner: number, x: number, y: number, hp: number, extra?: Partial<BattleState['units'][number]>) {
  return {
    uid, defId, owner, x, y, hp, maxHp: hp, moved: false, acted: false,
    trinket: -1, flags: 0, blessed: false, cursed: false, abilityCooldown: 0, ...extra,
  };
}

describe('Battle State Initialization, Summoning, Bones & Facing', () => {
  it('moves a unit along its walking grid, runs enemy AI on End Turn, and increments turn + gold', () => {
    const mission = BANDOS.missions.find((m) => m.name === 'Tribal Reckoning')!;
    let state = createBattleState(BANDOS, mission);

    const unit = state.units.find((u) => u.owner === 0)!;
    const grid = computeWalkingGrid(state, unit);
    const [targetKey] = [...grid.costs.keys()];
    const [tx, ty] = targetKey.split(',').map(Number);

    state = selectTile(state, unit.x, unit.y);
    state = selectTile(state, tx, ty);
    const moved = state.units.find((u) => u.uid === unit.uid)!;
    expect(moved.x).toBe(tx);
    expect(moved.y).toBe(ty);
    expect(moved.moved).toBe(true);

    const goldBefore = state.gold[0];
    state = endPlayerTurn(state);
    expect(state.turn).toBe(2);
    expect(state.activePlayer).toBe(0);
    expect(state.gold[0]).toBeGreaterThan(goldBefore);
    // Player units refresh on new turn
    expect(state.units.find((u) => u.uid === unit.uid)?.moved).toBe(false);
  });

  it('summons a unit from an owned portal and resolves melee combat + victory', () => {
    const mission = ZAMORAK.missions[0];
    let state = createBattleState(ZAMORAK, mission);

    // Find player portal
    const portalIdx = state.terrain.findIndex((t, i) => t === 7 && state.owners[i] === 0);
    if (portalIdx >= 0) {
      const px = portalIdx % state.w;
      const py = Math.floor(portalIdx / state.w);
      const countBefore = state.units.length;
      state = summonUnitAtPortal(state, px, py, state.playerRoster[0]);
      expect(state.units.length).toBe(countBefore + 1);
    }

    // Place a player unit adjacent to an enemy and attack
    const ally = state.units.find((u) => u.owner === 0 && !u.acted)!;
    const enemy = state.units.find((u) => u.owner > 0)!;
    state = {
      ...state,
      units: state.units.map((u) =>
        u.uid === ally.uid ? { ...u, x: enemy.x, y: Math.max(0, enemy.y - 1), moved: false, acted: false } : u,
      ),
    };
    const updatedAlly = state.units.find((u) => u.uid === ally.uid)!;
    expect(getAttackableTargets(state, updatedAlly).some((t) => t.uid === enemy.uid)).toBe(true);

    const hpBefore = enemy.hp;
    state = attackUnit(state, ally.uid, enemy.uid);
    const enemyAfter = state.units.find((u) => u.uid === enemy.uid)!;
    expect(enemyAfter.hp).toBeLessThan(hpBefore);
    expect(moveUnit(state, ally.uid, enemy.x, enemy.y)).toBe(state); // acted unit cannot move again
  });

  it('Official missions with flags=2 (Brothers - Bridge the Lum, End of an Age) allow portal summoning', () => {
    const bridge = SARADOMIN.missions.find((m) => m.name === 'Brothers - Bridge the Lum')!;
    const bridgeState = createBattleState(SARADOMIN, bridge);
    expect(bridge.flags & 2).toBe(2);
    expect(bridgeState.fixedArmy).toBe(false);

    const p0Portal = findOwnedPortal(bridgeState, 0);
    const afterSummon = summonUnitAtPortal(bridgeState, p0Portal.x, p0Portal.y, bridgeState.playerRoster[0]);
    expect(afterSummon.units.length).toBe(bridgeState.units.length + 1);

    const endOfAge = GUTHIX.missions.find((m) => m.name === 'End of an Age')!;
    const endState = createBattleState(GUTHIX, endOfAge);
    expect(endOfAge.flags & 2).toBe(2);
    expect(endState.fixedArmy).toBe(false);
  });

  it('Pre-placed battlefield bones (MOD_FLAGS.BONES) spawn on graveyard missions', () => {
    const armyOfDarkness = SARADOMIN.missions.find((m) => m.name === 'Army of Darkness')!;
    const aodState = createBattleState(SARADOMIN, armyOfDarkness);
    expect(aodState.bones).toHaveLength(114);

    const guthixBones = GUTHIX.missions.find((m) => m.name === 'Bones')!;
    const bonesState = createBattleState(GUTHIX, guthixBones);
    expect(bonesState.bones).toHaveLength(63);
  });

  it('computes 4-direction isometric facing on placement, movement path, attack, support, and summon', () => {
    // iso.ts projection: +x -> NE (up-right), -x -> SW (down-left), +y -> SE (down-right), -y -> NW (up-left)
    expect(facingFromDelta(5, 5, 8, 5)).toBe('ne');
    expect(facingFromDelta(5, 5, 2, 5)).toBe('sw');
    expect(facingFromDelta(5, 5, 5, 8)).toBe('se');
    expect(facingFromDelta(5, 5, 5, 2)).toBe('nw');

    let state = makeSandbox();
    state.terrain[5 * 14 + 5] = TERRAIN.PORTAL;
    state.owners[5 * 14 + 5] = 0;
    state.terrain[5 * 14 + 6] = TERRAIN.WALL;
    state.units = [
      mkUnit(1, UNIT_ID.PALADIN, 0, 5, 5, 10),
      mkUnit(2, UNIT_ID.MONK, 0, 4, 4, 10),
      mkUnit(3, UNIT_ID.GOBLIN, 1, 7, 4, 5),
    ];
    state.nextUid = 10;

    state = moveUnit(state, 1, 6, 4);
    expect(state.activeWalk?.path).toEqual([{ x: 5, y: 5 }, { x: 5, y: 4 }, { x: 6, y: 4 }]);
    expect(state.units.find((u) => u.uid === 1)?.facing).toBe('ne');

    state = attackUnit(state, 1, 3);
    expect(state.units.find((u) => u.uid === 1)?.facing).toBe('ne');
    expect(state.units.find((u) => u.uid === 3)?.facing).toBe('sw');

    state = moveUnit(state, 2, 5, 4);
    expect(state.units.find((u) => u.uid === 2)?.facing).toBe('ne');

    state = summonUnitAtPortal(state, 5, 5, UNIT_ID.GOBLIN);
    const summoned = state.units.find((u) => u.uid === 10);
    expect(['se', 'sw', 'nw', 'ne']).toContain(summoned?.facing);
  });
});
