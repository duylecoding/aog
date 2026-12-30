import { describe, expect, it } from 'vitest';
import guthixRaw from '../../../../public/data/campaign-guthix.json';
import saradominRaw from '../../../../public/data/campaign-saradomin.json';
import { TERRAIN } from '@/domain/terrain';
import type { BattleState, CampaignData } from '@/domain/types';
import {
  checkMissionOutcome,
  createBattleState,
  evaluateOutcome,
  formatObjectiveText,
  getObjectiveStructureTiles,
  summonUnitAtPortal,
} from './index';

const SARADOMIN = saradominRaw as unknown as CampaignData;
const GUTHIX = guthixRaw as unknown as CampaignData;

function findOwnedPortal(state: BattleState, owner: number): { x: number; y: number } {
  const idx = state.terrain.findIndex((t, i) => (t === TERRAIN.PORTAL || t === TERRAIN.TEMP_PORTAL) && state.owners[i] === owner);
  expect(idx).toBeGreaterThanOrEqual(0);
  return { x: idx % state.w, y: Math.floor(idx / state.w) };
}

describe('Saradomin 5-star parity fixes', () => {
  it('1. Zaros Temple stays playing on Turn 1 after summoning when enemies still own summoning portals', () => {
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

  it('2. Official missions with flags=2 (Brothers - Bridge the Lum, End of an Age) allow portal summoning', () => {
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

  it('3. Flight supports capturing Highground Temple as an alternate victory condition', () => {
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

  it('4. Pre-placed battlefield bones (MOD_FLAGS.BONES) spawn on graveyard missions', () => {
    const armyOfDarkness = SARADOMIN.missions.find((m) => m.name === 'Army of Darkness')!;
    const aodState = createBattleState(SARADOMIN, armyOfDarkness);
    expect(aodState.bones).toHaveLength(114);

    const guthixBones = GUTHIX.missions.find((m) => m.name === 'Bones')!;
    const bonesState = createBattleState(GUTHIX, guthixBones);
    expect(bonesState.bones).toHaveLength(63);
  });

  it('5. Wins immediately when enemy has 0 units and cannot summon next turn (contested portal, insufficient gold, or fixedArmy)', () => {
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
});
