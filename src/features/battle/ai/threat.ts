// Tile threat estimation, enemy counter-damage prediction, and AI safety scoring helpers.
import { TERRAIN } from '@/domain/terrain';
import type { BattleState, CombatPreview, UnitDef, UnitInstance } from '@/domain/types';
import { getUnitDef } from '@/domain/units';
import { areAllies, getEffectiveStrength, isTileSmoked, manhattan } from '../engine';
import { predictNextTurnDamage, type EnemyStrikeEnvelope } from './predictor';
import type { AiWeights } from './weights';

export interface TileSafetyContext {
  state: BattleState;
  unit: UnitInstance;
  def: UnitDef;
  playerIdx: number;
  w: AiWeights;
  isVipBoss: boolean;
  enemies: UnitInstance[];
  enemyEnvelopes?: EnemyStrikeEnvelope[];
  anchorTiles?: { x: number; y: number }[];
}

export interface VipStrikeOption {
  target: UnitInstance;
  score: number;
  preview: CombatPreview;
}

export function estimateTileThreat(state: BattleState, x: number, y: number, owner: number): number {
  let threat = 0;
  const targetSmoked = isTileSmoked(state, x, y);
  for (const enemy of state.units) {
    if (enemy.hp <= 0 || areAllies(state, enemy.owner, owner)) continue;
    const edef = getUnitDef(enemy.defId);
    const d = manhattan(x, y, enemy.x, enemy.y);
    const immobilized = (enemy.entangledTurns ?? 0) > 0;
    if (immobilized && (d < edef.minRange || d > edef.maxRange)) continue;
    if ((targetSmoked || isTileSmoked(state, enemy.x, enemy.y)) && (edef.minRange > 1 || (immobilized && d > 1))) continue;
    const reach = immobilized ? edef.maxRange : edef.speed + edef.maxRange;
    if (d <= reach) {
      threat += getEffectiveStrength(enemy) * (d <= edef.maxRange + 1 ? 0.65 : 0.35);
    }
  }
  return threat;
}

export function assessTileThreat(
  state: BattleState,
  unit: UnitInstance,
  x: number,
  y: number,
  playerIdx: number,
  enemyEnvelopes?: EnemyStrikeEnvelope[],
): { pred: ReturnType<typeof predictNextTurnDamage> | null; threat: number } {
  const pred = enemyEnvelopes ? predictNextTurnDamage(state, unit, x, y, enemyEnvelopes) : null;
  const threat = pred ? pred.totalDamage : estimateTileThreat(state, x, y, playerIdx);
  return { pred, threat };
}

export function scoreVipBossSafety(
  ctx: TileSafetyContext,
  x: number,
  y: number,
  threat: number,
  pred: ReturnType<typeof predictNextTurnDamage> | null,
  nearestEnemyDist: number,
  vipStrike: VipStrikeOption | null,
): number {
  const { state, unit, def, playerIdx, w, enemies, enemyEnvelopes, anchorTiles } = ctx;
  const stepDist = manhattan(unit.x, unit.y, x, y);
  if (vipStrike) {
    const { target, score: strikeScore, preview: p } = vipStrike;
    const tIdx = target.y * state.w + target.x;
    const tTile = state.terrain[tIdx];
    const clearingOwnPortal = (tTile === TERRAIN.PORTAL || tTile === TERRAIN.TEMP_PORTAL) && state.owners[tIdx] >= 0 && areAllies(state, state.owners[tIdx], playerIdx);
    const postHp = unit.hp - p.damageToAttacker;
    const postPred = enemyEnvelopes
      ? predictNextTurnDamage(state, unit, x, y, enemyEnvelopes, postHp, p.defenderDies ? target.uid : -1)
      : pred;
    const lethalAfterStrike = postPred ? postPred.lethalNextTurn : threat >= postHp;
    const safeCleanStrike = !p.attackerDies && !lethalAfterStrike && (postPred ? postPred.totalDamage < postHp * 0.6 : threat < postHp * 0.55);
    if (!p.attackerDies && (clearingOwnPortal || (stepDist <= 2 && !lethalAfterStrike) || (p.defenderDies && safeCleanStrike))) {
      return strikeScore + (clearingOwnPortal ? 56 : 24) - (postPred?.totalDamage ?? threat) * 2.4;
    }
  }
  const portalInvader = enemies.find((e) => {
    const ei = e.y * state.w + e.x;
    return (state.terrain[ei] === TERRAIN.PORTAL || state.terrain[ei] === TERRAIN.TEMP_PORTAL) && state.owners[ei] >= 0 && areAllies(state, state.owners[ei], playerIdx);
  });
  if (portalInvader && !(pred?.lethalNextTurn)) {
    return -(manhattan(x, y, portalInvader.x, portalInvader.y) * 14 + threat * 0.6);
  }
  let delta = 0;
  // Anchor VIP Boss to its fortress stronghold (Temple/Watchtowers/Portals) instead of chasing scouts out into traps
  if (anchorTiles && anchorTiles.length > 0) {
    const anchorDist = Math.min(...anchorTiles.map((a) => manhattan(x, y, a.x, a.y)));
    delta -= anchorDist * 10;
  }
  if (pred?.lethalNextTurn) {
    delta -= 260;
  } else {
    delta -= threat * Math.max(1.2, w.threatPenalty) * 3.2;
  }
  const safeBuffer = Math.max(def.maxRange + 1, 4);
  if (nearestEnemyDist < safeBuffer) delta -= (safeBuffer - nearestEnemyDist) * 18;
  return delta;
}

export function scoreSupportSafety(
  threat: number,
  pred: ReturnType<typeof predictNextTurnDamage> | null,
  w: AiWeights,
): number {
  return -(pred?.lethalNextTurn ? 45 : Math.min(20, threat * Math.max(0.5, w.threatPenalty) * 1.1));
}

export function scoreCombatSafety(
  unit: UnitInstance,
  def: UnitDef,
  w: AiWeights,
  isVipBoss: boolean,
  targetWorth: number,
  threat: number,
  postAttackPred: ReturnType<typeof predictNextTurnDamage> | null,
): number {
  // Value-aware next-turn survival: avoid feeding expensive units into predicted lethal counter-traps
  // (like Aviansies/Dragons diving into Hobgoblin Anti-Air) unless trading up for a bigger kill.
  if (postAttackPred?.lethalNextTurn && targetWorth < def.cost) {
    return -(isVipBoss ? 220 : Math.min(44, 10 + Math.round(def.cost / 22)));
  }
  if (w.threatPenalty > 0) {
    const isHealthyFrontline = def.maxRange <= 1 && unit.hp > unit.maxHp * 0.35;
    const threatMult = isVipBoss ? 0.5 : isHealthyFrontline ? 0.22 : def.maxRange >= 2 ? 0.65 : 0.45;
    const maxThreatDrop = isHealthyFrontline ? 8 : def.maxRange >= 2 ? 16 : 12;
    return -Math.min(maxThreatDrop, (postAttackPred?.totalDamage ?? threat) * w.threatPenalty * threatMult);
  }
  return 0;
}
