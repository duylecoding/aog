import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CoatOfArmsConfig } from '@/domain/heraldry';
import { getTerrainDefenseBonusPct, getTerrainIncome, TERRAIN, TERRAIN_NAMES } from '@/domain/terrain';
import { TUTORIAL_STEPS } from '@/domain/tutorial';
import type { BattleState } from '@/domain/types';
import { getUnitDef, ROLES } from '@/domain/units';
import { soundEngine } from '@/shared/audio/sound';
import type { GameOptions } from '@/shared/storage/profile';
import { executeAiTurnActions, NAIVE_WEIGHTS, TACTICAL_WEIGHTS, TRAINED_WEIGHTS } from './ai';
import { BattleClashOverlay } from './components/BattleClashOverlay';
import { BattleOutcomeModal } from './components/BattleOutcomeModal';
import { BattleTopBar } from './components/BattleTopBar';
import { PortalSummonModal } from './components/PortalSummonModal';
import { UnitCard } from './components/UnitCard';
import {
  areAllies, castGodPower, executeSpecialAction, getAttackableTargets,
  getAvailableSpecialActions, getPlayerManaIncome, getUnitAt, previewCombat,
  summonUnitAtPortal, undoLastMove,
} from './engine';
import { useBattleCanvas } from './hooks/useBattleCanvas';
import { useEnemyPlayback } from './hooks/useEnemyPlayback';
import { TILE_H, TILE_W, tileToScreen } from './renderer';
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
  onOpenOptions?: () => void;
}

const pickEnemyWeights = (diff?: GameOptions['aiDifficulty']) =>
  diff === 'casual' ? NAIVE_WEIGHTS : diff === 'master' ? TRAINED_WEIGHTS : TACTICAL_WEIGHTS;

function playTransitionSfx(prev: BattleState, next: BattleState): void {
  if (prev.status === 'playing' && next.status === 'victory') { soundEngine.play('victory'); return; }
  if (prev.status === 'playing' && next.status === 'defeat') { soundEngine.play('defeat'); return; }
  if (next.lastAction && next.lastAction.ts !== prev.lastAction?.ts) {
    if (next.lastAction.type === 'move') soundEngine.play(next.godPower > prev.godPower ? 'capture' : 'move');
    else if (next.lastAction.type === 'summon') soundEngine.play('summon');
    else if (next.lastAction.type === 'attack') {
      const atk = prev.units.find((u) => u.uid === prev.selectedUid) ?? next.units.find((u) => u.x === next.lastAction?.fromX && u.y === next.lastAction?.fromY);
      const role = atk ? getUnitDef(atk.defId).role : ROLES.MELEE;
      soundEngine.play(role === ROLES.RANGED ? 'ranged' : role === ROLES.MAGE ? 'magic' : 'attack');
    } else if (next.lastAction.type === 'ability') {
      const latest = next.floating[next.floating.length - 1];
      soundEngine.play(
        latest?.kind === 'capture' ? (latest.text.includes('TURN') || latest.text === 'CAPTURED!' ? 'capture' : 'select')
          : latest?.kind === 'heal' ? 'heal'
            : latest?.text === 'CURSED' ? 'curse'
              : latest?.text === 'RAISE!' || latest?.text === 'PORTAL!' ? 'summon' : 'attack',
      );
    }
    return;
  }
  if (next.activePlayer === 0 && (prev.activePlayer !== 0 || next.turn > prev.turn)) soundEngine.play('turn');
  else if (next.selectedUid !== null && next.selectedUid !== prev.selectedUid) soundEngine.play('select');
  else if (next.selectedPortal !== null && next.selectedPortal !== prev.selectedPortal) soundEngine.play('click');
}

export function BattleScreen({
  state, onUpdateState, onVictoryContinue, onRestart, onExit,
  coatOfArms, commanderName, options, tutorialMode, onOpenOptions,
}: BattleScreenProps) {
  const stateRef = useRef(state); stateRef.current = state;
  const optionsRef = useRef(options); optionsRef.current = options;
  const crestRef = useRef(coatOfArms); crestRef.current = coatOfArms;

  const [dismissedClashId, setDismissedClashId] = useState(0);
  const [turnToast, setTurnToast] = useState<{ id: number; turn: number; manaGain: number } | null>(null);
  const [muted, setMuted] = useState(() => (options?.sfxVolume ?? 0.55) === 0 && (options?.musicVolume ?? 0) === 0);
  const [tutStep, setTutStep] = useState(0);
  const prevTurnOwnerRef = useRef({ turn: state.turn, activePlayer: state.activePlayer, gold0: state.gold[0] ?? 0 });

  const applyNext = useCallback((next: BattleState) => { playTransitionSfx(stateRef.current, next); onUpdateState(next); }, [onUpdateState]);
  const [enemyTurnFlag, setEnemyTurnFlag] = useState(false);
  const isOpponentTurn = enemyTurnFlag || state.activePlayer !== 0;

  const canvasCtrl = useBattleCanvas({ state, stateRef, optionsRef, crestRef, isOpponentTurn, onUpdateState, applyNext });
  const playback = useEnemyPlayback({
    stateRef, optionsRef, camRef: canvasCtrl.camRef, viewport: canvasCtrl.viewport,
    campaignId: state.campaignId, missionId: state.missionId, applyNext,
  });

  useEffect(() => { setEnemyTurnFlag(playback.enemyTurnActive); }, [playback.enemyTurnActive]);
  useEffect(() => { setMuted((options?.sfxVolume ?? 0.55) === 0 && (options?.musicVolume ?? 0) === 0); }, [options?.sfxVolume, options?.musicVolume]);
  useEffect(() => {
    if (!tutorialMode) return;
    setTutStep((prev) => (state.turn >= 2 && prev < 4 ? 4 : (state.damageDealt > 0 || state.enemiesDefeated > 0) && prev < 3 ? 3 : state.units.some((u) => u.owner === 0 && u.moved) && prev < 2 ? 2 : state.selectedUid !== null && prev < 1 ? 1 : prev));
  }, [tutorialMode, state.selectedUid, state.units, state.damageDealt, state.enemiesDefeated, state.turn]);

  useEffect(() => {
    const prev = prevTurnOwnerRef.current;
    const becameMyTurn = state.status === 'playing' && state.activePlayer === 0 && (prev.activePlayer !== 0 || state.turn > prev.turn);
    if (becameMyTurn) {
      const manaGain = Math.max(getPlayerManaIncome(state, 0), (state.gold[0] ?? 0) - prev.gold0);
      setTurnToast({ id: Date.now(), turn: state.turn, manaGain });
      const p0 = state.units.filter((u) => u.owner === 0 && u.hp > 0);
      if (p0.length > 0) {
        const ax = p0.reduce((s, u) => s + u.x, 0) / p0.length;
        const ay = p0.reduce((s, u) => s + u.y, 0) / p0.length;
        const { sx, sy } = tileToScreen(ax, ay, canvasCtrl.camRef.current, canvasCtrl.viewport.w, canvasCtrl.viewport.h);
        if (sx < canvasCtrl.viewport.w * 0.2 || sx > canvasCtrl.viewport.w * 0.8 || sy < canvasCtrl.viewport.h * 0.2 || sy > canvasCtrl.viewport.h * 0.8) {
          canvasCtrl.camRef.current.x = -(ax - ay) * (TILE_W / 2);
          canvasCtrl.camRef.current.y = -(ax + ay) * (TILE_H / 2);
        }
      }
      const tid = setTimeout(() => setTurnToast(null), 1650);
      prevTurnOwnerRef.current = { turn: state.turn, activePlayer: state.activePlayer, gold0: state.gold[0] ?? 0 };
      return () => clearTimeout(tid);
    }
    prevTurnOwnerRef.current = { turn: state.turn, activePlayer: state.activePlayer, gold0: state.gold[0] ?? 0 };
  }, [state.turn, state.activePlayer, state.status, state.gold]);

  const selectedUnit = !isOpponentTurn && state.selectedUid !== null ? state.units.find((u) => u.uid === state.selectedUid && u.hp > 0) ?? null : null;
  const hoveredUnit = canvasCtrl.hoveredTile ? getUnitAt(state, canvasCtrl.hoveredTile.x, canvasCtrl.hoveredTile.y) ?? null : null;
  const inspectUnit = hoveredUnit ?? selectedUnit;
  const specialActions = useMemo(() => (!isOpponentTurn && selectedUnit && selectedUnit.owner === 0 && state.activePlayer === 0 ? getAvailableSpecialActions(state, selectedUnit) : []), [state, selectedUnit, isOpponentTurn]);
  const combatPreview = useMemo(() => (isOpponentTurn || !selectedUnit || selectedUnit.owner !== 0 || !hoveredUnit || areAllies(state, 0, hoveredUnit.owner) ? null : getAttackableTargets(state, selectedUnit).some((t) => t.uid === hoveredUnit.uid) ? previewCombat(state, selectedUnit, hoveredUnit) : null), [state, selectedUnit, hoveredUnit, isOpponentTurn]);
  const isEnemyInspect = Boolean(selectedUnit && !areAllies(state, 0, selectedUnit.owner) && (!hoveredUnit || hoveredUnit.uid === selectedUnit.uid));
  const manaIncome = useMemo(() => getPlayerManaIncome(state, 0), [state]);
  const readyCount = state.units.filter((u) => u.owner === 0 && u.hp > 0 && !u.acted).length;
  const enemyWeights = state.skirmishDifficulty ? pickEnemyWeights(state.skirmishDifficulty) : TRAINED_WEIGHTS;

  return (
    <div className={styles.shell}>
      <canvas
        ref={canvasCtrl.canvasRef}
        className={styles.canvas}
        aria-label="Armies of Gielinor tactical battlefield"
        onPointerDown={canvasCtrl.handlePointerDown}
        onPointerMove={canvasCtrl.handlePointerMove}
        onPointerUp={canvasCtrl.handlePointerUp}
        onWheel={canvasCtrl.handleWheel}
      />
      <BattleTopBar
        state={state} manaIncome={manaIncome} readyCount={readyCount} isOpponentTurn={isOpponentTurn}
        muted={muted} coatOfArms={coatOfArms} commanderName={commanderName}
        onEndTurn={() => playback.startEnemyPlayback({ ...state, selectedUid: null, selectedPortal: null }, enemyWeights)}
        onCastGodPower={() => { soundEngine.play('power'); onUpdateState(castGodPower(state)); }}
        onUndoMove={() => { soundEngine.play('click'); onUpdateState(undoLastMove(state)); }}
        onAiTurn={() => { const afterP0 = executeAiTurnActions(state, 0); applyNext(afterP0); playback.startEnemyPlayback({ ...afterP0, selectedUid: null, selectedPortal: null }, enemyWeights); }}
        onZoom={canvasCtrl.zoomBy}
        onResetCamera={canvasCtrl.resetCamera}
        onToggleMute={() => { const next = !muted; setMuted(next); soundEngine.setVolumes(next ? 0 : options?.sfxVolume || 0.55, next ? 0 : options?.musicVolume || 0.35); if (!next) soundEngine.play('click'); }}
        onOpenOptions={onOpenOptions} onRestart={onRestart} onExit={onExit}
      />

      {tutorialMode && TUTORIAL_STEPS[tutStep] && (
        <div className={styles.tutorialBanner} role="region" aria-label="Tutorial Guide">
          <div><div className={styles.tutorialTitle}>{TUTORIAL_STEPS[tutStep].title}</div><div className={styles.tutorialTip}>{TUTORIAL_STEPS[tutStep].tip}</div></div>
          <div className={styles.tutorialNav}>
            <button type="button" className={styles.toolBtn} disabled={tutStep === 0} onClick={() => setTutStep((s) => Math.max(0, s - 1))}>◀</button>
            <button type="button" className={styles.toolBtn} disabled={tutStep >= TUTORIAL_STEPS.length - 1} onClick={() => setTutStep((s) => Math.min(TUTORIAL_STEPS.length - 1, s + 1))}>▶</button>
          </div>
        </div>
      )}

      <div className={styles.bottomLeft}>
        {inspectUnit && <UnitCard unit={inspectUnit} terrainType={state.terrain[inspectUnit.y * state.w + inspectUnit.x]} combatPreview={combatPreview} isEnemyInspect={isEnemyInspect} />}
        {specialActions.length > 0 && selectedUnit && (
          <div className={styles.abilityBar}>
            {specialActions.map((act) => (
              <button key={act.id} type="button" className={styles.abilityBtn} title={act.desc} onClick={() => applyNext(act.requiresTarget && act.targets[0] ? executeSpecialAction(state, selectedUnit.uid, act.targets[0].x, act.targets[0].y) : executeSpecialAction(state, selectedUnit.uid))}>
                {act.name}{act.goldCost > 0 ? ` (${act.goldCost}★)` : ''}
              </button>
            ))}
          </div>
        )}
        {!inspectUnit && canvasCtrl.hoveredTile && (() => {
          const tt = state.terrain[canvasCtrl.hoveredTile.y * state.w + canvasCtrl.hoveredTile.x];
          const defPct = getTerrainDefenseBonusPct(tt);
          const inc = getTerrainIncome(tt);
          return <div className={styles.pill}>{TERRAIN_NAMES[tt] ?? 'Plains'}{defPct > 0 ? ` · 🛡 +${defPct}% Def` : ''}{inc > 0 ? ` · +${inc}★/turn` : ''}{tt === TERRAIN.TOWER ? ' · +1 Rng' : ''}</div>;
        })()}
      </div>

      {!isOpponentTurn && state.selectedPortal && (
        <PortalSummonModal state={state} portal={state.selectedPortal} onSummon={(defId) => applyNext(summonUnitAtPortal(state, state.selectedPortal!.x, state.selectedPortal!.y, defId))} onClose={() => onUpdateState({ ...state, selectedPortal: null })} />
      )}

      <div className={styles.bottomRight}>
        <div className={styles.objectiveBox}><div className={styles.objectiveTitle}>{state.missionName}</div><div>{state.objectiveText}</div></div>
        <div className={styles.logBox}>{state.log.slice(0, 6).map((e) => <div key={e.id} className={styles.logLine}>[T{e.turn}] {e.text}</div>)}</div>
      </div>

      {isOpponentTurn && state.status === 'playing' && (
        <div className={styles.enemyTurnBanner} role="status" aria-live="polite">
          <span>⚔ Enemy Turn — {state.factionNames[state.activePlayer] || `Faction ${state.activePlayer}`}</span>
          {playback.enemyTurnActive && <button type="button" className={styles.toolBtn} onClick={playback.skipEnemyPlayback}>Skip</button>}
        </div>
      )}

      {!isOpponentTurn && turnToast && state.status === 'playing' && (
        <div key={turnToast.id} className={styles.yourTurnToast} role="status" aria-live="polite">
          <span>⚔ YOUR TURN · Turn {turnToast.turn}</span>
          {turnToast.manaGain > 0 && <span className={styles.yourTurnMana}>+{turnToast.manaGain} ★ Mana</span>}
        </div>
      )}

      {options?.showBattlePopup && state.lastClash && state.lastClash.id !== dismissedClashId && (
        <BattleClashOverlay clash={state.lastClash} fast={options?.animationSpeed === 'fast'} onDone={() => setDismissedClashId(state.lastClash!.id)} />
      )}

      <BattleOutcomeModal state={state} onVictoryContinue={onVictoryContinue} onRestart={onRestart} onExit={onExit} />
    </div>
  );
}
