import { MOD_FLAGS } from '@/domain/constants';
import { CAPTURABLE_TERRAINS, TERRAIN, TERRAIN_NAMES } from '@/domain/terrain';
import type { BattleState, MissionDef, MissionObjective, UnitInstance } from '@/domain/types';
import { getUnitDef, UNIT_FLAGS } from '@/domain/units';
import { getPlayerManaIncome } from './capture';
import { areAllies, isPortalContested } from './grid';
import { canSummonUnitByRank } from './ranks';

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
  const hasEnemyPortal = terrain.some((t, i) => (t === TERRAIN.PORTAL || t === TERRAIN.TEMP_PORTAL) && isEnemy(owners[i]));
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

function getObjectiveStructureMods(
  state: Pick<BattleState, 'terrain'> & { w?: number; mods?: BattleState['mods'] },
  terrainType: number | null,
): { idx: number; name?: string }[] {
  const out: { idx: number; name?: string }[] = [];
  if (!state.w || !state.mods?.length) return out;
  const seen = new Set<number>();
  for (const m of state.mods) {
    if ((m.mf & MOD_FLAGS.OBJECTIVE) === 0 || m.x < 0 || m.y < 0 || m.x >= state.w) continue;
    const idx = m.y * state.w + m.x;
    if (idx < 0 || idx >= state.terrain.length || seen.has(idx)) continue;
    const t = state.terrain[idx];
    const matches = terrainType === null ? CAPTURABLE_TERRAINS.has(t) : t === terrainType;
    if (matches) {
      seen.add(idx);
      out.push({ idx, name: m.name });
    }
  }
  return out;
}

function getObjectiveStructureTileSet(
  state: Pick<BattleState, 'terrain'> & { w?: number; mods?: BattleState['mods'] },
  terrainType: number | null,
): Set<number> {
  return new Set(getObjectiveStructureMods(state, terrainType).map((m) => m.idx));
}

function countCaptureObjectiveHeld(
  state: Pick<BattleState, 'terrain' | 'owners' | 'teams'> & { w?: number; mods?: BattleState['mods'] },
  terrainType: number,
): number {
  const objSet = getObjectiveStructureTileSet(state, terrainType);
  if (objSet.size === 0) return countOwnedStructures(state, terrainType);
  let count = 0;
  for (const idx of objSet) {
    if (state.owners[idx] >= 0 && areAllies(state, state.owners[idx], 0)) count++;
  }
  return count;
}

/** Returns tile indices of structures that are active capture objectives for Player 0 (for map beacons!). */
export function getObjectiveStructureTiles(state: BattleState): number[] {
  const tiles: number[] = [];
  const obj = state.objective;
  if (!obj) return tiles;
  const capObjSet = obj.kind === 'capture_structures' ? getObjectiveStructureTileSet(state, obj.terrain) : null;
  const bossObjSet = obj.kind === 'defeat_boss' ? getObjectiveStructureTileSet(state, null) : null;
  for (let i = 0; i < state.terrain.length; i++) {
    const t = state.terrain[i];
    const own = state.owners[i];
    const alreadyOwned = own >= 0 && areAllies(state, own, 0);
    if (alreadyOwned) continue;
    if (obj.kind === 'capture_portal' && (t === TERRAIN.PORTAL || t === TERRAIN.TEMP_PORTAL) && own >= 0) {
      tiles.push(i);
    } else if (obj.kind === 'capture_structures' && (capObjSet && capObjSet.size > 0 ? capObjSet.has(i) : t === obj.terrain)) {
      tiles.push(i);
    } else if (obj.kind === 'defeat_boss' && bossObjSet?.has(i)) {
      tiles.push(i);
    } else if (obj.kind === 'dominate' && CAPTURABLE_TERRAINS.has(t)) {
      tiles.push(i);
    }
  }
  return tiles;
}

/** Produces live, progress-tracked objective text for the Battle HUD. */
export function formatObjectiveText(
  state: Pick<BattleState, 'units' | 'terrain' | 'owners' | 'teams' | 'objective'> & { w?: number; mods?: BattleState['mods'] },
): string {
  const isEnemy = (o: number) => o >= 0 && !areAllies(state, o, 0);
  const alive = state.units.filter((u) => u.hp > 0);
  const obj = state.objective ?? { kind: 'eliminate_all' as const };

  let main = '';
  if (obj.kind === 'defeat_boss') {
    const leaders = alive.filter((u) => isEnemy(u.owner) && (u.flags & UNIT_FLAGS.OBJECTIVE) !== 0);
    const altStructures = getObjectiveStructureMods(state, null);
    const altSuffix = altStructures.length > 0
      ? ` (or capture ${altStructures.map((s) => s.name || TERRAIN_NAMES[state.terrain[s.idx]] || 'objective structure').join(' or ')})`
      : '';
    if (leaders.length === 1) main = `Defeat ${leaders[0].name || getUnitDef(leaders[0].defId).name}${altSuffix}.`;
    else if (leaders.length > 1) main = `Defeat ${leaders.map((l) => l.name || getUnitDef(l.defId).name).join(' & ')} (${leaders.length} left)${altSuffix}.`;
    else main = 'Enemy commander defeated!';
  } else if (obj.kind === 'capture_portal') {
    const enemyPortals = state.terrain.filter((t, i) => (t === TERRAIN.PORTAL || t === TERRAIN.TEMP_PORTAL) && isEnemy(state.owners[i])).length;
    main = enemyPortals > 0
      ? `Capture ${enemyPortals === 1 ? 'the Enemy Portal' : `all ${enemyPortals} Enemy Portals`} (or rout all enemies).`
      : 'All Enemy Portals captured!';
  } else if (obj.kind === 'capture_structures') {
    const held = countCaptureObjectiveHeld(state, obj.terrain);
    main = `Capture ${obj.label} (${Math.min(held, obj.count)}/${obj.count} held).`;
  } else if (obj.kind === 'dominate') {
    const held = countOwnedStructures(state, null);
    main = `Control ${obj.targetCount} structures simultaneously (${Math.min(held, obj.targetCount)}/${obj.targetCount} held).`;
  } else {
    const remaining = alive.filter((u) => isEnemy(u.owner) && (u.flags & UNIT_FLAGS.GUARDIAN) === 0).length;
    main = `Eliminate all enemy forces (${remaining} remaining).`;
  }

  const p0Vips = state.units.filter((u) => areAllies(state, u.owner, 0) && (u.flags & UNIT_FLAGS.OBJECTIVE) !== 0);
  if (p0Vips.length === 1) main += ` Keep ${p0Vips[0].name || getUnitDef(p0Vips[0].defId).name} alive.`;
  else if (p0Vips.length > 1) main += ` Protect your ${p0Vips.length} Commanders.`;
  return main;
}

function canPlayerSummonNextTurn(state: BattleState, p: number): boolean {
  if (state.fixedArmy) return false;
  const hasOpenPortal = state.terrain.some(
    (t, i) =>
      (t === TERRAIN.PORTAL || t === TERRAIN.TEMP_PORTAL) &&
      state.owners[i] === p &&
      !isPortalContested(state, i % state.w, Math.floor(i / state.w), p),
  );
  if (!hasOpenPortal) return false;
  const roster = p === 0 ? state.playerRoster : (state.enemyRosters?.[p] ?? []);
  const unlocked = roster.filter((id) => canSummonUnitByRank(state, p, id));
  const pool = unlocked.length > 0 ? unlocked : roster;
  if (pool.length === 0) return false;
  const cheapestCost = Math.min(...pool.map((id) => getUnitDef(id).cost));
  return (state.gold[p] ?? 0) + getPlayerManaIncome(state, p) >= cheapestCost;
}

function canTeam0SummonNextTurn(state: BattleState): boolean {
  for (let p = 0; p < state.numPlayers; p++) {
    if (areAllies(state, p, 0) && canPlayerSummonNextTurn(state, p)) return true;
  }
  return false;
}

function canAnyEnemySummonNextTurn(state: BattleState): boolean {
  for (let p = 0; p < state.numPlayers; p++) {
    if (!areAllies(state, p, 0) && canPlayerSummonNextTurn(state, p)) return true;
  }
  return false;
}

/** Evaluates victory/defeat against the mission's objective type + VIP protection + total rout fallback. */
export function checkMissionOutcome(state: BattleState): { status: 'playing' | 'victory' | 'defeat'; reason?: string } {
  const alive = state.units.filter((u) => u.hp > 0);
  const team0Alive = alive.some((u) => areAllies(state, u.owner, 0));
  if (!team0Alive && !canTeam0SummonNextTurn(state)) {
    return { status: 'defeat', reason: 'Defeat — your forces have fallen.' };
  }

  // VIP Hero protection: if Player 0's team started with an OBJECTIVE unit and all allied VIPs died -> Defeat!
  const hadP0Vip = state.units.some((u) => areAllies(state, u.owner, 0) && (u.flags & UNIT_FLAGS.OBJECTIVE) !== 0);
  const aliveP0Vip = alive.some((u) => areAllies(state, u.owner, 0) && (u.flags & UNIT_FLAGS.OBJECTIVE) !== 0);
  if (hadP0Vip && !aliveP0Vip) {
    return { status: 'defeat', reason: 'Defeat — your commander has fallen!' };
  }

  const isEnemy = (o: number) => o >= 0 && !areAllies(state, o, 0);
  const enemyUnits = alive.filter((u) => isEnemy(u.owner) && (u.flags & UNIT_FLAGS.GUARDIAN) === 0);
  const enemyPortalTiles: number[] = [];
  for (let i = 0; i < state.terrain.length; i++) {
    const t = state.terrain[i];
    if ((t === TERRAIN.PORTAL || t === TERRAIN.TEMP_PORTAL) && isEnemy(state.owners[i])) {
      enemyPortalTiles.push(i);
    }
  }
  const obj = state.objective ?? { kind: 'eliminate_all' as const };

  if (obj.kind === 'defeat_boss') {
    const hadBoss = state.units.some((u) => isEnemy(u.owner) && (u.flags & UNIT_FLAGS.OBJECTIVE) !== 0);
    const aliveBoss = alive.some((u) => isEnemy(u.owner) && (u.flags & UNIT_FLAGS.OBJECTIVE) !== 0);
    if (hadBoss && !aliveBoss) return { status: 'victory', reason: 'Victory! Enemy commander defeated.' };
    const capturedAlt = getObjectiveStructureMods(state, null).find(
      (s) => state.owners[s.idx] >= 0 && areAllies(state, state.owners[s.idx], 0),
    );
    if (capturedAlt) {
      const label = capturedAlt.name || TERRAIN_NAMES[state.terrain[capturedAlt.idx]] || 'Objective Structure';
      return { status: 'victory', reason: `Victory! Captured ${label}!` };
    }
  } else if (obj.kind === 'capture_portal') {
    if (enemyPortalTiles.length === 0) return { status: 'victory', reason: 'Victory! Enemy Summoning Portal captured!' };
  } else if (obj.kind === 'capture_structures') {
    if (countCaptureObjectiveHeld(state, obj.terrain) >= obj.count) {
      return { status: 'victory', reason: `Victory! Captured ${obj.label}!` };
    }
  } else if (obj.kind === 'dominate') {
    if (countOwnedStructures(state, null) >= obj.targetCount) {
      return { status: 'victory', reason: `Victory! Territory dominated (${obj.targetCount} structures held)!` };
    }
  }

  // Fallback: if all enemy units are eliminated and no enemy can legally summon on their next turn, victory is immediate
  if (enemyUnits.length === 0 && !canAnyEnemySummonNextTurn(state)) {
    return { status: 'victory', reason: 'Victory! All enemy forces routed.' };
  }
  return { status: 'playing' };
}
