// Bottom HUD overlays for selected/hovered unit cards, special abilities, terrain pill, equipment button, minimap, objective, and battle log.
import { getTerrainDefenseBonusPct, getTerrainIncome, TERRAIN, TERRAIN_NAMES } from '@/domain/terrain';
import { getTrinket } from '@/domain/trinkets';
import type { BattleState, CombatPreview, UnitInstance } from '@/domain/types';
import type { SpecialActionInfo } from '../engine';
import type { PendingAbilityState } from '../hooks/useBattleCanvas';
import { BattleMinimap } from './BattleMinimap';
import { UnitCard } from './UnitCard';
import styles from './BattleBottomHud.module.css';

interface BattleBottomHudProps {
  state: BattleState;
  isOpponentTurn: boolean;
  inspectUnit: UnitInstance | null;
  selectedUnit: UnitInstance | null;
  hoveredTile: { x: number; y: number } | null;
  combatPreview: CombatPreview | null;
  isEnemyInspect: boolean;
  specialActions: SpecialActionInfo[];
  pendingAbility: PendingAbilityState | null;
  equipmentOpen: boolean;
  onAbilityClick: (act: SpecialActionInfo) => void;
  onToggleEquipment: () => void;
  onFocusTile: (x: number, y: number) => void;
}

export function BattleBottomHud({
  state, isOpponentTurn, inspectUnit, selectedUnit, hoveredTile,
  combatPreview, isEnemyInspect, specialActions, pendingAbility,
  equipmentOpen, onAbilityClick, onToggleEquipment, onFocusTile,
}: BattleBottomHudProps) {
  return (
    <>
      <div className={styles.bottomLeft}>
        {inspectUnit && (
          <UnitCard
            unit={inspectUnit}
            terrainType={state.terrain[inspectUnit.y * state.w + inspectUnit.x]}
            combatPreview={combatPreview}
            isEnemyInspect={isEnemyInspect}
          />
        )}
        {specialActions.length > 0 && selectedUnit && (
          <div className={styles.abilityBar}>
            {specialActions.map((act) => {
              const isTargetingThis = pendingAbility?.unitUid === selectedUnit.uid && pendingAbility.label === act.name;
              return (
                <button
                  key={act.id}
                  type="button"
                  title={act.desc}
                  className={`${styles.abilityBtn} ${isTargetingThis ? styles.abilityBtnActive : ''}`}
                  onClick={() => onAbilityClick(act)}
                >
                  {act.name}{act.goldCost > 0 ? ` (${act.goldCost}★)` : ''}
                </button>
              );
            })}
          </div>
        )}
        {!inspectUnit && hoveredTile && (() => {
          const tt = state.terrain[hoveredTile.y * state.w + hoveredTile.x];
          const defPct = getTerrainDefenseBonusPct(tt);
          const inc = getTerrainIncome(tt);
          return (
            <div className={styles.pill}>
              {TERRAIN_NAMES[tt] ?? 'Plains'}
              {defPct > 0 ? ` · 🛡 +${defPct}% Def` : ''}
              {inc > 0 ? ` · +${inc}★/turn` : ''}
              {tt === TERRAIN.TOWER ? ' · +1 Rng' : ''}
            </div>
          );
        })()}
        {(state.availableEquipment?.length ?? 0) > 0 && (() => {
          const usedIds = state.usedEquipment ?? [];
          const readyEquipCount = (state.availableEquipment ?? []).reduce((count, id) => {
            const def = getTrinket(id);
            return def && !usedIds.includes(id) && state.turn >= def.turnUnlocked ? count + 1 : count;
          }, 0);
          const equipHighlight = equipmentOpen || state.selectedEquipmentId != null;
          return (
            <button
              type="button"
              data-equipment-toggle="true"
              aria-expanded={equipmentOpen}
              disabled={state.status !== 'playing' || isOpponentTurn}
              className={`${styles.equipToggleBtn} ${equipHighlight ? styles.equipToggleActive : ''}`}
              onClick={onToggleEquipment}
            >
              <span aria-hidden="true">🎒</span>
              <span>Equipment</span>
              {readyEquipCount > 0 && <span className={styles.equipBadge}>{readyEquipCount}</span>}
            </button>
          );
        })()}
      </div>

      <div className={styles.bottomRight}>
        <BattleMinimap state={state} onFocusTile={onFocusTile} />
        <div className={styles.objectiveBox}>
          <div className={styles.objectiveTitle}>{state.missionName}</div>
          <div>{state.objectiveText}</div>
        </div>
        <div className={styles.logBox}>
          {state.log.slice(0, 6).map((e) => (
            <div key={e.id} className={styles.logLine}>[T{e.turn}] {e.text}</div>
          ))}
        </div>
      </div>
    </>
  );
}
