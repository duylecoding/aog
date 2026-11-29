import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { soundEngine } from '../audio/sound';
import { getGodInfo } from '../data/gods';
import { DEFAULT_COAT_OF_ARMS, type CoatOfArmsConfig } from '../data/heraldry';
import { TERRAIN_NAMES } from '../data/terrain';
import { TUTORIAL_STEPS } from '../data/tutorial';
import { getUnitDef, ROLES } from '../data/units';
import { executeSpecialAction, getAvailableSpecialActions } from '../engine/abilities';
import { endPlayerTurn, executeAiTurnActions } from '../engine/ai';
import { NAIVE_WEIGHTS, TACTICAL_WEIGHTS, TRAINED_WEIGHTS } from '../engine/ai-weights';
import { castGodPower, selectTile, summonUnitAtPortal, undoLastMove } from '../engine/battle';
import { previewCombat } from '../engine/combat';
import { getAttackableTargets, getUnitAt } from '../engine/grid';
import type { GameOptions } from '../engine/profile';
import { renderBattleCanvas } from '../renderer/canvas-view';
import { createInitialCamera, screenToTile, type Camera } from '../renderer/iso';
import type { BattleState } from '../types/game';
import styles from './BattleScreen.module.css';
import { CoatOfArmsCanvas } from './CoatOfArmsCanvas';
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
      soundEngine.play(latest?.kind === 'heal' ? 'heal' : latest?.text === 'CURSED' ? 'curse' : latest?.text === 'RAISE!' || latest?.text === 'PORTAL!' ? 'summon' : 'attack');
    }
    return;
  }
  if (next.turn > prev.turn) soundEngine.play('turn');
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
  const [muted, setMuted] = useState(() => (options?.sfxVolume ?? 0.7) === 0 && (options?.musicVolume ?? 0.45) === 0);
  const [tutStep, setTutStep] = useState(0);
  const hoveredRef = useRef(hoveredTile); hoveredRef.current = hoveredTile;

  useEffect(() => { setMuted((options?.sfxVolume ?? 0.7) === 0 && (options?.musicVolume ?? 0.45) === 0); }, [options?.sfxVolume, options?.musicVolume]);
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
      else if (e.key === 'Escape') onUpdateState({ ...stateRef.current, selectedUid: null, selectedPortal: null });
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
      renderBattleCanvas(ctx, stateRef.current, camRef.current, viewport.w, viewport.h, {
        hoveredTile: hoveredRef.current, timeSec: ts / 1000, showGridCoords: optionsRef.current?.showGridCoords,
        playerColor: crestRef.current?.primaryColor, animationSpeed: optionsRef.current?.animationSpeed,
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
    const { tx, ty } = screenToTile(local.x, local.y, camRef.current, viewport.w, viewport.h);
    setHoveredTile(tx >= 0 && ty >= 0 && tx < state.w && ty < state.h ? (p) => (p?.x === tx && p?.y === ty ? p : { x: tx, y: ty }) : null);
  };
  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const wasDrag = dragRef.current.moved;
    dragRef.current.active = false;
    if (!wasDrag) {
      const local = toLocal(e.clientX, e.clientY);
      const { tx, ty } = screenToTile(local.x, local.y, camRef.current, viewport.w, viewport.h);
      if (tx >= 0 && ty >= 0 && tx < state.w && ty < state.h) applyNext(selectTile(stateRef.current, tx, ty));
    }
  };

  const selectedUnit = state.selectedUid !== null ? state.units.find((u) => u.uid === state.selectedUid && u.hp > 0) ?? null : null;
  const hoveredUnit = hoveredTile ? getUnitAt(state, hoveredTile.x, hoveredTile.y) ?? null : null;
  const inspectUnit = hoveredUnit ?? selectedUnit;
  const specialActions = useMemo(() => (selectedUnit && selectedUnit.owner === 0 && state.activePlayer === 0 ? getAvailableSpecialActions(state, selectedUnit) : []), [state, selectedUnit]);
  const combatPreview = useMemo(() => (!selectedUnit || selectedUnit.owner !== 0 || !hoveredUnit || hoveredUnit.owner === 0 ? null : getAttackableTargets(state, selectedUnit).some((t) => t.uid === hoveredUnit.uid) ? previewCombat(state, selectedUnit, hoveredUnit) : null), [state, selectedUnit, hoveredUnit]);

  const god = getGodInfo(state.godId);
  const readyCount = state.units.filter((u) => u.owner === 0 && u.hp > 0 && !u.acted).length;
  const enemyWeights = pickEnemyWeights(options?.aiDifficulty);
  const toggleMute = () => {
    const nextMuted = !muted;
    setMuted(nextMuted);
    soundEngine.setVolumes(nextMuted ? 0 : options?.sfxVolume || 0.7, nextMuted ? 0 : options?.musicVolume || 0.45);
    if (!nextMuted) soundEngine.play('click');
  };

  return (
    <div className={styles.shell}>
      <canvas ref={canvasRef} className={styles.canvas} aria-label="Armies of Gielinor tactical battlefield" onPointerDown={(e) => { dragRef.current = { active: true, moved: false, lastX: e.clientX, lastY: e.clientY }; e.currentTarget.setPointerCapture(e.pointerId); }} onPointerMove={handlePointerMove} onPointerUp={handlePointerUp} onWheel={(e) => { camRef.current.zoom = Math.max(0.45, Math.min(2.2, camRef.current.zoom * (e.deltaY < 0 ? 1.12 : 0.89))); }} />
      <div className={styles.topBar}>
        <div className={styles.topGroup}>
          <button type="button" className={styles.endTurnBtn} disabled={state.status !== 'playing'} onClick={() => applyNext(endPlayerTurn(state, enemyWeights))}>END TURN {readyCount > 0 ? `(${readyCount} ready)` : ''}</button>
          <span className={`${styles.pill} ${styles.goldPill}`}>★ {state.gold[0]} Gold</span>
          <button type="button" className={`${styles.powerBtn} ${state.godPower >= 100 ? styles.powerReady : ''}`} disabled={state.godPower < 100 || state.status !== 'playing'} title={`${god.powerName}: ${god.powerDesc}`} onClick={() => { soundEngine.play('power'); onUpdateState(castGodPower(state)); }}>{god.powerName} ({state.godPower}%)</button>
          <button type="button" className={styles.toolBtn} disabled={!state.undoSnapshot || state.status !== 'playing'} onClick={() => { soundEngine.play('click'); onUpdateState(undoLastMove(state)); }}>Undo Move</button>
        </div>
        <div className={styles.topGroup}>
          <div className={styles.commanderBanner}>
            <CoatOfArmsCanvas config={coatOfArms ?? DEFAULT_COAT_OF_ARMS} size={32} />
            <div className={styles.commanderMeta}><span className={styles.commanderName}>{commanderName || 'Commander'}</span><span className={styles.turnLabel}>Turn {state.turn} · {god.name}</span></div>
          </div>
          <button type="button" className={styles.toolBtn} title="Let local AI play your turn" disabled={state.status !== 'playing'} onClick={() => applyNext(endPlayerTurn(executeAiTurnActions(state, 0), enemyWeights))}>AI Turn</button>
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
        {inspectUnit && <UnitCard unit={inspectUnit} terrainType={state.terrain[inspectUnit.y * state.w + inspectUnit.x]} combatPreview={combatPreview} />}
        {specialActions.length > 0 && selectedUnit && (
          <div className={styles.abilityBar}>
            {specialActions.map((act) => (
              <button key={act.id} type="button" className={styles.abilityBtn} title={act.desc} onClick={() => applyNext(act.requiresTarget && act.targets[0] ? executeSpecialAction(state, selectedUnit.uid, act.targets[0].x, act.targets[0].y) : executeSpecialAction(state, selectedUnit.uid))}>{act.name}{act.goldCost > 0 ? ` (${act.goldCost}g)` : ''}</button>
            ))}
          </div>
        )}
        {!inspectUnit && hoveredTile && <div className={styles.pill}>{TERRAIN_NAMES[state.terrain[hoveredTile.y * state.w + hoveredTile.x]] ?? 'Plains'} ({hoveredTile.x}, {hoveredTile.y})</div>}
        {state.selectedPortal && (
          <div className={styles.summonDrawer}>
            <div className={styles.summonHead}><span>Summon at Portal</span><button type="button" className={styles.toolBtn} onClick={() => onUpdateState({ ...state, selectedPortal: null })}>✕</button></div>
            {state.playerRoster.map((defId) => {
              const def = getUnitDef(defId);
              return <button key={defId} type="button" className={styles.summonItem} disabled={state.gold[0] < def.cost} onClick={() => applyNext(summonUnitAtPortal(state, state.selectedPortal!.x, state.selectedPortal!.y, defId))}><span><strong>{def.name}</strong> · HP {def.maxStr} · Mov {def.speed}</span><span className={styles.summonCost}>{def.cost}★</span></button>;
            })}
          </div>
        )}
      </div>

      <div className={styles.bottomRight}>
        <div className={styles.objectiveBox}><div className={styles.objectiveTitle}>{state.missionName}</div><div>{state.objectiveText}</div></div>
        <div className={styles.logBox}>{state.log.slice(0, 6).map((e) => <div key={e.id} className={styles.logLine}>[T{e.turn}] {e.text}</div>)}</div>
      </div>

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
