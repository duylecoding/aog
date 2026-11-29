import { CAPTURABLE_TERRAINS, getMoveCost, getTerrainDefenseBonusPct, TERRAIN } from '../data/terrain';
import { getUnitDef, UNIT_FLAGS } from '../data/units';
import type { BattleState, UnitDef, UnitInstance } from '../types/game';
import { TRAINED_WEIGHTS, type AiWeights } from './ai-weights';
import {
  attackUnit,
  castGodPower,
  moveUnit,
  startTurnForPlayer,
  summonUnitAtPortal,
  useSupportAbility,
} from './battle';
import { previewCombat } from './combat';
import { areAllies, computeWalkingGrid, getAttackableTargets, getSupportTargets, manhattan } from './grid';

const DIRS: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/**
 * Multi-source BFS distance field from target tiles through walkable terrain.
 * Prevents units from getting trapped behind rivers, mountains, or fortress walls!
 */
function buildGoalDistanceField(state: BattleState, sampleDef: UnitDef, goals: { x: number; y: number }[]): Int16Array {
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

function scoreAttack(state: BattleState, unit: UnitInstance, target: UnitInstance, w: AiWeights): number {
  const p = previewCombat(state, unit, target);
  const injuredRatio = 1 - target.hp / Math.max(1, target.maxHp);
  const dist = manhattan(unit.x, unit.y, target.x, target.y);
  const def = getUnitDef(unit.defId);
  return (
    p.damageToDefender * w.damageWeight +
    (p.defenderDies ? w.killBonus : 0) -
    p.damageToAttacker * w.counterPenalty -
    (p.attackerDies ? w.selfDeathPenalty : 0) +
    ((target.flags & UNIT_FLAGS.OBJECTIVE) !== 0 ? w.objectiveBonus : 0) +
    injuredRatio * w.focusFireBonus +
    (!p.canCounter && def.maxRange > 1 && dist > 1 ? w.rangedKiteBonus : 0)
  );
}

function pickBestTarget(state: BattleState, unit: UnitInstance, w: AiWeights): { target: UnitInstance; score: number } | null {
  const targets = getAttackableTargets(state, unit);
  if (targets.length === 0) return null;
  let best: UnitInstance | null = null;
  let bestScore = -Infinity;
  for (const t of targets) {
    const sc = scoreAttack(state, unit, t, w);
    if (sc > bestScore) { bestScore = sc; best = t; }
  }
  return best ? { target: best, score: bestScore } : null;
}

function estimateTileThreat(state: BattleState, x: number, y: number, owner: number): number {
  let threat = 0;
  for (const enemy of state.units) {
    if (enemy.hp <= 0 || areAllies(state, enemy.owner, owner)) continue;
    const edef = getUnitDef(enemy.defId);
    if (manhattan(x, y, enemy.x, enemy.y) <= edef.speed + edef.maxRange) threat += enemy.hp * 0.4;
  }
  return threat;
}

function summonAtOwnedPortals(state: BattleState, playerIdx: number, w: AiWeights): BattleState {
  if (state.fixedArmy || (w.portalCaptureBonus <= 5 && playerIdx === 0)) return state;
  let next = state;
  const roster = playerIdx === 0 ? next.playerRoster : (next.enemyRosters[playerIdx] ?? [8, 16]);
  const defs = roster.map((id) => getUnitDef(id)).sort((a, b) => b.cost - a.cost);
  if (defs.length === 0) return next;
  for (let i = 0; i < next.terrain.length; i++) {
    const t = next.terrain[i];
    if ((t !== TERRAIN.PORTAL && t !== TERRAIN.TEMP_PORTAL) || next.owners[i] !== playerIdx) continue;
    const pick = defs.find((u) => u.cost <= next.gold[playerIdx]);
    if (pick) next = summonUnitAtPortal(next, i % next.w, Math.floor(i / next.w), pick.id);
  }
  return next;
}

/**
 * Executes a full turn for `playerIdx` (works for BOTH Player 0 and Enemy AI) using `weights`.
 */
export function executeAiTurnActions(initial: BattleState, playerIdx: number, w: AiWeights = TRAINED_WEIGHTS): BattleState {
  let state = initial;
  if (state.status !== 'playing' || state.activePlayer !== playerIdx) return state;
  if (playerIdx === 0 && state.godPower >= 100 && w.healWeight > 0) state = castGodPower(state);
  state = summonAtOwnedPortals(state, playerIdx, w);

  const unitIds = state.units
    .filter((u) => u.hp > 0 && u.owner === playerIdx && !u.acted)
    .sort((a, b) => {
      const da = getUnitDef(a.defId);
      const db = getUnitDef(b.defId);
      return (da.role === 5 ? 0 : da.maxRange > 1 ? 1 : 2) - (db.role === 5 ? 0 : db.maxRange > 1 ? 1 : 2);
    })
    .map((u) => u.uid);

  const enemies = state.units.filter((u) => u.hp > 0 && !areAllies(state, u.owner, playerIdx));
  const objEnemies = enemies.filter((u) => (u.flags & UNIT_FLAGS.OBJECTIVE) !== 0);
  const focusGoals = (objEnemies.length > 0 ? objEnemies : enemies).map((e) => ({ x: e.x, y: e.y }));
  const groundField = w.terrainDefenseBonus > 0 ? buildGoalDistanceField(state, getUnitDef(52), focusGoals) : null;

  for (const uid of unitIds) {
    if (state.status !== 'playing') break;
    let unit = state.units.find((u) => u.uid === uid && u.hp > 0);
    if (!unit || unit.acted) continue;

    const isGuard = playerIdx > 0 && (unit.flags & UNIT_FLAGS.GUARD) !== 0;
    const immediate = pickBestTarget(state, unit, w);
    if (immediate && (isGuard || previewCombat(state, unit, immediate.target).defenderDies)) {
      state = attackUnit(state, uid, immediate.target.uid);
      continue;
    }

    const supportNow = getSupportTargets(state, unit);
    if (supportNow.mode && supportNow.targets.length > 0 && (isGuard || w.healWeight > 0)) {
      const supScore = supportNow.mode === 'heal' ? w.healWeight : w.curseWeight;
      if (supScore > 0 && (!immediate || supScore > immediate.score)) {
        const bestSup = [...supportNow.targets].sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
        state = useSupportAbility(state, uid, bestSup.uid);
        continue;
      }
    }
    if (isGuard) continue;

    const grid = computeWalkingGrid(state, unit);
    const def = getUnitDef(unit.defId);
    const liveEnemies = state.units.filter((u) => u.hp > 0 && !areAllies(state, u.owner, playerIdx));
    const liveObjs = liveEnemies.filter((u) => (u.flags & UNIT_FLAGS.OBJECTIVE) !== 0);
    const focusList = liveObjs.length > 0 ? liveObjs : liveEnemies;

    let bestTile: { x: number; y: number } | null = null;
    let bestScore = immediate
      ? immediate.score + getTerrainDefenseBonusPct(state.terrain[unit.y * state.w + unit.x]) * w.terrainDefenseBonus
      : -Infinity;

    for (const key of grid.costs.keys()) {
      const [xs, ys] = key.split(',');
      const x = Number(xs);
      const y = Number(ys);
      const idx = y * state.w + x;
      const tileType = state.terrain[idx];
      let score = getTerrainDefenseBonusPct(tileType) * w.terrainDefenseBonus;

      if (CAPTURABLE_TERRAINS.has(tileType) && (state.owners[idx] < 0 || !areAllies(state, state.owners[idx], playerIdx))) {
        score += tileType === TERRAIN.PORTAL ? w.portalCaptureBonus : w.villageCaptureBonus;
      }
      const bestHere = pickBestTarget(state, { ...unit, x, y }, w);
      if (bestHere) {
        score += bestHere.score;
      } else if (focusList.length > 0) {
        const bfsDist = def.role !== 4 && groundField ? groundField[idx] : -1;
        const dist = bfsDist >= 0 ? bfsDist : Math.min(...focusList.map((e) => manhattan(x, y, e.x, e.y)));
        const idealDist = def.maxRange > 1 ? Math.max(1, def.maxRange - 1) : 1;
        score -= Math.abs(dist - idealDist) * w.advanceWeight;
      }
      if (w.threatPenalty > 0) score -= estimateTileThreat(state, x, y, playerIdx) * w.threatPenalty;
      if (score > bestScore) { bestScore = score; bestTile = { x, y }; }
    }

    if (bestTile) {
      state = moveUnit(state, uid, bestTile.x, bestTile.y);
      unit = state.units.find((u) => u.uid === uid && u.hp > 0);
    }
    if (unit && !unit.acted && state.status === 'playing') {
      const afterTarget = pickBestTarget(state, unit, w);
      const supAfter = getSupportTargets(state, unit);
      const supScore = supAfter.mode === 'heal' ? w.healWeight : supAfter.mode === 'curse' ? w.curseWeight : 0;
      if (supAfter.mode && supAfter.targets.length > 0 && supScore > (afterTarget?.score ?? 0)) {
        const bestSup = [...supAfter.targets].sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
        state = useSupportAbility(state, uid, bestSup.uid);
      } else if (afterTarget) {
        state = attackUnit(state, uid, afterTarget.target.uid);
      }
    }
  }
  return state;
}

/**
 * Ends Player 0's turn, runs every active AI faction's turn using `enemyWeights`, and begins Player 0's next turn.
 */
export function endPlayerTurn(state: BattleState, enemyWeights: AiWeights = TRAINED_WEIGHTS): BattleState {
  if (state.status !== 'playing' || state.activePlayer !== 0) return state;
  let cur = state;
  for (let p = 1; p < cur.numPlayers; p++) {
    if (cur.status !== 'playing') break;
    const hasPresence = cur.units.some((u) => u.hp > 0 && u.owner === p) || cur.owners.some((o) => o === p);
    if (!hasPresence) continue;
    cur = startTurnForPlayer(cur, p);
    cur = executeAiTurnActions(cur, p, enemyWeights);
  }
  return cur.status !== 'playing' ? cur : startTurnForPlayer(cur, 0);
}
