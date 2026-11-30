import fs from 'node:fs';
import path from 'node:path';
import { endPlayerTurn, executeAiTurnActions } from '@/features/battle/ai/ai';
import type { AiWeights } from '@/features/battle/ai/weights';
import { createBattleState } from '@/features/battle/engine/state';
import type { CampaignData, CampaignIndexEntry, MissionDef } from '@/domain/types';

export interface MatchResult {
  campaignId: string;
  missionId: number;
  missionName: string;
  outcome: 'victory' | 'defeat' | 'stalemate';
  turns: number;
  goldTurnTarget: number;
  damageDealt: number;
  damageTaken: number;
  unitsLost: number;
  enemiesDefeated: number;
  playerHpRemaining: number;
  enemyHpRemaining: number;
}

export function loadAllCampaigns(dataDir = path.resolve('public/data')): CampaignData[] {
  const index = JSON.parse(
    fs.readFileSync(path.join(dataDir, 'campaigns-index.json'), 'utf8'),
  ) as CampaignIndexEntry[];
  return index.map((entry) =>
    JSON.parse(fs.readFileSync(path.join(dataDir, `campaign-${entry.id}.json`), 'utf8')) as CampaignData,
  );
}

/**
 * Computes the natural unlocked unit roster a player would have when reaching `mission` in `campaign`.
 */
export function getExpectedUnlocks(campaign: CampaignData, mission: MissionDef): number[] {
  const unlocks = new Set<number>(campaign.startingUnits);
  for (const m of campaign.missions) {
    if (m.difficulty < mission.difficulty) {
      for (const r of m.rewards) if (r >= 0) unlocks.add(r);
    }
  }
  return [...unlocks];
}

/**
 * Plays a full headless battle locally on CPU (0 LLM tokens, ~2–10ms per match).
 */
export function playHeadlessMatch(
  campaign: CampaignData,
  mission: MissionDef,
  playerWeights: AiWeights,
  enemyWeights: AiWeights,
  maxTurns = 40,
): MatchResult {
  const unlocks = getExpectedUnlocks(campaign, mission);
  let state = createBattleState(campaign, mission, unlocks);

  for (let step = 0; step < maxTurns && state.status === 'playing'; step++) {
    state = executeAiTurnActions(state, 0, playerWeights);
    if (state.status !== 'playing') break;
    state = endPlayerTurn(state, enemyWeights);
  }

  const playerHpRemaining = state.units
    .filter((u) => u.owner === 0 && u.hp > 0)
    .reduce((s, u) => s + u.hp, 0);
  const enemyHpRemaining = state.units
    .filter((u) => u.owner > 0 && u.hp > 0)
    .reduce((s, u) => s + u.hp, 0);

  return {
    campaignId: campaign.id,
    missionId: mission.id,
    missionName: mission.name,
    outcome: state.status === 'playing' ? 'stalemate' : state.status,
    turns: state.turn,
    goldTurnTarget: mission.goldTurnTarget,
    damageDealt: state.damageDealt,
    damageTaken: state.damageTaken,
    unitsLost: state.unitsLost,
    enemiesDefeated: state.enemiesDefeated,
    playerHpRemaining,
    enemyHpRemaining,
  };
}
