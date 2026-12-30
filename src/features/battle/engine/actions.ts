import { ABILITY_ID, GAME_RULES, GOD_ID } from '@/domain/constants';
import { getGodInfo } from '@/domain/gods';
import { getMoveCost, TERRAIN } from '@/domain/terrain';
import type { BattleState, UnitFacing, UnitInstance } from '@/domain/types';
import { getUnitDef } from '@/domain/units';
import { applySupportAbility, executeSpecialAction, getAvailableSpecialActions, getBreachWallTargets } from './abilities';
import { addBattleEvent, applyCaptureStructure, canCaptureHere } from './capture';
import { resolveAttackUnit } from './combat-effects';
import { getEquipmentTargets, useEquipment } from './equipment';
import { computeVisibility } from './fog';
import { areAllies, computeWalkingGrid, coordKey, getPortalSpawnTiles, getUnitAt, isPortalContested, manhattan, reconstructPath } from './grid';
import { applySummonRankUp, canSummonUnitByRank } from './ranks';
import { evaluateOutcome, facingFromDelta, isHumanPlayer } from './state';
import { findBestMoveTileForAttack, getAttackableTargets, getSupportTargets } from './targeting';
import { applyAuthenticTurnStart } from './turn-effects';

export function moveUnit(state: BattleState, uid: number, tx: number, ty: number): BattleState {
  const unit = state.units.find((u) => u.uid === uid && u.hp > 0);
  if (!unit || unit.owner !== state.activePlayer || unit.moved || unit.acted || (unit.entangledTurns ?? 0) > 0) return state;
  const grid = computeWalkingGrid(state, unit);
  if (!grid.costs.has(coordKey(tx, ty))) return state;
  const walkPath = reconstructPath(grid, tx, ty);

  const snapshot = isHumanPlayer(state, state.activePlayer) ? { ...state, undoSnapshot: null } : null;
  const oldIdx = unit.y * state.w + unit.x;
  const captureHp = { ...(state.captureHp ?? {}) };
  if (captureHp[oldIdx] !== undefined) delete captureHp[oldIdx];

  const unitDef = getUnitDef(unit.defId);
  let terrain = state.terrain;
  let flattenedCount = 0;
  if (unitDef.abilityId === ABILITY_ID.EARTHSHAKER) {
    for (const step of walkPath) {
      const idx = step.y * state.w + step.x;
      if (terrain[idx] !== TERRAIN.MOUNTAIN) continue;
      if (terrain === state.terrain) terrain = [...state.terrain];
      terrain[idx] = TERRAIN.OPEN;
      flattenedCount++;
    }
  }
  const lastStepFrom = walkPath.length >= 2 ? walkPath[walkPath.length - 2] : { x: unit.x, y: unit.y };
  const nextFacing = facingFromDelta(lastStepFrom.x, lastStepFrom.y, tx, ty, unit.facing ?? 'se');
  const movedUnit: UnitInstance = { ...unit, x: tx, y: ty, moved: true, facing: nextFacing };
  let next: BattleState = {
    ...state, terrain, captureHp, selectedPortal: null, undoSnapshot: snapshot,
    units: state.units.map((u) => (u.uid === uid ? movedUnit : u)),
    lastAction: { type: 'move', fromX: unit.x, fromY: unit.y, toX: tx, toY: ty, ts: Date.now() },
    activeWalk: walkPath.length >= 2 ? { uid, path: walkPath, startedAt: Date.now() } : null,
  };
  if (flattenedCount > 0) next = addBattleEvent(next, `${unit.name || unitDef.name} flattened ${flattenedCount} Mountain${flattenedCount > 1 ? 's' : ''}!`, { x: tx, y: ty, text: 'SMASH!', kind: 'buff' });
  const canFollowUp =
    getAttackableTargets(next, movedUnit).length > 0 ||
    getSupportTargets(next, movedUnit).targets.length > 0 ||
    getAvailableSpecialActions(next, movedUnit).length > 0;
  if (!canFollowUp) next = { ...next, units: next.units.map((u) => (u.uid === uid ? { ...u, acted: true } : u)), selectedUid: null };
  return evaluateOutcome(next);
}

export function captureStructure(state: BattleState, uid: number, opts?: { allowActed?: boolean }): BattleState {
  return evaluateOutcome(applyCaptureStructure(state, uid, opts));
}

export function autoCapturePendingForPlayer(state: BattleState, playerIdx: number): BattleState {
  if (state.status !== 'playing' || state.activePlayer !== playerIdx) return state;
  let next = state;
  for (const u of next.units) {
    if (next.status !== 'playing') break;
    if (u.hp > 0 && u.owner === playerIdx && canCaptureHere(next, u, true)) next = captureStructure(next, u.uid, { allowActed: true });
  }
  return next;
}

export function attackUnit(state: BattleState, attackerUid: number, defenderUid: number): BattleState {
  return resolveAttackUnit(state, attackerUid, defenderUid);
}

export function useSupportAbility(state: BattleState, actorUid: number, targetUid: number): BattleState {
  return applySupportAbility(state, actorUid, targetUid);
}

export function summonUnitAtPortal(state: BattleState, px: number, py: number, defId: number): BattleState {
  if (state.fixedArmy) return state;
  const p = state.activePlayer;
  const idx = py * state.w + px;
  const tile = state.terrain[idx];
  if ((tile !== TERRAIN.PORTAL && tile !== TERRAIN.TEMP_PORTAL) || state.owners[idx] !== p) return state;
  if (isPortalContested(state, px, py, p)) return state;
  const def = getUnitDef(defId);
  if (!canSummonUnitByRank(state, p, defId)) return state;
  const spawns = getPortalSpawnTiles(state, px, py, defId);
  if (state.gold[p] < def.cost || spawns.length === 0) return state;

  const spot = spawns[0];
  let nearest: UnitInstance | null = null;
  let bestDist = Infinity;
  for (const o of state.units) {
    if (o.hp <= 0 || areAllies(state, o.owner, p)) continue;
    const d = manhattan(spot.x, spot.y, o.x, o.y);
    if (d < bestDist) { bestDist = d; nearest = o; }
  }
  const fallbackFace: UnitFacing = facingFromDelta(px, py, spot.x, spot.y, areAllies(state, p, 0) ? 'ne' : 'sw');
  const facing = nearest ? facingFromDelta(spot.x, spot.y, nearest.x, nearest.y, fallbackFace) : fallbackFace;

  const gold = [...state.gold];
  gold[p] -= def.cost;
  const roster = p === 0 ? state.playerRoster : state.enemyRosters[p];
  const { nextRanks, rankedUpTo } = applySummonRankUp(state.factionRanks, p, defId, roster);
  const newUnit: UnitInstance = {
    uid: state.nextUid, defId, owner: p, x: spot.x, y: spot.y, hp: def.maxStr, maxHp: def.maxStr,
    moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false, abilityCooldown: 0, facing,
  };
  const rankNote = rankedUpTo ? ` (${getGodInfo(def.god).name} Ranked Up → Lv ${rankedUpTo}!)` : '';
  return addBattleEvent(
    { ...state, gold, factionRanks: nextRanks, nextUid: state.nextUid + 1, units: [...state.units, newUnit], selectedPortal: null, selectedUid: isHumanPlayer(state, p) ? newUnit.uid : null, undoSnapshot: null, activeWalk: null, lastAction: { type: 'summon', fromX: px, fromY: py, toX: spot.x, toY: spot.y, ts: Date.now() } },
    `${state.factionNames[p] || 'Army'} summoned ${def.name}.${rankNote}`,
    { x: spot.x, y: spot.y, text: rankedUpTo ? `RANK ${rankedUpTo}!` : `-${def.cost}★`, kind: rankedUpTo ? 'buff' : 'gold' },
  );
}

export function castGodPower(state: BattleState): BattleState {
  const p = state.activePlayer;
  if (state.status !== 'playing' || state.godPower < GAME_RULES.MAX_GOD_POWER) return state;
  const god = getGodInfo(state.godId);
  const gold = [...state.gold];
  if (state.godId === GOD_ID.GUTHIX) gold[p] = (gold[p] ?? 0) + 150;
  let refreshedOne = false;
  const units = state.units.map((u) => {
    if (u.hp <= 0) return u;
    if (areAllies(state, u.owner, p)) {
      const heal = state.godId === GOD_ID.GUTHIX ? 6 : state.godId === GOD_ID.SARADOMIN ? 5 : 4;
      const refresh = state.godId === GOD_ID.BANDOS && !refreshedOne && u.acted && u.owner === p;
      if (refresh) refreshedOne = true;
      return { ...u, hp: Math.min(u.maxHp, u.hp + heal), blessed: true, cursed: false, poisoned: false, moved: refresh ? false : u.moved, acted: refresh ? false : u.acted };
    }
    if (state.godId === GOD_ID.ZAMORAK) return { ...u, hp: Math.max(1, u.hp - 4) };
    return state.godId === GOD_ID.MENAPHOS ? { ...u, cursed: true } : u;
  });
  return addBattleEvent({ ...state, units, gold, godPower: 0, undoSnapshot: null, activeWalk: null }, `God Power unleashed: ${god.powerName}!`);
}

export function startTurnForPlayer(state: BattleState, nextPlayer: number): BattleState {
  return applyAuthenticTurnStart(state, nextPlayer);
}

export function selectTile(state: BattleState, x: number, y: number): BattleState {
  const p = state.activePlayer;
  if (state.status !== 'playing' || !isHumanPlayer(state, p) || x < 0 || y < 0 || x >= state.w || y >= state.h) return state;
  if (state.selectedEquipmentId != null) {
    if (getEquipmentTargets(state, state.selectedEquipmentId).some((t) => t.x === x && t.y === y)) {
      return useEquipment(state, state.selectedEquipmentId, x, y);
    }
    state = { ...state, selectedEquipmentId: null };
  }
  const rawClicked = getUnitAt(state, x, y);
  const vis = state.fogEnabled ? computeVisibility(state, state.teams?.[p] ?? p) : null;
  const clickedUnit = rawClicked && (!vis || areAllies(state, rawClicked.owner, p) || vis[y * state.w + x] === 1) ? rawClicked : undefined;
  const selected = state.selectedUid !== null ? state.units.find((u) => u.uid === state.selectedUid && u.hp > 0) : undefined;

  if (selected && selected.owner === p) {
    if (clickedUnit && !areAllies(state, clickedUnit.owner, p)) {
      const moveTile = findBestMoveTileForAttack(state, selected, clickedUnit.x, clickedUnit.y);
      if (moveTile) {
        if (moveTile.x !== selected.x || moveTile.y !== selected.y) {
          const moved = moveUnit(state, selected.uid, moveTile.x, moveTile.y);
          const attacked = attackUnit(moved, selected.uid, clickedUnit.uid);
          if (!moved.activeWalk || moved.activeWalk.path.length < 2) return attacked;
          const walkDelayMs = (moved.activeWalk.path.length - 1) * 115;
          const prevFloatIds = new Set(moved.floating.map((f) => f.id));
          return {
            ...attacked,
            activeWalk: moved.activeWalk,
            lastAction: attacked.lastAction ? { ...attacked.lastAction, ts: moved.activeWalk.startedAt + walkDelayMs } : null,
            floating: attacked.floating.map((f) => (prevFloatIds.has(f.id) ? f : { ...f, createdAt: moved.activeWalk!.startedAt + walkDelayMs })),
          };
        }
        return attackUnit(state, selected.uid, clickedUnit.uid);
      }
      const sup = getSupportTargets(state, selected);
      if (sup.mode === 'curse' && sup.targets.some((t) => t.uid === clickedUnit.uid)) return useSupportAbility(state, selected.uid, clickedUnit.uid);
    }
    if (clickedUnit && areAllies(state, clickedUnit.owner, p) && clickedUnit.uid !== selected.uid) {
      const sup = getSupportTargets(state, selected);
      if (sup.mode === 'heal' && sup.targets.some((t) => t.uid === clickedUnit.uid)) return useSupportAbility(state, selected.uid, clickedUnit.uid);
    }
    const idx = y * state.w + x;
    if (!clickedUnit && !selected.acted && state.terrain[idx] === TERRAIN.WALL && getMoveCost(getUnitDef(selected.defId), TERRAIN.WALL, selected.trinket) < 0 && getBreachWallTargets(state, selected).some((t) => t.x === x && t.y === y)) {
      return executeSpecialAction(state, selected.uid, x, y);
    }
    if (!clickedUnit && !selected.moved && !selected.acted && computeWalkingGrid(state, selected).costs.has(coordKey(x, y))) {
      return moveUnit(state, selected.uid, x, y);
    }
  }
  const idx = y * state.w + x;
  const isOwnedPortal = !state.fixedArmy && (state.terrain[idx] === TERRAIN.PORTAL || state.terrain[idx] === TERRAIN.TEMP_PORTAL) && state.owners[idx] === p;
  if (clickedUnit) {
    if (selected?.uid === clickedUnit.uid) {
      return { ...state, selectedUid: null, selectedPortal: null, activeWalk: null };
    }
    return { ...state, selectedUid: clickedUnit.uid, selectedPortal: null, activeWalk: null };
  }
  if (isOwnedPortal) {
    return { ...state, selectedUid: null, selectedPortal: { x, y }, activeWalk: null };
  }
  return { ...state, selectedUid: null, selectedPortal: null, activeWalk: null };
}
