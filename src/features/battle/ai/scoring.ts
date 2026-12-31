// AI attack scoring, matchup target prioritization, and tile positioning evaluation.
import { ABILITY_ID, GAME_RULES, UNIT_ID } from '@/domain/constants';
import { CAPTURABLE_TERRAINS, getMoveCost, getTerrainDefenseBonusPct, TERRAIN } from '@/domain/terrain';
import type { BattleState, UnitDef, UnitInstance } from '@/domain/types';
import { canUnitCapture, canUnitHitFlying, getUnitDef, ROLES, UNIT_FLAGS } from '@/domain/units';
import { areAllies, getAoGClassPct, getAttackableTargets, getEffectiveRange, isTileSmoked, manhattan, previewCombat } from '../engine';
import { scoreStructureControl } from './capture-plan';
import { predictNextTurnDamage } from './predictor';
import { assessTileThreat, estimateTileThreat, scoreCombatSafety, scoreSupportSafety, scoreVipBossSafety, type TileSafetyContext } from './threat';
import type { AiWeights } from './weights';

export { estimateTileThreat };

const DIRS: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/** Multi-source BFS distance field from goal tiles through walkable terrain. */
export function buildGoalDistanceField(state: BattleState, sampleDef: UnitDef, goals: { x: number; y: number }[]): Int16Array {
  const dist = new Int16Array(state.w * state.h).fill(-1);
  if (goals.length === 0) return dist;
  const qx = new Int16Array(state.w * state.h);
  const qy = new Int16Array(state.w * state.h);
  let head = 0, tail = 0;
  for (const g of goals) {
    const idx = g.y * state.w + g.x;
    if (dist[idx] === -1) { dist[idx] = 0; qx[tail] = g.x; qy[tail] = g.y; tail++; }
  }
  while (head < tail) {
    const cx = qx[head], cy = qy[head++];
    const cd = dist[cy * state.w + cx];
    for (const [dx, dy] of DIRS) {
      const nx = cx + dx, ny = cy + dy;
      if (nx < 0 || ny < 0 || nx >= state.w || ny >= state.h) continue;
      const ni = ny * state.w + nx;
      if (dist[ni] !== -1 || getMoveCost(sampleDef, state.terrain[ni]) < 0) continue;
      dist[ni] = cd + 1; qx[tail] = nx; qy[tail] = ny; tail++;
    }
  }
  return dist;
}

export function scoreAttack(state: BattleState, unit: UnitInstance, target: UnitInstance, w: AiWeights, isVipBoss: boolean): number {
  const p = previewCombat(state, unit, target);
  const injuredRatio = 1 - target.hp / Math.max(1, target.maxHp);
  const dist = manhattan(unit.x, unit.y, target.x, target.y);
  const def = getUnitDef(unit.defId);
  const selfPen = isVipBoss ? w.selfDeathPenalty * 2.2 : w.selfDeathPenalty;
  const counterPen = isVipBoss ? w.counterPenalty * 1.25 : w.counterPenalty;
  const matchupBonus = p.matchupTier === 'strong' ? 28 : p.matchupTier === 'weak' ? -24 : 0;

  const tDef = getUnitDef(target.defId);
  let abilityBonus = 0;
  if (def.abilityId === ABILITY_ID.BRAINWASH && (target.flags & UNIT_FLAGS.OBJECTIVE) === 0 && p.damageToDefender > 0) {
    const hpAfter = target.hp - p.damageToDefender;
    if (target.hp <= 4 || (hpAfter > 0 && hpAfter <= 4)) abilityBonus += 95 + Math.round(tDef.cost * 0.25);
    else if (hpAfter > 4 && hpAfter <= 8) abilityBonus += 20;
  } else if (def.abilityId === ABILITY_ID.ROOT_SNARE && p.damageToDefender > 0 && !p.defenderDies && (target.entangledTurns ?? 0) === 0) {
    abilityBonus += 14 + tDef.speed * 2;
  } else if (def.abilityId === ABILITY_ID.INFERNO && p.damageToDefender > 0) {
    const splashTargets = state.units.filter(
      (u) => u.hp > 0 && u.uid !== target.uid && !areAllies(state, u.owner, unit.owner) && manhattan(u.x, u.y, target.x, target.y) === 1,
    ).length;
    abilityBonus += splashTargets * 18;
  }

  const targetIdx = target.y * state.w + target.x;
  const targetTile = state.terrain[targetIdx];
  const targetOnAlliedStruct = state.owners[targetIdx] >= 0 && areAllies(state, state.owners[targetIdx], unit.owner);
  const isHighValStruct = targetTile === TERRAIN.TOWER || targetTile === TERRAIN.TEMPLE;
  const isObjStruct = state.objective?.kind === 'capture_structures' && targetTile === state.objective.terrain;
  const defendPortalBonus = targetOnAlliedStruct && (targetTile === TERRAIN.PORTAL || targetTile === TERRAIN.TEMP_PORTAL)
    ? 48
    : targetOnAlliedStruct && CAPTURABLE_TERRAINS.has(targetTile)
      ? 24
      : !targetOnAlliedStruct && (isHighValStruct || isObjStruct)
        ? (isObjStruct ? 34 : 22)
        : 0;

  return (
    p.damageToDefender * w.damageWeight + (p.defenderDies ? w.killBonus : 0) -
    p.damageToAttacker * counterPen - (p.attackerDies ? selfPen : 0) +
    ((target.flags & UNIT_FLAGS.OBJECTIVE) !== 0 ? w.objectiveBonus : 0) +
    injuredRatio * w.focusFireBonus + (!p.canCounter && def.maxRange > 1 && dist > 1 ? w.rangedKiteBonus : 0) +
    matchupBonus + abilityBonus + defendPortalBonus
  );
}

/** Selects the best movement focus targets based on signature strength and AoG matchup tiers. */
export function pickMatchupFocusTargets(def: UnitDef, liveEnemies: UnitInstance[], defaultFocus: UnitInstance[]): UnitInstance[] {
  const hittable = liveEnemies.filter((e) => getUnitDef(e.defId).role !== ROLES.FLYING || canUnitHitFlying(def.id));
  if (hittable.length === 0) return defaultFocus;
  if (def.abilityId === ABILITY_ID.BRAINWASH) {
    const edible = hittable.filter((e) => (e.flags & UNIT_FLAGS.OBJECTIVE) === 0 && e.hp <= 8);
    if (edible.length > 0) return edible;
    const nonBoss = hittable.filter((e) => (e.flags & UNIT_FLAGS.OBJECTIVE) === 0);
    if (nonBoss.length > 0) return nonBoss;
  }
  const strongPrey = hittable.filter((e) => getAoGClassPct(def, getUnitDef(e.defId)) >= GAME_RULES.STRONG_MATCHUP_PCT);
  if (strongPrey.length > 0) return strongPrey;
  const nonWeakPrey = hittable.filter((e) => getAoGClassPct(def, getUnitDef(e.defId)) > GAME_RULES.WEAK_MATCHUP_PCT);
  return nonWeakPrey.length > 0 ? nonWeakPrey : defaultFocus;
}

export function pickBestTarget(state: BattleState, unit: UnitInstance, w: AiWeights, isVipBoss = false, hasLivingGuards = false): { target: UnitInstance; score: number } | null {
  const targets = getAttackableTargets(state, unit);
  if (targets.length === 0) return null;
  let best: UnitInstance | null = null, bestScore = -Infinity;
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

export interface TileScoreContext extends TileSafetyContext {
  hasLivingGuards: boolean;
  allies: UnitInstance[];
  focusList: UnitInstance[];
  groundField: Int16Array | null;
  priorityCaptureField?: Int16Array | null;
  captureField: Int16Array | null;
  threatenedStructures?: Set<number>;
}

export function scoreCandidateTile(ctx: TileScoreContext, x: number, y: number): number {
  const { state, unit, def, playerIdx, w, isVipBoss, hasLivingGuards, allies, enemies, focusList, groundField, priorityCaptureField, captureField, enemyEnvelopes, threatenedStructures } = ctx;
  const idx = y * state.w + x;
  const tileType = state.terrain[idx];
  const { pred, threat } = assessTileThreat(state, unit, x, y, playerIdx, enemyEnvelopes);
  const nearestEnemyDist = enemies.length > 0 ? Math.min(...enemies.map((e) => manhattan(x, y, e.x, e.y))) : 99;

  let score = getTerrainDefenseBonusPct(tileType) * w.terrainDefenseBonus * (isVipBoss ? 2.6 : def.role === ROLES.SUPPORT ? 1.6 : 1);
  if (tileType === TERRAIN.TOWER && def.maxRange >= 2) score += 24;

  const smoked = isTileSmoked(state, x, y);
  if (smoked && def.minRange >= 2) score -= 28;
  else if (smoked && def.minRange <= 1 && enemies.some((e) => getUnitDef(e.defId).maxRange >= 2)) score += 12;

  const isCapturer = canUnitCapture(def);
  const isPortal = tileType === TERRAIN.PORTAL || tileType === TERRAIN.TEMP_PORTAL;
  const isRivalOrNeutral = state.owners[idx] < 0 || !areAllies(state, state.owners[idx], playerIdx);
  score += scoreStructureControl(state, unit, def, playerIdx, w, x, y, allies, enemies);

  if (threatenedStructures?.has(idx) && !(isPortal && !isRivalOrNeutral && !state.fixedArmy)) {
    score += isCapturer && isRivalOrNeutral ? 34 : 20;
  }

  if (isVipBoss && hasLivingGuards) {
    const bestHere = pickBestTarget(state, { ...unit, x, y }, w, true, true);
    const vipStrike = bestHere ? { target: bestHere.target, score: bestHere.score, preview: previewCombat(state, { ...unit, x, y }, bestHere.target) } : null;
    return score + scoreVipBossSafety(ctx, x, y, threat, pred, nearestEnemyDist, vipStrike);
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
    return score + scoreSupportSafety(threat, pred, w);
  }

  const bestHere = pickBestTarget(state, { ...unit, x, y }, w, isVipBoss, hasLivingGuards);
  const isPureCapturer = isCapturer && def.maxStr <= 6 && def.maxRange <= 1;
  const capGoalDist = isCapturer
    ? (priorityCaptureField && priorityCaptureField[idx] >= 0
      ? { dist: priorityCaptureField[idx], mult: Math.max(9, w.advanceWeight * 2.1) }
      : captureField && captureField[idx] >= 0
        ? { dist: captureField[idx], mult: Math.max(6, w.advanceWeight * 1.4) }
        : null)
    : null;
  let targetWorth = 0;
  let postAttackPred = pred;
  if (bestHere) {
    const p = previewCombat(state, { ...unit, x, y }, bestHere.target);
    const tDef = getUnitDef(bestHere.target.defId);
    const cleanKill = p.defenderDies && !p.attackerDies;
    score += isPureCapturer && capGoalDist && !cleanKill ? bestHere.score * 0.2 : bestHere.score;
    targetWorth = p.defenderDies ? tDef.cost + ((bestHere.target.flags & UNIT_FLAGS.OBJECTIVE) !== 0 ? 500 : 0) : 0;
    if (enemyEnvelopes) {
      postAttackPred = predictNextTurnDamage(state, unit, x, y, enemyEnvelopes, Math.max(0, unit.hp - p.damageToAttacker), p.defenderDies ? bestHere.target.uid : -1);
    }
    if (isPureCapturer && capGoalDist) score -= capGoalDist.dist * capGoalDist.mult;
  } else if (capGoalDist) {
    score -= capGoalDist.dist * capGoalDist.mult;
  } else if (focusList.length > 0) {
    const bfsDist = def.role !== ROLES.FLYING && groundField ? groundField[idx] : -1;
    const dist = bfsDist >= 0 ? bfsDist : Math.min(...focusList.map((e) => manhattan(x, y, e.x, e.y)));
    const { maxRange } = getEffectiveRange(state, unit, x, y);
    score -= Math.abs(dist - (maxRange >= 2 ? maxRange : 1)) * w.advanceWeight;
  }

  if (def.minRange >= 2 && nearestEnemyDist <= 1) score -= 34;

  return score + scoreCombatSafety(unit, def, w, isVipBoss, targetWorth, threat, postAttackPred);
}
