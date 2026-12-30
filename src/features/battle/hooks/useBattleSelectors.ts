// Derived tactical HUD selectors for inspected units, special abilities, combat previews, and mana counts.
import { useMemo } from 'react';
import type { BattleState, CombatPreview, UnitInstance } from '@/domain/types';
import {
  areAllies,
  findBestMoveTileForAttack,
  getAvailableSpecialActions,
  getEquipmentTargets,
  getPlayerManaIncome,
  getUnitAt,
  previewCombat,
} from '../engine';
import type { SpecialActionInfo } from '../engine';

export interface BattleHudSelectors {
  selectedUnit: UnitInstance | null;
  hoveredUnit: UnitInstance | null;
  inspectUnit: UnitInstance | null;
  specialActions: SpecialActionInfo[];
  combatPreview: CombatPreview | null;
  isEnemyInspect: boolean;
  manaIncome: number;
  readyCount: number;
  selectedEquipTargets: Array<{ x: number; y: number }>;
}

export function useBattleSelectors(
  state: BattleState,
  hoveredTile: { x: number; y: number } | null,
  isOpponentTurn: boolean,
): BattleHudSelectors {
  const activePlayer = state.activePlayer;

  const selectedUnit = !isOpponentTurn && state.selectedUid !== null
    ? state.units.find((u) => u.uid === state.selectedUid && u.hp > 0) ?? null
    : null;

  const hoveredUnit = hoveredTile ? getUnitAt(state, hoveredTile.x, hoveredTile.y) ?? null : null;
  const inspectUnit = hoveredUnit ?? selectedUnit;

  const specialActions = useMemo(
    () => (!isOpponentTurn && selectedUnit && selectedUnit.owner === activePlayer
      ? getAvailableSpecialActions(state, selectedUnit)
      : []),
    [state, selectedUnit, isOpponentTurn, activePlayer],
  );

  const combatPreview = useMemo(() => {
    if (isOpponentTurn || !selectedUnit || selectedUnit.owner !== activePlayer || !hoveredUnit || areAllies(state, activePlayer, hoveredUnit.owner)) {
      return null;
    }
    const moveTile = findBestMoveTileForAttack(state, selectedUnit, hoveredUnit.x, hoveredUnit.y);
    if (!moveTile) return null;
    const attacker = moveTile.x === selectedUnit.x && moveTile.y === selectedUnit.y
      ? selectedUnit
      : { ...selectedUnit, x: moveTile.x, y: moveTile.y };
    return previewCombat(state, attacker, hoveredUnit);
  }, [state, selectedUnit, hoveredUnit, isOpponentTurn, activePlayer]);

  const isEnemyInspect = Boolean(
    selectedUnit && !areAllies(state, activePlayer, selectedUnit.owner) && (!hoveredUnit || hoveredUnit.uid === selectedUnit.uid),
  );

  const manaIncome = useMemo(
    () => getPlayerManaIncome(state, isOpponentTurn ? 0 : activePlayer),
    [state, isOpponentTurn, activePlayer],
  );

  const readyCount = state.units.filter(
    (u) => u.owner === activePlayer && u.hp > 0 && !u.acted && (u.entangledTurns ?? 0) === 0,
  ).length;

  const selectedEquipTargets = useMemo(
    () => (state.selectedEquipmentId != null && !isOpponentTurn ? getEquipmentTargets(state, state.selectedEquipmentId) : []),
    [state, isOpponentTurn],
  );

  return {
    selectedUnit,
    hoveredUnit,
    inspectUnit,
    specialActions,
    combatPreview,
    isEnemyInspect,
    manaIncome,
    readyCount,
    selectedEquipTargets,
  };
}
