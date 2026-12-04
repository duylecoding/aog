import { CURSE_SUPPORT_ABILITIES, GAME_RULES, HEAL_SUPPORT_ABILITIES } from '@/domain/constants';
import { getTerrainDefenseBonusPct, TERRAIN } from '@/domain/terrain';
import type { BattleState, UnitInstance } from '@/domain/types';
import { canUnitHitFlying, getUnitDef, ROLES } from '@/domain/units';
import { computeVisibility } from './fog';
import {
  areAllies, computeWalkingGrid, coordKey, getUnitAt, manhattan,
  reconstructPath, type ReachableMap, type TileCoord,
} from './grid';

/**
 * Returns the unit's effective [minRange, maxRange] from `(fromX, fromY)`.
 * Authentic AoG: Watchtowers grant +1 maxRange to ranged/mage units (maxRange >= 2).
 */
export function getEffectiveRange(
  state: BattleState,
  unit: UnitInstance,
  fromX = unit.x,
  fromY = unit.y,
): { minRange: number; maxRange: number } {
  const def = getUnitDef(unit.defId);
  if (def.maxRange <= 0) return { minRange: 0, maxRange: 0 };
  const onTower =
    fromX >= 0 && fromY >= 0 && fromX < state.w && fromY < state.h &&
    state.terrain[fromY * state.w + fromX] === TERRAIN.TOWER;
  const bonus = onTower && def.maxRange >= 2 ? 1 : 0;
  return { minRange: def.minRange, maxRange: def.maxRange + bonus };
}

export function isTileSmoked(state: BattleState, x: number, y: number): boolean {
  return x >= 0 && y >= 0 && x < state.w && y < state.h && (state.smokeTiles?.[y * state.w + x] ?? 0) > 0;
}

/**
 * Returns true if any intermediate tile strictly between `(fromX, fromY)` and `(targetX, targetY)`
 * is a Mountain, blocking ranged archer line-of-sight.
 */
export function isBlockedByMountain(
  state: BattleState,
  fromX: number,
  fromY: number,
  targetX: number,
  targetY: number,
): boolean {
  const dx = targetX - fromX;
  const dy = targetY - fromY;
  const steps = Math.max(Math.abs(dx), Math.abs(dy)) * 3;
  if (steps <= 1) return false;
  for (let s = 1; s < steps; s++) {
    const t = s / steps;
    const x = Math.round(fromX + dx * t);
    const y = Math.round(fromY + dy * t);
    if ((x === fromX && y === fromY) || (x === targetX && y === targetY)) continue;
    if (x >= 0 && y >= 0 && x < state.w && y < state.h && state.terrain[y * state.w + x] === TERRAIN.MOUNTAIN) {
      return true;
    }
  }
  return false;
}

function canAttackTarget(state: BattleState, attacker: UnitInstance, target: UnitInstance): boolean {
  if (target.hp <= 0 || areAllies(state, target.owner, attacker.owner)) return false;
  const atkDef = getUnitDef(attacker.defId);
  if (atkDef.maxRange <= 0) return false;
  if (getUnitDef(target.defId).role === ROLES.FLYING && !canUnitHitFlying(atkDef)) return false;
  return true;
}

function canStrikeFrom(
  state: BattleState,
  attacker: UnitInstance,
  targetX: number,
  targetY: number,
  fromX: number,
  fromY: number,
): boolean {
  const atkDef = getUnitDef(attacker.defId);
  const { minRange, maxRange } = getEffectiveRange(state, attacker, fromX, fromY);
  if (maxRange <= 0) return false;
  const dist = manhattan(fromX, fromY, targetX, targetY);
  if (dist < minRange || dist > maxRange) return false;
  if ((atkDef.minRange > 1 || dist > 1) && (isTileSmoked(state, fromX, fromY) || isTileSmoked(state, targetX, targetY))) {
    return false;
  }
  if (atkDef.role === ROLES.RANGED && dist > 1 && isBlockedByMountain(state, fromX, fromY, targetX, targetY)) {
    return false;
  }
  return true;
}

/** Returns enemy units attackable by `unit` from `(fromX, fromY)`, enforcing Flying immunity, Entangle, and Smoke Cloud. */
export function getAttackableTargets(
  state: BattleState,
  unit: UnitInstance,
  fromX = unit.x,
  fromY = unit.y,
): UnitInstance[] {
  if (unit.acted || unit.hp <= 0 || (unit.entangledTurns ?? 0) > 0) return [];
  return state.units.filter(
    (target) => canAttackTarget(state, unit, target) && canStrikeFrom(state, unit, target.x, target.y, fromX, fromY),
  );
}

function findBestMoveTileWithContext(
  state: BattleState,
  attacker: UnitInstance,
  targetX: number,
  targetY: number,
  visibility: Uint8Array | null,
  walkGrid: ReachableMap | null,
): TileCoord | null {
  if (attacker.hp <= 0 || attacker.acted || (attacker.entangledTurns ?? 0) > 0) return null;
  if (targetX < 0 || targetY < 0 || targetX >= state.w || targetY >= state.h) return null;
  if (visibility && visibility[targetY * state.w + targetX] === 0) return null;
  const enemy = getUnitAt(state, targetX, targetY);
  if (!enemy || !canAttackTarget(state, attacker, enemy)) return null;

  if (canStrikeFrom(state, attacker, targetX, targetY, attacker.x, attacker.y)) {
    return { x: attacker.x, y: attacker.y };
  }
  if (attacker.moved) return null;

  const grid = walkGrid ?? computeWalkingGrid(state, attacker);
  let best: TileCoord | null = null;
  let bestDef = -1;
  let bestCost = Infinity;

  for (const [key, cost] of grid.costs) {
    const [rx, ry] = key.split(',').map(Number);
    if (getUnitAt(state, rx, ry)) continue;
    if (!canStrikeFrom(state, attacker, targetX, targetY, rx, ry)) continue;
    const defBonus = getTerrainDefenseBonusPct(state.terrain[ry * state.w + rx]);
    if (defBonus > bestDef || (defBonus === bestDef && cost < bestCost)) {
      best = { x: rx, y: ry };
      bestDef = defBonus;
      bestCost = cost;
    } else if (best && defBonus === bestDef && cost === bestCost) {
      if (reconstructPath(grid, rx, ry).length < reconstructPath(grid, best.x, best.y).length) {
        best = { x: rx, y: ry };
      }
    }
  }
  return best;
}

/**
 * Finds the best tile from which `attacker` can attack `(targetX, targetY)` this turn
 * (current tile if already in range, otherwise best reachable unoccupied tile by terrain defense then shortest walk path).
 */
export function findBestMoveTileForAttack(
  state: BattleState,
  attacker: UnitInstance,
  targetX: number,
  targetY: number,
  visibility?: Uint8Array | null,
): TileCoord | null {
  const vis = visibility !== undefined
    ? visibility
    : state.fogEnabled ? computeVisibility(state, state.teams?.[attacker.owner] ?? attacker.owner) : null;
  return findBestMoveTileWithContext(state, attacker, targetX, targetY, vis, null);
}

/** Returns all living visible non-allied enemies reachable via direct attack or move-and-attack. */
export function getMoveAndAttackTargets(
  state: BattleState,
  unit: UnitInstance,
  visibility?: Uint8Array | null,
): UnitInstance[] {
  if (unit.hp <= 0 || unit.acted || (unit.entangledTurns ?? 0) > 0) return [];
  const vis = visibility !== undefined
    ? visibility
    : state.fogEnabled ? computeVisibility(state, state.teams?.[unit.owner] ?? unit.owner) : null;
  const walkGrid = unit.moved ? null : computeWalkingGrid(state, unit);
  return state.units.filter(
    (enemy) =>
      enemy.hp > 0 &&
      !areAllies(state, enemy.owner, unit.owner) &&
      findBestMoveTileWithContext(state, unit, enemy.x, enemy.y, vis, walkGrid) !== null,
  );
}

/**
 * Computes a unit's full next-turn movement + attack threat envelope (for enemy inspection).
 * `moveKeys`: tiles walkable next turn; `attackKeys`: tiles strikeable from current or walkable tiles.
 */
export function computeUnitThreatZone(
  state: BattleState,
  unit: UnitInstance,
): { moveKeys: Set<string>; attackKeys: Set<string> } {
  if (unit.hp <= 0 || (unit.entangledTurns ?? 0) > 0) {
    return { moveKeys: new Set<string>(), attackKeys: new Set<string>() };
  }
  const atkDef = getUnitDef(unit.defId);
  const grid = computeWalkingGrid(state, unit, { ignoreTurnState: true });
  const moveKeys = new Set<string>(grid.costs.keys());
  const attackKeys = new Set<string>();
  const origins: TileCoord[] = [{ x: unit.x, y: unit.y }];
  for (const key of moveKeys) {
    const [x, y] = key.split(',').map(Number);
    origins.push({ x, y });
  }
  for (const o of origins) {
    const { minRange, maxRange } = getEffectiveRange(state, unit, o.x, o.y);
    if (maxRange <= 0) continue;
    const atkSmoked = isTileSmoked(state, o.x, o.y);
    for (let dy = -maxRange; dy <= maxRange; dy++) {
      const rem = maxRange - Math.abs(dy);
      for (let dx = -rem; dx <= rem; dx++) {
        const d = Math.abs(dx) + Math.abs(dy);
        if (d < minRange || d > maxRange) continue;
        const tx = o.x + dx;
        const ty = o.y + dy;
        if (tx < 0 || ty < 0 || tx >= state.w || ty >= state.h) continue;
        if ((atkDef.minRange > 1 || d > 1) && (atkSmoked || isTileSmoked(state, tx, ty))) continue;
        if (atkDef.role === ROLES.RANGED && d > 1 && isBlockedByMountain(state, o.x, o.y, tx, ty)) continue;
        attackKeys.add(coordKey(tx, ty));
      }
    }
  }
  return { moveKeys, attackKeys };
}

/** Returns units targetable by a support unit's heal or curse within support range. */
export function getSupportTargets(state: BattleState, unit: UnitInstance): {
  mode: 'heal' | 'curse' | null;
  targets: UnitInstance[];
} {
  if (unit.acted || unit.hp <= 0 || (unit.entangledTurns ?? 0) > 0) return { mode: null, targets: [] };
  const def = getUnitDef(unit.defId);

  if (HEAL_SUPPORT_ABILITIES.has(def.abilityId)) {
    const targets = state.units.filter(
      (u) =>
        u.hp > 0 &&
        areAllies(state, u.owner, unit.owner) &&
        u.uid !== unit.uid &&
        manhattan(unit.x, unit.y, u.x, u.y) <= GAME_RULES.SUPPORT_ABILITY_RANGE &&
        (u.hp < u.maxHp || !u.blessed),
    );
    return { mode: 'heal', targets };
  }

  if (CURSE_SUPPORT_ABILITIES.has(def.abilityId)) {
    const targets = state.units.filter(
      (u) =>
        u.hp > 0 &&
        !areAllies(state, u.owner, unit.owner) &&
        manhattan(unit.x, unit.y, u.x, u.y) <= GAME_RULES.SUPPORT_ABILITY_RANGE &&
        !u.cursed,
    );
    return { mode: 'curse', targets };
  }

  return { mode: null, targets: [] };
}
