import { CAPTURABLE_TERRAINS, TERRAIN } from '@/domain/terrain';
import type { BattleState, UnitInstance } from '@/domain/types';
import { canUnitCapture, canUnitHitFlying, getUnitDef, ROLES } from '@/domain/units';
import {
  areAllies,
  computeWalkingGrid,
  getEffectiveRange,
  isTileSmoked,
  manhattan,
  previewCombat,
} from '../engine';

/**
 * Precomputed next-turn strike envelope for a single opponent unit.
 * Stores all tiles the enemy can legally move to (plus its current tile) so we can
 * accurately predict whether it can attack any candidate tile (tx, ty) on its next turn.
 */
export interface EnemyStrikeEnvelope {
  enemy: UnitInstance;
  /** Tiles the enemy can stand on next turn (keyed as `y * w + x`) */
  standTiles: number[];
  /** Bounding box of standTiles for ultra-fast early rejection */
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
  maxRange: number;
}

export interface NextTurnPrediction {
  /** Total predicted focus-fire damage if the opponent attacks this tile next turn */
  totalDamage: number;
  /** True if predicted next-turn focus-fire kills this unit */
  lethalNextTurn: boolean;
  /** Number of distinct enemy units that can legally strike this tile next turn */
  attackerCount: number;
  /** Highest single-hit damage from any threatening enemy */
  maxSingleHit: number;
  /** Predicted counter-damage we would deal back to the first attacker */
  counterDamageDealt: number;
}

/**
 * Builds exact next-turn strike envelopes for all living hostile units using real
 * pathfinding (`computeWalkingGrid`), terrain obstacles, smoke, and entanglement.
 */
export function buildEnemyStrikeEnvelopes(state: BattleState, playerIdx: number): EnemyStrikeEnvelope[] {
  const envelopes: EnemyStrikeEnvelope[] = [];
  const w = state.w;

  for (const enemy of state.units) {
    if (enemy.hp <= 0 || areAllies(state, enemy.owner, playerIdx)) continue;
    const edef = getUnitDef(enemy.defId);
    const standTiles: number[] = [enemy.y * w + enemy.x];
    let minX = enemy.x;
    let maxX = enemy.x;
    let minY = enemy.y;
    let maxY = enemy.y;

    // On the opponent's next turn, entangled units with >1 turns left remain rooted;
    // entangledTurns === 1 will tick down at the end of their turn, so they stay rooted next turn too.
    const rootedNextTurn = (enemy.entangledTurns ?? 0) > 0;
    if (!rootedNextTurn) {
      const grid = computeWalkingGrid(state, { ...enemy, moved: false, acted: false });
      for (const key of grid.costs.keys()) {
        const comma = key.indexOf(',');
        const sx = Number(key.slice(0, comma));
        const sy = Number(key.slice(comma + 1));
        standTiles.push(sy * w + sx);
        if (sx < minX) minX = sx;
        if (sx > maxX) maxX = sx;
        if (sy < minY) minY = sy;
        if (sy > maxY) maxY = sy;
      }
    }

    envelopes.push({
      enemy,
      standTiles,
      minX,
      maxX,
      minY,
      maxY,
      maxRange: edef.maxRange + 1, // +1 accounts for Watchtower range bonus
    });
  }

  return envelopes;
}

/**
 * Predicts the worst-case incoming focus-fire damage on `unit` if it stands at `(tx, ty)`
 * with `hpAfterOwnAction` HP when the opponent takes their next turn.
 *
 * Uses exact `canUnitAttackTarget` + `previewCombat` (including terrain defense bonus,
 * combat triangle, Anti-Air 90% Strong, flying immunity, and smoke blocking).
 */
export function predictNextTurnDamage(
  state: BattleState,
  unit: UnitInstance,
  tx: number,
  ty: number,
  envelopes: EnemyStrikeEnvelope[],
  hpAfterOwnAction = unit.hp,
  ignoreEnemyUid = -1,
): NextTurnPrediction {
  if (hpAfterOwnAction <= 0 || envelopes.length === 0) {
    return { totalDamage: 0, lethalNextTurn: hpAfterOwnAction <= 0, attackerCount: 0, maxSingleHit: 0, counterDamageDealt: 0 };
  }

  const w = state.w;
  const targetSmoked = isTileSmoked(state, tx, ty);
  const ghostDefender: UnitInstance = { ...unit, x: tx, y: ty, hp: hpAfterOwnAction };
  const threats: { dmg: number; counter: number; strikeTiles: number[] }[] = [];

  for (const env of envelopes) {
    if (env.enemy.uid === ignoreEnemyUid || env.enemy.hp <= 0) continue;

    // Fast bounding-box rejection before checking individual stand tiles
    if (
      tx < env.minX - env.maxRange || tx > env.maxX + env.maxRange ||
      ty < env.minY - env.maxRange || ty > env.maxY + env.maxRange
    ) {
      continue;
    }

    // Check if this enemy can legally attack this unit class at all (e.g. ground melee vs flying)
    if (getUnitDef(unit.defId).role === ROLES.FLYING && !canUnitHitFlying(env.enemy.defId)) continue;

    let bestDmg = 0;
    let bestCounter = 0;
    const strikeTiles: number[] = [];

    for (const sIdx of env.standTiles) {
      const sx = sIdx % w;
      const sy = Math.floor(sIdx / w);
      if (sx === tx && sy === ty) continue;
      const d = manhattan(sx, sy, tx, ty);
      if (d === 0 || d > env.maxRange) continue;

      const { minRange, maxRange } = getEffectiveRange(state, env.enemy, sx, sy);
      if (d < minRange || d > maxRange) continue;
      if (d > 1 && (targetSmoked || isTileSmoked(state, sx, sy))) continue;

      const ghostAttacker: UnitInstance = { ...env.enemy, x: sx, y: sy };
      const preview = previewCombat(state, ghostAttacker, ghostDefender);
      if (preview.damageToDefender > 0) {
        if (strikeTiles.length < 6) strikeTiles.push(sIdx);
        if (preview.damageToDefender > bestDmg) {
          bestDmg = preview.damageToDefender;
          bestCounter = preview.canCounter ? preview.damageToAttacker : 0;
        }
      }
    }

    if (bestDmg > 0) {
      threats.push({ dmg: bestDmg, counter: bestCounter, strikeTiles });
    }
  }

  if (threats.length === 0) {
    return { totalDamage: 0, lethalNextTurn: false, attackerCount: 0, maxSingleHit: 0, counterDamageDealt: 0 };
  }

  // Sort by highest damage first and assign each attacker to a distinct strike tile (up to 4)
  threats.sort((a, b) => b.dmg - a.dmg);
  const usedTiles = new Set<number>();
  let totalDamage = 0;
  let attackerCount = 0;
  let counterDamageDealt = 0;

  for (const t of threats) {
    if (attackerCount >= 4) break;
    const freeTile = t.strikeTiles.find((idx) => !usedTiles.has(idx));
    if (freeTile === undefined) continue;
    usedTiles.add(freeTile);
    totalDamage += t.dmg;
    if (attackerCount === 0) counterDamageDealt = t.counter;
    attackerCount++;
  }

  return {
    totalDamage,
    lethalNextTurn: totalDamage >= hpAfterOwnAction,
    attackerCount,
    maxSingleHit: threats[0].dmg,
    counterDamageDealt,
  };
}

/**
 * Predicts whether any opponent capturer can reach and begin capturing an owned
 * or neutral high-value structure (Portal, Watchtower, Temple) on the next turn.
 */
export function findThreatenedStructures(
  state: BattleState,
  playerIdx: number,
  envelopes: EnemyStrikeEnvelope[],
): Set<number> {
  const threatened = new Set<number>();
  for (const env of envelopes) {
    if (!canUnitCapture(env.enemy.defId)) continue;
    for (const sIdx of env.standTiles) {
      const t = state.terrain[sIdx];
      if (!CAPTURABLE_TERRAINS.has(t)) continue;
      const own = state.owners[sIdx];
      // Owned by us/ally, or neutral Watchtower/Portal/Temple
      if ((own >= 0 && areAllies(state, own, playerIdx)) || (own < 0 && t !== TERRAIN.VILLAGE)) {
        threatened.add(sIdx);
      }
    }
  }
  return threatened;
}
