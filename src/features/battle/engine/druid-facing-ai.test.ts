import { describe, expect, it } from 'vitest';
import bandosRaw from '../../../../public/data/campaign-bandos.json';
import { ABILITY_ID, HEAL_SUPPORT_ABILITIES, UNIT_ID } from '@/domain/constants';
import { TERRAIN } from '@/domain/terrain';
import type { BattleState, CampaignData } from '@/domain/types';
import { endPlayerTurn, executeAiTurnActions, TACTICAL_WEIGHTS } from '../ai';
import {
  attackUnit, captureStructure, createBattleState, executeSpecialAction,
  facingFromDelta, getAttackableTargets, getAvailableSpecialActions,
  getEffectiveStrength, isTileSmoked, moveUnit, startTurnForPlayer,
  summonUnitAtPortal,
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
    gold: [500, 500, 500],
    units: [],
    nextUid: 1,
    turn: 1,
    activePlayer: 0,
    numPlayers: 2,
    teams: [0, 1],
  };
}

function unit(uid: number, defId: number, owner: number, x: number, y: number, hp: number, extra?: Partial<BattleState['units'][number]>) {
  return {
    uid, defId, owner, x, y, hp, maxHp: hp, moved: false, acted: false,
    trinket: -1, flags: 0, blessed: false, cursed: false, abilityCooldown: 0, ...extra,
  };
}

describe('4-Dir Facing, Druid +5 PWR Aura, Bandos Specials & Multi-Faction AI', () => {
  it('computes 4-direction isometric facing on placement, movement path, attack, support, and summon', () => {
    // iso.ts projection: +x -> NE (up-right), -x -> SW (down-left), +y -> SE (down-right), -y -> NW (up-left)
    expect(facingFromDelta(5, 5, 8, 5)).toBe('ne');
    expect(facingFromDelta(5, 5, 2, 5)).toBe('sw');
    expect(facingFromDelta(5, 5, 5, 8)).toBe('se');
    expect(facingFromDelta(5, 5, 5, 2)).toBe('nw');

    let state = makeState();
    state.terrain[5 * 14 + 5] = TERRAIN.PORTAL;
    state.owners[5 * 14 + 5] = 0;
    state.terrain[5 * 14 + 6] = TERRAIN.WALL;
    state.units = [
      unit(1, UNIT_ID.PALADIN, 0, 5, 5, 10),
      unit(2, UNIT_ID.MONK, 0, 4, 4, 10),
      unit(3, UNIT_ID.GOBLIN, 1, 7, 4, 5),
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

  it('implements Druid +5 PWR druidBuff with -1/turn decay, 1-turn Barbarian capture, and mission flag bitmask fix', () => {
    expect(HEAL_SUPPORT_ABILITIES.has(ABILITY_ID.NATURES_MIGHT)).toBe(false);
    expect(HEAL_SUPPORT_ABILITIES.has(ABILITY_ID.SMOKE_CLOUD)).toBe(false);

    const slugMire = BANDOS.missions.find((m) => m.name === "The Slug-Lord's Mire")!;
    const eyrie = { ...BANDOS.missions.find((m) => m.name === "Kree'arra's Eyrie")!, flags: 2 };
    const wbState = createBattleState(BANDOS, slugMire);
    const eyrieState = createBattleState(BANDOS, eyrie);
    expect(wbState.fixedArmy).toBe(false);
    expect(wbState.fogEnabled).toBe(true);
    expect(wbState.fogOfWar).toBe(true);
    expect(eyrieState.fixedArmy).toBe(true);

    let state = makeState();
    state.terrain[2 * 14 + 3] = TERRAIN.VILLAGE;
    state.units = [
      unit(1, UNIT_ID.DRUID, 0, 2, 2, 10),
      unit(2, UNIT_ID.BARBARIAN, 0, 3, 2, 5, { cursed: true, poisoned: true }),
      unit(3, UNIT_ID.OGRE_SHAMAN, 1, 10, 10, 20),
    ];

    state = startTurnForPlayer(state, 0);
    const barb = state.units.find((u) => u.uid === 2)!;
    expect(barb.hp).toBe(5);
    expect(barb.druidBuff).toBe(5);
    expect(barb.cursed).toBe(false);
    expect(barb.poisoned).toBe(false);
    expect(getEffectiveStrength(barb)).toBe(10);

    state = captureStructure(state, 2);
    expect(state.owners[2 * 14 + 3]).toBe(0);

    state = { ...state, units: state.units.map((u) => (u.uid === 1 ? { ...u, x: 0, y: 0 } : u)) };
    for (const expected of [4, 3, 2, 1, 0]) {
      state = startTurnForPlayer(state, 0);
      expect(state.units.find((u) => u.uid === 2)?.druidBuff).toBe(expected);
    }
  });

  it('implements Ogre Shaman Smoke Cloud, Cyclops Paralyzing Gaze, and Ourg Mountain Flattening', () => {
    let state = makeState();
    state.terrain[5 * 14 + 5] = TERRAIN.MOUNTAIN;
    state.units = [
      unit(1, UNIT_ID.OURG, 0, 5, 4, 55),
      unit(2, UNIT_ID.OGRE_SHAMAN, 0, 2, 2, 20),
      unit(3, UNIT_ID.CYCLOPS, 0, 8, 8, 40),
      unit(4, UNIT_ID.SARADOMIN_RANGER, 1, 2, 5, 20),
      unit(5, UNIT_ID.PALADIN, 1, 2, 3, 10),
      unit(6, UNIT_ID.GOBLIN, 1, 9, 8, 5),
    ];

    state = moveUnit(state, 1, 5, 5);
    expect(state.terrain[5 * 14 + 5]).toBe(TERRAIN.OPEN);

    const shamanActs = getAvailableSpecialActions(state, state.units.find((u) => u.uid === 2)!);
    expect(shamanActs.some((a) => a.id === 'smoke_cloud')).toBe(true);
    state = executeSpecialAction(state, 2, 2, 2);
    expect(isTileSmoked(state, 2, 2)).toBe(true);
    expect(getAttackableTargets(state, state.units.find((u) => u.uid === 4)!).some((t) => t.uid === 2)).toBe(false);
    expect(getAttackableTargets(state, state.units.find((u) => u.uid === 5)!).some((t) => t.uid === 2)).toBe(true);

    state = startTurnForPlayer(state, 1);
    expect(isTileSmoked(state, 2, 2)).toBe(true);
    state = startTurnForPlayer(state, 0);
    expect(isTileSmoked(state, 2, 2)).toBe(true);
    state = startTurnForPlayer(state, 1);
    expect(isTileSmoked(state, 2, 2)).toBe(true);
    state = startTurnForPlayer(state, 0);
    expect(isTileSmoked(state, 2, 2)).toBe(false);

    state = executeSpecialAction(state, 3);
    expect(state.units.find((u) => u.uid === 6)?.entangledTurns).toBe(1);
    expect(state.units.find((u) => u.uid === 3)?.abilityCooldown).toBe(2);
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

    let threeWay = makeState();
    threeWay.numPlayers = 3;
    threeWay.teams = [0, 1, 2];
    threeWay.activePlayer = 1;
    threeWay.units = [
      unit(1, UNIT_ID.PALADIN, 0, 12, 12, 20),
      unit(2, UNIT_ID.ORK, 1, 4, 4, 30),
      unit(3, UNIT_ID.GOBLIN, 2, 5, 4, 5),
    ];
    const afterP1 = executeAiTurnActions(threeWay, 1, TACTICAL_WEIGHTS);
    expect(afterP1.units.find((u) => u.uid === 3)?.hp).toBe(0);

    let aiSpecial = makeState();
    aiSpecial.activePlayer = 1;
    aiSpecial.units = [
      unit(1, UNIT_ID.SARADOMIN_RANGER, 0, 6, 4, 20),
      unit(2, UNIT_ID.OGRE_SHAMAN, 1, 3, 4, 20),
      unit(3, UNIT_ID.ORK, 1, 5, 4, 30, { entangledTurns: 1 }),
    ];
    const afterSpecial = executeAiTurnActions(aiSpecial, 1, TACTICAL_WEIGHTS);
    expect(isTileSmoked(afterSpecial, 3, 4)).toBe(true);
    expect(afterSpecial.units.find((u) => u.uid === 3)).toMatchObject({ x: 5, y: 4 });
    expect(afterSpecial.units.find((u) => u.uid === 1)?.hp).toBe(20);
  });
});
