import { describe, expect, it } from 'vitest';
import bandosRaw from '../../../../public/data/campaign-bandos.json';
import { UNIT_ID } from '@/domain/constants';
import { TERRAIN } from '@/domain/terrain';
import type { BattleState, CampaignData } from '@/domain/types';
import { DEFAULT_OPTIONS } from '@/shared/storage/profile';
import { collectEnemyTurnPlayback, endPlayerTurn, executeAiTurnActions, TACTICAL_WEIGHTS } from '../ai';
import {
  canCaptureHere, createBattleState, executeSpecialAction, getAvailableSpecialActions,
  getEffectiveStrength, getSupportTargets, isTileSmoked, moveUnit, startTurnForPlayer,
  summonUnitAtPortal,
} from './index';

const BANDOS = bandosRaw as unknown as CampaignData;

function makeSandbox(overrides?: Partial<BattleState>): BattleState {
  const base = createBattleState(BANDOS, BANDOS.missions[0], [0, 8, 16, 32, 58, 59, 62]);
  return {
    ...base,
    w: 14,
    h: 14,
    terrain: new Array<number>(196).fill(TERRAIN.OPEN),
    owners: new Array<number>(196).fill(-1),
    mods: [],
    captureHp: {},
    bones: [],
    smokeTiles: {},
    gold: [500, 500, 500, 500],
    units: [],
    nextUid: 10,
    turn: 1,
    activePlayer: 0,
    numPlayers: 2,
    teams: [0, 1],
    objective: { kind: 'eliminate_all' },
    ...overrides,
  };
}

function mkUnit(uid: number, defId: number, owner: number, x: number, y: number, hp: number, extra?: Partial<BattleState['units'][number]>) {
  return {
    uid, defId, owner, x, y, hp, maxHp: hp, moved: false, acted: false,
    trinket: -1, flags: 0, blessed: false, cursed: false, abilityCooldown: 0, ...extra,
  };
}

describe('Start-of-Turn Effects, Status Timers & Multi-Faction Turn Loop', () => {
  it('implements Druid +5 strength buff with -1/turn decay, Skeleton -1/turn decay, Bones, Monk bury, and Necromancer reanimation', () => {
    const base = createBattleState(BANDOS, BANDOS.missions[0]);
    const terrain = new Array<number>(base.w * base.h).fill(TERRAIN.OPEN);
    const owners = new Array<number>(base.w * base.h).fill(-1);

    // Druid (32) next to Paladin (8, 10/10); Skeleton (20, 15/15) alone; Monk (10) next to Bones; Necromancer (21) next to Bones
    let state: BattleState = {
      ...base,
      terrain,
      owners,
      bones: [{ x: 8, y: 8 }, { x: 12, y: 12 }],
      units: [
        { uid: 1, defId: 32, owner: 0, x: 2, y: 2, hp: 10, maxHp: 10, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
        { uid: 2, defId: 8, owner: 0, x: 3, y: 2, hp: 10, maxHp: 10, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
        { uid: 3, defId: 20, owner: 0, x: 5, y: 5, hp: 15, maxHp: 15, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
        { uid: 4, defId: 10, owner: 0, x: 7, y: 8, hp: 10, maxHp: 10, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
        { uid: 5, defId: 21, owner: 0, x: 11, y: 12, hp: 10, maxHp: 10, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
      ],
      nextUid: 10,
    };

    state = startTurnForPlayer(state, 0);

    // 1. Paladin received Druid's +5 Nature's Might (druidBuff === 5, effective strength 10 -> 15)
    const paladinBuffed = state.units.find((u) => u.uid === 2)!;
    expect(paladinBuffed.druidBuff).toBe(5);
    expect(getEffectiveStrength(paladinBuffed)).toBe(15);
    // 2. Lone Skeleton decayed -1 HP (15 -> 14)
    expect(state.units.find((u) => u.uid === 3)!.hp).toBe(14);
    // 3. Monk buried Bones at (8,8) for permanent +1 maxHp (10 -> 11)
    expect(state.units.find((u) => u.uid === 4)!.maxHp).toBe(11);
    expect(state.bones.some((b) => b.x === 8 && b.y === 8)).toBe(false);
    // 4. Necromancer reanimated Bones at (12,12) into a free Skeleton (15 HP)
    expect(state.units.some((u) => u.defId === 20 && u.x === 12 && u.y === 12 && u.hp === 15)).toBe(true);
    expect(state.bones.some((b) => b.x === 12 && b.y === 12)).toBe(false);

    // Move Druid away so next turn Paladin's druidBuff decays by -1 (5 -> 4, effective strength 14)
    state = { ...state, units: state.units.map((u) => (u.uid === 1 ? { ...u, x: 0, y: 0 } : u)) };
    state = startTurnForPlayer(state, 0);
    const paladinDecayed = state.units.find((u) => u.uid === 2)!;
    expect(paladinDecayed.druidBuff).toBe(4);
    expect(getEffectiveStrength(paladinDecayed)).toBe(14);

    // 5. Skeleton (uid 3) took 2 turns of passive decay (15 -> 13, decayLost === 2).
    // Now deal 5 battle damage (13 -> 8) and place it next to Necromancer (11,12):
    // Necromancer restores ONLY the 2 HP lost to passive decay (8 -> 10), NOT the 5 battle damage!
    state = {
      ...state,
      units: state.units.map((u) => (u.uid === 3 ? { ...u, x: 10, y: 12, hp: u.hp - 5 } : u)),
    };
    expect(state.units.find((u) => u.uid === 3)!.hp).toBe(8);
    state = startTurnForPlayer(state, 0);
    expect(state.units.find((u) => u.uid === 3)!.hp).toBe(10);
    expect(state.units.find((u) => u.uid === 3)!.decayLost).toBe(0);
  });

  it('allows freshly summoned units to walk immediately, defaults battle popup OFF, and records step-by-step opponent turns', () => {
    expect(DEFAULT_OPTIONS.showBattlePopup).toBe(false);

    const base = createBattleState(BANDOS, BANDOS.missions[0]);
    const terrain = new Array<number>(base.w * base.h).fill(TERRAIN.OPEN);
    const owners = new Array<number>(base.w * base.h).fill(-1);
    terrain[3 * base.w + 3] = TERRAIN.PORTAL;
    owners[3 * base.w + 3] = 0;

    let state = {
      ...base,
      fixedArmy: false,
      terrain,
      owners,
      gold: [500, 100],
      units: [
        { uid: 1, defId: 52, owner: 1, x: 9, y: 3, hp: 5, maxHp: 5, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
      ],
      nextUid: 2,
    };

    // Summoning a Goblin (defId 52) spawns it ready to walk & auto-selected!
    state = summonUnitAtPortal(state, 3, 3, 52);
    const spawned = state.units.find((u) => u.owner === 0);
    expect(spawned).toBeDefined();
    expect(spawned!.moved).toBe(false);
    expect(spawned!.acted).toBe(false);
    expect(state.selectedUid).toBe(spawned!.uid);

    // Spawned unit immediately walks on the same turn
    const targetX = spawned!.x + 1;
    const walked = moveUnit(state, spawned!.uid, targetX, spawned!.y);
    expect(walked.units.find((u) => u.uid === spawned!.uid)!.x).toBe(targetX);
    expect(walked.activeWalk?.uid).toBe(spawned!.uid);

    // Opponent turn emits multiple step-by-step frames ending at Player 0's next turn
    const steps = collectEnemyTurnPlayback(walked);
    expect(steps.length).toBeGreaterThanOrEqual(2);
    expect(steps.some((s) => s.activePlayer === 1 && s.activeWalk !== null)).toBe(true);
    const last = steps[steps.length - 1];
    const syncEnd = endPlayerTurn(walked);
    expect(last.turn).toBe(syncEnd.turn);
    expect(last.activePlayer).toBe(0);
  });

  it('blocks Entangled capture/support/specials/AI, clears lastAction on turn start, and runs symmetric Smoke Cloud', () => {
    const tTerrain = new Array<number>(144).fill(TERRAIN.OPEN);
    tTerrain[2 * 12 + 2] = TERRAIN.VILLAGE;
    let s = makeSandbox({
      w: 12,
      h: 12,
      numPlayers: 3, teams: [0, 1, 2],
      lastAction: { type: 'attack', fromX: 1, fromY: 1, toX: 2, toY: 2, ts: 123 },
      units: [
        mkUnit(1, UNIT_ID.BARBARIAN, 0, 2, 2, 5, { entangledTurns: 1 }),
        mkUnit(2, UNIT_ID.MONK, 0, 3, 2, 10, { entangledTurns: 1 }),
        mkUnit(3, UNIT_ID.PALADIN, 0, 3, 3, 5, { maxHp: 10 }),
        mkUnit(4, UNIT_ID.OGRE_SHAMAN, 1, 8, 8, 20),
        mkUnit(5, UNIT_ID.GOBLIN, 2, 10, 10, 5),
      ],
      terrain: tTerrain,
    });
    expect(canCaptureHere(s, s.units[0])).toBe(false);
    expect(getSupportTargets(s, s.units[1]).targets).toHaveLength(0);
    expect(getAvailableSpecialActions(s, s.units[0])).toHaveLength(0);
    expect(getAvailableSpecialActions(s, s.units[1])).toHaveLength(0);
    expect(executeSpecialAction(s, 1)).toBe(s);
    expect(executeAiTurnActions({ ...s, units: [s.units[0], s.units[3]] }, 0, TACTICAL_WEIGHTS).owners[2 * 12 + 2]).toBe(-1);

    s = startTurnForPlayer(s, 1);
    expect(s.lastAction).toBeNull();
    s = executeSpecialAction(s, 4, 8, 8);
    expect(isTileSmoked(s, 8, 8)).toBe(true);
    for (const p of [2, 0, 1, 2, 0]) {
      s = startTurnForPlayer(s, p);
      expect(isTileSmoked(s, 8, 8)).toBe(true);
    }
    s = startTurnForPlayer(s, 1);
    expect(isTileSmoked(s, 8, 8)).toBe(false);
  });

  it('handles 3-way and 4-way multi-faction AI combat, Smoke Cloud, Entangle, and eliminated factions', () => {
    const seatOfWar = BANDOS.missions.find((m) => m.name === 'God Wars: Seat of War')!;
    let state = createBattleState(BANDOS, seatOfWar);
    expect(state.numPlayers).toBe(5);
    expect(state.teams).toEqual([0, 1, 2, 3, 4]);

    state = {
      ...state,
      owners: state.owners.map((o) => (o === 3 ? -1 : o)),
      units: state.units.filter((u) => u.owner !== 3),
    };
    const afterTurn = endPlayerTurn(state, TACTICAL_WEIGHTS);
    expect(afterTurn.turn).toBe(2);
    expect(afterTurn.activePlayer).toBe(0);

    const threeWay = makeSandbox({
      numPlayers: 3,
      teams: [0, 1, 2],
      activePlayer: 1,
      units: [
        mkUnit(1, UNIT_ID.PALADIN, 0, 12, 12, 20),
        mkUnit(2, UNIT_ID.ORK, 1, 4, 4, 30),
        mkUnit(3, UNIT_ID.GOBLIN, 2, 5, 4, 5),
      ],
    });
    const afterP1 = executeAiTurnActions(threeWay, 1, TACTICAL_WEIGHTS);
    expect(afterP1.units.find((u) => u.uid === 3)?.hp).toBe(0);

    const aiSpecial = makeSandbox({
      activePlayer: 1,
      units: [
        mkUnit(1, UNIT_ID.SARADOMIN_RANGER, 0, 6, 4, 20),
        mkUnit(2, UNIT_ID.OGRE_SHAMAN, 1, 3, 4, 20),
        mkUnit(3, UNIT_ID.ORK, 1, 5, 4, 30, { entangledTurns: 1 }),
      ],
    });
    const afterSpecial = executeAiTurnActions(aiSpecial, 1, TACTICAL_WEIGHTS);
    expect(isTileSmoked(afterSpecial, 3, 4)).toBe(true);
    expect(afterSpecial.units.find((u) => u.uid === 3)).toMatchObject({ x: 5, y: 4 });
    expect(afterSpecial.units.find((u) => u.uid === 1)?.hp).toBe(20);
  });
});
