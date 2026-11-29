import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { endPlayerTurn, executeAiTurnActions } from '../engine/ai';
import { NAIVE_WEIGHTS, TRAINED_WEIGHTS, WEIGHT_KEYS } from '../engine/ai-weights';
import { createBattleState } from '../engine/battle';
import type { CampaignData } from '../types/game';

function loadBandos(): CampaignData {
  return JSON.parse(fs.readFileSync(path.resolve('public/data/campaign-bandos.json'), 'utf8')) as CampaignData;
}

describe('Trained Local AI & BFS Pathfinding', () => {
  it('loads a valid trained weight vector with all 14 tactical features', () => {
    for (const k of WEIGHT_KEYS) {
      expect(typeof TRAINED_WEIGHTS[k]).toBe('number');
      expect(Number.isFinite(TRAINED_WEIGHTS[k])).toBe(true);
      expect(TRAINED_WEIGHTS[k]).toBeGreaterThanOrEqual(0);
    }
  });

  it('trained AI beats Barrows Outskirts via BFS bridge/breach pathfinding while Naive Rush stalls', () => {
    const camp = loadBandos();
    const mission = camp.missions.find((m) => m.name === 'Barrows Outskirts')!;

    let masterState = createBattleState(camp, mission, camp.startingUnits);
    for (let t = 0; t < 25 && masterState.status === 'playing'; t++) {
      masterState = executeAiTurnActions(masterState, 0, TRAINED_WEIGHTS);
      if (masterState.status === 'playing') masterState = endPlayerTurn(masterState, TRAINED_WEIGHTS);
    }
    expect(masterState.status).toBe('victory');

    let naiveState = createBattleState(camp, mission, camp.startingUnits);
    for (let t = 0; t < 25 && naiveState.status === 'playing'; t++) {
      naiveState = executeAiTurnActions(naiveState, 0, NAIVE_WEIGHTS);
      if (naiveState.status === 'playing') naiveState = endPlayerTurn(naiveState, TRAINED_WEIGHTS);
    }
    expect(naiveState.status).not.toBe('victory');
  });
});
