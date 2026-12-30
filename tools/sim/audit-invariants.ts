import { TERRAIN } from '@/domain/terrain';
import { getUnitDef } from '@/domain/units';
import type { BattleState, CampaignData, MissionDef } from '@/domain/types';
import { collectEnemyTurnPlayback, executeAiTurnActions } from '@/features/battle/ai/ai';
import { TACTICAL_WEIGHTS, TRAINED_WEIGHTS } from '@/features/battle/ai/weights';
import {
  canSummonUnitByRank, computeWalkingGrid, createBattleState, getPlayerManaIncome, isHumanPlayer,
} from '@/features/battle/engine';
import { EMPTY_PROGRESS, getEffectiveMissionUnlocks } from '@/shared/storage/save';
import { loadAllCampaigns } from './play-match';

const args = process.argv.slice(2);
const readFlag = (name: string): string | undefined => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const campaignFilter = readFlag('--campaign')?.toLowerCase();
const missionFilter = readFlag('--mission')?.toLowerCase();

interface AuditRow {
  campaignId: string;
  missionId: number;
  missionName: string;
  turnsChecked: number;
  stepsChecked: number;
  failures: string[];
}

function checkMissionInvariants(campaign: CampaignData, mission: MissionDef): AuditRow {
  const failures: string[] = [];
  const { unlockedUnits, unlockedTrinkets } = getEffectiveMissionUnlocks(campaign, mission, EMPTY_PROGRESS);
  let state = createBattleState(campaign, mission, unlockedUnits, unlockedTrinkets);

  if (state.status !== 'playing') {
    failures.push(`Bogus initial status '${state.status}' before Turn 1`);
  }

  const hasP0Portal = !state.fixedArmy && state.terrain.some(
    (t, idx) => (t === TERRAIN.PORTAL || t === TERRAIN.TEMP_PORTAL) && state.owners[idx] === 0,
  );
  if (hasP0Portal) {
    const hasLv1 = state.playerRoster.some(
      (id) => getUnitDef(id).level <= 1 && canSummonUnitByRank(state, 0, id),
    );
    if (!hasLv1) failures.push('Skip-unlock P0 portal has no Lv-1 summonable unit in playerRoster');
  }

  // Verify idle Turn-1 end does not trigger a bogus Turn-1 auto-win/loss before enemy acts
  if (state.status === 'playing') {
    const idleProbe = collectEnemyTurnPlayback(state, TACTICAL_WEIGHTS);
    const enemyStepCount = idleProbe.filter((s) => !isHumanPlayer(s, s.activePlayer)).length;
    if (enemyStepCount === 0 && idleProbe.some((s) => s.status !== 'playing')) {
      failures.push('Bogus Turn-1 auto-outcome before any enemy took a turn');
    }
  }

  let stepsChecked = 0;
  const seenStepFloatIds = new Set<number>();

  for (let turn = 1; turn <= 8 && state.status === 'playing'; turn++) {
    state = executeAiTurnActions(state, 0, TRAINED_WEIGHTS);
    if (state.status !== 'playing') break;

    const playback = collectEnemyTurnPlayback(state, TACTICAL_WEIGHTS);
    let prev: BattleState = state;
    for (const f of prev.floating) seenStepFloatIds.add(f.id);

    for (const step of playback) {
      stepsChecked++;
      const isTurnStart =
        step.activePlayer !== prev.activePlayer || step.turn > prev.turn;

      // 1. Exact Gold accounting on turn-start
      if (isTurnStart && step.status === 'playing') {
        const p = step.activePlayer;
        const expectedIncome = getPlayerManaIncome(prev, p);
        const actualDelta = (step.gold[p] ?? 0) - (prev.gold[p] ?? 0);
        if (actualDelta !== expectedIncome) {
          failures.push(
            `T${step.turn} P${p} gold delta ${actualDelta} !== expected pre-capture income ${expectedIncome}`,
          );
        }
      }

      // 2. No Player-0 capture logs/floats during Enemy turns + no duplicate float IDs
      const newLogs = step.log.filter((l) => !prev.log.some((pl) => pl.id === l.id));
      const newFloats = step.floating.filter((f) => !seenStepFloatIds.has(f.id));
      for (const f of step.floating) {
        if (seenStepFloatIds.has(f.id) && !prev.floating.some((pf) => pf.id === f.id)) {
          failures.push(`T${step.turn} duplicate floating event ID ${f.id} ('${f.text}')`);
        }
        seenStepFloatIds.add(f.id);
      }

      if (!isHumanPlayer(step, step.activePlayer)) {
        const p0Name = step.factionNames?.[0] ?? 'Player';
        for (const l of newLogs) {
          if (l.text.includes(`(${p0Name})`) && (l.text.includes('capturing') || l.text.includes('captured'))) {
            failures.push(`T${step.turn} P${step.activePlayer} logged P0 capture: '${l.text}'`);
          }
        }
        for (const f of newFloats) {
          if (f.kind === 'capture') {
            const occ = step.units.find((u) => u.hp > 0 && u.x === f.x && u.y === f.y);
            if (occ && occ.owner === 0) {
              failures.push(`T${step.turn} P${step.activePlayer} emitted P0 capture float '${f.text}' at (${f.x},${f.y})`);
            }
          }
        }
        // Stale P0 floats must not survive turn-start onto Enemy turns
        for (const f of step.floating) {
          if (f.kind === 'capture') {
            const occ = step.units.find((u) => u.hp > 0 && u.x === f.x && u.y === f.y);
            if (occ && occ.owner === 0) {
              failures.push(`T${step.turn} P${step.activePlayer} retained stale P0 capture float '${f.text}' at (${f.x},${f.y})`);
            }
          }
        }
      }

      // 3. Turn-start selection & readiness when returning to Player 0
      if (isTurnStart && isHumanPlayer(step, step.activePlayer) && step.status === 'playing') {
        if (step.selectedUid !== null) {
          const sel = step.units.find((u) => u.uid === step.selectedUid && u.hp > 0);
          if (!sel || sel.owner !== 0 || sel.acted || (sel.entangledTurns ?? 0) > 0) {
            failures.push(`T${step.turn} P0 start selectedUid=${step.selectedUid} is invalid/unready`);
          } else {
            const grid = computeWalkingGrid(step, sel);
            if (grid.costs.size === 0) {
              failures.push(`T${step.turn} P0 start selectedUid=${step.selectedUid} has empty walking grid`);
            }
          }
        }
        for (const u of step.units) {
          if (u.owner === 0 && u.hp > 0 && (u.entangledTurns ?? 0) === 0 && u.acted) {
            failures.push(`T${step.turn} P0 unit uid=${u.uid} started turn with acted=true`);
          }
        }
      }

      prev = step;
    }

    if (playback.length === 0) break;
    state = playback[playback.length - 1];
  }

  return {
    campaignId: campaign.id,
    missionId: mission.id,
    missionName: mission.name,
    turnsChecked: state.turn,
    stepsChecked,
    failures: [...new Set(failures)],
  };
}

const campaigns = loadAllCampaigns().filter((c) => !campaignFilter || c.id.toLowerCase() === campaignFilter);
const rows: AuditRow[] = [];
for (const camp of campaigns) {
  for (const mission of camp.missions) {
    if (missionFilter && !mission.name.toLowerCase().includes(missionFilter)) continue;
    rows.push(checkMissionInvariants(camp, mission));
  }
}

let failedCount = 0;
for (const r of rows) {
  const status = r.failures.length === 0 ? 'PASS' : 'FAIL';
  if (r.failures.length > 0) failedCount++;
  console.log(
    `${status.padEnd(5)} ${r.campaignId.padEnd(10)} #${String(r.missionId).padStart(2)} ${r.missionName.padEnd(32)} T${r.turnsChecked} (${r.stepsChecked} steps)`,
  );
  for (const f of r.failures) console.log(`      -> ${f}`);
}
console.log(`\nAudited ${rows.length} missions: ${rows.length - failedCount} passed, ${failedCount} failed.`);
if (failedCount > 0) process.exit(1);
