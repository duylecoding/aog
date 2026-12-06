import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { UNIT_ID } from '@/domain/constants';
import { TERRAIN } from '@/domain/terrain';
import type { BattleState, CampaignData, UnitInstance } from '@/domain/types';
import { UNIT_FLAGS } from '@/domain/units';
import { createBattleState } from '@/features/battle/engine';
import {
  buildEnemyStrikeEnvelopes,
  executeAiTurnActions,
  findThreatenedStructures,
  predictNextTurnDamage,
  TRAINED_WEIGHTS,
} from '@/features/battle/ai';

const BANDOS = JSON.parse(
  fs.readFileSync(path.resolve('public/data/campaign-bandos.json'), 'utf8'),
) as CampaignData;

function makeUnit(
  uid: number, defId: number, owner: number, x: number, y: number, hp: number, flags = 0,
): UnitInstance {
  return {
    uid, defId, owner, x, y, hp, maxHp: hp,
    moved: false, acted: false, trinket: -1, flags, blessed: false, cursed: false,
  };
}

describe('Next-Turn AI Counter-Move Predictor', () => {
  it('distinguishes flying immunity (Ogre = 0 threat) from lethal Anti-Air focus-fire (3 Hobgoblins)', () => {
    const base = createBattleState(BANDOS, BANDOS.missions[0]);
    const terrain = new Array<number>(base.w * base.h).fill(TERRAIN.OPEN);
    const owners = new Array<number>(base.w * base.h).fill(-1);

    const boss = makeUnit(10, 1 /* Aviansie */, 1, 8, 5, 28, UNIT_FLAGS.OBJECTIVE | UNIT_FLAGS.GUARD);
    const ogreOnly: BattleState = {
      ...base,
      terrain,
      owners,
      activePlayer: 1,
      units: [
        makeUnit(1, UNIT_ID.OGRE, 0, 8, 7, 20),
        makeUnit(2, UNIT_ID.OGRE, 0, 9, 7, 20),
        boss,
      ],
    };

    const ogreEnvs = buildEnemyStrikeEnvelopes(ogreOnly, 1);
    const vsOgres = predictNextTurnDamage(ogreOnly, boss, 8, 6, ogreEnvs);
    expect(vsOgres.totalDamage).toBe(0);
    expect(vsOgres.lethalNextTurn).toBe(false);

    const antiAirTrap: BattleState = {
      ...ogreOnly,
      units: [
        makeUnit(1, UNIT_ID.HOBGOBLIN, 0, 7, 8, 15),
        makeUnit(2, UNIT_ID.HOBGOBLIN, 0, 8, 8, 15),
        makeUnit(3, UNIT_ID.HOBGOBLIN, 0, 9, 8, 15),
        boss,
      ],
    };
    const hobEnvs = buildEnemyStrikeEnvelopes(antiAirTrap, 1);
    const vsHobs = predictNextTurnDamage(antiAirTrap, boss, 8, 6, hobEnvs);
    expect(vsHobs.attackerCount).toBe(3);
    expect(vsHobs.totalDamage).toBeGreaterThanOrEqual(boss.hp);
    expect(vsHobs.lethalNextTurn).toBe(true);
  });

  it('keeps Sky-Captain Kael anchored safely in Sky-Perch Fort instead of diving into Hobgoblin Anti-Air', () => {
    const gorge = BANDOS.missions.find((m) => m.name === "The Sky-Hunters' Gorge")!;
    let state = createBattleState(BANDOS, gorge);
    state = { ...state, activePlayer: 1 };
    state = executeAiTurnActions(state, 1, TRAINED_WEIGHTS);
    const kael = state.units.find((u) => u.name === 'Sky-Captain Kael' && u.hp > 0);
    expect(kael).toBeDefined();
    expect(kael!.y).toBeLessThanOrEqual(9);
  });

  it('predicts when an enemy capturer can seize an owned Watchtower next turn', () => {
    const base = createBattleState(BANDOS, BANDOS.missions[0]);
    const terrain = new Array<number>(base.w * base.h).fill(TERRAIN.OPEN);
    const owners = new Array<number>(base.w * base.h).fill(-1);
    const towerIdx = 5 * base.w + 5;
    terrain[towerIdx] = TERRAIN.TOWER;
    owners[towerIdx] = 1;

    const state: BattleState = {
      ...base,
      terrain,
      owners,
      activePlayer: 1,
      units: [
        makeUnit(1, UNIT_ID.BARBARIAN, 0, 5, 8, 5), // capturer speed 6 -> can reach (5,5) next turn
        makeUnit(2, UNIT_ID.PALADIN, 1, 8, 5, 10),
      ],
    };

    const envs = buildEnemyStrikeEnvelopes(state, 1);
    const threatened = findThreatenedStructures(state, 1, envs);
    expect(threatened.has(towerIdx)).toBe(true);
  });
});
