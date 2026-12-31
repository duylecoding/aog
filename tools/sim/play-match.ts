import fs from 'node:fs';
import path from 'node:path';
import { endPlayerTurn, executeAiTurnActions } from '@/features/battle/ai/ai';
import type { AiWeights } from '@/features/battle/ai/weights';
import { getPlayerManaIncome } from '@/features/battle/engine/capture';
import { createBattleState } from '@/features/battle/engine/state';
import { EMPTY_PROGRESS, getEffectiveMissionUnlocks } from '@/shared/storage/save';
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
  playerIncome: number;
  enemyIncome: number;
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
  return getEffectiveMissionUnlocks(campaign, mission, EMPTY_PROGRESS).unlockedUnits;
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
  const { unlockedUnits, unlockedTrinkets } = getEffectiveMissionUnlocks(campaign, mission, EMPTY_PROGRESS);
  let state = createBattleState(campaign, mission, unlockedUnits, unlockedTrinkets);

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

  const playerIncome = getPlayerManaIncome(state, 0);
  let enemyIncome = 0;
  for (let p = 1; p < state.numPlayers; p++) enemyIncome += getPlayerManaIncome(state, p);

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
    playerIncome,
    enemyIncome,
  };
}
