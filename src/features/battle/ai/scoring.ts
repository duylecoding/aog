import { ABILITY_ID, GAME_RULES, UNIT_ID } from '@/domain/constants';
import { CAPTURABLE_TERRAINS, getMoveCost, getTerrainDefenseBonusPct, TERRAIN } from '@/domain/terrain';
import type { BattleState, UnitDef, UnitInstance } from '@/domain/types';
import { canUnitCapture, getUnitDef, ROLES, UNIT_FLAGS } from '@/domain/units';
import { areAllies, getAttackableTargets, getEffectiveRange, getEffectiveStrength, isTileSmoked, manhattan, previewCombat } from '../engine';
import type { AiWeights } from './weights';

const DIRS: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/** Multi-source BFS distance field from goal tiles through walkable terrain. */
export function buildGoalDistanceField(state: BattleState, sampleDef: UnitDef, goals: { x: number; y: number }[]): Int16Array {
  const dist = new Int16Array(state.w * state.h).fill(-1);
  if (goals.length === 0) return dist;
  const qx = new Int16Array(state.w * state.h);
  const qy = new Int16Array(state.w * state.h);
  let head = 0;
  let tail = 0;
  for (const g of goals) {
    const idx = g.y * state.w + g.x;
    if (dist[idx] === -1) { dist[idx] = 0; qx[tail] = g.x; qy[tail] = g.y; tail++; }
  }
  while (head < tail) {
    const cx = qx[head];
    const cy = qy[head++];
    const cd = dist[cy * state.w + cx];
    for (const [dx, dy] of DIRS) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= state.w || ny >= state.h) continue;
      const ni = ny * state.w + nx;
      if (dist[ni] !== -1 || getMoveCost(sampleDef, state.terrain[ni]) < 0) continue;
      dist[ni] = cd + 1; qx[tail] = nx; qy[tail] = ny; tail++;
    }
  }
  return dist;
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

export function scoreAttack(
  state: BattleState, unit: UnitInstance, target: UnitInstance, w: AiWeights, isVipBoss: boolean,
): number {
  const p = previewCombat(state, unit, target);
  const injuredRatio = 1 - target.hp / Math.max(1, target.maxHp);
  const dist = manhattan(unit.x, unit.y, target.x, target.y);
  const def = getUnitDef(unit.defId);
  const selfPen = isVipBoss ? w.selfDeathPenalty * 2.2 : w.selfDeathPenalty;
  const counterPen = isVipBoss ? w.counterPenalty * 1.25 : w.counterPenalty;
  const matchupBonus = p.matchupTier === 'strong' ? 12 : p.matchupTier === 'weak' ? -8 : 0;

  const targetIdx = target.y * state.w + target.x;
  const targetTile = state.terrain[targetIdx];
  const targetOnAlliedStruct = state.owners[targetIdx] >= 0 && areAllies(state, state.owners[targetIdx], unit.owner);
  const defendPortalBonus = targetOnAlliedStruct && (targetTile === TERRAIN.PORTAL || targetTile === TERRAIN.TEMP_PORTAL)
    ? 48
    : targetOnAlliedStruct && CAPTURABLE_TERRAINS.has(targetTile)
      ? 24
      : 0;

  return (
    p.damageToDefender * w.damageWeight +
    (p.defenderDies ? w.killBonus : 0) -
    p.damageToAttacker * counterPen -
    (p.attackerDies ? selfPen : 0) +
    ((target.flags & UNIT_FLAGS.OBJECTIVE) !== 0 ? w.objectiveBonus : 0) +
    injuredRatio * w.focusFireBonus +
    (!p.canCounter && def.maxRange > 1 && dist > 1 ? w.rangedKiteBonus : 0) +
    matchupBonus +
    defendPortalBonus
  );
}

export function pickBestTarget(
  state: BattleState, unit: UnitInstance, w: AiWeights, isVipBoss = false, hasLivingGuards = false,
): { target: UnitInstance; score: number } | null {
  const targets = getAttackableTargets(state, unit);
  if (targets.length === 0) return null;
  let best: UnitInstance | null = null;
  let bestScore = -Infinity;
  for (const t of targets) {
    const sc = scoreAttack(state, unit, t, w, isVipBoss);
    if (sc > bestScore) { bestScore = sc; best = t; }
  }
  if (!best) return null;
  if (isVipBoss && hasLivingGuards) {
    const p = previewCombat(state, unit, best);
    if (p.attackerDies && !p.defenderDies) return null;
  }
  return { target: best, score: bestScore };
}

export interface TileScoreContext {
  state: BattleState;
  unit: UnitInstance;
  def: UnitDef;
  playerIdx: number;
  w: AiWeights;
  isVipBoss: boolean;
  hasLivingGuards: boolean;
  allies: UnitInstance[];
  enemies: UnitInstance[];
  focusList: UnitInstance[];
  groundField: Int16Array | null;
  captureField: Int16Array | null;
}

export function scoreCandidateTile(ctx: TileScoreContext, x: number, y: number): number {
  const { state, unit, def, playerIdx, w, isVipBoss, hasLivingGuards, allies, enemies, focusList, groundField, captureField } = ctx;
  const idx = y * state.w + x;
  const tileType = state.terrain[idx];
  const terrainDef = getTerrainDefenseBonusPct(tileType);
  const threat = estimateTileThreat(state, x, y, playerIdx);
  const nearestEnemyDist = enemies.length > 0 ? Math.min(...enemies.map((e) => manhattan(x, y, e.x, e.y))) : 99;

  let score = terrainDef * w.terrainDefenseBonus * (isVipBoss ? 2.6 : def.role === ROLES.SUPPORT ? 1.6 : 1);
  if (tileType === TERRAIN.TOWER && def.maxRange >= 2) score += 24;

  const smoked = isTileSmoked(state, x, y);
  if (smoked && def.minRange >= 2) score -= 28;
  else if (smoked && def.minRange <= 1 && enemies.some((e) => getUnitDef(e.defId).maxRange >= 2)) score += 12;

  const isCapturer = canUnitCapture(def);
  const isPortal = tileType === TERRAIN.PORTAL || tileType === TERRAIN.TEMP_PORTAL;
  const isRivalOrNeutral = state.owners[idx] < 0 || !areAllies(state, state.owners[idx], playerIdx);
  if (isPortal && !isRivalOrNeutral && !state.fixedArmy) {
    // Never park on your own/allied portal and block summoning
    score -= 48;
  } else if (isCapturer && CAPTURABLE_TERRAINS.has(tileType) && isRivalOrNeutral) {
    score += isPortal ? w.portalCaptureBonus : tileType === TERRAIN.TOWER || tileType === TERRAIN.TEMPLE ? w.villageCaptureBonus + 14 : w.villageCaptureBonus;
  } else if (!isCapturer && isPortal && state.owners[idx] >= 0 && !areAllies(state, state.owners[idx], playerIdx)) {
    // Standing on an enemy portal deals 5 damage/turn
    score -= unit.hp <= GAME_RULES.UNOWNED_PORTAL_DAMAGE ? 44 : 18;
  }

  if (isVipBoss && hasLivingGuards) {
    const stepDist = manhattan(unit.x, unit.y, x, y);
    const bestHere = pickBestTarget(state, { ...unit, x, y }, w, true, true);
    if (bestHere) {
      const p = previewCombat(state, { ...unit, x, y }, bestHere.target);
      const tIdx = bestHere.target.y * state.w + bestHere.target.x;
      const tTile = state.terrain[tIdx];
      const clearingOwnPortal = (tTile === TERRAIN.PORTAL || tTile === TERRAIN.TEMP_PORTAL) && state.owners[tIdx] >= 0 && areAllies(state, state.owners[tIdx], playerIdx);
      const defendingPost = stepDist <= 2;
      const safeCleanKill = !p.attackerDies && p.defenderDies && threat < unit.hp * 0.55;
      if (!p.attackerDies && (clearingOwnPortal || defendingPost || safeCleanKill)) {
        score += bestHere.score + (clearingOwnPortal ? 56 : defendingPost ? 32 : 14) - threat * Math.max(0.4, w.threatPenalty) * (clearingOwnPortal ? 0.3 : defendingPost ? 0.6 : 1.6);
        return score;
      }
    }
    const portalInvader = enemies.find((e) => {
      const ei = e.y * state.w + e.x;
      return (state.terrain[ei] === TERRAIN.PORTAL || state.terrain[ei] === TERRAIN.TEMP_PORTAL) && state.owners[ei] >= 0 && areAllies(state, state.owners[ei], playerIdx);
    });
    if (portalInvader) {
      score -= manhattan(x, y, portalInvader.x, portalInvader.y) * 14 + threat * 0.4;
      return score;
    }
    const safeBuffer = Math.max(def.maxRange + 1, 4);
    const guardAvgDist = allies.reduce((s, a) => s + manhattan(x, y, a.x, a.y), 0) / Math.max(1, allies.length);
    score -= guardAvgDist * 2.2;
    if (nearestEnemyDist < safeBuffer) score -= (safeBuffer - nearestEnemyDist) * 26;
    score -= threat * Math.max(1.0, w.threatPenalty) * 3.4;
    return score;
  }

  if (def.role === ROLES.SUPPORT) {
    if (unit.defId === UNIT_ID.GOBLIN_HIGH_PRIEST) {
      const r = GAME_RULES.CONFUSE_AURA_RANGE;
      score += nearestEnemyDist === r ? 28 : nearestEnemyDist === 1 ? -32 : -Math.abs(nearestEnemyDist - r) * 5;
    } else if ((unit.defId === UNIT_ID.NECROMANCER || unit.defId === UNIT_ID.ZEMOUREGAL) && (state.bones?.length ?? 0) > 0) {
      const boneDist = Math.min(...state.bones.map((b) => manhattan(x, y, b.x, b.y)));
      score += boneDist === 1 ? 36 : -boneDist * 4.5;
    } else if (allies.length > 0) {
      const adjAllies = allies.filter((a) => manhattan(x, y, a.x, a.y) === 1).length;
      const nearAlly = Math.min(...allies.map((a) => manhattan(x, y, a.x, a.y)));
      score += adjAllies * (def.abilityId === ABILITY_ID.NATURES_MIGHT ? 24 : 20) - nearAlly * 4;
    }
    score -= Math.min(16, threat * Math.max(0.5, w.threatPenalty) * 1.1);
    return score;
  }

  const bestHere = pickBestTarget(state, { ...unit, x, y }, w, isVipBoss, hasLivingGuards);
  if (bestHere) {
    score += bestHere.score;
  } else if (isCapturer && captureField && captureField[idx] >= 0) {
    score -= captureField[idx] * Math.max(6, w.advanceWeight * 1.4);
  } else if (focusList.length > 0) {
    const bfsDist = def.role !== ROLES.FLYING && groundField ? groundField[idx] : -1;
    const dist = bfsDist >= 0 ? bfsDist : Math.min(...focusList.map((e) => manhattan(x, y, e.x, e.y)));
    const { maxRange } = getEffectiveRange(state, unit, x, y);
    const idealDist = maxRange >= 2 ? maxRange : 1;
    score -= Math.abs(dist - idealDist) * w.advanceWeight;
  }

  if (def.minRange >= 2 && nearestEnemyDist <= 1) score -= 34;

  // Keep threat awareness bounded so frontline melee/ranged units advance and fight instead of fleeing backwards
  const isHealthyFrontline = def.maxRange <= 1 && unit.hp > unit.maxHp * 0.35;
  const threatMult = isVipBoss ? 0.4 : isHealthyFrontline ? 0.22 : def.maxRange >= 2 ? 0.65 : 0.45;
  const maxThreatDrop = isHealthyFrontline ? 8 : def.maxRange >= 2 ? 14 : 12;
  if (w.threatPenalty > 0) score -= Math.min(maxThreatDrop, threat * w.threatPenalty * threatMult);
  return score;
}
