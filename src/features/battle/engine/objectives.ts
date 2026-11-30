import { CAPTURABLE_TERRAINS, TERRAIN } from '@/domain/terrain';
import type { BattleState, MissionDef, MissionObjective, UnitInstance } from '@/domain/types';
import { getUnitDef, UNIT_FLAGS } from '@/domain/units';
import { areAllies } from './grid';

/** Infers the appropriate objective for missions without an explicit `mission.objective`. */
export function resolveMissionObjective(
  mission: MissionDef,
  units: UnitInstance[],
  terrain: number[],
  owners: number[],
  teams: number[],
): MissionObjective {
  if (mission.objective) return mission.objective;
  const isEnemy = (o: number) => o >= 0 && (teams[o] ?? o) !== (teams[0] ?? 0);
  const hasEnemyBoss = units.some((u) => isEnemy(u.owner) && (u.flags & UNIT_FLAGS.OBJECTIVE) !== 0);
  if (hasEnemyBoss) return { kind: 'defeat_boss' };
  const hasEnemyPortal = terrain.some((t, i) => t === TERRAIN.PORTAL && isEnemy(owners[i]));
  if (hasEnemyPortal) return { kind: 'capture_portal' };
  return { kind: 'eliminate_all' };
}

/** Counts structures of `terrainType` (or any capturable structure when null) owned by Player 0's team. */
export function countOwnedStructures(state: Pick<BattleState, 'terrain' | 'owners' | 'teams'>, terrainType: number | null): number {
  let count = 0;
  for (let i = 0; i < state.terrain.length; i++) {
    const t = state.terrain[i];
    const matches = terrainType === null ? CAPTURABLE_TERRAINS.has(t) : t === terrainType;
    if (matches && state.owners[i] >= 0 && areAllies(state, state.owners[i], 0)) count++;
  }
  return count;
}

/** Returns tile indices of structures that are active capture objectives for Player 0 (for map beacons!). */
export function getObjectiveStructureTiles(state: BattleState): number[] {
  const tiles: number[] = [];
  const obj = state.objective;
  if (!obj) return tiles;
  for (let i = 0; i < state.terrain.length; i++) {
    const t = state.terrain[i];
    const own = state.owners[i];
    const alreadyOwned = own >= 0 && areAllies(state, own, 0);
    if (alreadyOwned) continue;
    if (obj.kind === 'capture_portal' && t === TERRAIN.PORTAL && own >= 0) {
      tiles.push(i);
    } else if (obj.kind === 'capture_structures' && t === obj.terrain) {
      tiles.push(i);
    } else if (obj.kind === 'dominate' && CAPTURABLE_TERRAINS.has(t)) {
      tiles.push(i);
    }
  }
  return tiles;
}

/** Produces live, progress-tracked objective text for the Battle HUD. */
export function formatObjectiveText(
  state: Pick<BattleState, 'units' | 'terrain' | 'owners' | 'teams' | 'objective'>,
): string {
  const isEnemy = (o: number) => o >= 0 && !areAllies(state, o, 0);
  const alive = state.units.filter((u) => u.hp > 0);
  const obj = state.objective ?? { kind: 'eliminate_all' as const };

  let main = '';
  if (obj.kind === 'defeat_boss') {
    const leaders = alive.filter((u) => isEnemy(u.owner) && (u.flags & UNIT_FLAGS.OBJECTIVE) !== 0);
    if (leaders.length === 1) main = `Defeat ${leaders[0].name || getUnitDef(leaders[0].defId).name}.`;
    else if (leaders.length > 1) main = `Defeat ${leaders.map((l) => l.name || getUnitDef(l.defId).name).join(' & ')} (${leaders.length} left).`;
    else main = 'Enemy commander defeated!';
  } else if (obj.kind === 'capture_portal') {
    const enemyPortals = state.terrain.filter((t, i) => t === TERRAIN.PORTAL && isEnemy(state.owners[i])).length;
    main = enemyPortals > 0
      ? `Capture ${enemyPortals === 1 ? 'the Enemy Portal' : `all ${enemyPortals} Enemy Portals`} (or rout all enemies).`
      : 'All Enemy Portals captured!';
  } else if (obj.kind === 'capture_structures') {
    const held = countOwnedStructures(state, obj.terrain);
    main = `Capture ${obj.label} (${Math.min(held, obj.count)}/${obj.count} held).`;
  } else if (obj.kind === 'dominate') {
    const held = countOwnedStructures(state, null);
    main = `Control ${obj.targetCount} structures simultaneously (${Math.min(held, obj.targetCount)}/${obj.targetCount} held).`;
  } else {
    const remaining = alive.filter((u) => isEnemy(u.owner)).length;
    main = `Eliminate all enemy forces (${remaining} remaining).`;
  }

  const p0Vips = state.units.filter((u) => u.owner === 0 && (u.flags & UNIT_FLAGS.OBJECTIVE) !== 0);
  if (p0Vips.length === 1) main += ` Keep ${p0Vips[0].name || getUnitDef(p0Vips[0].defId).name} alive.`;
  else if (p0Vips.length > 1) main += ` Protect your ${p0Vips.length} Commanders.`;
  return main;
}

/** Evaluates victory/defeat against the mission's objective type + VIP protection + total rout fallback. */
export function checkMissionOutcome(state: BattleState): { status: 'playing' | 'victory' | 'defeat'; reason?: string } {
  const alive = state.units.filter((u) => u.hp > 0);
  const p0Units = alive.filter((u) => u.owner === 0);
  const p0Portals = state.terrain.filter((t, i) => (t === TERRAIN.PORTAL || t === TERRAIN.TEMP_PORTAL) && state.owners[i] === 0);
  if (p0Units.length === 0 && (state.fixedArmy || p0Portals.length === 0 || state.gold[0] < 50)) {
    return { status: 'defeat', reason: 'Defeat — your forces have fallen.' };
  }

  // VIP Hero protection: if Player 0 started with an OBJECTIVE unit and all VIP heroes died -> Defeat!
  const hadP0Vip = state.units.some((u) => u.owner === 0 && (u.flags & UNIT_FLAGS.OBJECTIVE) !== 0);
  const aliveP0Vip = alive.some((u) => u.owner === 0 && (u.flags & UNIT_FLAGS.OBJECTIVE) !== 0);
  if (hadP0Vip && !aliveP0Vip) {
    return { status: 'defeat', reason: 'Defeat — your commander has fallen!' };
  }

  const isEnemy = (o: number) => o >= 0 && !areAllies(state, o, 0);
  const enemyUnits = alive.filter((u) => isEnemy(u.owner));
  const enemyPortals = state.terrain.filter((t, i) => t === TERRAIN.PORTAL && isEnemy(state.owners[i]));
  const obj = state.objective ?? { kind: 'eliminate_all' as const };

  if (obj.kind === 'defeat_boss') {
    const hadBoss = state.units.some((u) => isEnemy(u.owner) && (u.flags & UNIT_FLAGS.OBJECTIVE) !== 0);
    const aliveBoss = alive.some((u) => isEnemy(u.owner) && (u.flags & UNIT_FLAGS.OBJECTIVE) !== 0);
    if (hadBoss && !aliveBoss) return { status: 'victory', reason: 'Victory! Enemy commander defeated.' };
  } else if (obj.kind === 'capture_portal') {
    if (enemyPortals.length === 0) return { status: 'victory', reason: 'Victory! Enemy Summoning Portal captured!' };
  } else if (obj.kind === 'capture_structures') {
    if (countOwnedStructures(state, obj.terrain) >= obj.count) {
      return { status: 'victory', reason: `Victory! Captured ${obj.label}!` };
    }
  } else if (obj.kind === 'dominate') {
    if (countOwnedStructures(state, null) >= obj.targetCount) {
      return { status: 'victory', reason: `Victory! Territory dominated (${obj.targetCount} structures held)!` };
    }
  }

  // Fallback: completely wiping out all enemy units & portals always wins
  if ((enemyUnits.length === 0 && enemyPortals.length === 0) || (obj.kind !== 'capture_portal' && enemyUnits.length === 0)) {
    return { status: 'victory', reason: 'Victory! All enemy forces routed.' };
  }
  return { status: 'playing' };
}
