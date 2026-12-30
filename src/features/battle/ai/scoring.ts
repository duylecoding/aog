import { ABILITY_ID, GAME_RULES, UNIT_ID } from '@/domain/constants';
import { CAPTURABLE_TERRAINS, getMoveCost, getTerrainDefenseBonusPct, TERRAIN } from '@/domain/terrain';
import type { BattleState, UnitDef, UnitInstance } from '@/domain/types';
import { canUnitCapture, canUnitHitFlying, getUnitDef, ROLES, UNIT_FLAGS } from '@/domain/units';
import { areAllies, getAoGClassPct, getAttackableTargets, getEffectiveRange, getEffectiveStrength, isTileSmoked, manhattan, previewCombat } from '../engine';
import { predictNextTurnDamage, type EnemyStrikeEnvelope } from './predictor';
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
  const matchupBonus = p.matchupTier === 'strong' ? 28 : p.matchupTier === 'weak' ? -24 : 0;

  // Signature ability value: Sea Slug Brainwash ("eating" weakened units), Root Snare, Inferno splash
  const tDef = getUnitDef(target.defId);
  let abilityBonus = 0;
  if (def.abilityId === ABILITY_ID.BRAINWASH && (target.flags & UNIT_FLAGS.OBJECTIVE) === 0 && p.damageToDefender > 0) {
    const hpAfter = target.hp - p.damageToDefender;
    const converts = target.hp <= 4 || (hpAfter > 0 && hpAfter <= 4);
    if (converts) {
      abilityBonus += 95 + Math.round(tDef.cost * 0.25);
    } else if (hpAfter > 4 && hpAfter <= 8) {
      abilityBonus += 20;
    }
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
    abilityBonus +
    defendPortalBonus
  );
}

/**
 * Selects the best movement focus targets for a unit based on its signature strength
 * (Sea Slug hunts weakened non-boss prey to Brainwash; combat units hunt 90% Strong matchups
 * and avoid chasing 25% Weak matchups when better prey is available).
 */
export function pickMatchupFocusTargets(
  def: UnitDef,
  liveEnemies: UnitInstance[],
  defaultFocus: UnitInstance[],
): UnitInstance[] {
  const hittable = liveEnemies.filter((e) => {
    const eDef = getUnitDef(e.defId);
    return eDef.role !== ROLES.FLYING || canUnitHitFlying(def.id);
  });
  if (hittable.length === 0) return defaultFocus;

  if (def.abilityId === ABILITY_ID.BRAINWASH) {
    const edible = hittable.filter((e) => (e.flags & UNIT_FLAGS.OBJECTIVE) === 0 && e.hp <= 8);
    if (edible.length > 0) return edible;
    const nonBoss = hittable.filter((e) => (e.flags & UNIT_FLAGS.OBJECTIVE) === 0);
    if (nonBoss.length > 0) return nonBoss;
  }

  // Prefer Strong (90%) matchups; otherwise prefer Neutral (50%) over Weak (25%)
  const strongPrey = hittable.filter((e) => getAoGClassPct(def, getUnitDef(e.defId)) >= GAME_RULES.STRONG_MATCHUP_PCT);
  if (strongPrey.length > 0) return strongPrey;

  const nonWeakPrey = hittable.filter((e) => getAoGClassPct(def, getUnitDef(e.defId)) > GAME_RULES.WEAK_MATCHUP_PCT);
  if (nonWeakPrey.length > 0) return nonWeakPrey;

  return defaultFocus;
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
  enemyEnvelopes?: EnemyStrikeEnvelope[];
  threatenedStructures?: Set<number>;
  anchorTiles?: { x: number; y: number }[];
}

export function scoreCandidateTile(ctx: TileScoreContext, x: number, y: number): number {
  const {
    state, unit, def, playerIdx, w, isVipBoss, hasLivingGuards,
    allies, enemies, focusList, groundField, captureField,
    enemyEnvelopes, threatenedStructures, anchorTiles,
  } = ctx;
  const idx = y * state.w + x;
  const tileType = state.terrain[idx];
  const terrainDef = getTerrainDefenseBonusPct(tileType);
  const pred = enemyEnvelopes ? predictNextTurnDamage(state, unit, x, y, enemyEnvelopes) : null;
  const threat = pred ? pred.totalDamage : estimateTileThreat(state, x, y, playerIdx);
  const nearestEnemyDist = enemies.length > 0 ? Math.min(...enemies.map((e) => manhattan(x, y, e.x, e.y))) : 99;

  let score = terrainDef * w.terrainDefenseBonus * (isVipBoss ? 2.6 : def.role === ROLES.SUPPORT ? 1.6 : 1);
  if (tileType === TERRAIN.TOWER && def.maxRange >= 2) score += 24;

  const smoked = isTileSmoked(state, x, y);
  if (smoked && def.minRange >= 2) score -= 28;
  else if (smoked && def.minRange <= 1 && enemies.some((e) => getUnitDef(e.defId).maxRange >= 2)) score += 12;

  const isCapturer = canUnitCapture(def);
  const isPortal = tileType === TERRAIN.PORTAL || tileType === TERRAIN.TEMP_PORTAL;
  const isRivalOrNeutral = state.owners[idx] < 0 || !areAllies(state, state.owners[idx], playerIdx);
  const hasLivingCapturer = allies.some((a) => canUnitCapture(a.defId));
  const isObjectiveStruct =
    state.objective?.kind === 'dominate' ||
    (state.objective?.kind === 'capture_structures' && tileType === state.objective.terrain);

  if (isPortal && !isRivalOrNeutral && !state.fixedArmy) {
    // Never park on your own/allied portal and block summoning
    score -= 140;
  } else if (isCapturer && CAPTURABLE_TERRAINS.has(tileType) && isRivalOrNeutral) {
    score += isPortal ? w.portalCaptureBonus : tileType === TERRAIN.TOWER || tileType === TERRAIN.TEMPLE ? w.villageCaptureBonus + 14 : w.villageCaptureBonus;
  } else if (!isCapturer && isPortal && isRivalOrNeutral) {
    if (hasLivingCapturer || enemies.length === 0) {
      // Screen adjacent to the portal instead of camping on top of it and blocking capture
      score -= 160;
    } else if (state.owners[idx] >= 0 && !areAllies(state, state.owners[idx], playerIdx)) {
      // Standing on an enemy portal deals 5 damage/turn
      score -= unit.hp <= GAME_RULES.UNOWNED_PORTAL_DAMAGE ? 44 : 18;
    }
  } else if (
    !isCapturer &&
    CAPTURABLE_TERRAINS.has(tileType) &&
    isRivalOrNeutral &&
    (isObjectiveStruct || allies.some((a) => canUnitCapture(a.defId) && manhattan(x, y, a.x, a.y) <= 3))
  ) {
    // Yield capturable/objective tiles to nearby or objective-bound capturers
    score -= 90;
  }

  // Intercept/block structures that an enemy capturer is predicted to seize next turn
  if (threatenedStructures?.has(idx) && !(isPortal && !isRivalOrNeutral && !state.fixedArmy)) {
    score += isCapturer && isRivalOrNeutral ? 34 : 20;
  }

  if (isVipBoss && hasLivingGuards) {
    const stepDist = manhattan(unit.x, unit.y, x, y);
    const bestHere = pickBestTarget(state, { ...unit, x, y }, w, true, true);
    if (bestHere) {
      const p = previewCombat(state, { ...unit, x, y }, bestHere.target);
      const tIdx = bestHere.target.y * state.w + bestHere.target.x;
      const tTile = state.terrain[tIdx];
      const clearingOwnPortal = (tTile === TERRAIN.PORTAL || tTile === TERRAIN.TEMP_PORTAL) && state.owners[tIdx] >= 0 && areAllies(state, state.owners[tIdx], playerIdx);
      const postHp = unit.hp - p.damageToAttacker;
      const postPred = enemyEnvelopes
        ? predictNextTurnDamage(state, unit, x, y, enemyEnvelopes, postHp, p.defenderDies ? bestHere.target.uid : -1)
        : pred;
      const lethalAfterStrike = postPred ? postPred.lethalNextTurn : threat >= postHp;
      const safeCleanStrike = !p.attackerDies && !lethalAfterStrike && (postPred ? postPred.totalDamage < postHp * 0.6 : threat < postHp * 0.55);
      if (!p.attackerDies && (clearingOwnPortal || (stepDist <= 2 && !lethalAfterStrike) || (p.defenderDies && safeCleanStrike))) {
        score += bestHere.score + (clearingOwnPortal ? 56 : 24) - (postPred?.totalDamage ?? threat) * 2.4;
        return score;
      }
    }
    const portalInvader = enemies.find((e) => {
      const ei = e.y * state.w + e.x;
      return (state.terrain[ei] === TERRAIN.PORTAL || state.terrain[ei] === TERRAIN.TEMP_PORTAL) && state.owners[ei] >= 0 && areAllies(state, state.owners[ei], playerIdx);
    });
    if (portalInvader && !(pred?.lethalNextTurn)) {
      score -= manhattan(x, y, portalInvader.x, portalInvader.y) * 14 + threat * 0.6;
      return score;
    }
    // Anchor VIP Boss to its fortress stronghold (Temple/Watchtowers/Portals) instead of chasing scouts out into traps
    if (anchorTiles && anchorTiles.length > 0) {
      const anchorDist = Math.min(...anchorTiles.map((a) => manhattan(x, y, a.x, a.y)));
      score -= anchorDist * 10;
    }
    if (pred?.lethalNextTurn) {
      score -= 260;
    } else {
      score -= threat * Math.max(1.2, w.threatPenalty) * 3.2;
    }
    const safeBuffer = Math.max(def.maxRange + 1, 4);
    if (nearestEnemyDist < safeBuffer) score -= (safeBuffer - nearestEnemyDist) * 18;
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
    score -= pred?.lethalNextTurn ? 45 : Math.min(20, threat * Math.max(0.5, w.threatPenalty) * 1.1);
    return score;
  }

  const bestHere = pickBestTarget(state, { ...unit, x, y }, w, isVipBoss, hasLivingGuards);
  let targetWorth = 0;
  let postAttackPred = pred;
  if (bestHere) {
    score += bestHere.score;
    const p = previewCombat(state, { ...unit, x, y }, bestHere.target);
    const tDef = getUnitDef(bestHere.target.defId);
    targetWorth = p.defenderDies ? tDef.cost + ((bestHere.target.flags & UNIT_FLAGS.OBJECTIVE) !== 0 ? 500 : 0) : 0;
    if (enemyEnvelopes) {
      postAttackPred = predictNextTurnDamage(
        state, unit, x, y, enemyEnvelopes,
        Math.max(0, unit.hp - p.damageToAttacker),
        p.defenderDies ? bestHere.target.uid : -1,
      );
    }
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

  // Value-aware next-turn survival: avoid feeding expensive units into predicted lethal counter-traps
  // (like Aviansies/Dragons diving into Hobgoblin Anti-Air) unless trading up for a bigger kill.
  if (postAttackPred?.lethalNextTurn && targetWorth < def.cost) {
    const valuePenalty = isVipBoss ? 220 : Math.min(44, 10 + Math.round(def.cost / 22));
    score -= valuePenalty;
  } else if (w.threatPenalty > 0) {
    const isHealthyFrontline = def.maxRange <= 1 && unit.hp > unit.maxHp * 0.35;
    const threatMult = isVipBoss ? 0.5 : isHealthyFrontline ? 0.22 : def.maxRange >= 2 ? 0.65 : 0.45;
    const maxThreatDrop = isHealthyFrontline ? 8 : def.maxRange >= 2 ? 16 : 12;
    score -= Math.min(maxThreatDrop, (postAttackPred?.totalDamage ?? threat) * w.threatPenalty * threatMult);
  }
  return score;
}
