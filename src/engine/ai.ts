import { CAPTURABLE_TERRAINS, TERRAIN } from '../data/terrain';
import { canUnitCapture, getUnitDef, ROLES, UNIT_FLAGS } from '../data/units';
import type { BattleState, UnitInstance } from '../types/game';
import { canCaptureHere } from './abilities';
import { buildGoalDistanceField, pickBestTarget, scoreCandidateTile } from './ai-scoring';
import { TRAINED_WEIGHTS, type AiWeights } from './ai-weights';
import {
  attackUnit,
  autoCapturePendingForPlayer,
  captureStructure,
  castGodPower,
  moveUnit,
  startTurnForPlayer,
  summonUnitAtPortal,
  useSupportAbility,
} from './battle';
import { previewCombat } from './combat';
import { areAllies, computeWalkingGrid, getSupportTargets } from './grid';
import { canSummonUnitByRank, willSummonRankUp } from './ranks';

function summonAtOwnedPortals(
  state: BattleState, playerIdx: number, w: AiWeights, onStep?: (next: BattleState) => void,
): BattleState {
  if (state.fixedArmy || (w.portalCaptureBonus <= 5 && playerIdx === 0)) return state;
  let next = state;
  const roster = playerIdx === 0 ? next.playerRoster : (next.enemyRosters[playerIdx] ?? [8, 16]);
  if (roster.length === 0) return next;

  const hasNeutralStructs = next.terrain.some((t, idx) => CAPTURABLE_TERRAINS.has(t) && next.owners[idx] < 0);
  for (let i = 0; i < next.terrain.length; i++) {
    const t = next.terrain[i];
    if ((t !== TERRAIN.PORTAL && t !== TERRAIN.TEMP_PORTAL) || next.owners[i] !== playerIdx) continue;
    const unlockedDefs = roster
      .filter((id) => canSummonUnitByRank(next, playerIdx, id))
      .map((id) => getUnitDef(id))
      .sort((a, b) => Number(willSummonRankUp(next, playerIdx, b.id)) - Number(willSummonRankUp(next, playerIdx, a.id)) || b.level - a.level || b.cost - a.cost);
    const hasBarb = next.units.some((u) => u.hp > 0 && u.owner === playerIdx && canUnitCapture(u.defId));
    const barbDef = hasNeutralStructs && !hasBarb ? unlockedDefs.find((u) => canUnitCapture(u) && u.cost <= next.gold[playerIdx]) : undefined;
    const pick = barbDef ?? unlockedDefs.find((u) => u.cost <= next.gold[playerIdx]);
    if (pick) {
      const after = summonUnitAtPortal(next, i % next.w, Math.floor(i / next.w), pick.id);
      if (after !== next) {
        next = after;
        onStep?.(next);
      }
    }
  }
  return next;
}

function unitTurnPriority(u: UnitInstance): number {
  if ((u.flags & UNIT_FLAGS.OBJECTIVE) !== 0) return 4; // VIP Bosses move LAST behind guards!
  const def = getUnitDef(u.defId);
  if (canUnitCapture(def)) return 0;                    // Capturers secure structures first
  if (def.maxRange >= 2) return 1;                      // Ranged & Mages soften targets safely
  if (def.role === ROLES.SUPPORT) return 3;             // Supports follow frontline
  return 2;                                             // Melee / Skirmish / Flying / Titans screen & finish
}

/**
 * Executes a full turn for `playerIdx` (works for BOTH Player 0 and Enemy AI) using `weights`.
 * Pass `onStep` to capture every individual summon/move/attack/ability frame for animated playback.
 */
export function executeAiTurnActions(
  initial: BattleState, playerIdx: number, w: AiWeights = TRAINED_WEIGHTS, onStep?: (next: BattleState) => void,
): BattleState {
  let state = initial;
  if (state.status !== 'playing' || state.activePlayer !== playerIdx) return state;
  if (playerIdx === 0 && state.godPower >= 100 && w.healWeight > 0) {
    state = castGodPower(state);
    onStep?.(state);
  }
  state = summonAtOwnedPortals(state, playerIdx, w, onStep);

  const unitIds = state.units
    .filter((u) => u.hp > 0 && u.owner === playerIdx && !u.acted)
    .sort((a, b) => unitTurnPriority(a) - unitTurnPriority(b))
    .map((u) => u.uid);

  const enemies = state.units.filter((u) => u.hp > 0 && !areAllies(state, u.owner, playerIdx));
  const objEnemies = enemies.filter((u) => (u.flags & UNIT_FLAGS.OBJECTIVE) !== 0);
  const focusGoals = (objEnemies.length > 0 ? objEnemies : enemies).map((e) => ({ x: e.x, y: e.y }));
  const groundField = w.terrainDefenseBonus > 0 ? buildGoalDistanceField(state, getUnitDef(52), focusGoals) : null;

  const capGoals: { x: number; y: number }[] = [];
  for (let i = 0; i < state.terrain.length; i++) {
    if (CAPTURABLE_TERRAINS.has(state.terrain[i]) && (state.owners[i] < 0 || !areAllies(state, state.owners[i], playerIdx))) {
      capGoals.push({ x: i % state.w, y: Math.floor(i / state.w) });
    }
  }
  const captureField = capGoals.length > 0 ? buildGoalDistanceField(state, getUnitDef(0), capGoals) : null;

  for (const uid of unitIds) {
    if (state.status !== 'playing') break;
    let unit = state.units.find((u) => u.uid === uid && u.hp > 0);
    if (!unit || unit.acted) continue;

    if (canCaptureHere(state, unit)) {
      state = captureStructure(state, uid);
      onStep?.(state);
      continue;
    }

    const isGuard = playerIdx > 0 && (unit.flags & UNIT_FLAGS.GUARD) !== 0;
    const isVipBoss = playerIdx > 0 && (unit.flags & UNIT_FLAGS.OBJECTIVE) !== 0;
    const allies = state.units.filter((u) => u.hp > 0 && u.uid !== uid && areAllies(state, u.owner, playerIdx));
    const hasLivingGuards = allies.some((a) => (a.flags & UNIT_FLAGS.OBJECTIVE) === 0);

    const immediate = pickBestTarget(state, unit, w, isVipBoss && hasLivingGuards);
    if (immediate && (isGuard || (previewCombat(state, unit, immediate.target).defenderDies && (!isVipBoss || !previewCombat(state, unit, immediate.target).attackerDies)))) {
      state = attackUnit(state, uid, immediate.target.uid);
      onStep?.(state);
      continue;
    }

    const supportNow = getSupportTargets(state, unit);
    if (supportNow.mode && supportNow.targets.length > 0 && (isGuard || w.healWeight > 0)) {
      const supScore = supportNow.mode === 'heal' ? w.healWeight : w.curseWeight;
      if (supScore > 0 && (!immediate || supScore > immediate.score)) {
        const bestSup = [...supportNow.targets].sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
        state = useSupportAbility(state, uid, bestSup.uid);
        onStep?.(state);
        continue;
      }
    }
    if (isGuard) continue;

    const grid = computeWalkingGrid(state, unit);
    const def = getUnitDef(unit.defId);
    const liveEnemies = state.units.filter((u) => u.hp > 0 && !areAllies(state, u.owner, playerIdx));
    const liveObjs = liveEnemies.filter((u) => (u.flags & UNIT_FLAGS.OBJECTIVE) !== 0);
    const focusList = liveObjs.length > 0 ? liveObjs : liveEnemies;

    const scoreCtx = {
      state, unit, def, playerIdx, w, isVipBoss, hasLivingGuards,
      allies, enemies: liveEnemies, focusList, groundField, captureField,
    };

    // Baseline is staying put on the current tile (so VIP bosses hold strong ground rather than charging out!)
    let bestTile: { x: number; y: number } | null = null;
    let bestScore = scoreCandidateTile(scoreCtx, unit.x, unit.y);

    for (const key of grid.costs.keys()) {
      const [xs, ys] = key.split(',');
      const x = Number(xs);
      const y = Number(ys);
      const sc = scoreCandidateTile(scoreCtx, x, y);
      if (sc > bestScore) { bestScore = sc; bestTile = { x, y }; }
    }

    if (bestTile) {
      state = moveUnit(state, uid, bestTile.x, bestTile.y);
      onStep?.(state);
      unit = state.units.find((u) => u.uid === uid && u.hp > 0);
    }

    if (unit && !unit.acted && state.status === 'playing') {
      if (canCaptureHere(state, unit)) {
        state = captureStructure(state, uid);
        onStep?.(state);
        continue;
      }
      const afterTarget = pickBestTarget(state, unit, w, isVipBoss && hasLivingGuards);
      const supAfter = getSupportTargets(state, unit);
      const supScore = supAfter.mode === 'heal' ? w.healWeight : supAfter.mode === 'curse' ? w.curseWeight : 0;
      if (supAfter.mode && supAfter.targets.length > 0 && supScore > (afterTarget?.score ?? 0)) {
        const bestSup = [...supAfter.targets].sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
        state = useSupportAbility(state, uid, bestSup.uid);
        onStep?.(state);
      } else if (afterTarget) {
        state = attackUnit(state, uid, afterTarget.target.uid);
        onStep?.(state);
      }
    }
  }
  return state;
}

/** Generates step-by-step BattleState frames for animated enemy turn playback in the UI. */
export function collectEnemyTurnPlayback(
  state: BattleState, enemyWeights: AiWeights = TRAINED_WEIGHTS,
): BattleState[] {
  if (state.status !== 'playing' || state.activePlayer !== 0) return [];
  const steps: BattleState[] = [];
  let cur = autoCapturePendingForPlayer(state, 0);
  if (cur !== state) steps.push(cur);
  for (let p = 1; p < cur.numPlayers; p++) {
    if (cur.status !== 'playing') break;
    const hasPresence = cur.units.some((u) => u.hp > 0 && u.owner === p) || cur.owners.some((o) => o === p);
    if (!hasPresence) continue;
    cur = startTurnForPlayer(cur, p);
    steps.push(cur);
    cur = executeAiTurnActions(cur, p, enemyWeights, (s) => steps.push(s));
  }
  const finalState = cur.status !== 'playing' ? cur : startTurnForPlayer(cur, 0);
  if (steps[steps.length - 1] !== finalState) steps.push(finalState);
  return steps;
}

/** Ends Player 0's turn, runs every active AI faction's turn synchronously, and begins Player 0's next turn. */
export function endPlayerTurn(state: BattleState, enemyWeights: AiWeights = TRAINED_WEIGHTS): BattleState {
  if (state.status !== 'playing' || state.activePlayer !== 0) return state;
  let cur = autoCapturePendingForPlayer(state, 0);
  for (let p = 1; p < cur.numPlayers; p++) {
    if (cur.status !== 'playing') break;
    const hasPresence = cur.units.some((u) => u.hp > 0 && u.owner === p) || cur.owners.some((o) => o === p);
    if (!hasPresence) continue;
    cur = startTurnForPlayer(cur, p);
    cur = executeAiTurnActions(cur, p, enemyWeights);
  }
  return cur.status !== 'playing' ? cur : startTurnForPlayer(cur, 0);
}
