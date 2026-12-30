import { describe, expect, it } from 'vitest';
import bandosRaw from '../../../../public/data/campaign-bandos.json';
import guthixRaw from '../../../../public/data/campaign-guthix.json';
import saradominRaw from '../../../../public/data/campaign-saradomin.json';
import zamorakRaw from '../../../../public/data/campaign-zamorak.json';
import { MOD_FLAGS, UNIT_ID } from '@/domain/constants';
import { TERRAIN } from '@/domain/terrain';
import type { BattleState, CampaignData } from '@/domain/types';
import { UNIT_FLAGS } from '@/domain/units';
import {
  captureStructure, checkMissionOutcome, createBattleState, evaluateOutcome,
  formatObjectiveText, getObjectiveStructureTiles, summonUnitAtPortal,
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

function makeSandbox(overrides?: Partial<BattleState>): BattleState {
  const base = createBattleState(BANDOS, BANDOS.missions[0], [0, 8, 16, 32]);
  return {
    ...base,
    w: 12, h: 12,
    terrain: new Array<number>(144).fill(TERRAIN.OPEN),
    owners: new Array<number>(144).fill(-1),
    mods: [], captureHp: {}, bones: [], smokeTiles: {},
    gold: [500, 500, 500, 500], units: [], nextUid: 10, turn: 1,
    activePlayer: 0, numPlayers: 2, teams: [0, 1], objective: { kind: 'eliminate_all' },
    ...overrides,
  };
}

function mkUnit(uid: number, defId: number, owner: number, x: number, y: number, hp: number, extra?: Partial<BattleState['units'][number]>) {
  return {
    uid, defId, owner, x, y, hp, maxHp: hp, moved: false, acted: false,
    trinket: -1, flags: 0, blessed: false, cursed: false, abilityCooldown: 0, ...extra,
  };
}

describe('Mission Objectives, Victory & Defeat Rules', () => {
  it('Zaros Temple stays playing on Turn 1 after summoning when enemies still own summoning portals', () => {
    const zaros = SARADOMIN.missions.find((m) => m.name === 'Zaros Temple')!;
    const initial = createBattleState(SARADOMIN, zaros);
    expect(initial.units).toHaveLength(0);

    const p0Portal = findOwnedPortal(initial, 0);
    const afterSummon = evaluateOutcome(summonUnitAtPortal(initial, p0Portal.x, p0Portal.y, initial.playerRoster[0]));
    expect(afterSummon.units.length).toBe(1);
    expect(afterSummon.status).toBe('playing');
    expect(checkMissionOutcome(afterSummon).status).toBe('playing');

    // A map with 0 enemy units AND 0 enemy portals still triggers total-rout victory
    const noEnemiesNoPortals: BattleState = {
      ...afterSummon,
      owners: afterSummon.owners.map((o) => (o > 0 ? -1 : o)),
    };
    expect(checkMissionOutcome(noEnemiesNoPortals).status).toBe('victory');
  });

  it('Flight supports capturing Highground Temple as an alternate victory condition', () => {
    const flight = SARADOMIN.missions.find((m) => m.name === 'Flight')!;
    const state = createBattleState(SARADOMIN, flight);
    const highgroundIdx = 13 * state.w + 28;

    expect(getObjectiveStructureTiles(state)).toContain(highgroundIdx);
    expect(formatObjectiveText(state)).toBe('Defeat Pazuzu (or capture Highground). Keep Litara alive.');
    expect(state.objectiveText).toBe('Defeat Pazuzu (or capture Highground). Keep Litara alive.');

    // Capturing Highground wins even while Pazuzu is still alive
    const captured: BattleState = {
      ...state,
      owners: state.owners.map((o, i) => (i === highgroundIdx ? 0 : o)),
    };
    expect(checkMissionOutcome(captured)).toEqual({ status: 'victory', reason: 'Victory! Captured Highground!' });
    expect(getObjectiveStructureTiles(captured)).not.toContain(highgroundIdx);
  });

  it('Wins immediately when enemy has 0 units and cannot summon next turn (contested portal, insufficient gold, or fixedArmy)', () => {
    const founding = SARADOMIN.missions.find((m) => m.name === 'Founding Order')!;
    const base = createBattleState(SARADOMIN, founding);
    const enemyPortal = findOwnedPortal(base, 1);
    const enemyPortalIdx = enemyPortal.y * base.w + enemyPortal.x;

    // Wipe all enemy units and leave a single enemy portal with 150g + income -> still playing while uncontested
    const noEnemies = base.units.filter((u) => u.owner === 0);
    const singlePortalOwners = base.owners.map((o, idx) => (o > 0 && idx !== enemyPortalIdx ? -1 : o));
    const canSummonState: BattleState = {
      ...base,
      objective: { kind: 'capture_portal' },
      owners: singlePortalOwners,
      units: noEnemies,
      gold: [150, 150],
    };
    expect(checkMissionOutcome(canSummonState).status).toBe('playing');

    // Case A: Enemy portal is contested by a Player-0 unit -> enemy has 0 units & 0 legal actions -> instant victory!
    const contestedState: BattleState = {
      ...canSummonState,
      units: noEnemies.map((u, i) => (i === 0 ? { ...u, x: enemyPortal.x, y: enemyPortal.y } : u)),
    };
    expect(checkMissionOutcome(contestedState).status).toBe('victory');

    // Case B: Enemy has 0 units and cannot afford its cheapest unit even after next turn's income -> instant victory!
    const brokeState: BattleState = {
      ...canSummonState,
      gold: [150, 0],
      enemyRosters: { 1: [23] }, // Black Knight costs 250g > 0 + 50g/t income
    };
    expect(checkMissionOutcome(brokeState).status).toBe('victory');

    // Case C: fixedArmy (or empty roster) with 0 enemy units -> instant victory even if portal is uncontested!
    expect(checkMissionOutcome({ ...canSummonState, fixedArmy: true }).status).toBe('victory');
    expect(checkMissionOutcome({ ...canSummonState, enemyRosters: { 1: [] } }).status).toBe('victory');
  });

  it('supports diverse mission objectives: capture_portal, capture_structures, dominate, VIP hero protection, and Bandos variety', () => {
    const kinds = new Set(BANDOS.missions.map((m) => m.objective?.kind));
    expect(kinds.has('dominate')).toBe(true);
    expect(kinds.has('capture_portal')).toBe(true);
    expect(kinds.has('capture_structures')).toBe(true);
    expect(kinds.has('eliminate_all')).toBe(true);
    expect(kinds.has('defeat_boss')).toBe(true);

    // 1. capture_portal wins immediately upon seizing the last enemy Portal (even while enemies are still alive!)
    const base = createBattleState(BANDOS, BANDOS.missions[0]);
    const terrain = new Array<number>(base.w * base.h).fill(TERRAIN.OPEN);
    const owners = new Array<number>(base.w * base.h).fill(-1);
    const portalIdx = 4 * base.w + 4;
    terrain[portalIdx] = TERRAIN.PORTAL;
    owners[portalIdx] = 1;
    let pState: BattleState = {
      ...base,
      terrain,
      owners,
      objective: { kind: 'capture_portal' as const },
      captureHp: { [portalIdx]: 5 },
      units: [
        { uid: 1, defId: 0, owner: 0, x: 4, y: 4, hp: 5, maxHp: 5, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
        { uid: 2, defId: 54, owner: 1, x: 10, y: 10, hp: 20, maxHp: 20, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
      ],
    };
    pState = captureStructure(pState, 1);
    expect(pState.status).toBe('victory');

    // 2. capture_structures wins upon holding target count of Watchtowers
    const tTerrain = new Array<number>(base.w * base.h).fill(TERRAIN.OPEN);
    const tOwners = new Array<number>(base.w * base.h).fill(-1);
    tTerrain[3 * base.w + 3] = TERRAIN.TOWER;
    tOwners[3 * base.w + 3] = 0; // already hold 1/2
    const t2Idx = 4 * base.w + 4;
    tTerrain[t2Idx] = TERRAIN.TOWER;
    let tState: BattleState = {
      ...base,
      terrain: tTerrain,
      owners: tOwners,
      objective: { kind: 'capture_structures' as const, terrain: TERRAIN.TOWER, count: 2, label: 'both Watchtowers' },
      captureHp: { [t2Idx]: 5 },
      units: [
        { uid: 1, defId: 0, owner: 0, x: 4, y: 4, hp: 5, maxHp: 5, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
        { uid: 2, defId: 54, owner: 1, x: 10, y: 10, hp: 20, maxHp: 20, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
      ],
    };
    tState = captureStructure(tState, 1);
    expect(tState.status).toBe('victory');

    // 3. dominate wins upon controlling targetCount structures simultaneously
    const dTerrain = new Array<number>(base.w * base.h).fill(TERRAIN.OPEN);
    const dOwners = new Array<number>(base.w * base.h).fill(-1);
    dTerrain[1 * base.w + 1] = TERRAIN.VILLAGE; dOwners[1 * base.w + 1] = 0;
    dTerrain[1 * base.w + 3] = TERRAIN.PORTAL;  dOwners[1 * base.w + 3] = 0;
    const v3Idx = 4 * base.w + 4;
    dTerrain[v3Idx] = TERRAIN.VILLAGE;
    let dState: BattleState = {
      ...base,
      terrain: dTerrain,
      owners: dOwners,
      objective: { kind: 'dominate' as const, targetCount: 3 },
      captureHp: { [v3Idx]: 5 },
      units: [
        { uid: 1, defId: 0, owner: 0, x: 4, y: 4, hp: 5, maxHp: 5, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
        { uid: 2, defId: 54, owner: 1, x: 10, y: 10, hp: 20, maxHp: 20, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
      ],
    };
    dState = captureStructure(dState, 1);
    expect(dState.status).toBe('victory');
  });

  it('swaps UNIT_FLAGS, protects allied VIPs, fixes portal false defeat, counts TEMP_PORTAL, and respects MOD_FLAGS.OBJECTIVE', () => {
    expect(UNIT_FLAGS.OBJECTIVE).toBe(1);
    expect(UNIT_FLAGS.NAMED).toBe(4);

    const exodus = SARADOMIN.missions.find((m) => m.name === 'Exodus')!;
    let exState = createBattleState(SARADOMIN, exodus);
    expect(exState.objectiveText).toContain('Elf Songstress');
    exState = { ...exState, units: exState.units.map((u) => (u.owner === 2 && (u.flags & UNIT_FLAGS.OBJECTIVE) !== 0 ? { ...u, hp: 0 } : u)) };
    expect(checkMissionOutcome(exState).status).toBe('defeat');

    const evacuate = GUTHIX.missions.find((m) => m.name === 'Evacuate!')!;
    let evState = createBattleState(GUTHIX, evacuate);
    evState = { ...evState, units: evState.units.map((u) => (u.owner === 2 && (u.flags & UNIT_FLAGS.OBJECTIVE) !== 0 ? { ...u, hp: 0 } : u)) };
    expect(checkMissionOutcome(evState).status).toBe('defeat');

    const portalSurvive = makeSandbox({
      fixedArmy: false,
      playerRoster: [UNIT_ID.PALADIN],
      gold: [30, 100],
      terrain: Object.assign(new Array<number>(144).fill(TERRAIN.OPEN), { 0: TERRAIN.PORTAL }),
      owners: Object.assign(new Array<number>(144).fill(-1), { 0: 0 }),
      units: [mkUnit(1, UNIT_ID.GOBLIN, 1, 8, 8, 5)],
    });
    expect(checkMissionOutcome(portalSurvive).status).toBe('playing');

    const tempPortalState = makeSandbox({
      objective: { kind: 'capture_portal' },
      terrain: Object.assign(new Array<number>(144).fill(TERRAIN.OPEN), { 10: TERRAIN.TEMP_PORTAL }),
      owners: Object.assign(new Array<number>(144).fill(-1), { 10: 1 }),
      units: [mkUnit(1, UNIT_ID.PALADIN, 0, 1, 1, 10), mkUnit(2, UNIT_ID.GOBLIN, 1, 8, 8, 5)],
    });
    expect(checkMissionOutcome(tempPortalState).status).toBe('playing');

    const mortMyre = ZAMORAK.missions.find((m) => m.name === 'Mort Myre Swamp')!;
    const mmState = createBattleState(ZAMORAK, mortMyre);
    const nonObjIdx = 21 * mmState.w + 26;
    expect(checkMissionOutcome({ ...mmState, owners: mmState.owners.map((o, i) => (i === nonObjIdx ? 0 : o)) }).status).toBe('playing');
    const objMod = mortMyre.map.mods.find((m) => (m.mf & MOD_FLAGS.OBJECTIVE) !== 0)!;
    const objIdx = objMod.y * mmState.w + objMod.x;
    expect(checkMissionOutcome({ ...mmState, owners: mmState.owners.map((o, i) => (i === objIdx ? 0 : o)) }).status).toBe('victory');
  });
});
