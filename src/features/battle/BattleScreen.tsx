// Main tactical battle screen composing the battlefield canvas, top/bottom HUDs, equipment drawer, portal summon, and outcome modals.
import type { CoatOfArmsConfig } from '@/domain/heraldry';
import type { BattleState } from '@/domain/types';
import type { GameOptions } from '@/shared/storage/profile';
import { BattleBottomHud } from './components/BattleBottomHud';
import { BattleClashOverlay } from './components/BattleClashOverlay';
import { BattleOutcomeModal } from './components/BattleOutcomeModal';
import { BattleTopBar } from './components/BattleTopBar';
import { EquipmentDrawer } from './components/EquipmentDrawer';
import { PortalSummonModal } from './components/PortalSummonModal';
import { summonUnitAtPortal } from './engine';
import { useBattleHud } from './hooks/useBattleHud';
import styles from './BattleScreen.module.css';

export interface BattleScreenProps {
  state: BattleState;
  onUpdateState: (next: BattleState) => void;
  onVictoryContinue: (finalState: BattleState) => void;
  onRestart: () => void;
  onExit: () => void;
  coatOfArms?: CoatOfArmsConfig;
  commanderName?: string;
  options?: GameOptions;
  tutorialMode?: boolean;
  rewardTrinketId?: number;
  resetVersion?: number;
  onOpenOptions?: () => void;
}

export function BattleScreen({
  state, onUpdateState, onVictoryContinue, onRestart, onExit,
  coatOfArms, commanderName, options, tutorialMode, rewardTrinketId, resetVersion, onOpenOptions,
}: BattleScreenProps) {
  const hud = useBattleHud({
    state, onUpdateState, onRestart, coatOfArms, options, tutorialMode, resetVersion,
  });
  const { canvasCtrl, playback, selectors } = hud;

  return (
    <div className={styles.shell}>
      <canvas
        ref={canvasCtrl.canvasRef}
        className={styles.canvas}
        aria-label="Armies of Gielinor tactical battlefield"
        onPointerDown={canvasCtrl.handlePointerDown}
        onPointerMove={canvasCtrl.handlePointerMove}
        onPointerUp={canvasCtrl.handlePointerUp}
        onContextMenu={hud.handleCanvasContextMenu}
        onWheel={canvasCtrl.handleWheel}
      />

      <BattleTopBar
        state={state}
        manaIncome={selectors.manaIncome}
        readyCount={selectors.readyCount}
        isOpponentTurn={hud.isOpponentTurn}
        muted={hud.muted}
        coatOfArms={coatOfArms}
        commanderName={commanderName}
        pendingAbilityLabel={hud.pendingAbility?.label}
        selectedEquipTargetsCount={selectors.selectedEquipTargets.length}
        enemyTurnActive={playback.enemyTurnActive}
        turnToast={hud.turnToast}
        tutorialMode={tutorialMode}
        tutStep={hud.tutStep}
        onCancelEquipment={() => onUpdateState({ ...state, selectedEquipmentId: null })}
        onCancelAbility={hud.handleCancelAbility}
        onSkipEnemyPlayback={playback.skipEnemyPlayback}
        onTutStep={hud.setTutStep}
        onEndTurn={hud.handleEndTurn}
        onUndoMove={hud.handleUndoMove}
        onAiTurn={hud.handleAiTurn}
        onZoom={canvasCtrl.zoomBy}
        onResetCamera={canvasCtrl.resetCamera}
        onToggleMute={hud.handleToggleMute}
        onOpenOptions={onOpenOptions}
        onRestart={hud.handleRestart}
        onExit={onExit}
      />

      {hud.equipmentOpen && !hud.isOpponentTurn && state.status === 'playing' && (
        <EquipmentDrawer
          state={state}
          isOpponentTurn={hud.isOpponentTurn}
          hasFactionStrip={state.numPlayers > 2}
          onSelectEquipment={hud.handleSelectEquipment}
          onClose={() => hud.setEquipmentOpen(false)}
        />
      )}

      <BattleBottomHud
        state={state}
        isOpponentTurn={hud.isOpponentTurn}
        inspectUnit={selectors.inspectUnit}
        selectedUnit={selectors.selectedUnit}
        hoveredTile={canvasCtrl.hoveredTile}
        combatPreview={selectors.combatPreview}
        isEnemyInspect={selectors.isEnemyInspect}
        specialActions={selectors.specialActions}
        pendingAbility={hud.pendingAbility}
        equipmentOpen={hud.equipmentOpen}
        onAbilityClick={hud.handleAbilityClick}
        onToggleEquipment={hud.handleToggleEquipment}
        onFocusTile={canvasCtrl.focusTile}
      />

      {!hud.isOpponentTurn && state.selectedPortal && (
        <PortalSummonModal
          state={state}
          portal={state.selectedPortal}
          onSummon={(defId) => hud.applyNext(summonUnitAtPortal(state, state.selectedPortal!.x, state.selectedPortal!.y, defId))}
          onClose={() => onUpdateState({ ...state, selectedPortal: null })}
        />
      )}

      {options?.showBattlePopup && state.lastClash && state.lastClash.id !== hud.dismissedClashId && (
        <BattleClashOverlay
          clash={state.lastClash}
          fast={options?.animationSpeed === 'fast'}
          onDone={() => hud.setDismissedClashId(state.lastClash!.id)}
        />
      )}

      <BattleOutcomeModal
        state={state}
        rewardTrinketId={rewardTrinketId}
        isSkirmish={Boolean(state.skirmishDifficulty)}
        onVictoryContinue={onVictoryContinue}
        onRestart={hud.handleRestart}
        onExit={onExit}
      />
    </div>
  );
}
