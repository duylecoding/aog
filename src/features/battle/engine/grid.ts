import { GAME_RULES, UNIT_ID } from '@/domain/constants';
import { getMoveCost } from '@/domain/terrain';
import { getTrinket } from '@/domain/trinkets';
import type { BattleState, UnitInstance } from '@/domain/types';
import { getUnitDef, ROLES } from '@/domain/units';

export interface TileCoord {
  x: number;
  y: number;
}

export interface ReachableMap {
  /** Key `${x},${y}` -> movement cost spent to reach */
  costs: Map<string, number>;
  /** Key `${x},${y}` -> parent coordinate for path reconstruction */
  parents: Map<string, TileCoord | null>;
}

const DIRS: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1]];

export function coordKey(x: number, y: number): string {
  return `${x},${y}`;
}

export function manhattan(ax: number, ay: number, bx: number, by: number): number {
  return Math.abs(ax - bx) + Math.abs(ay - by);
}

export function areAllies(state: Pick<BattleState, 'teams'>, ownerA: number, ownerB: number): boolean {
  if (ownerA < 0 || ownerB < 0) return false;
  if (ownerA === ownerB) return true;
  const teamA = state.teams?.[ownerA] ?? ownerA;
  const teamB = state.teams?.[ownerB] ?? ownerB;
  return teamA === teamB;
}

export function getUnitAt(state: BattleState, x: number, y: number): UnitInstance | undefined {
  return state.units.find((u) => u.hp > 0 && u.x === x && u.y === y);
}

/**
 * Computes the exact Dijkstra walking grid centered on `unit`'s current tile `(unit.x, unit.y)`.
 * Authentic AoG: all units (both friendly and enemy) physically block ground movement paths;
 * only Flying units can fly over occupied tiles (still cannot land on them).
 */
export function computeWalkingGrid(
  state: BattleState,
  unit: UnitInstance,
  opts?: { ignoreTurnState?: boolean },
): ReachableMap {
  const costs = new Map<string, number>();
  const parents = new Map<string, TileCoord | null>();

  if ((!opts?.ignoreTurnState && (unit.moved || unit.acted)) || (unit.entangledTurns ?? 0) > 0 || unit.hp <= 0 || unit.defId === UNIT_ID.DWARF_CANNON_DEPLOYED) {
    return { costs, parents };
  }

  const def = getUnitDef(unit.defId);
  const trinket = getTrinket(unit.trinket);
  const speedBonus = (trinket?.moveBonus ?? 0) + (unit.speedBoost ? GAME_RULES.SPEED_BOOST_BONUS : 0);
  const budget = (def.speed + speedBonus) * GAME_RULES.MOVE_COST_SCALE;
  if (budget <= 0) return { costs, parents };

  const startKey = coordKey(unit.x, unit.y);
  costs.set(startKey, 0);
  parents.set(startKey, null);

  const queue: { x: number; y: number; cost: number }[] = [{ x: unit.x, y: unit.y, cost: 0 }];
  while (queue.length > 0) {
    let bestIdx = 0;
    for (let i = 1; i < queue.length; i++) {
      if (queue[i].cost < queue[bestIdx].cost) bestIdx = i;
    }
    const cur = queue.splice(bestIdx, 1)[0];
    const curKey = coordKey(cur.x, cur.y);
    if (cur.cost > (costs.get(curKey) ?? Infinity)) continue;

    for (const [dx, dy] of DIRS) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (nx < 0 || ny < 0 || nx >= state.w || ny >= state.h) continue;

      const stepCost = getMoveCost(def, state.terrain[ny * state.w + nx], unit.trinket);
      if (stepCost < 0) continue;

      const occupant = getUnitAt(state, nx, ny);
      if (occupant && def.role !== ROLES.FLYING) continue;

      const nextCost = cur.cost + stepCost;
      if (nextCost > budget) continue;

      const nk = coordKey(nx, ny);
      if (nextCost < (costs.get(nk) ?? Infinity)) {
        costs.set(nk, nextCost);
        parents.set(nk, { x: cur.x, y: cur.y });
        queue.push({ x: nx, y: ny, cost: nextCost });
      }
    }
  }

  costs.delete(startKey);
  for (const other of state.units) {
    if (other.hp > 0 && other.uid !== unit.uid) costs.delete(coordKey(other.x, other.y));
  }
  return { costs, parents };
}

export function getReachableTiles(state: BattleState, unit: UnitInstance): TileCoord[] {
  const grid = computeWalkingGrid(state, unit);
  return [...grid.costs.keys()].map((k) => {
    const [x, y] = k.split(',').map(Number);
    return { x, y };
  });
}

export function reconstructPath(reachable: ReachableMap, targetX: number, targetY: number): TileCoord[] {
  const key = coordKey(targetX, targetY);
  if (!reachable.costs.has(key)) return [];
  const path: TileCoord[] = [];
  let cur: TileCoord | null | undefined = { x: targetX, y: targetY };
  while (cur) {
    path.push(cur);
    cur = reachable.parents.get(coordKey(cur.x, cur.y));
  }
  path.reverse();
  return path;
}

/** Returns true when a living enemy occupies the portal tile `(px, py)`, blocking summoning. */
export function isPortalContested(state: BattleState, px: number, py: number, portalOwner?: number): boolean {
  const owner = portalOwner ?? state.owners[py * state.w + px];
  if (owner < 0) return false;
  const occ = getUnitAt(state, px, py);
  return Boolean(occ && !areAllies(state, occ.owner, owner));
}

/** Finds free tiles on or adjacent to a portal where a newly summoned unit can spawn. */
export function getPortalSpawnTiles(state: BattleState, px: number, py: number, defId: number): TileCoord[] {
  if (isPortalContested(state, px, py)) return [];
  const def = getUnitDef(defId);
  const candidates: TileCoord[] = [
    { x: px, y: py },
    { x: px + 1, y: py },
    { x: px - 1, y: py },
    { x: px, y: py + 1 },
    { x: px, y: py - 1 },
  ];
  return candidates.filter((c) => {
    if (c.x < 0 || c.y < 0 || c.x >= state.w || c.y >= state.h) return false;
    if (getUnitAt(state, c.x, c.y)) return false;
    return getMoveCost(def, state.terrain[c.y * state.w + c.x]) >= 0;
  });
}
