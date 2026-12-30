import { GAME_RULES } from '@/domain/constants';
import { CAPTURABLE_TERRAINS, getStructureMaxHp, getTerrainIncome, TERRAIN_NAMES } from '@/domain/terrain';
import type { BattleState, FloatingText, UnitInstance } from '@/domain/types';
import { canUnitCapture, getUnitDef } from '@/domain/units';
import { getEffectiveStrength } from './combat';
import { areAllies, getUnitAt } from './grid';

/** Computes total Mana income per turn for `playerIdx` (base + owned structures, halved if contested). */
export function getPlayerManaIncome(state: BattleState, playerIdx: number): number {
  let income: number = GAME_RULES.BASE_MANA_INCOME;
  for (let i = 0; i < state.terrain.length; i++) {
    if (state.owners[i] !== playerIdx) continue;
    const x = i % state.w;
    const y = Math.floor(i / state.w);
    const occupant = getUnitAt(state, x, y);
    const contested = occupant !== undefined && !areAllies(state, occupant.owner, playerIdx);
    const rawIncome = getTerrainIncome(state.terrain[i]);
    income += contested ? Math.floor(rawIncome / 2) : rawIncome;
  }
  return income;
}

export function addBattleEvent(
  state: BattleState,
  logText: string | null,
  floatData?: Omit<FloatingText, 'id' | 'createdAt'>,
): BattleState {
  const id = state.nextEventId;
  const log = logText ? [{ id, turn: state.turn, text: logText }, ...state.log].slice(0, 40) : state.log;
  const floating = floatData ? [...state.floating.slice(-14), { id, ...floatData, createdAt: Date.now() }] : state.floating;
  return { ...state, nextEventId: id + 1, log, floating };
}

export function isUnitOccupyingCapturable(state: BattleState, unit: UnitInstance): boolean {
  if (unit.hp <= 0 || !canUnitCapture(unit.defId)) return false;
  const idx = unit.y * state.w + unit.x;
  if (!CAPTURABLE_TERRAINS.has(state.terrain[idx])) return false;
  const own = state.owners[idx];
  return own < 0 || !areAllies(state, own, unit.owner);
}

export function canCaptureHere(state: BattleState, unit: UnitInstance, allowActed = false): boolean {
  if (unit.capturedThisTurn || (unit.entangledTurns ?? 0) > 0) return false;
  if (!allowActed && unit.acted) return false;
  return isUnitOccupyingCapturable(state, unit);
}

export function applyCaptureStructure(
  state: BattleState,
  unitUid: number,
  opts?: { allowActed?: boolean },
): BattleState {
  if (state.status !== 'playing') return state;
  const unit = state.units.find((u) => u.uid === unitUid && u.hp > 0);
  if (!unit || unit.owner !== state.activePlayer || !canCaptureHere(state, unit, opts?.allowActed)) return state;

  const idx = unit.y * state.w + unit.x;
  const terrainType = state.terrain[idx];
  const maxHp = getStructureMaxHp(terrainType);
  const curHp = state.captureHp?.[idx] ?? maxHp;
  const remaining = Math.max(0, curHp - Math.max(1, getEffectiveStrength(unit)));
  const captureHp = { ...(state.captureHp ?? {}) };
  const owners = [...state.owners];
  const units = state.units.map((u) => (u.uid === unitUid ? { ...u, moved: true, acted: true, capturedThisTurn: true } : u));
  const unitName = unit.name || getUnitDef(unit.defId).name;
  const fName = state.factionNames?.[unit.owner];
  const actorLabel = fName ? `${unitName} (${fName})` : unitName;
  const structName = TERRAIN_NAMES[terrainType] ?? 'Structure';

  if (remaining <= 0) {
    owners[idx] = unit.owner;
    delete captureHp[idx];
    const incomeBonus = getTerrainIncome(terrainType);
    const incomeLabel = incomeBonus > 0 ? ` (+${incomeBonus}★/turn)` : '';
    return addBattleEvent(
      {
        ...state, owners, captureHp, units, selectedUid: null, selectedPortal: null, undoSnapshot: null, activeWalk: null,
        godPower: Math.min(GAME_RULES.MAX_GOD_POWER, state.godPower + (unit.owner === 0 ? 12 : 0)),
        lastAction: { type: 'ability', fromX: unit.x, fromY: unit.y, toX: unit.x, toY: unit.y, ts: Date.now() },
      },
      `${actorLabel} captured ${structName}!${incomeLabel}`,
      { x: unit.x, y: unit.y, text: incomeBonus > 0 ? `+${incomeBonus}★/TURN` : 'CAPTURED!', kind: 'capture' },
    );
  }

  captureHp[idx] = remaining;
  const progress = maxHp - remaining;
  return addBattleEvent(
    {
      ...state, captureHp, units, selectedUid: null, selectedPortal: null, undoSnapshot: null, activeWalk: null,
      lastAction: { type: 'ability', fromX: unit.x, fromY: unit.y, toX: unit.x, toY: unit.y, ts: Date.now() },
    },
    `${actorLabel} is capturing ${structName} (${progress}/${maxHp}).`,
    { x: unit.x, y: unit.y, text: `CAPTURE ${progress}/${maxHp}`, kind: 'capture' },
  );
}
