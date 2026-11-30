import { GAME_RULES } from '@/domain/constants';
import { CAPTURABLE_TERRAINS, getStructureMaxHp, getTerrainIncome, TERRAIN_NAMES } from '@/domain/terrain';
import type { BattleState, FloatingText, UnitInstance } from '@/domain/types';
import { canUnitCapture, getUnitDef } from '@/domain/units';
import { areAllies } from './grid';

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
  if (unit.capturedThisTurn) return false;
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
  const remaining = Math.max(0, curHp - Math.max(1, unit.hp));
  const captureHp = { ...(state.captureHp ?? {}) };
  const owners = [...state.owners];
  const units = state.units.map((u) => (u.uid === unitUid ? { ...u, moved: true, acted: true, capturedThisTurn: true } : u));
  const unitName = unit.name || getUnitDef(unit.defId).name;
  const structName = TERRAIN_NAMES[terrainType] ?? 'Structure';

  if (remaining <= 0) {
    owners[idx] = unit.owner;
    delete captureHp[idx];
    const incomeBonus = getTerrainIncome(terrainType);
    const incomeLabel = incomeBonus > 0 ? ` (+${incomeBonus}★/turn)` : '';
    return addBattleEvent(
      {
        ...state, owners, captureHp, units, selectedUid: null, selectedPortal: null, undoSnapshot: null,
        godPower: Math.min(GAME_RULES.MAX_GOD_POWER, state.godPower + (unit.owner === 0 ? 12 : 0)),
        lastAction: { type: 'ability', fromX: unit.x, fromY: unit.y, toX: unit.x, toY: unit.y, ts: Date.now() },
      },
      `${unitName} captured ${structName}!${incomeLabel}`,
      { x: unit.x, y: unit.y, text: incomeBonus > 0 ? `+${incomeBonus}★/TURN` : 'CAPTURED!', kind: 'capture' },
    );
  }

  captureHp[idx] = remaining;
  return addBattleEvent(
    {
      ...state, captureHp, units, selectedUid: null, selectedPortal: null, undoSnapshot: null,
      lastAction: { type: 'ability', fromX: unit.x, fromY: unit.y, toX: unit.x, toY: unit.y, ts: Date.now() },
    },
    `${unitName} is capturing ${structName} (${remaining}/${maxHp} HP left).`,
    { x: unit.x, y: unit.y, text: `CAPTURE ${remaining}/${maxHp}`, kind: 'capture' },
  );
}
