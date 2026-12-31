import { ABILITY_ID, GOD_ID, UNIT_CAPABILITY } from '@/domain/constants';
import { CAPTURABLE_TERRAINS, TERRAIN } from '@/domain/terrain';
import type { BattleState, UnitDef, UnitInstance } from '@/domain/types';
import { canUnitCapture, getUnitDef, ROLES, UNIT_FLAGS } from '@/domain/units';
import {
  areAllies, attackUnit,
  computeWalkingGrid,
  getSupportTargets, isHumanPlayer, isUnitOccupyingCapturable, moveUnit, previewCombat, startTurnForPlayer,
  useSupportAbility,
} from '../engine';
import { buildCaptureFields, reserveCapturerGoal } from './capture-plan';
import { buildEnemyStrikeEnvelopes, findThreatenedStructures, predictNextTurnDamage } from './predictor';
import { buildGoalDistanceField, pickBestTarget, pickMatchupFocusTargets, scoreCandidateTile } from './scoring';
import { tryAiEquipment, tryAiSpecialAbility } from './specials';
import { summonAtOwnedPortals } from './summoning';
import { TRAINED_WEIGHTS, type AiWeights } from './weights';

function hasFactionPresence(state: BattleState, p: number): boolean {
  if (state.units.some((u) => u.hp > 0 && u.owner === p)) return true;
  if (state.fixedArmy) return false;
  return state.terrain.some((t, idx) => (t === TERRAIN.PORTAL || t === TERRAIN.TEMP_PORTAL) && state.owners[idx] === p);
}

function unitTurnPriority(state: BattleState, u: UnitInstance): number {
  if ((u.flags & UNIT_FLAGS.OBJECTIVE) !== 0) return 4;
  const def = getUnitDef(u.defId);
  // Non-capturers sitting on an unowned/rival structure vacate FIRST so allied capturers can step in on the same turn!
  const tileIdx = u.y * state.w + u.x;
  if (!canUnitCapture(def) && CAPTURABLE_TERRAINS.has(state.terrain[tileIdx]) && (state.owners[tileIdx] < 0 || !areAllies(state, state.owners[tileIdx], u.owner))) {
    return -1;
  }
  // Sea Slugs move AFTER ranged/melee damage dealers so teammates soften enemies into Brainwash range (<= 4 HP)!
  if (def.abilityId === ABILITY_ID.BRAINWASH) return 3;
  if (def.role === ROLES.SUPPORT || canUnitCapture(def)) return 0;
  if (def.maxRange >= 2) return 1;
  return 2;
}

export function executeAiTurnActions(
  initial: BattleState, playerIdx: number, w: AiWeights = TRAINED_WEIGHTS, onStep?: (next: BattleState) => void,
): BattleState {
  let state = initial;
  if (state.status !== 'playing' || state.activePlayer !== playerIdx) return state;
  state = tryAiEquipment(state, playerIdx, onStep);
  if (state.status !== 'playing') return state;
  state = summonAtOwnedPortals(state, playerIdx, w, onStep);

  const unitIds = state.units
    .filter((u) => u.hp > 0 && u.owner === playerIdx && !u.acted)
    .sort((a, b) => unitTurnPriority(state, a) - unitTurnPriority(state, b))
    .map((u) => u.uid);

  const portalGoals: { x: number; y: number }[] = [];
  const anchorTiles: { x: number; y: number }[] = [];
  const reservedCapTiles = new Set<number>();
  for (const u of state.units) {
    if (u.hp > 0 && areAllies(state, u.owner, playerIdx) && canUnitCapture(u.defId) && isUnitOccupyingCapturable(state, u)) {
      reservedCapTiles.add(u.y * state.w + u.x);
    }
  }
  for (let i = 0; i < state.terrain.length; i++) {
    const t = state.terrain[i];
    const pt = { x: i % state.w, y: Math.floor(i / state.w) };
    if ((t === TERRAIN.PORTAL || t === TERRAIN.TEMP_PORTAL) && (state.owners[i] < 0 || !areAllies(state, state.owners[i], playerIdx))) {
      portalGoals.push(pt);
    } else if (state.owners[i] >= 0 && areAllies(state, state.owners[i], playerIdx) && (t === TERRAIN.TEMPLE || t === TERRAIN.TOWER || t === TERRAIN.PORTAL)) {
      anchorTiles.push(pt);
    }
  }
  let capFields = buildCaptureFields(state, playerIdx, reservedCapTiles, buildGoalDistanceField);
  const fieldCache = new Map<string, Int16Array>();
  let enemyEnvelopes = buildEnemyStrikeEnvelopes(state, playerIdx);
  let threatenedStructures = findThreatenedStructures(state, playerIdx, enemyEnvelopes);
  const syncEnvelopes = (cur: BattleState) => {
    const aliveIds = new Set(cur.units.filter((u) => u.hp > 0).map((u) => u.uid));
    if (enemyEnvelopes.some((e) => !aliveIds.has(e.enemy.uid))) {
      enemyEnvelopes = enemyEnvelopes.filter((e) => aliveIds.has(e.enemy.uid));
      threatenedStructures = findThreatenedStructures(cur, playerIdx, enemyEnvelopes);
    }
  };

  const getGroundField = (def: UnitDef, goals: { x: number; y: number }[]): Int16Array | null => {
    if (w.terrainDefenseBonus <= 0 || def.role === ROLES.FLYING || goals.length === 0) return null;
    const goalKey = goals.map((g) => `${g.x},${g.y}`).join(';');
    const key = `${def.role}:${(def.flags & UNIT_CAPABILITY.AMPHIBIOUS) !== 0}:${def.abilityId === ABILITY_ID.EARTHSHAKER}:${def.god === GOD_ID.GUTHIX}:${goalKey}`;
    let field = fieldCache.get(key);
    if (!field) { field = buildGoalDistanceField(state, def, goals); fieldCache.set(key, field); }
    return field;
  };

  for (const uid of unitIds) {
    if (state.status !== 'playing') break;
    let unit = state.units.find((u) => u.uid === uid && u.hp > 0);
    if (!unit || unit.acted || (unit.entangledTurns ?? 0) > 0) continue;

    // Stay put on unowned/enemy capturable structures so turn-start capture finishes cleanly
    if (isUnitOccupyingCapturable(state, unit)) {
      const defHere = getUnitDef(unit.defId);
      const imm = pickBestTarget(state, unit, w, false, true);
      if (imm && defHere.maxRange >= 2) {
        state = attackUnit(state, uid, imm.target.uid);
        onStep?.(state);
      }
      continue;
    }

    const def = getUnitDef(unit.defId);
    const isGuardian = (unit.flags & UNIT_FLAGS.GUARDIAN) !== 0;
    const isGuard = playerIdx > 0 && (unit.flags & UNIT_FLAGS.GUARD) !== 0;
    const isVipBoss = playerIdx > 0 && (unit.flags & UNIT_FLAGS.OBJECTIVE) !== 0;
    const allies = state.units.filter((u) => u.hp > 0 && u.uid !== uid && areAllies(state, u.owner, playerIdx));
    const hasLivingGuards = allies.some((a) => (a.flags & UNIT_FLAGS.OBJECTIVE) === 0);

    // Optional Neutral Guardians NEVER abandon their lair — they only strike intruders already in range
    if (isGuardian) {
      const imm = pickBestTarget(state, unit, w, false, false);
      if (imm) {
        state = attackUnit(state, uid, imm.target.uid);
        syncEnvelopes(state);
        onStep?.(state);
      }
      continue;
    }

    const immediate = pickBestTarget(state, unit, w, isVipBoss, hasLivingGuards);
    const immediatePreview = immediate ? previewCombat(state, unit, immediate.target) : null;
    const immediateSafeForBoss = !isVipBoss || !immediatePreview || (
      !immediatePreview.attackerDies &&
      !predictNextTurnDamage(
        state, unit, unit.x, unit.y, enemyEnvelopes,
        Math.max(0, unit.hp - immediatePreview.damageToAttacker),
        immediatePreview.defenderDies ? immediate!.target.uid : -1,
      ).lethalNextTurn
    );
    const immediateKills = Boolean(immediatePreview?.defenderDies && immediateSafeForBoss);
    if (immediate && ((isGuard && immediateSafeForBoss) || immediateKills)) {
      state = attackUnit(state, uid, immediate.target.uid);
      syncEnvelopes(state);
      onStep?.(state);
      continue;
    }

    const afterSpecial = tryAiSpecialAbility(state, unit, def, immediateKills, Boolean(immediate), onStep);
    if (afterSpecial !== state) { state = afterSpecial; continue; }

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
    if ((unit.entangledTurns ?? 0) > 0) continue;
    // Allow a GUARD sitting on a NEUTRAL structure to step 1 tile aside when an allied capturer is waiting right next to it
    const curIdx = unit.y * state.w + unit.x;
    const ux = unit.x;
    const uy = unit.y;
    const guardYieldingNeutral =
      isGuard &&
      !canUnitCapture(def) &&
      CAPTURABLE_TERRAINS.has(state.terrain[curIdx]) &&
      state.owners[curIdx] < 0 &&
      allies.some((a) => canUnitCapture(a.defId) && Math.abs(a.x - ux) + Math.abs(a.y - uy) <= 3);
    if (isGuard && !guardYieldingNeutral) continue;

    const liveEnemies = state.units.filter((u) => u.hp > 0 && !areAllies(state, u.owner, playerIdx));
    const enemyTeams = new Set(liveEnemies.map((e) => state.teams[e.owner] ?? e.owner));
    const liveObjs = playerIdx === 0 || enemyTeams.size <= 1 ? liveEnemies.filter((u) => (u.flags & UNIT_FLAGS.OBJECTIVE) !== 0) : [];
    const baseFocus = liveObjs.length > 0 ? liveObjs : liveEnemies;
    const focusList = liveObjs.length > 0 && def.abilityId !== ABILITY_ID.BRAINWASH
      ? baseFocus
      : pickMatchupFocusTargets(def, liveEnemies, baseFocus);
    const goals = focusList.length > 0 ? focusList.map((e) => ({ x: e.x, y: e.y })) : portalGoals;
    const groundField = getGroundField(def, goals);
    const grid = computeWalkingGrid(state, unit);
    const scoreCtx = {
      state, unit, def, playerIdx, w, isVipBoss, hasLivingGuards,
      allies, enemies: liveEnemies, focusList, groundField,
      priorityCaptureField: capFields.priorityField,
      captureField: capFields.allField,
      enemyEnvelopes, threatenedStructures, anchorTiles,
    };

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
    if (unit && canUnitCapture(def) && reserveCapturerGoal(state, playerIdx, unit, capFields, reservedCapTiles)) {
      capFields = buildCaptureFields(state, playerIdx, reservedCapTiles, buildGoalDistanceField);
    }

    if (unit && !unit.acted && state.status === 'playing') {
      if (isUnitOccupyingCapturable(state, unit)) continue;
      const afterTarget = pickBestTarget(state, unit, w, isVipBoss, hasLivingGuards);
      const supAfter = getSupportTargets(state, unit);
      const supScore = supAfter.mode === 'heal' ? w.healWeight : supAfter.mode === 'curse' ? w.curseWeight : 0;
      if (supAfter.mode && supAfter.targets.length > 0 && supScore > (afterTarget?.score ?? 0)) {
        const bestSup = [...supAfter.targets].sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0];
        state = useSupportAbility(state, uid, bestSup.uid);
        onStep?.(state);
      } else if (afterTarget) {
        const afterPreview = previewCombat(state, unit, afterTarget.target);
        const bossLethal = isVipBoss && hasLivingGuards && predictNextTurnDamage(
          state, unit, unit.x, unit.y, enemyEnvelopes,
          Math.max(0, unit.hp - afterPreview.damageToAttacker),
          afterPreview.defenderDies ? afterTarget.target.uid : -1,
        ).lethalNextTurn;
        if (!bossLethal) {
          state = attackUnit(state, uid, afterTarget.target.uid);
          syncEnvelopes(state);
          onStep?.(state);
        }
      } else {
        const postSpecial = tryAiSpecialAbility(state, unit, def, false, false, onStep);
        if (postSpecial !== state) state = postSpecial;
      }
    }
  }
  return state;
}

export function collectEnemyTurnPlayback(state: BattleState, enemyWeights: AiWeights = TRAINED_WEIGHTS): BattleState[] {
  if (state.status !== 'playing' || !isHumanPlayer(state, state.activePlayer)) return [];
  const steps: BattleState[] = [];
  const startPlayer = state.activePlayer;
  let cur = state;
  for (let offset = 1; offset <= cur.numPlayers; offset++) {
    if (cur.status !== 'playing') break;
    const p = (startPlayer + offset) % cur.numPlayers;
    if (p !== startPlayer && !hasFactionPresence(cur, p)) continue;
    cur = startTurnForPlayer(cur, p);
    steps.push(cur);
    if (isHumanPlayer(cur, p)) break;
    cur = executeAiTurnActions(cur, p, enemyWeights, (s) => steps.push(s));
  }
  return steps;
}

export function endPlayerTurn(state: BattleState, enemyWeights: AiWeights = TRAINED_WEIGHTS): BattleState {
  if (state.status !== 'playing' || !isHumanPlayer(state, state.activePlayer)) return state;
  const startPlayer = state.activePlayer;
  let cur = state;
  for (let offset = 1; offset <= cur.numPlayers; offset++) {
    if (cur.status !== 'playing') break;
    const p = (startPlayer + offset) % cur.numPlayers;
    if (p !== startPlayer && !hasFactionPresence(cur, p)) continue;
    cur = startTurnForPlayer(cur, p);
    if (isHumanPlayer(cur, p)) return cur;
    cur = executeAiTurnActions(cur, p, enemyWeights);
  }
  return cur;
}
