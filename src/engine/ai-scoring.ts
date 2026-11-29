import { CAPTURABLE_TERRAINS, getMoveCost, getTerrainDefenseBonusPct, TERRAIN } from '../data/terrain';
import { canUnitCapture, getUnitDef, ROLES, UNIT_FLAGS } from '../data/units';
import type { BattleState, UnitDef, UnitInstance } from '../types/game';
import type { AiWeights } from './ai-weights';
import { previewCombat } from './combat';
import { areAllies, getAttackableTargets, getEffectiveRange, manhattan } from './grid';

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
    if (dist[idx] === -1) {
      dist[idx] = 0;
      qx[tail] = g.x;
      qy[tail] = g.y;
      tail++;
    }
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
      dist[ni] = cd + 1;
      qx[tail] = nx;
      qy[tail] = ny;
      tail++;
    }
  }
  return dist;
}

export function estimateTileThreat(state: BattleState, x: number, y: number, owner: number): number {
  let threat = 0;
  for (const enemy of state.units) {
    if (enemy.hp <= 0 || areAllies(state, enemy.owner, owner)) continue;
    const edef = getUnitDef(enemy.defId);
    const d = manhattan(x, y, enemy.x, enemy.y);
    if (d <= edef.speed + edef.maxRange) {
      // Closer enemies pose sharper immediate danger
      threat += enemy.hp * (d <= edef.maxRange + 1 ? 0.65 : 0.35);
    }
  }
  return threat;
}

export function scoreAttack(
  state: BattleState,
  unit: UnitInstance,
  target: UnitInstance,
  w: AiWeights,
  isVipBoss: boolean,
): number {
  const p = previewCombat(state, unit, target);
  const injuredRatio = 1 - target.hp / Math.max(1, target.maxHp);
  const dist = manhattan(unit.x, unit.y, target.x, target.y);
  const def = getUnitDef(unit.defId);
  const selfPen = isVipBoss ? w.selfDeathPenalty * 3.5 : w.selfDeathPenalty;
  const counterPen = isVipBoss ? w.counterPenalty * 2.4 : w.counterPenalty;

  return (
    p.damageToDefender * w.damageWeight +
    (p.defenderDies ? w.killBonus : 0) -
    p.damageToAttacker * counterPen -
    (p.attackerDies ? selfPen : 0) +
    ((target.flags & UNIT_FLAGS.OBJECTIVE) !== 0 ? w.objectiveBonus : 0) +
    injuredRatio * w.focusFireBonus +
    (!p.canCounter && def.maxRange > 1 && dist > 1 ? w.rangedKiteBonus : 0)
  );
}

export function pickBestTarget(
  state: BattleState,
  unit: UnitInstance,
  w: AiWeights,
  isVipBoss = false,
): { target: UnitInstance; score: number } | null {
  const targets = getAttackableTargets(state, unit);
  if (targets.length === 0) return null;
  let best: UnitInstance | null = null;
  let bestScore = -Infinity;
  for (const t of targets) {
    const sc = scoreAttack(state, unit, t, w, isVipBoss);
    if (sc > bestScore) { bestScore = sc; best = t; }
  }
  // VIP Objective Commanders refuse suicidal trades when they have living guards
  if (best && isVipBoss && bestScore < 0) return null;
  return best ? { target: best, score: bestScore } : null;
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

/**
 * Evaluates a candidate tile `(x, y)` for `unit` with role-specific tactical awareness:
 * - VIP Objective Commanders stay behind guards on defensive terrain instead of suicide-charging
 * - Supports hug friendly frontline / Bones / Confuse aura range (2) out of enemy threat
 * - Ranged/Mages seek Watchtowers (+1 range) and avoid melee adjacency (dist 1)
 * - Barbarians path toward capturable Villages/Portals/Towers/Temples
 */
export function scoreCandidateTile(ctx: TileScoreContext, x: number, y: number): number {
  const { state, unit, def, playerIdx, w, isVipBoss, hasLivingGuards, allies, enemies, focusList, groundField, captureField } = ctx;
  const idx = y * state.w + x;
  const tileType = state.terrain[idx];
  const terrainDef = getTerrainDefenseBonusPct(tileType);
  const threat = estimateTileThreat(state, x, y, playerIdx);
  const nearestEnemyDist = enemies.length > 0 ? Math.min(...enemies.map((e) => manhattan(x, y, e.x, e.y))) : 99;

  // 1. Base defensive value (VIP bosses & supports value cover heavily)
  let score = terrainDef * w.terrainDefenseBonus * (isVipBoss ? 2.6 : def.role === ROLES.SUPPORT ? 1.6 : 1);

  // 2. Watchtower high ground (+1 maxRange + 30% defense) for Ranged & Mage units
  if (tileType === TERRAIN.TOWER && def.maxRange >= 2) score += 24;

  // 3. Capturing structures (ONLY units with flag 512 can capture!)
  const isCapturer = canUnitCapture(def);
  if (isCapturer && CAPTURABLE_TERRAINS.has(tileType) && (state.owners[idx] < 0 || !areAllies(state, state.owners[idx], playerIdx))) {
    score += tileType === TERRAIN.PORTAL ? w.portalCaptureBonus : w.villageCaptureBonus;
  }

  // 4. VIP Objective Boss preservation: stay behind guards, avoid lethal threat!
  if (isVipBoss && hasLivingGuards) {
    const safeBuffer = Math.max(def.maxRange + 1, 4);
    const bestHere = pickBestTarget(state, { ...unit, x, y }, w, true);
    if (bestHere && bestHere.score > 18 && threat < unit.hp * 0.55) {
      score += bestHere.score * 0.65;
    }
    // Strongly prefer staying near allied guards, NOT ahead of them!
    const guardAvgDist = allies.reduce((s, a) => s + manhattan(x, y, a.x, a.y), 0) / Math.max(1, allies.length);
    score -= guardAvgDist * 2.2;
    if (nearestEnemyDist < safeBuffer) score -= (safeBuffer - nearestEnemyDist) * 28;
    score -= threat * Math.max(1.2, w.threatPenalty) * 3.8;
    return score;
  }

  // 5. Support role positioning (Druid/Monk/Priest hug allies, Necro seeks Bones, Goblin Priest holds dist 2)
  if (def.role === ROLES.SUPPORT) {
    if (unit.defId === 53) {
      // Goblin High Priest: Confuse aura works at exactly range <= 2; avoid melee range 1!
      score += nearestEnemyDist === 2 ? 28 : nearestEnemyDist === 1 ? -32 : -Math.abs(nearestEnemyDist - 2) * 5;
    } else if ((unit.defId === 21 || unit.defId === 88) && (state.bones?.length ?? 0) > 0) {
      const boneDist = Math.min(...state.bones.map((b) => manhattan(x, y, b.x, b.y)));
      score += boneDist === 1 ? 36 : -boneDist * 4.5;
    } else if (allies.length > 0) {
      const adjAllies = allies.filter((a) => manhattan(x, y, a.x, a.y) === 1).length;
      const nearAlly = Math.min(...allies.map((a) => manhattan(x, y, a.x, a.y)));
      score += adjAllies * 20 - nearAlly * 4;
    }
    score -= threat * Math.max(0.8, w.threatPenalty) * 2.2;
    return score;
  }

  // 6. Combat & Capturer positioning
  const bestHere = pickBestTarget(state, { ...unit, x, y }, w, isVipBoss);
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

  // Ranged/Mages with minRange >= 2 must NOT walk into adjacent melee dead-zone!
  if (def.minRange >= 2 && nearestEnemyDist <= 1) score -= 34;

  const threatMult = isVipBoss ? 3.0 : def.maxRange >= 2 ? 1.5 : 1.0;
  if (w.threatPenalty > 0) score -= threat * w.threatPenalty * threatMult;
  return score;
}
