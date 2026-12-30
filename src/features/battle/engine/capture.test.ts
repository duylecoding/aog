import { describe, expect, it } from 'vitest';
import bandosRaw from '../../../../public/data/campaign-bandos.json';
import { ABILITY_ID, HEAL_SUPPORT_ABILITIES, UNIT_ID } from '@/domain/constants';
import { getStructureMaxHp, getTerrainIncome, TERRAIN } from '@/domain/terrain';
import type { BattleState, CampaignData } from '@/domain/types';
import { endPlayerTurn } from '../ai';
import { getFactionColor, pickTileOrUnitAtScreen, tileToScreen } from '../renderer';
import {
  attackUnit, canCaptureHere, captureStructure, createBattleState, getEffectiveRange,
  getEffectiveStrength, getPlayerManaIncome, moveUnit, previewCombat, startTurnForPlayer,
} from './index';

const BANDOS = bandosRaw as unknown as CampaignData;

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

describe('Structure Capture & Mana Income', () => {
  it('applies exact AoG structure Mana values and halves income on contested structures', () => {
    expect(getTerrainIncome(TERRAIN.VILLAGE)).toBe(25);
    expect(getTerrainIncome(TERRAIN.PORTAL)).toBe(50);
    expect(getTerrainIncome(TERRAIN.TOWER)).toBe(75);
    expect(getTerrainIncome(TERRAIN.TEMPLE)).toBe(75);

    const state = createBattleState(BANDOS, BANDOS.missions[0]);
    // Put a single owned Village at (1, 1) and an enemy unit standing on top of it
    const terrain = new Array<number>(state.w * state.h).fill(TERRAIN.OPEN);
    const owners = new Array<number>(state.w * state.h).fill(-1);
    terrain[1 * state.w + 1] = TERRAIN.VILLAGE;
    owners[1 * state.w + 1] = 0;

    const clean = { ...state, terrain, owners, units: [], gold: [100, 100] };
    expect(getPlayerManaIncome(clean, 0)).toBe(50);
    const uncontested = startTurnForPlayer(clean, 0);
    expect(uncontested.gold[0]).toBe(100 + 25 + 25); // base 25 + village 25

    const enemyOnVillage = {
      ...clean,
      units: [{ uid: 99, defId: 52, owner: 1, x: 1, y: 1, hp: 5, maxHp: 5, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false }],
    };
    const contested = startTurnForPlayer(enemyOnVillage, 0);
    expect(contested.gold[0]).toBe(100 + 25 + 12); // base 25 + floor(25/2) = 12
  });

  it('enforces multi-turn Barbarian structure capture, ranged non-counter & Watchtower +1 range, and dynamic facing', () => {
    expect(getStructureMaxHp(TERRAIN.VILLAGE)).toBe(10);
    expect(getStructureMaxHp(TERRAIN.PORTAL)).toBe(15);
    expect(getStructureMaxHp(TERRAIN.TOWER)).toBe(10);
    expect(getStructureMaxHp(TERRAIN.TEMPLE)).toBe(20);

    const base = createBattleState(BANDOS, BANDOS.missions[0]);
    const terrain = new Array<number>(base.w * base.h).fill(TERRAIN.OPEN);
    const owners = new Array<number>(base.w * base.h).fill(-1);
    const villageIdx = 4 * base.w + 4;
    terrain[villageIdx] = TERRAIN.VILLAGE;
    terrain[2 * base.w + 2] = TERRAIN.TOWER;

    let state: BattleState = {
      ...base,
      terrain,
      owners,
      captureHp: {},
      units: [
        { uid: 1, defId: 0, owner: 0, x: 3, y: 4, hp: 5, maxHp: 5, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false, facing: 'nw' as const },
        { uid: 2, defId: 8, owner: 0, x: 4, y: 5, hp: 10, maxHp: 10, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false, facing: 'se' as const },
        { uid: 3, defId: 16, owner: 0, x: 2, y: 2, hp: 20, maxHp: 20, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false, facing: 'se' as const },
        { uid: 4, defId: 16, owner: 1, x: 6, y: 2, hp: 20, maxHp: 20, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false, facing: 'nw' as const },
      ],
    };

    // Watchtower grants +1 maxRange (Saradomin Ranger 2-3 -> 2-4!) and ranged shot at dist 4 is NOT countered
    const ranger = state.units[2];
    const enemyRanger = state.units[3];
    expect(getEffectiveRange(state, ranger)).toEqual({ minRange: 2, maxRange: 4 });
    const rangedPreview = previewCombat(state, ranger, enemyRanger);
    expect(rangedPreview.canCounter).toBe(false);

    // Non-Barbarian Paladin cannot capture structures
    expect(canCaptureHere(state, { ...state.units[1], x: 4, y: 4 })).toBe(false);

    // Barbarian (5 Str) moves onto Village (10 HP) -> 0 capture progress on landing!
    state = moveUnit(state, 1, 4, 4);
    expect(state.owners[villageIdx]).toBe(-1);
    expect(state.captureHp?.[villageIdx]).toBeUndefined();
    expect(state.units.find((u) => u.uid === 1)!.acted).toBe(true);
    expect(state.units.find((u) => u.uid === 1)!.facing).toBe('ne');

    // Start of next turn (Turn 2) -> auto-ticks 5 progress (10 -> 5 HP left)
    state = startTurnForPlayer(state, 0);
    expect(state.owners[villageIdx]).toBe(-1);
    expect(state.captureHp?.[villageIdx]).toBe(5);

    // Start of Turn 3 -> auto-finishes capture (5 -> 0 HP -> captured by Player 0!) with zero running in place
    state = startTurnForPlayer(state, 0);
    expect(state.owners[villageIdx]).toBe(0);
    expect(state.captureHp?.[villageIdx]).toBeUndefined();

    // Clicking a unit's head/torso (35px above tile center) selects THAT unit's tile instead of tile behind it
    const cam = { x: 0, y: 0, zoom: 1 };
    const { sx, sy } = tileToScreen(4, 4, cam, 800, 600);
    expect(pickTileOrUnitAtScreen(state, sx, sy - 35, cam, 800, 600)).toEqual({ tx: 4, ty: 4 });

    // Campaign Zamorak player uses crimson red while Enemy 1 flips to Saradomin blue (zero red-on-red clash)
    expect(getFactionColor(0, 1)).toBe('#e54d4d');
    expect(getFactionColor(1, 1)).toBe('#4ca2ff');
  });

  it('auto-advances capture when ending turn on a structure and prioritizes green walkable squares behind tall units', () => {
    const base = createBattleState(BANDOS, BANDOS.missions[0]);
    const terrain = new Array<number>(base.w * base.h).fill(TERRAIN.OPEN);
    const owners = new Array<number>(base.w * base.h).fill(-1);
    const portalIdx = 3 * base.w + 3;
    terrain[portalIdx] = TERRAIN.PORTAL; // 15 HP

    // Barbarian (5 Str) stands on Portal (3,3) unacted; tall unit stands directly in front of walkable tile (5,5) at (6,6)
    let state: BattleState = {
      ...base,
      terrain,
      owners,
      captureHp: {},
      selectedUid: 10,
      units: [
        { uid: 1, defId: 0, owner: 0, x: 3, y: 3, hp: 5, maxHp: 5, moved: true, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
        { uid: 10, defId: 8, owner: 0, x: 4, y: 5, hp: 10, maxHp: 10, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
        { uid: 11, defId: 35, owner: 0, x: 6, y: 6, hp: 40, maxHp: 40, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
        { uid: 20, defId: 52, owner: 1, x: 11, y: 11, hp: 5, maxHp: 5, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
      ],
    };

    // Clicking empty green walkable tile (5,5) picks (5,5) even though tall Moss Giant at (6,6) overlaps it visually
    const cam = { x: 0, y: 0, zoom: 1 };
    const { sx, sy } = tileToScreen(5, 5, cam, 800, 600);
    expect(pickTileOrUnitAtScreen(state, sx, sy, cam, 800, 600)).toEqual({ tx: 5, ty: 5 });

    // Turn 1: 0 progress on landing; Turn 2 start: 15 -> 10; Turn 3 start: 10 -> 5; Turn 4 start: 5 -> 0 (CAPTURED!)
    state = endPlayerTurn(state);
    expect(state.captureHp?.[portalIdx]).toBe(10);
    expect(state.owners[portalIdx]).toBe(-1);
    state = endPlayerTurn(state);
    expect(state.captureHp?.[portalIdx]).toBe(5);
    expect(state.owners[portalIdx]).toBe(-1);
    state = endPlayerTurn(state);
    expect(state.owners[portalIdx]).toBe(0);
    expect(state.captureHp?.[portalIdx]).toBeUndefined();
  });

  it('reliably captures a Portal with Barbarian Spearwoman even when shooting from range, without double-capturing or requiring re-entry', () => {
    const base = createBattleState(BANDOS, BANDOS.missions[0]);
    const terrain = new Array<number>(base.w * base.h).fill(TERRAIN.OPEN);
    const owners = new Array<number>(base.w * base.h).fill(-1);
    const portalIdx = 4 * base.w + 4;
    terrain[portalIdx] = TERRAIN.PORTAL; // 15 HP

    let state: BattleState = {
      ...base,
      terrain,
      owners,
      captureHp: {},
      units: [
        // Barbarian Spearwoman (defId 3, 7 Str, Range 2-3, Captures) beside Portal
        { uid: 1, defId: 3, owner: 0, x: 3, y: 4, hp: 7, maxHp: 7, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
        // Enemy Zamorak Mage at (6, 4) with 5 HP -> range 2 from Portal (4, 4); Spearwoman kills it on Turn 1
        { uid: 2, defId: 22, owner: 1, x: 6, y: 4, hp: 5, maxHp: 5, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
        // Distant enemy so battle doesn't end immediately when Goblin dies
        { uid: 3, defId: 52, owner: 1, x: 11, y: 11, hp: 5, maxHp: 5, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
      ],
    };

    // Turn 1: Move onto Portal (0 progress on landing), fire ranged spear at Goblin (acted = true!), then End Turn
    // Start of Turn 2 ticks 15 -> 8; start of Turn 3 ticks 8 -> 8 - hpT2; start of Turn 4 finishes capture (0) with zero running in place!
    state = moveUnit(state, 1, 4, 4);
    expect(state.captureHp?.[portalIdx]).toBeUndefined();
    state = attackUnit(state, 1, 2);
    expect(state.units.find((u) => u.uid === 1)!.acted).toBe(true);
    state = endPlayerTurn(state);
    const hpT2 = state.units.find((u) => u.uid === 1)!.hp;
    const expectedT2 = 15 - hpT2;
    expect(state.captureHp?.[portalIdx]).toBe(expectedT2);
    expect(state.owners[portalIdx]).toBe(-1);

    // Calling captureStructure on Turn 2 must NOT double-tick since Turn 2 already auto-captured!
    const afterManual = captureStructure(state, 1);
    expect(afterManual.captureHp?.[portalIdx]).toBe(expectedT2);

    // End Turn 2 -> Turn 3 start finishes capture (7 - 8 <= 0) -> Portal owned by Player 0 with zero running in place!
    state = endPlayerTurn(state);
    expect(state.owners[portalIdx]).toBe(0);
    expect(state.captureHp?.[portalIdx]).toBeUndefined();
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

    let state = makeSandbox();
    state.terrain[2 * 14 + 3] = TERRAIN.VILLAGE;
    state.units = [
      mkUnit(1, UNIT_ID.DRUID, 0, 2, 2, 10),
      mkUnit(2, UNIT_ID.BARBARIAN, 0, 3, 2, 5, { cursed: true, poisoned: true }),
      mkUnit(3, UNIT_ID.OGRE_SHAMAN, 1, 10, 10, 20),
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
});
