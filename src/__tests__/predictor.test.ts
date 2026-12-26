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

  it('Sea Slug moves after damage dealers and prioritizes brainwashing ("eating") weakened enemies', () => {
    const base = createBattleState(BANDOS, BANDOS.missions[0]);
    const terrain = new Array<number>(base.w * base.h).fill(TERRAIN.OPEN);
    const owners = new Array<number>(base.w * base.h).fill(-1);

    // Player 0 has a healthy Paladin (10 HP) and a weakened Ogre (6 HP);
    // AI Player 1 has a Sea Slug (10 HP, Brainwash) in range of both!
    const state: BattleState = {
      ...base,
      terrain,
      owners,
      activePlayer: 1,
      units: [
        makeUnit(1, UNIT_ID.PALADIN, 0, 5, 5, 10),
        makeUnit(2, UNIT_ID.OGRE, 0, 7, 5, 6),
        makeUnit(10, UNIT_ID.SEA_SLUG, 1, 6, 5, 10),
      ],
    };

    const next = executeAiTurnActions(state, 1, TRAINED_WEIGHTS);
    // Sea Slug must choose the weakened Ogre and brainwash it to owner 1!
    const ogre = next.units.find((u) => u.uid === 2)!;
    expect(ogre.owner).toBe(1);
    expect(ogre.hp).toBeGreaterThan(0);
  });

  it('units play to combat-triangle strengths: Ranger targets Strong matchup (Mage 90%) over Weak matchup (Melee 25%)', () => {
    const base = createBattleState(BANDOS, BANDOS.missions[0]);
    const terrain = new Array<number>(base.w * base.h).fill(TERRAIN.OPEN);
    const owners = new Array<number>(base.w * base.h).fill(-1);

    // AI Saradomin Ranger at (5,5) has both an Ogre (Melee = Weak 25%) and Zamorak Mage (Mage = Strong 90%) in range 3!
    const state: BattleState = {
      ...base,
      terrain,
      owners,
      activePlayer: 1,
      units: [
        makeUnit(1, UNIT_ID.OGRE, 0, 5, 8, 20),
        makeUnit(2, UNIT_ID.ZAMORAK_MAGE, 0, 8, 5, 20),
        makeUnit(10, UNIT_ID.SARADOMIN_RANGER, 1, 5, 5, 20),
      ],
    };

    const next = executeAiTurnActions(state, 1, TRAINED_WEIGHTS);
    const ogre = next.units.find((u) => u.uid === 1)!;
    const mage = next.units.find((u) => u.uid === 2)!;
    expect(mage.hp).toBeLessThan(20);
    expect(ogre.hp).toBe(20);
  });

  it('optional Neutral Guardians stay at their lair, grant +250 Gold & Army Blessing when slain, and do not block victory', async () => {
    const { attackUnit, evaluateOutcome } = await import('@/features/battle/engine');
    const base = createBattleState(BANDOS, BANDOS.missions[0]);
    const terrain = new Array<number>(base.w * base.h).fill(TERRAIN.OPEN);
    const owners = new Array<number>(base.w * base.h).fill(-1);

    const state: BattleState = {
      ...base,
      terrain,
      owners,
      objective: { kind: 'eliminate_all' },
      activePlayer: 1,
      gold: [200, 200],
      units: [
        makeUnit(1, UNIT_ID.OURG, 0, 5, 5, 50),
        { ...makeUnit(2, UNIT_ID.OGRE, 0, 2, 2, 14), maxHp: 20 },
        makeUnit(10, 5 /* TzHaar-Ket */, 1, 6, 5, 6, UNIT_FLAGS.GUARD | UNIT_FLAGS.GUARDIAN),
      ],
    };

    // Optional Guardian alone does NOT block eliminate_all victory
    expect(evaluateOutcome(state).status).toBe('victory');

    // Guardian does not wander away when no target is in range
    const farState: BattleState = {
      ...state,
      units: [
        makeUnit(1, UNIT_ID.OURG, 0, 1, 1, 50),
        makeUnit(10, 5 /* TzHaar-Ket */, 1, 10, 10, 30, UNIT_FLAGS.GUARD | UNIT_FLAGS.GUARDIAN),
      ],
    };
    const afterGuardianTurn = executeAiTurnActions(farState, 1, TRAINED_WEIGHTS);
    expect(afterGuardianTurn.units.find((u) => u.uid === 10)).toMatchObject({ x: 10, y: 10 });

    // Slaying the Guardian grants +250 Gold, +3 HP heal, and Army-Wide Blessed!
    const afterKill = attackUnit({ ...state, activePlayer: 0 }, 1, 10);
    expect(afterKill.gold[0]).toBe(450);
    const allyOgre = afterKill.units.find((u) => u.uid === 2)!;
    expect(allyOgre.blessed).toBe(true);
    expect(allyOgre.hp).toBe(17);
  });
});
