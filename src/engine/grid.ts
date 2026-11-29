import { getMoveCost, TERRAIN } from '../data/terrain';
import { getTrinket } from '../data/trinkets';
import { canUnitHitFlying, getUnitDef, ROLES } from '../data/units';
import type { BattleState, UnitInstance } from '../types/game';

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

const DIRS: [number, number][] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

export function coordKey(x: number, y: number): string {
  return `${x},${y}`;
}

export function manhattan(ax: number, ay: number, bx: number, by: number): number {
  return Math.abs(ax - bx) + Math.abs(ay - by);
}

export function areAllies(
  state: Pick<BattleState, 'teams'>,
  ownerA: number,
  ownerB: number,
): boolean {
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
 * Allies can be passed through (not stopped on); enemies block movement; terrain costs follow AoG gm.h.
 */
export function computeWalkingGrid(
  state: BattleState,
  unit: UnitInstance,
  opts?: { ignoreTurnState?: boolean },
): ReachableMap {
  const costs = new Map<string, number>();
  const parents = new Map<string, TileCoord | null>();

  // Deployed Dwarf Cannon (75) is immobile artillery
  if ((!opts?.ignoreTurnState && (unit.moved || unit.acted)) || unit.hp <= 0 || unit.defId === 75) {
    return { costs, parents };
  }

  const def = getUnitDef(unit.defId);
  const trinket = getTrinket(unit.trinket);
  const budget = (def.speed + (trinket?.moveBonus ?? 0)) * 3;
  if (budget <= 0) return { costs, parents };

  const startKey = coordKey(unit.x, unit.y);
  costs.set(startKey, 0);
  parents.set(startKey, null);

  // Small binary/array priority queue (maps are <= 40x40, budget <= 33)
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

      const terrainType = state.terrain[ny * state.w + nx];
      const stepCost = getMoveCost(def, terrainType);
      if (stepCost < 0) continue;

      const occupant = getUnitAt(state, nx, ny);
      if (occupant && !areAllies(state, occupant.owner, unit.owner)) continue; // enemies block movement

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

  // Remove tiles occupied by other friendly units (can pass through, cannot land on) and start tile
  costs.delete(startKey);
  for (const other of state.units) {
    if (other.hp > 0 && other.uid !== unit.uid) {
      costs.delete(coordKey(other.x, other.y));
    }
  }

  return { costs, parents };
}

export function reconstructPath(
  reachable: ReachableMap,
  targetX: number,
  targetY: number,
): TileCoord[] {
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

/**
 * Returns enemy units attackable by `unit` from its current position `(fromX, fromY)`.
 */
export function getAttackableTargets(
  state: BattleState,
  unit: UnitInstance,
  fromX = unit.x,
  fromY = unit.y,
): UnitInstance[] {
  if (unit.acted || unit.hp <= 0) return [];
  const atkDef = getUnitDef(unit.defId);
  const { minRange, maxRange } = getEffectiveRange(state, unit, fromX, fromY);
  if (maxRange <= 0) return [];

  return state.units.filter((target) => {
    if (target.hp <= 0 || areAllies(state, target.owner, unit.owner)) return false;
    const defDef = getUnitDef(target.defId);
    if (defDef.role === ROLES.FLYING && !canUnitHitFlying(atkDef)) return false;
    const dist = manhattan(fromX, fromY, target.x, target.y);
    return dist >= minRange && dist <= maxRange;
  });
}

/**
 * Computes a unit's full next-turn movement + attack threat envelope (for enemy inspection!).
 * `moveKeys`: tiles the unit can walk to next turn; `attackKeys`: tiles it can strike from its
 * current position or any walkable destination next turn (including Watchtower +1 range).
 */
export function computeUnitThreatZone(
  state: BattleState,
  unit: UnitInstance,
): { moveKeys: Set<string>; attackKeys: Set<string> } {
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
    for (let dy = -maxRange; dy <= maxRange; dy++) {
      const rem = maxRange - Math.abs(dy);
      for (let dx = -rem; dx <= rem; dx++) {
        const d = Math.abs(dx) + Math.abs(dy);
        if (d < minRange || d > maxRange) continue;
        const tx = o.x + dx;
        const ty = o.y + dy;
        if (tx >= 0 && ty >= 0 && tx < state.w && ty < state.h) {
          attackKeys.add(coordKey(tx, ty));
        }
      }
    }
  }
  return { moveKeys, attackKeys };
}

/**
 * Returns units targetable by a support unit's heal (adjacent injured ally) or curse (enemy within range 2).
 */
export function getSupportTargets(state: BattleState, unit: UnitInstance): {
  mode: 'heal' | 'curse' | null;
  targets: UnitInstance[];
} {
  if (unit.acted || unit.hp <= 0) return { mode: null, targets: [] };
  const def = getUnitDef(unit.defId);

  if ([0, 1, 5, 16, 22].includes(def.abilityId)) {
    const targets = state.units.filter(
      (u) =>
        u.hp > 0 &&
        areAllies(state, u.owner, unit.owner) &&
        u.uid !== unit.uid &&
        manhattan(unit.x, unit.y, u.x, u.y) <= 2 &&
        (u.hp < u.maxHp || !u.blessed),
    );
    return { mode: 'heal', targets };
  }

  if ([2, 3].includes(def.abilityId)) {
    const targets = state.units.filter(
      (u) =>
        u.hp > 0 &&
        !areAllies(state, u.owner, unit.owner) &&
        manhattan(unit.x, unit.y, u.x, u.y) <= 2 &&
        !u.cursed,
    );
    return { mode: 'curse', targets };
  }

  return { mode: null, targets: [] };
}

/**
 * Finds free tiles adjacent to (or directly on) a portal where a newly summoned unit can spawn.
 */
export function getPortalSpawnTiles(state: BattleState, px: number, py: number, defId: number): TileCoord[] {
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
