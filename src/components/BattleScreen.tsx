import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { soundEngine } from '../audio/sound';
import { getGodInfo } from '../data/gods';
import { DEFAULT_COAT_OF_ARMS, type CoatOfArmsConfig } from '../data/heraldry';
import { TERRAIN_NAMES } from '../data/terrain';
import { TUTORIAL_STEPS } from '../data/tutorial';
import { getUnitDef, ROLES } from '../data/units';
import { executeSpecialAction, getAvailableSpecialActions } from '../engine/abilities';
import { collectEnemyTurnPlayback, executeAiTurnActions } from '../engine/ai';
import { NAIVE_WEIGHTS, TACTICAL_WEIGHTS, TRAINED_WEIGHTS } from '../engine/ai-weights';
import { castGodPower, selectTile, summonUnitAtPortal, undoLastMove } from '../engine/battle';
import { previewCombat } from '../engine/combat';
import { areAllies, getAttackableTargets, getUnitAt } from '../engine/grid';
import type { GameOptions } from '../engine/profile';
import { renderBattleCanvas } from '../renderer/canvas-view';
import { createInitialCamera, pickTileOrUnitAtScreen, TILE_H, TILE_W, tileToScreen, type Camera } from '../renderer/iso';
import type { BattleState } from '../types/game';
import styles from './BattleScreen.module.css';
import { BattleClashOverlay } from './BattleClashOverlay';
import { CoatOfArmsCanvas } from './CoatOfArmsCanvas';
import { PortalSummonModal } from './PortalSummonModal';
import { UnitCard } from './UnitCard';

interface BattleScreenProps {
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
        latest?.kind === 'capture'
          ? (latest.text === 'CAPTURED!' ? 'capture' : 'select')
          : latest?.kind === 'heal'
            ? 'heal'
            : latest?.text === 'CURSED'
              ? 'curse'
              : latest?.text === 'RAISE!' || latest?.text === 'PORTAL!'
                ? 'summon'
                : 'attack',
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
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const stateRef = useRef(state); stateRef.current = state;
  const optionsRef = useRef(options); optionsRef.current = options;
  const crestRef = useRef(coatOfArms); crestRef.current = coatOfArms;

  const [viewport, setViewport] = useState({ w: window.innerWidth, h: window.innerHeight });
  const [hoveredTile, setHoveredTile] = useState<{ x: number; y: number } | null>(null);
  const [dismissedClashId, setDismissedClashId] = useState<number>(0);
  const [enemyTurnActive, setEnemyTurnActive] = useState(false);
  const [turnToast, setTurnToast] = useState<{ id: number; turn: number; manaGain: number } | null>(null);
  const [muted, setMuted] = useState(() => (options?.sfxVolume ?? 0.55) === 0 && (options?.musicVolume ?? 0) === 0);
  const [tutStep, setTutStep] = useState(0);
  const hoveredRef = useRef(hoveredTile); hoveredRef.current = hoveredTile;
  const playbackRef = useRef<{ queue: BattleState[]; timer: ReturnType<typeof setTimeout> | null }>({ queue: [], timer: null });
  const prevTurnOwnerRef = useRef<{ turn: number; activePlayer: number; gold0: number }>({
    turn: state.turn, activePlayer: state.activePlayer, gold0: state.gold[0] ?? 0,
  });

  useEffect(() => {
    const prev = prevTurnOwnerRef.current;
    const becameMyTurn =
      state.status === 'playing' &&
      state.activePlayer === 0 &&
      (prev.activePlayer !== 0 || state.turn > prev.turn);
    if (becameMyTurn) {
      const manaGain = Math.max(0, (state.gold[0] ?? 0) - prev.gold0);
      setTurnToast({ id: Date.now(), turn: state.turn, manaGain });
      // Recenter camera smoothly on Player 0's ready army so you're never stranded on the enemy side!
      const p0 = state.units.filter((u) => u.owner === 0 && u.hp > 0);
      if (p0.length > 0) {
        const ax = p0.reduce((s, u) => s + u.x, 0) / p0.length;
        const ay = p0.reduce((s, u) => s + u.y, 0) / p0.length;
        const { sx, sy } = tileToScreen(ax, ay, camRef.current, viewport.w, viewport.h);
        if (sx < viewport.w * 0.2 || sx > viewport.w * 0.8 || sy < viewport.h * 0.2 || sy > viewport.h * 0.8) {
          camRef.current.x = -(ax - ay) * (TILE_W / 2);
          camRef.current.y = -(ax + ay) * (TILE_H / 2);
        }
      }
      const tid = setTimeout(() => setTurnToast(null), 1650);
      prevTurnOwnerRef.current = { turn: state.turn, activePlayer: state.activePlayer, gold0: state.gold[0] ?? 0 };
      return () => clearTimeout(tid);
    }
    prevTurnOwnerRef.current = { turn: state.turn, activePlayer: state.activePlayer, gold0: state.gold[0] ?? 0 };
  }, [state.turn, state.activePlayer, state.status, state.gold]);

  const stopPlayback = useCallback(() => {
    if (playbackRef.current.timer) { clearTimeout(playbackRef.current.timer); playbackRef.current.timer = null; }
    playbackRef.current.queue = [];
    setEnemyTurnActive(false);
  }, []);

  useEffect(() => stopPlayback, [stopPlayback, state.campaignId, state.missionId]);
  useEffect(() => { setMuted((options?.sfxVolume ?? 0.55) === 0 && (options?.musicVolume ?? 0) === 0); }, [options?.sfxVolume, options?.musicVolume]);
  useEffect(() => {
    if (!tutorialMode) return;
    setTutStep((prev) => (state.turn >= 2 && prev < 4 ? 4 : (state.damageDealt > 0 || state.enemiesDefeated > 0) && prev < 3 ? 3 : state.units.some((u) => u.owner === 0 && u.moved) && prev < 2 ? 2 : state.selectedUid !== null && prev < 1 ? 1 : prev));
  }, [tutorialMode, state.selectedUid, state.units, state.damageDealt, state.enemiesDefeated, state.turn]);

  const applyNext = useCallback((next: BattleState) => { playTransitionSfx(stateRef.current, next); onUpdateState(next); }, [onUpdateState]);
  const focusPoint = useMemo(() => {
    const p0 = state.units.filter((u) => u.owner === 0 && u.hp > 0);
    return p0.length === 0 ? undefined : { x: p0.reduce((s, u) => s + u.x, 0) / p0.length, y: p0.reduce((s, u) => s + u.y, 0) / p0.length };
  }, [state.campaignId, state.missionId]);

  const camRef = useRef<Camera>(createInitialCamera(state.w, state.h, window.innerWidth, window.innerHeight, focusPoint));
  const dragRef = useRef({ active: false, moved: false, lastX: 0, lastY: 0 });
  const resetCamera = useCallback(() => { camRef.current = createInitialCamera(stateRef.current.w, stateRef.current.h, viewport.w, viewport.h, focusPoint); }, [viewport.w, viewport.h, focusPoint]);
  useEffect(() => { camRef.current = createInitialCamera(state.w, state.h, viewport.w, viewport.h, focusPoint); }, [state.campaignId, state.missionId]);

  const startEnemyPlayback = useCallback((baseState: BattleState, weights: typeof TRAINED_WEIGHTS) => {
    stopPlayback();
    const steps = collectEnemyTurnPlayback(baseState, weights);
    if (steps.length === 0) return;
    if (steps.length === 1) { applyNext(steps[0]); return; }
    playbackRef.current.queue = steps;
    setEnemyTurnActive(true);

    const advance = () => {
      const nextRaw = playbackRef.current.queue.shift();
      if (!nextRaw) { setEnemyTurnActive(false); return; }
      const now = Date.now();
      const prevIds = new Set(stateRef.current.floating.map((f) => f.id));
      const refreshed: BattleState = {
        ...nextRaw,
        lastAction: nextRaw.lastAction ? { ...nextRaw.lastAction, ts: now } : null,
        activeWalk: nextRaw.activeWalk ? { ...nextRaw.activeWalk, startedAt: now } : null,
        floating: nextRaw.floating.map((f) => (prevIds.has(f.id) ? f : { ...f, createdAt: now })),
      };
      if (refreshed.lastAction) {
        const { sx, sy } = tileToScreen(refreshed.lastAction.toX, refreshed.lastAction.toY, camRef.current, viewport.w, viewport.h);
        if (sx < viewport.w * 0.16 || sx > viewport.w * 0.84 || sy < viewport.h * 0.18 || sy > viewport.h * 0.82) {
          camRef.current.x = -(refreshed.lastAction.toX - refreshed.lastAction.toY) * (TILE_W / 2);
          camRef.current.y = -(refreshed.lastAction.toX + refreshed.lastAction.toY) * (TILE_H / 2);
        }
      }
      applyNext(refreshed);
      if (playbackRef.current.queue.length === 0) { setEnemyTurnActive(false); return; }
      const fast = optionsRef.current?.animationSpeed === 'fast';
      const stepMs = fast ? 38 : 65;
      const delay = refreshed.activeWalk && refreshed.activeWalk.path.length >= 2
        ? Math.min(360, (refreshed.activeWalk.path.length - 1) * stepMs + (fast ? 45 : 85))
        : refreshed.lastAction?.type === 'attack' || refreshed.lastAction?.type === 'summon'
          ? (fast ? 150 : 280)
          : (fast ? 95 : 170);
      playbackRef.current.timer = setTimeout(advance, delay);
    };
    advance();
  }, [applyNext, stopPlayback, viewport.w, viewport.h]);

  const skipEnemyPlayback = useCallback(() => {
    const finalStep = playbackRef.current.queue[playbackRef.current.queue.length - 1];
    stopPlayback();
    if (finalStep) applyNext(finalStep);
  }, [applyNext, stopPlayback]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const updateSize = () => { const r = canvas.getBoundingClientRect(); setViewport({ w: Math.max(320, Math.round(r.width)), h: Math.max(240, Math.round(r.height)) }); };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(canvas);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const panMap: Record<string, [number, number]> = { ArrowLeft: [1, 0], a: [1, 0], A: [1, 0], ArrowRight: [-1, 0], d: [-1, 0], D: [-1, 0], ArrowUp: [0, 1], w: [0, 1], W: [0, 1], ArrowDown: [0, -1], s: [0, -1], S: [0, -1] };
    const onKeyDown = (e: KeyboardEvent) => {
      const dir = panMap[e.key];
      if (dir) { const step = 36 / camRef.current.zoom; camRef.current.x += dir[0] * step; camRef.current.y += dir[1] * step; }
      else if (e.key === 'Escape' && stateRef.current.activePlayer === 0) onUpdateState({ ...stateRef.current, selectedUid: null, selectedPortal: null });
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onUpdateState]);

  useEffect(() => {
    const canvas = canvasRef.current, ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(viewport.w * dpr);
    canvas.height = Math.round(viewport.h * dpr);
    let rafId = 0;
    const frame = (ts: number) => {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const customPrimary =
        crestRef.current?.primaryColor && crestRef.current.primaryColor !== DEFAULT_COAT_OF_ARMS.primaryColor
          ? crestRef.current.primaryColor
          : undefined;
      renderBattleCanvas(ctx, stateRef.current, camRef.current, viewport.w, viewport.h, {
        hoveredTile: hoveredRef.current, timeSec: ts / 1000, showGridCoords: optionsRef.current?.showGridCoords,
        playerColor: customPrimary, animationSpeed: optionsRef.current?.animationSpeed,
      });
      rafId = requestAnimationFrame(frame);
    };
    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, [viewport]);

  const toLocal = (cx: number, cy: number) => { const r = canvasRef.current?.getBoundingClientRect(); return r ? { x: cx - r.left, y: cy - r.top } : { x: 0, y: 0 }; };
  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const local = toLocal(e.clientX, e.clientY);
    if (dragRef.current.active) {
      const dx = e.clientX - dragRef.current.lastX, dy = e.clientY - dragRef.current.lastY;
      if (Math.abs(dx) + Math.abs(dy) > 4) dragRef.current.moved = true;
      if (dragRef.current.moved) { camRef.current.x += dx / camRef.current.zoom; camRef.current.y += dy / camRef.current.zoom; dragRef.current.lastX = e.clientX; dragRef.current.lastY = e.clientY; return; }
    }
    const { tx, ty } = pickTileOrUnitAtScreen(stateRef.current, local.x, local.y, camRef.current, viewport.w, viewport.h);
    setHoveredTile(tx >= 0 && ty >= 0 && tx < state.w && ty < state.h ? (p) => (p?.x === tx && p?.y === ty ? p : { x: tx, y: ty }) : null);
  };
  const isOpponentTurn = enemyTurnActive || state.activePlayer !== 0;

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const wasDrag = dragRef.current.moved;
    dragRef.current.active = false;
    if (!wasDrag && !isOpponentTurn && stateRef.current.activePlayer === 0) {
      const local = toLocal(e.clientX, e.clientY);
      const { tx, ty } = pickTileOrUnitAtScreen(stateRef.current, local.x, local.y, camRef.current, viewport.w, viewport.h);
      if (tx >= 0 && ty >= 0 && tx < state.w && ty < state.h) applyNext(selectTile(stateRef.current, tx, ty));
    }
  };

  const selectedUnit = !isOpponentTurn && state.selectedUid !== null ? state.units.find((u) => u.uid === state.selectedUid && u.hp > 0) ?? null : null;
  const hoveredUnit = hoveredTile ? getUnitAt(state, hoveredTile.x, hoveredTile.y) ?? null : null;
  const inspectUnit = hoveredUnit ?? selectedUnit;
  const specialActions = useMemo(() => (!isOpponentTurn && selectedUnit && selectedUnit.owner === 0 && state.activePlayer === 0 ? getAvailableSpecialActions(state, selectedUnit) : []), [state, selectedUnit, isOpponentTurn]);
  const combatPreview = useMemo(() => (isOpponentTurn || !selectedUnit || selectedUnit.owner !== 0 || !hoveredUnit || areAllies(state, 0, hoveredUnit.owner) ? null : getAttackableTargets(state, selectedUnit).some((t) => t.uid === hoveredUnit.uid) ? previewCombat(state, selectedUnit, hoveredUnit) : null), [state, selectedUnit, hoveredUnit, isOpponentTurn]);
  const isEnemyInspect = Boolean(selectedUnit && !areAllies(state, 0, selectedUnit.owner) && (!hoveredUnit || hoveredUnit.uid === selectedUnit.uid));

  const god = getGodInfo(state.godId);
  const readyCount = state.units.filter((u) => u.owner === 0 && u.hp > 0 && !u.acted).length;
  // Campaign battles always use the single trained campaign AI; Skirmish uses the chosen Skirmish AI strength
  const enemyWeights = state.skirmishDifficulty ? pickEnemyWeights(state.skirmishDifficulty) : TRAINED_WEIGHTS;
  const toggleMute = () => {
    const nextMuted = !muted;
    setMuted(nextMuted);
    soundEngine.setVolumes(nextMuted ? 0 : options?.sfxVolume || 0.55, nextMuted ? 0 : options?.musicVolume ?? 0);
    if (!nextMuted) soundEngine.play('click');
  };

  return (
    <div className={styles.shell}>
      <canvas ref={canvasRef} className={styles.canvas} aria-label="Armies of Gielinor tactical battlefield" onPointerDown={(e) => { dragRef.current = { active: true, moved: false, lastX: e.clientX, lastY: e.clientY }; e.currentTarget.setPointerCapture(e.pointerId); }} onPointerMove={handlePointerMove} onPointerUp={handlePointerUp} onWheel={(e) => { camRef.current.zoom = Math.max(0.45, Math.min(2.2, camRef.current.zoom * (e.deltaY < 0 ? 1.12 : 0.89))); }} />
      <div className={styles.topBar}>
        <div className={styles.topGroup}>
          <button type="button" className={styles.endTurnBtn} disabled={state.status !== 'playing' || isOpponentTurn} onClick={() => startEnemyPlayback({ ...state, selectedUid: null, selectedPortal: null }, enemyWeights)}>{isOpponentTurn ? 'ENEMY TURN...' : `END TURN ${readyCount > 0 ? `(${readyCount} ready)` : ''}`}</button>
          <span className={`${styles.pill} ${styles.goldPill}`}>★ {state.gold[0]} Mana</span>
          <button type="button" className={`${styles.powerBtn} ${state.godPower >= 100 && !isOpponentTurn ? styles.powerReady : ''}`} disabled={state.godPower < 100 || state.status !== 'playing' || isOpponentTurn} title={`${god.powerName}: ${god.powerDesc}`} onClick={() => { soundEngine.play('power'); onUpdateState(castGodPower(state)); }}>{god.powerName} ({state.godPower}%)</button>
          <button type="button" className={styles.toolBtn} disabled={!state.undoSnapshot || state.status !== 'playing' || isOpponentTurn} onClick={() => { soundEngine.play('click'); onUpdateState(undoLastMove(state)); }}>Undo Move</button>
        </div>
        <div className={styles.topGroup}>
          <div className={styles.commanderBanner}>
            <CoatOfArmsCanvas config={coatOfArms ?? DEFAULT_COAT_OF_ARMS} size={32} />
            <div className={styles.commanderMeta}><span className={styles.commanderName}>{commanderName || 'Commander'}</span><span className={styles.turnLabel}>Turn {state.turn} · {isOpponentTurn ? 'Enemy Turn' : 'Your Turn'}</span></div>
          </div>
          <button type="button" className={styles.toolBtn} title="Let local AI play your turn" disabled={state.status !== 'playing' || isOpponentTurn} onClick={() => { const afterP0 = executeAiTurnActions(state, 0); applyNext(afterP0); startEnemyPlayback({ ...afterP0, selectedUid: null, selectedPortal: null }, enemyWeights); }}>AI Turn</button>
          <button type="button" className={styles.toolBtn} onClick={() => { camRef.current.zoom = Math.min(2.2, camRef.current.zoom * 1.15); }}>+</button>
          <button type="button" className={styles.toolBtn} onClick={() => { camRef.current.zoom = Math.max(0.45, camRef.current.zoom * 0.87); }}>−</button>
          <button type="button" className={styles.toolBtn} onClick={resetCamera}>Center</button>
          <button type="button" className={styles.toolBtn} onClick={toggleMute} aria-label={muted ? 'Unmute audio' : 'Mute audio'}>{muted ? '🔇' : '🔊'}</button>
          {onOpenOptions && <button type="button" className={styles.toolBtn} onClick={() => { soundEngine.play('click'); onOpenOptions(); }} aria-label="Options">⚙</button>}
          <button type="button" className={styles.toolBtn} onClick={onRestart}>Restart</button>
          <button type="button" className={styles.toolBtn} onClick={onExit}>Exit</button>
        </div>
      </div>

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
              <button key={act.id} type="button" className={styles.abilityBtn} title={act.desc} onClick={() => applyNext(act.requiresTarget && act.targets[0] ? executeSpecialAction(state, selectedUnit.uid, act.targets[0].x, act.targets[0].y) : executeSpecialAction(state, selectedUnit.uid))}>{act.name}{act.goldCost > 0 ? ` (${act.goldCost}★)` : ''}</button>
            ))}
          </div>
        )}
        {!inspectUnit && hoveredTile && <div className={styles.pill}>{TERRAIN_NAMES[state.terrain[hoveredTile.y * state.w + hoveredTile.x]] ?? 'Plains'} ({hoveredTile.x}, {hoveredTile.y})</div>}
      </div>

      {!isOpponentTurn && state.selectedPortal && (
        <PortalSummonModal
          state={state}
          portal={state.selectedPortal}
          onSummon={(defId) => applyNext(summonUnitAtPortal(state, state.selectedPortal!.x, state.selectedPortal!.y, defId))}
          onClose={() => onUpdateState({ ...state, selectedPortal: null })}
        />
      )}

      <div className={styles.bottomRight}>
        <div className={styles.objectiveBox}><div className={styles.objectiveTitle}>{state.missionName}</div><div>{state.objectiveText}</div></div>
        <div className={styles.logBox}>{state.log.slice(0, 6).map((e) => <div key={e.id} className={styles.logLine}>[T{e.turn}] {e.text}</div>)}</div>
      </div>

      {isOpponentTurn && state.status === 'playing' && (
        <div className={styles.enemyTurnBanner} role="status" aria-live="polite">
          <span>⚔ Enemy Turn — {state.factionNames[state.activePlayer] || `Faction ${state.activePlayer}`}</span>
          {enemyTurnActive && <button type="button" className={styles.toolBtn} onClick={skipEnemyPlayback}>Skip</button>}
        </div>
      )}

      {!isOpponentTurn && turnToast && state.status === 'playing' && (
        <div key={turnToast.id} className={styles.yourTurnToast} role="status" aria-live="polite">
          <span>⚔ YOUR TURN · Turn {turnToast.turn}</span>
          {turnToast.manaGain > 0 && <span className={styles.yourTurnMana}>+{turnToast.manaGain} ★ Mana</span>}
        </div>
      )}

      {options?.showBattlePopup && state.lastClash && state.lastClash.id !== dismissedClashId && (
        <BattleClashOverlay
          clash={state.lastClash}
          fast={options?.animationSpeed === 'fast'}
          onDone={() => setDismissedClashId(state.lastClash!.id)}
        />
      )}

      {state.status !== 'playing' && (
        <div className={styles.modalBackdrop}>
          <div className={styles.modal}>
            <h2 className={styles.modalTitle}>{state.status === 'victory' ? 'VICTORY!' : 'DEFEAT'}</h2>
            <p>{state.status === 'victory' ? `${state.missionName} conquered in ${state.turn} turns!` : 'Your forces fell in battle. Regroup and strike again.'}</p>
            <div className={styles.modalStats}><div>Turns: <strong>{state.turn}</strong></div><div>Enemies Slain: <strong>{state.enemiesDefeated}</strong></div><div>Damage Taken: <strong>{state.damageTaken}</strong></div></div>
            <div className={styles.modalActions}>
              {state.status === 'victory' ? <button type="button" className={styles.endTurnBtn} onClick={() => onVictoryContinue(state)}>Continue Campaign →</button> : <button type="button" className={styles.endTurnBtn} onClick={onRestart}>Retry Mission</button>}
              <button type="button" className={styles.toolBtn} onClick={onExit}>Campaign Map</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
