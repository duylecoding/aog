import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CoatOfArmsConfig } from '@/domain/heraldry';
import { getTerrainDefenseBonusPct, getTerrainIncome, TERRAIN, TERRAIN_NAMES } from '@/domain/terrain';
import { getTrinket } from '@/domain/trinkets';
import type { BattleState } from '@/domain/types';
import { soundEngine } from '@/shared/audio/sound';
import type { GameOptions } from '@/shared/storage/profile';
import { NAIVE_WEIGHTS, TACTICAL_WEIGHTS, TRAINED_WEIGHTS } from './ai';
import { BattleClashOverlay } from './components/BattleClashOverlay';
import { BattleMinimap } from './components/BattleMinimap';
import { BattleOutcomeModal } from './components/BattleOutcomeModal';
import { BattleTopBar } from './components/BattleTopBar';
import { EquipmentDrawer } from './components/EquipmentDrawer';
import { PortalSummonModal } from './components/PortalSummonModal';
import { UnitCard } from './components/UnitCard';
import {
  areAllies, executeSpecialAction, findBestMoveTileForAttack,
  getAvailableSpecialActions, getEquipmentTargets, getPlayerManaIncome, getUnitAt, isHumanPlayer, previewCombat,
  summonUnitAtPortal, undoLastMove, useEquipment,
} from './engine';
import { playTransitionSfx, useBattleCanvas, type PendingAbilityState } from './hooks/useBattleCanvas';
import { useEnemyPlayback } from './hooks/useEnemyPlayback';
import { cameraTargetForTile, tileToScreen } from './renderer';
import styles from './BattleScreen.module.css';
import barStyles from './components/BattleTopBar.module.css';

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

const pickEnemyWeights = (diff?: GameOptions['aiDifficulty']) =>
  diff === 'casual' ? NAIVE_WEIGHTS : diff === 'master' ? TRAINED_WEIGHTS : TACTICAL_WEIGHTS;

export function BattleScreen({
  state, onUpdateState, onVictoryContinue, onRestart, onExit,
  coatOfArms, commanderName, options, tutorialMode, rewardTrinketId, resetVersion, onOpenOptions,
}: BattleScreenProps) {
  const stateRef = useRef(state); stateRef.current = state;
  const optionsRef = useRef(options); optionsRef.current = options;
  const crestRef = useRef(coatOfArms); crestRef.current = coatOfArms;

  const [dismissedClashId, setDismissedClashId] = useState(0);
  const [turnToast, setTurnToast] = useState<{ id: number; turn: number; manaGain: number } | null>(null);
  const [pendingAbility, setPendingAbility] = useState<PendingAbilityState | null>(null);
  const [equipmentOpen, setEquipmentOpen] = useState(false);
  const [muted, setMuted] = useState(() => (options?.sfxVolume ?? 0.55) === 0 && (options?.musicVolume ?? 0) === 0);
  const [tutStep, setTutStep] = useState(0);
  const prevTurnOwnerRef = useRef({ turn: state.turn, activePlayer: state.activePlayer, gold: [...state.gold] });

  const applyNext = useCallback((next: BattleState) => { playTransitionSfx(stateRef.current, next); onUpdateState(next); }, [onUpdateState]);
  const activePlayer = state.activePlayer;
  const isOpponentTurnRef = useRef(!isHumanPlayer(state, activePlayer));

  const handleSelectAbilityTarget = useCallback((tx: number, ty: number) => {
    if (!pendingAbility) return;
    applyNext(executeSpecialAction(stateRef.current, pendingAbility.unitUid, tx, ty));
    setPendingAbility(null);
  }, [pendingAbility, applyNext]);
  const handleCancelAbility = useCallback(() => { soundEngine.play('click'); setPendingAbility(null); }, []);
  const focusTileRef = useRef<(x: number, y: number) => void>(() => {});
  const handleCycleReadyUnit = useCallback(() => {
    const cur = stateRef.current;
    if (cur.status !== 'playing' || !isHumanPlayer(cur, cur.activePlayer)) return;
    const ready = cur.units.filter((u) => u.owner === cur.activePlayer && u.hp > 0 && !u.acted && (u.entangledTurns ?? 0) === 0);
    if (ready.length === 0) return;
    const idx = ready.findIndex((u) => u.uid === cur.selectedUid);
    const nextUnit = ready[(idx + 1) % ready.length];
    soundEngine.play('select');
    onUpdateState({ ...cur, selectedUid: nextUnit.uid, selectedPortal: null, selectedEquipmentId: null });
    focusTileRef.current(nextUnit.x, nextUnit.y);
  }, [onUpdateState]);

  const canvasCtrl = useBattleCanvas({
    state, stateRef, optionsRef, crestRef, isOpponentTurnRef, pendingAbility, resetVersion,
    onSelectAbilityTarget: handleSelectAbilityTarget, onCancelAbility: handleCancelAbility,
    onCycleReadyUnit: handleCycleReadyUnit, onUpdateState, applyNext,
  });
  focusTileRef.current = canvasCtrl.focusTile;
  const playback = useEnemyPlayback({
    stateRef, optionsRef, camRef: canvasCtrl.camRef, viewport: canvasCtrl.viewport,
    campaignId: state.campaignId, missionId: state.missionId, resetVersion, applyNext,
  });
  const isOpponentTurn = playback.enemyTurnActive || !isHumanPlayer(state, activePlayer);
  isOpponentTurnRef.current = isOpponentTurn;

  useEffect(() => { setMuted((options?.sfxVolume ?? 0.55) === 0 && (options?.musicVolume ?? 0) === 0); }, [options?.sfxVolume, options?.musicVolume]);
  useEffect(() => {
    setDismissedClashId(0); setTutStep(0); setPendingAbility(null); setEquipmentOpen(false); setTurnToast(null);
    prevTurnOwnerRef.current = { turn: stateRef.current.turn, activePlayer: stateRef.current.activePlayer, gold: [...stateRef.current.gold] };
  }, [resetVersion]);
  useEffect(() => {
    if (pendingAbility && (isOpponentTurn || state.status !== 'playing' || state.selectedUid !== pendingAbility.unitUid)) setPendingAbility(null);
  }, [pendingAbility, isOpponentTurn, state.status, state.selectedUid]);
  useEffect(() => {
    if (equipmentOpen && (isOpponentTurn || state.status !== 'playing' || state.selectedEquipmentId != null || state.selectedPortal != null)) setEquipmentOpen(false);
  }, [equipmentOpen, isOpponentTurn, state.status, state.selectedEquipmentId, state.selectedPortal]);
  useEffect(() => {
    if (!tutorialMode) return;
    setTutStep((prev) => (state.turn >= 2 && prev < 4 ? 4 : (state.damageDealt > 0 || state.enemiesDefeated > 0) && prev < 3 ? 3 : state.units.some((u) => u.owner === 0 && u.moved) && prev < 2 ? 2 : state.selectedUid !== null && prev < 1 ? 1 : prev));
  }, [tutorialMode, state.selectedUid, state.units, state.damageDealt, state.enemiesDefeated, state.turn]);

  useEffect(() => {
    const prev = prevTurnOwnerRef.current;
    const becameMyTurn = state.status === 'playing' && isHumanPlayer(state, state.activePlayer) && (prev.activePlayer !== state.activePlayer || state.turn > prev.turn);
    if (becameMyTurn) {
      const p = state.activePlayer;
      const goldDelta = (state.gold[p] ?? 0) - (prev.gold[p] ?? 0);
      const manaGain = goldDelta > 0 ? goldDelta : getPlayerManaIncome(state, p);
      setTurnToast({ id: Date.now(), turn: state.turn, manaGain });
      const owned = state.units.filter((u) => u.owner === p && u.hp > 0);
      const ready = owned.filter((u) => !u.acted && (u.entangledTurns ?? 0) === 0);
      const focusUnits = ready.length > 0 ? ready : owned;
      let focusPt: { x: number; y: number } | null = null;
      if (focusUnits.length > 0) {
        focusPt = {
          x: focusUnits.reduce((s, u) => s + u.x, 0) / focusUnits.length,
          y: focusUnits.reduce((s, u) => s + u.y, 0) / focusUnits.length,
        };
      } else {
        const portalIdx = state.terrain.findIndex((t, idx) => (t === TERRAIN.PORTAL || t === TERRAIN.TEMP_PORTAL) && state.owners[idx] === p);
        if (portalIdx >= 0) focusPt = { x: portalIdx % state.w, y: Math.floor(portalIdx / state.w) };
      }
      if (focusPt) {
        const { sx, sy } = tileToScreen(focusPt.x, focusPt.y, canvasCtrl.camRef.current, canvasCtrl.viewport.w, canvasCtrl.viewport.h);
        if (sx < canvasCtrl.viewport.w * 0.3 || sx > canvasCtrl.viewport.w * 0.7 || sy < canvasCtrl.viewport.h * 0.3 || sy > canvasCtrl.viewport.h * 0.7) {
          const target = cameraTargetForTile(focusPt.x, focusPt.y);
          canvasCtrl.camRef.current.x = target.x;
          canvasCtrl.camRef.current.y = target.y;
        }
      }
      const tid = setTimeout(() => setTurnToast(null), 1650);
      prevTurnOwnerRef.current = { turn: state.turn, activePlayer: state.activePlayer, gold: [...state.gold] };
      return () => clearTimeout(tid);
    }
    prevTurnOwnerRef.current = { turn: state.turn, activePlayer: state.activePlayer, gold: [...state.gold] };
  }, [state.turn, state.activePlayer, state.status, state.gold]);

  const selectedUnit = !isOpponentTurn && state.selectedUid !== null ? state.units.find((u) => u.uid === state.selectedUid && u.hp > 0) ?? null : null;
  const hoveredUnit = canvasCtrl.hoveredTile ? getUnitAt(state, canvasCtrl.hoveredTile.x, canvasCtrl.hoveredTile.y) ?? null : null;
  const inspectUnit = hoveredUnit ?? selectedUnit;
  const specialActions = useMemo(() => (!isOpponentTurn && selectedUnit && selectedUnit.owner === activePlayer ? getAvailableSpecialActions(state, selectedUnit) : []), [state, selectedUnit, isOpponentTurn, activePlayer]);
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
  const isEnemyInspect = Boolean(selectedUnit && !areAllies(state, activePlayer, selectedUnit.owner) && (!hoveredUnit || hoveredUnit.uid === selectedUnit.uid));
  const manaIncome = useMemo(() => getPlayerManaIncome(state, isOpponentTurn ? 0 : activePlayer), [state, isOpponentTurn, activePlayer]);
  const readyCount = state.units.filter((u) => u.owner === activePlayer && u.hp > 0 && !u.acted && (u.entangledTurns ?? 0) === 0).length;
  const enemyWeights = pickEnemyWeights(state.skirmishDifficulty ?? 'master');
  const selectedEquipTargets = useMemo(() => (state.selectedEquipmentId != null && !isOpponentTurn ? getEquipmentTargets(state, state.selectedEquipmentId) : []), [state, isOpponentTurn]);

  const handleSelectEquipment = (trinketId: number) => {
    if (state.status !== 'playing' || isOpponentTurn) return;
    const def = getTrinket(trinketId);
    if (!def || state.turn < def.turnUnlocked || state.usedEquipment?.includes(trinketId)) return;
    setPendingAbility(null);
    setEquipmentOpen(false);
    if (def.targetMode === 'self') {
      soundEngine.play('power');
      onUpdateState(useEquipment(state, trinketId, 0, 0));
      return;
    }
    soundEngine.play('click');
    onUpdateState({
      ...state,
      selectedEquipmentId: state.selectedEquipmentId === trinketId ? null : trinketId,
      selectedUid: null,
      selectedPortal: null,
    });
  };

  const handleRestart = () => {
    playback.stopPlayback();
    setPendingAbility(null);
    setEquipmentOpen(false);
    onRestart();
  };

  return (
    <div className={styles.shell}>
      <canvas
        ref={canvasCtrl.canvasRef}
        className={styles.canvas}
        aria-label="Armies of Gielinor tactical battlefield"
        onPointerDown={canvasCtrl.handlePointerDown}
        onPointerMove={canvasCtrl.handlePointerMove}
        onPointerUp={canvasCtrl.handlePointerUp}
        onContextMenu={(e) => {
          if (pendingAbility) { e.preventDefault(); setPendingAbility(null); }
          else if (state.selectedEquipmentId != null || state.selectedUid !== null || state.selectedPortal !== null) {
            e.preventDefault();
            onUpdateState({ ...state, selectedEquipmentId: null, selectedUid: null, selectedPortal: null });
          }
        }}
        onWheel={canvasCtrl.handleWheel}
      />
      <BattleTopBar
        state={state} manaIncome={manaIncome} readyCount={readyCount} isOpponentTurn={isOpponentTurn}
        muted={muted} coatOfArms={coatOfArms} commanderName={commanderName}
        pendingAbilityLabel={pendingAbility?.label} selectedEquipTargetsCount={selectedEquipTargets.length}
        enemyTurnActive={playback.enemyTurnActive} turnToast={turnToast} tutorialMode={tutorialMode} tutStep={tutStep}
        onCancelEquipment={() => onUpdateState({ ...state, selectedEquipmentId: null })}
        onCancelAbility={handleCancelAbility} onSkipEnemyPlayback={playback.skipEnemyPlayback} onTutStep={setTutStep}
        onEndTurn={() => { soundEngine.play('turn'); setPendingAbility(null); setEquipmentOpen(false); playback.startEnemyPlayback({ ...state, selectedUid: null, selectedPortal: null, selectedEquipmentId: null }, enemyWeights); }}
        onUndoMove={() => { setPendingAbility(null); soundEngine.play('click'); onUpdateState(undoLastMove(state)); }}
        onAiTurn={() => { soundEngine.play('turn'); setPendingAbility(null); setEquipmentOpen(false); playback.startAiTurnPlayback({ ...state, selectedUid: null, selectedPortal: null, selectedEquipmentId: null }, activePlayer, TRAINED_WEIGHTS, enemyWeights); }}
        onZoom={canvasCtrl.zoomBy}
        onResetCamera={canvasCtrl.resetCamera}
        onToggleMute={() => { const next = !muted; setMuted(next); soundEngine.setVolumes(next ? 0 : options?.sfxVolume || 0.55, next ? 0 : options?.musicVolume || 0.35); if (!next) soundEngine.play('click'); }}
        onOpenOptions={onOpenOptions} onRestart={handleRestart} onExit={onExit}
      />

      {equipmentOpen && !isOpponentTurn && state.status === 'playing' && (
        <EquipmentDrawer
          state={state}
          isOpponentTurn={isOpponentTurn}
          hasFactionStrip={state.numPlayers > 2}
          onSelectEquipment={handleSelectEquipment}
          onClose={() => setEquipmentOpen(false)}
        />
      )}

      <div className={styles.bottomLeft}>
        {inspectUnit && <UnitCard unit={inspectUnit} terrainType={state.terrain[inspectUnit.y * state.w + inspectUnit.x]} combatPreview={combatPreview} isEnemyInspect={isEnemyInspect} />}
        {specialActions.length > 0 && selectedUnit && (
          <div className={styles.abilityBar}>
            {specialActions.map((act) => {
              const isTargetingThis = pendingAbility?.unitUid === selectedUnit.uid && pendingAbility.label === act.name;
              return (
                <button
                  key={act.id} type="button" title={act.desc}
                  className={`${styles.abilityBtn} ${isTargetingThis ? styles.abilityBtnActive : ''}`}
                  onClick={() => {
                    if (act.requiresTarget && act.targets.length > 1) {
                      soundEngine.play('click');
                      setPendingAbility(isTargetingThis ? null : { unitUid: selectedUnit.uid, label: act.name, targets: act.targets });
                    } else {
                      setPendingAbility(null);
                      applyNext(act.requiresTarget && act.targets[0] ? executeSpecialAction(state, selectedUnit.uid, act.targets[0].x, act.targets[0].y) : executeSpecialAction(state, selectedUnit.uid));
                    }
                  }}
                >
                  {act.name}{act.goldCost > 0 ? ` (${act.goldCost}★)` : ''}
                </button>
              );
            })}
          </div>
        )}
        {!inspectUnit && canvasCtrl.hoveredTile && (() => {
          const tt = state.terrain[canvasCtrl.hoveredTile.y * state.w + canvasCtrl.hoveredTile.x];
          const defPct = getTerrainDefenseBonusPct(tt);
          const inc = getTerrainIncome(tt);
          return <div className={styles.pill}>{TERRAIN_NAMES[tt] ?? 'Plains'}{defPct > 0 ? ` · 🛡 +${defPct}% Def` : ''}{inc > 0 ? ` · +${inc}★/turn` : ''}{tt === TERRAIN.TOWER ? ' · +1 Rng' : ''}</div>;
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
              className={`${barStyles.equipToggleBtn} ${equipHighlight ? barStyles.equipToggleActive : ''}`}
              onClick={() => { soundEngine.play('click'); setEquipmentOpen((o) => !o); }}
            >
              <span aria-hidden="true">🎒</span>
              <span>Equipment</span>
              {readyEquipCount > 0 && <span className={barStyles.equipBadge}>{readyEquipCount}</span>}
            </button>
          );
        })()}
      </div>

      {!isOpponentTurn && state.selectedPortal && (
        <PortalSummonModal state={state} portal={state.selectedPortal} onSummon={(defId) => applyNext(summonUnitAtPortal(state, state.selectedPortal!.x, state.selectedPortal!.y, defId))} onClose={() => onUpdateState({ ...state, selectedPortal: null })} />
      )}

      <div className={styles.bottomRight}>
        <BattleMinimap state={state} onFocusTile={canvasCtrl.focusTile} />
        <div className={styles.objectiveBox}><div className={styles.objectiveTitle}>{state.missionName}</div><div>{state.objectiveText}</div></div>
        <div className={styles.logBox}>{state.log.slice(0, 6).map((e) => <div key={e.id} className={styles.logLine}>[T{e.turn}] {e.text}</div>)}</div>
      </div>

      {options?.showBattlePopup && state.lastClash && state.lastClash.id !== dismissedClashId && (
        <BattleClashOverlay clash={state.lastClash} fast={options?.animationSpeed === 'fast'} onDone={() => setDismissedClashId(state.lastClash!.id)} />
      )}

      <BattleOutcomeModal state={state} rewardTrinketId={rewardTrinketId} isSkirmish={Boolean(state.skirmishDifficulty)} onVictoryContinue={onVictoryContinue} onRestart={handleRestart} onExit={onExit} />
    </div>
  );
}
