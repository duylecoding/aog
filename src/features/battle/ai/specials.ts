import { ABILITY_ID, GAME_RULES, UNIT_ID } from '@/domain/constants';
import { getMoveCost, TERRAIN } from '@/domain/terrain';
import { getTrinket } from '@/domain/trinkets';
import type { BattleState, UnitDef, UnitInstance } from '@/domain/types';
import { getUnitDef } from '@/domain/units';
import {
  areAllies,
  executeSpecialAction,
  getBreachWallTargets,
  getEquipmentTargets,
  getUnitAt,
  isTileSmoked,
  manhattan,
  useEquipment,
} from '../engine';

const ADJ: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1]];

function nearestEnemyDist(state: BattleState, x: number, y: number, owner: number): number {
  let best = Infinity;
  for (const u of state.units) {
    if (u.hp <= 0 || areAllies(state, u.owner, owner)) continue;
    const d = manhattan(x, y, u.x, u.y);
    if (d < best) best = d;
  }
  return best;
}

/**
 * Evaluates and executes unit special abilities for AI-controlled factions:
 * Cyclops Paralyze, Ogre Shaman Smoke, Siege Wall Breaching, Dwarf Cannon Deploy/Pack,
 * Necromancer Raise Skeleton, and Portal Mage Temp Portal.
 */
export function tryAiSpecialAbility(
  state: BattleState,
  unit: UnitInstance,
  def: UnitDef,
  immediateKills: boolean,
  hasImmediateTarget: boolean,
  onStep?: (next: BattleState) => void,
): BattleState {
  if (unit.acted || (unit.entangledTurns ?? 0) > 0) return state;
  const cd = unit.abilityCooldown ?? 0;

  if (def.abilityId === ABILITY_ID.BOULDER_SMASH && cd === 0 && !immediateKills) {
    const foesIn2 = state.units.filter(
      (u) =>
        u.hp > 0 &&
        !areAllies(state, u.owner, unit.owner) &&
        (u.entangledTurns ?? 0) === 0 &&
        manhattan(unit.x, unit.y, u.x, u.y) <= GAME_RULES.CYCLOPS_PARALYZE_RANGE,
    );
    if (foesIn2.length >= 2) {
      const next = executeSpecialAction(state, unit.uid);
      if (next !== state) { onStep?.(next); return next; }
    }
  }

  if (def.abilityId === ABILITY_ID.SMOKE_CLOUD && cd === 0 && !isTileSmoked(state, unit.x, unit.y)) {
    const rangedFoeNear = state.units.some(
      (u) =>
        u.hp > 0 &&
        !areAllies(state, u.owner, unit.owner) &&
        getUnitDef(u.defId).maxRange >= 2 &&
        manhattan(unit.x, unit.y, u.x, u.y) <= 6,
    );
    if (rangedFoeNear) {
      const next = executeSpecialAction(state, unit.uid, unit.x, unit.y);
      if (next !== state) { onStep?.(next); return next; }
    }
  }

  if (!hasImmediateTarget) {
    const walls = getBreachWallTargets(state, unit);
    if (walls.length > 0) {
      const bestWall = [...walls].sort(
        (a, b) => nearestEnemyDist(state, a.x, a.y, unit.owner) - nearestEnemyDist(state, b.x, b.y, unit.owner),
      )[0];
      if (nearestEnemyDist(state, bestWall.x, bestWall.y, unit.owner) <= 10) {
        const next = executeSpecialAction(state, unit.uid, bestWall.x, bestWall.y);
        if (next !== state) { onStep?.(next); return next; }
      }
    }
  }

  if (unit.defId === UNIT_ID.DWARF_CANNON && !immediateKills) {
    const foeInSiegeRange = state.units.some((u) => {
      if (u.hp <= 0 || areAllies(state, u.owner, unit.owner)) return false;
      const d = manhattan(unit.x, unit.y, u.x, u.y);
      return d >= 2 && d <= 7;
    });
    if (foeInSiegeRange) {
      const next = executeSpecialAction(state, unit.uid);
      if (next !== state) { onStep?.(next); return next; }
    }
  } else if (unit.defId === UNIT_ID.DWARF_CANNON_DEPLOYED && !hasImmediateTarget) {
    const foeNearby = state.units.some((u) => {
      if (u.hp <= 0 || areAllies(state, u.owner, unit.owner)) return false;
      const d = manhattan(unit.x, unit.y, u.x, u.y);
      return d >= 2 && d <= 8;
    });
    if (!foeNearby) {
      const next = executeSpecialAction(state, unit.uid);
      if (next !== state) { onStep?.(next); return next; }
    }
  }

  if (
    (unit.defId === UNIT_ID.NECROMANCER || unit.defId === UNIT_ID.ZEMOUREGAL) &&
    cd === 0 &&
    !immediateKills &&
    (state.gold[unit.owner] ?? 0) >= GAME_RULES.RAISE_SKELETON_COST
  ) {
    const skelDef = getUnitDef(UNIT_ID.SKELETON);
    const spots = ADJ.map(([dx, dy]) => ({ x: unit.x + dx, y: unit.y + dy })).filter(
      (c) =>
        c.x >= 0 &&
        c.y >= 0 &&
        c.x < state.w &&
        c.y < state.h &&
        !getUnitAt(state, c.x, c.y) &&
        getMoveCost(skelDef, state.terrain[c.y * state.w + c.x]) >= 0,
    );
    if (spots.length > 0) {
      spots.sort(
        (a, b) => nearestEnemyDist(state, a.x, a.y, unit.owner) - nearestEnemyDist(state, b.x, b.y, unit.owner),
      );
      const next = executeSpecialAction(state, unit.uid, spots[0].x, spots[0].y);
      if (next !== state) { onStep?.(next); return next; }
    }
  }

  if (unit.defId === UNIT_ID.PORTAL_MAGE && cd === 0 && !state.fixedArmy) {
    const hasNearbyOwnedPortal = state.terrain.some((t, i) => {
      if ((t !== TERRAIN.PORTAL && t !== TERRAIN.TEMP_PORTAL) || state.owners[i] !== unit.owner) return false;
      return manhattan(unit.x, unit.y, i % state.w, Math.floor(i / state.w)) <= 3;
    });
    if (!hasNearbyOwnedPortal) {
      const spots = ADJ.map(([dx, dy]) => ({ x: unit.x + dx, y: unit.y + dy })).filter((c) => {
        if (c.x < 0 || c.y < 0 || c.x >= state.w || c.y >= state.h || getUnitAt(state, c.x, c.y)) return false;
        const t = state.terrain[c.y * state.w + c.x];
        return t === TERRAIN.OPEN || t === TERRAIN.TRACK;
      });
      if (spots.length > 0) {
        const next = executeSpecialAction(state, unit.uid, spots[0].x, spots[0].y);
        if (next !== state) { onStep?.(next); return next; }
      }
    }
  }

  return state;
}

/** Casts high-value ready equipment when the AI is driving Player 0 (AI Turn / sim). */
export function tryAiEquipment(
  state: BattleState,
  playerIdx: number,
  onStep?: (next: BattleState) => void,
): BattleState {
  if (playerIdx !== 0 || state.status !== 'playing') return state;
  let next = state;
  const avail = next.availableEquipment ?? [];
  for (const id of avail) {
    if (next.status !== 'playing') break;
    if (next.usedEquipment?.includes(id)) continue;
    const def = getTrinket(id);
    if (!def || next.turn < def.turnUnlocked) continue;
    const targets = getEquipmentTargets(next, id);
    if (targets.length === 0) continue;

    if (def.targetMode === 'self') {
      const cast = useEquipment(next, id, targets[0].x, targets[0].y);
      if (cast !== next) { next = cast; onStep?.(next); }
      continue;
    }

    if (def.effect === 'fireball' || def.effect === 'fire_shower' || def.effect === 'firestorm' || def.effect === 'earthquake') {
      const rad = def.radius ?? 1;
      let bestCoord = targets[0];
      let bestHits = 0;
      for (const c of targets) {
        const hits = next.units.filter(
          (u) => u.hp > 0 && !areAllies(next, u.owner, 0) && Math.max(Math.abs(u.x - c.x), Math.abs(u.y - c.y)) <= rad,
        ).length;
        if (hits > bestHits) { bestHits = hits; bestCoord = c; }
      }
      if (bestHits >= 2 || (bestHits === 1 && next.turn >= 4)) {
        const cast = useEquipment(next, id, bestCoord.x, bestCoord.y);
        if (cast !== next) { next = cast; onStep?.(next); }
      }
      continue;
    }

    if (def.targetMode === 'enemy') {
      const enemyTargets = targets
        .map((c) => getUnitAt(next, c.x, c.y))
        .filter((u): u is UnitInstance => Boolean(u && u.hp > 0))
        .sort((a, b) => a.hp - b.hp);
      if (enemyTargets.length > 0) {
        const cast = useEquipment(next, id, enemyTargets[0].x, enemyTargets[0].y);
        if (cast !== next) { next = cast; onStep?.(next); }
      }
      continue;
    }

    if (def.effect === 'heal_single' || def.effect === 'heal_aoe' || def.effect === 'cure_heal') {
      const injured = targets
        .map((c) => getUnitAt(next, c.x, c.y))
        .filter((u): u is UnitInstance => Boolean(u && u.hp > 0 && (u.hp <= u.maxHp * 0.65 || u.poisoned || u.cursed)))
        .sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp);
      if (injured.length > 0) {
        const cast = useEquipment(next, id, injured[0].x, injured[0].y);
        if (cast !== next) { next = cast; onStep?.(next); }
      }
    }
  }
  return next;
}
