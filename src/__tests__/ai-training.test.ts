import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { TERRAIN } from '@/domain/terrain';
import { UNIT_FLAGS } from '@/domain/units';
import { endPlayerTurn, executeAiTurnActions } from '@/features/battle/ai';
import { NAIVE_WEIGHTS, TRAINED_WEIGHTS, WEIGHT_KEYS } from '@/features/battle/ai';
import { createBattleState } from '@/features/battle/engine';
import { manhattan } from '@/features/battle/engine';
import type { CampaignData } from '@/domain/types';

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

    const unlocked = [...camp.startingUnits, 54, 55];
    let masterState = { ...createBattleState(camp, mission, unlocked), gold: [250, 250] };
    for (let t = 0; t < 25 && masterState.status === 'playing'; t++) {
      masterState = executeAiTurnActions(masterState, 0, TRAINED_WEIGHTS);
      if (masterState.status === 'playing') masterState = endPlayerTurn(masterState, TRAINED_WEIGHTS);
    }
    expect(masterState.status).toBe('victory');

    let naiveState = { ...createBattleState(camp, mission, unlocked), gold: [250, 250] };
    for (let t = 0; t < 25 && naiveState.status === 'playing'; t++) {
      naiveState = executeAiTurnActions(naiveState, 0, NAIVE_WEIGHTS);
      if (naiveState.status === 'playing') naiveState = endPlayerTurn(naiveState, TRAINED_WEIGHTS);
    }
    expect(naiveState.status).not.toBe('victory');
  });

  it('keeps enemy Objective Bosses safely behind guards instead of suicide-charging the player', () => {
    const camp = loadBandos();
    const base = createBattleState(camp, camp.missions[0]);
    const terrain = new Array<number>(base.w * base.h).fill(TERRAIN.OPEN);
    terrain[4 * base.w + 10] = TERRAIN.TOWER; // Defensive tower for Boss

    const state = {
      ...base,
      terrain,
      owners: new Array<number>(base.w * base.h).fill(-1),
      activePlayer: 1,
      units: [
        // Player frontline on the left
        { uid: 1, defId: 12, owner: 0, x: 4, y: 4, hp: 25, maxHp: 25, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
        { uid: 2, defId: 12, owner: 0, x: 4, y: 5, hp: 25, maxHp: 25, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
        // Enemy guard in front of Boss
        { uid: 3, defId: 23, owner: 1, x: 8, y: 4, hp: 25, maxHp: 25, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
        // Enemy VIP Objective Boss on Tower behind guard
        { uid: 4, defId: 23, owner: 1, x: 10, y: 4, hp: 25, maxHp: 25, moved: false, acted: false, trinket: -1, flags: UNIT_FLAGS.OBJECTIVE, blessed: false, cursed: false },
      ],
    };

    const afterAi = executeAiTurnActions(state, 1, TRAINED_WEIGHTS);
    const boss = afterAi.units.find((u) => u.uid === 4)!;
    // Boss must stay safely back (>= 4 tiles from player knights), NOT suicide-charge into melee!
    expect(manhattan(boss.x, boss.y, 4, 4)).toBeGreaterThanOrEqual(4);
  });
});
