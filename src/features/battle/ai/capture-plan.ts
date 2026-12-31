// Value-tiered structure capture fields, anti-dogpile reservation, and enemy portal-blocking heuristics.
import { GAME_RULES, UNIT_ID } from '@/domain/constants';
import { CAPTURABLE_TERRAINS, TERRAIN } from '@/domain/terrain';
import type { BattleState, UnitDef, UnitInstance } from '@/domain/types';
import { canUnitCapture, getUnitDef, UNIT_FLAGS } from '@/domain/units';
import { areAllies, manhattan } from '../engine';
import type { AiWeights } from './weights';

export interface CaptureFields {
  priorityField: Int16Array | null;
  allField: Int16Array | null;
  priorityGoals: { x: number; y: number }[];
  allGoals: { x: number; y: number }[];
}

export function isHighValueStructure(state: BattleState, idx: number, terrainType: number): boolean {
  if (terrainType === TERRAIN.PORTAL || terrainType === TERRAIN.TEMP_PORTAL) return true;
  if (terrainType === TERRAIN.TOWER || terrainType === TERRAIN.TEMPLE) return true;
  if (state.captureHp?.[idx] !== undefined) return true;
  if (state.objective?.kind === 'capture_structures' && terrainType === state.objective.terrain) return true;
  return false;
}

export function buildCaptureFields(
  state: BattleState,
  playerIdx: number,
  reservedTiles: Set<number>,
  buildField: (state: BattleState, sampleDef: UnitDef, goals: { x: number; y: number }[]) => Int16Array,
): CaptureFields {
  const priorityGoals: { x: number; y: number }[] = [];
  const allGoals: { x: number; y: number }[] = [];
  const fallbackGoals: { x: number; y: number }[] = [];
  for (let i = 0; i < state.terrain.length; i++) {
    const t = state.terrain[i];
    if (!CAPTURABLE_TERRAINS.has(t)) continue;
    if (state.owners[i] >= 0 && areAllies(state, state.owners[i], playerIdx)) continue;
    const pt = { x: i % state.w, y: Math.floor(i / state.w) };
    const occ = state.units.find((u) => u.hp > 0 && u.x === pt.x && u.y === pt.y);
    const blockedByImmobileAlly = Boolean(
      occ &&
      areAllies(state, occ.owner, playerIdx) &&
      !canUnitCapture(occ.defId) &&
      (occ.acted || (occ.entangledTurns ?? 0) > 0 || occ.defId === UNIT_ID.DWARF_CANNON_DEPLOYED || (occ.flags & UNIT_FLAGS.GUARDIAN) !== 0),
    );
    if (blockedByImmobileAlly) continue;
    fallbackGoals.push(pt);
    if (reservedTiles.has(i)) continue;
    allGoals.push(pt);
    if (isHighValueStructure(state, i, t)) priorityGoals.push(pt);
  }
  const activeAll = allGoals.length > 0 ? allGoals : fallbackGoals;
  const activePriority = priorityGoals.length > 0
    ? priorityGoals
    : fallbackGoals.filter((p) => isHighValueStructure(state, p.y * state.w + p.x, state.terrain[p.y * state.w + p.x]));
  const barb = getUnitDef(UNIT_ID.BARBARIAN);
  return {
    priorityField: activePriority.length > 0 ? buildField(state, barb, activePriority) : null,
    allField: activeAll.length > 0 ? buildField(state, barb, activeAll) : null,
    priorityGoals: activePriority,
    allGoals: activeAll,
  };
}

/** Reserves the tile a capturer just claimed (or its nearest unreserved goal) so sibling capturers fan out. */
export function reserveCapturerGoal(
  state: BattleState,
  playerIdx: number,
  unit: UnitInstance,
  fields: CaptureFields,
  reservedTiles: Set<number>,
): boolean {
  const idx = unit.y * state.w + unit.x;
  const t = state.terrain[idx];
  if (CAPTURABLE_TERRAINS.has(t) && (state.owners[idx] < 0 || !areAllies(state, state.owners[idx], playerIdx))) {
    if (!reservedTiles.has(idx)) {
      reservedTiles.add(idx);
      return true;
    }
    return false;
  }
  const pool = fields.priorityGoals.length > 1 ? fields.priorityGoals : fields.allGoals.length > 1 ? fields.allGoals : [];
  if (pool.length <= 1) return false;
  let bestIdx = -1;
  let bestDist = Infinity;
  for (const g of pool) {
    const gi = g.y * state.w + g.x;
    if (reservedTiles.has(gi)) continue;
    const d = manhattan(unit.x, unit.y, g.x, g.y);
    if (d < bestDist) { bestDist = d; bestIdx = gi; }
  }
  if (bestIdx >= 0 && bestDist <= 8) {
    reservedTiles.add(bestIdx);
    return true;
  }
  return false;
}

/** Evaluates structure capture, portal-blocking, and ally-yield bonuses for tile `(x, y)`. */
export function scoreStructureControl(
  state: BattleState,
  unit: UnitInstance,
  def: UnitDef,
  playerIdx: number,
  w: AiWeights,
  x: number,
  y: number,
  allies: UnitInstance[],
  enemies: UnitInstance[],
): number {
  const idx = y * state.w + x;
  const tileType = state.terrain[idx];
  if (!CAPTURABLE_TERRAINS.has(tileType)) return 0;

  const isCapturer = canUnitCapture(def);
  const isPortal = tileType === TERRAIN.PORTAL || tileType === TERRAIN.TEMP_PORTAL;
  const owner = state.owners[idx];
  const isRivalOrNeutral = owner < 0 || !areAllies(state, owner, playerIdx);
  const isEnemyOwned = owner >= 0 && !areAllies(state, owner, playerIdx);
  const isObjectiveStruct =
    state.objective?.kind === 'dominate' ||
    (state.objective?.kind === 'capture_structures' && tileType === state.objective.terrain);

  // Never park on your own active summoning portal
  if (isPortal && !isRivalOrNeutral && !state.fixedArmy) return -140;
  if (!isRivalOrNeutral) return 0;

  if (isCapturer) {
    const partialBonus = state.captureHp?.[idx] !== undefined ? 22 : 0;
    const objBonus = isObjectiveStruct ? 36 : 0;
    if (isPortal) return w.portalCaptureBonus + (isEnemyOwned ? 28 : 0) + partialBonus;
    if (tileType === TERRAIN.TOWER || tileType === TERRAIN.TEMPLE) {
      return w.towerCaptureBonus + (isEnemyOwned ? 28 : 0) + objBonus + partialBonus;
    }
    return w.villageCaptureBonus + (isEnemyOwned ? 14 : 0) + objBonus + partialBonus;
  }

  const hasLivingCapturer = allies.some((a) => canUnitCapture(a.defId));
  const nearbyCapturer = allies.some((a) => canUnitCapture(a.defId) && manhattan(x, y, a.x, a.y) <= 4);

  if (isPortal) {
    if (nearbyCapturer || (enemies.length === 0 && hasLivingCapturer)) return -160;
    if (isEnemyOwned && !state.fixedArmy) {
      if (unit.hp <= GAME_RULES.UNOWNED_PORTAL_DAMAGE) return -60;
      let ownerPortals = 0;
      for (let i = 0; i < state.terrain.length; i++) {
        if ((state.terrain[i] === TERRAIN.PORTAL || state.terrain[i] === TERRAIN.TEMP_PORTAL) && state.owners[i] === owner) {
          ownerPortals++;
        }
      }
      const ownerGold = state.gold[owner] ?? 0;
      const burnCaution = unit.hp <= 10 ? 18 : 0;
      return 54 + (ownerPortals <= 1 ? 38 : 14) + (ownerGold >= 50 ? 22 : 0) - burnCaution;
    }
    return enemies.length === 0 ? -160 : -14;
  }

  if (nearbyCapturer || (isObjectiveStruct && hasLivingCapturer)) return -90;
  // Contesting an enemy-owned Watchtower/Temple immediately halves their +75g/turn income
  if (isEnemyOwned && (tileType === TERRAIN.TOWER || tileType === TERRAIN.TEMPLE)) return 24;
  return 0;
}
