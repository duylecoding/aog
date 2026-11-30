import { CURSE_SUPPORT_ABILITIES, GAME_RULES, HEAL_SUPPORT_ABILITIES } from '@/domain/constants';
import { TERRAIN } from '@/domain/terrain';
import type { BattleState, UnitInstance } from '@/domain/types';
import { canUnitHitFlying, getUnitDef, ROLES } from '@/domain/units';
import { areAllies, computeWalkingGrid, coordKey, manhattan, type TileCoord } from './grid';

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

/** Returns enemy units attackable by `unit` from `(fromX, fromY)`, enforcing Flying immunity. */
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
 * Computes a unit's full next-turn movement + attack threat envelope (for enemy inspection).
 * `moveKeys`: tiles walkable next turn; `attackKeys`: tiles strikeable from current or walkable tiles.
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

/** Returns units targetable by a support unit's heal or curse within support range. */
export function getSupportTargets(state: BattleState, unit: UnitInstance): {
  mode: 'heal' | 'curse' | null;
  targets: UnitInstance[];
} {
  if (unit.acted || unit.hp <= 0) return { mode: null, targets: [] };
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
