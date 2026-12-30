// Coordinates BattleScreen HUD state, turn-start camera/toast, equipment, abilities, and canvas/AI playback hooks.
import { useCallback, useEffect, useRef, useState, type MouseEvent } from 'react';
import type { CoatOfArmsConfig } from '@/domain/heraldry';
import { TERRAIN } from '@/domain/terrain';
import { getTrinket } from '@/domain/trinkets';
import type { BattleState } from '@/domain/types';
import { soundEngine } from '@/shared/audio/sound';
import type { GameOptions } from '@/shared/storage/profile';
import { NAIVE_WEIGHTS, TACTICAL_WEIGHTS, TRAINED_WEIGHTS } from '../ai';
import { executeSpecialAction, getPlayerManaIncome, isHumanPlayer, undoLastMove, useEquipment } from '../engine';
import type { SpecialActionInfo } from '../engine';
import { cameraTargetForTile, tileToScreen } from '../renderer';
import { playTransitionSfx, useBattleCanvas, type PendingAbilityState } from './useBattleCanvas';
import { useBattleSelectors } from './useBattleSelectors';
import { useEnemyPlayback } from './useEnemyPlayback';

interface UseBattleHudArgs {
  state: BattleState;
  onUpdateState: (next: BattleState) => void;
  onRestart: () => void;
  coatOfArms?: CoatOfArmsConfig;
  options?: GameOptions;
  tutorialMode?: boolean;
  resetVersion?: number;
}

const pickEnemyWeights = (diff?: GameOptions['aiDifficulty']) =>
  diff === 'casual' ? NAIVE_WEIGHTS : diff === 'master' ? TRAINED_WEIGHTS : TACTICAL_WEIGHTS;

export function useBattleHud({
  state, onUpdateState, onRestart, coatOfArms, options, tutorialMode, resetVersion,
}: UseBattleHudArgs) {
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
        focusPt = { x: focusUnits.reduce((s, u) => s + u.x, 0) / focusUnits.length, y: focusUnits.reduce((s, u) => s + u.y, 0) / focusUnits.length };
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

  const selectors = useBattleSelectors(state, canvasCtrl.hoveredTile, isOpponentTurn);
  const enemyWeights = pickEnemyWeights(state.skirmishDifficulty ?? 'master');

  const handleSelectEquipment = (trinketId: number) => {
    if (state.status !== 'playing' || isOpponentTurn) return;
    const def = getTrinket(trinketId);
    if (!def || state.turn < def.turnUnlocked || state.usedEquipment?.includes(trinketId)) return;
    setPendingAbility(null);
    setEquipmentOpen(false);
    if (def.targetMode === 'self') { soundEngine.play('power'); onUpdateState(useEquipment(state, trinketId, 0, 0)); return; }
    soundEngine.play('click');
    onUpdateState({ ...state, selectedEquipmentId: state.selectedEquipmentId === trinketId ? null : trinketId, selectedUid: null, selectedPortal: null });
  };

  const handleRestart = () => { playback.stopPlayback(); setPendingAbility(null); setEquipmentOpen(false); onRestart(); };
  const handleEndTurn = () => { soundEngine.play('turn'); setPendingAbility(null); setEquipmentOpen(false); playback.startEnemyPlayback({ ...state, selectedUid: null, selectedPortal: null, selectedEquipmentId: null }, enemyWeights); };
  const handleUndoMove = () => { setPendingAbility(null); soundEngine.play('click'); onUpdateState(undoLastMove(state)); };
  const handleAiTurn = () => { soundEngine.play('turn'); setPendingAbility(null); setEquipmentOpen(false); playback.startAiTurnPlayback({ ...state, selectedUid: null, selectedPortal: null, selectedEquipmentId: null }, activePlayer, TRAINED_WEIGHTS, enemyWeights); };
  const handleToggleMute = () => { const next = !muted; setMuted(next); soundEngine.setVolumes(next ? 0 : options?.sfxVolume || 0.55, next ? 0 : options?.musicVolume || 0.35); if (!next) soundEngine.play('click'); };
  const handleToggleEquipment = () => { soundEngine.play('click'); setEquipmentOpen((o) => !o); };

  const handleCanvasContextMenu = (e: MouseEvent<HTMLCanvasElement>) => {
    if (pendingAbility) { e.preventDefault(); setPendingAbility(null); }
    else if (state.selectedEquipmentId != null || state.selectedUid !== null || state.selectedPortal !== null) {
      e.preventDefault();
      onUpdateState({ ...state, selectedEquipmentId: null, selectedUid: null, selectedPortal: null });
    }
  };

  const handleAbilityClick = (act: SpecialActionInfo) => {
    if (!selectors.selectedUnit) return;
    const isTargetingThis = pendingAbility?.unitUid === selectors.selectedUnit.uid && pendingAbility.label === act.name;
    if (act.requiresTarget && act.targets.length > 1) {
      soundEngine.play('click');
      setPendingAbility(isTargetingThis ? null : { unitUid: selectors.selectedUnit.uid, label: act.name, targets: act.targets });
      return;
    }
    setPendingAbility(null);
    applyNext(act.requiresTarget && act.targets[0] ? executeSpecialAction(state, selectors.selectedUnit.uid, act.targets[0].x, act.targets[0].y) : executeSpecialAction(state, selectors.selectedUnit.uid));
  };

  return {
    canvasCtrl, playback, isOpponentTurn, dismissedClashId, setDismissedClashId,
    turnToast, pendingAbility, equipmentOpen, setEquipmentOpen, muted, tutStep, setTutStep,
    applyNext, selectors, handleCancelAbility, handleSelectEquipment, handleRestart,
    handleEndTurn, handleUndoMove, handleAiTurn, handleToggleMute, handleToggleEquipment,
    handleCanvasContextMenu, handleAbilityClick,
  };
}
