import { useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject, type PointerEvent, type WheelEvent } from 'react';
import { DEFAULT_COAT_OF_ARMS, type CoatOfArmsConfig } from '@/domain/heraldry';
import type { BattleState } from '@/domain/types';
import { getUnitDef, ROLES } from '@/domain/units';
import { soundEngine } from '@/shared/audio/sound';
import type { GameOptions } from '@/shared/storage/profile';
import { coordKey, isHumanPlayer, selectTile } from '../engine';
import { cameraTargetForTile, createInitialCamera, pickTileOrUnitAtScreen, renderBattleCanvas, type Camera } from '../renderer';

export function playTransitionSfx(prev: BattleState, next: BattleState): void {
  if (prev.status === 'playing' && next.status === 'victory') { soundEngine.play('victory'); return; }
  if (prev.status === 'playing' && next.status === 'defeat') { soundEngine.play('defeat'); return; }
  const capturedStruct = next.owners.some((o, i) => o >= 0 && o !== prev.owners[i] && prev.terrain[i] === next.terrain[i]);
  if (capturedStruct) soundEngine.play('capture');
  if (next.lastAction && next.lastAction.ts !== prev.lastAction?.ts) {
    if (next.lastAction.type === 'move') soundEngine.play(next.godPower > prev.godPower ? 'capture' : 'move');
    else if (next.lastAction.type === 'summon') soundEngine.play('summon');
    else if (next.lastAction.type === 'attack') {
      const atk = prev.units.find((u) => u.uid === prev.selectedUid) ?? next.units.find((u) => u.x === next.lastAction?.fromX && u.y === next.lastAction?.fromY);
      const role = atk ? getUnitDef(atk.defId).role : ROLES.MELEE;
      soundEngine.play(role === ROLES.RANGED ? 'ranged' : role === ROLES.MAGE ? 'magic' : 'attack');
    } else if (next.lastAction.type === 'ability') {
      const latest = next.floating[next.floating.length - 1];
      const txt = latest?.text ?? '';
      const sfx = latest?.kind === 'capture' ? (txt.includes('TURN') || txt === 'CAPTURED!' ? 'capture' : 'select')
        : latest?.kind === 'heal' ? 'heal'
          : txt === 'CURSED' || txt === 'POISONED' || txt === 'WEAKENED' || txt === 'ENTANGLED' || txt === 'PARALYZED!' ? 'curse'
            : txt === 'RAISE!' || txt === 'RAISED!' || txt === 'PORTAL!' ? 'summon'
              : latest?.kind === 'gold' || txt.startsWith('RANK') || txt === 'SHIELDED' || txt === 'REFRESH!' || txt === 'EQUIPPED' || txt.includes('PWR') || txt.includes('SPD') || txt === 'VAMPIRIC' || txt === 'CLONE GUARD' ? 'power'
                : txt === 'BREACHED!' ? 'attack' : 'magic';
      soundEngine.play(sfx);
    }
    return;
  }
  if (isHumanPlayer(next, next.activePlayer) && (prev.activePlayer !== next.activePlayer || next.turn > prev.turn)) soundEngine.play('turn');
  else if (next.selectedUid !== null && next.selectedUid !== prev.selectedUid) soundEngine.play('select');
  else if (next.selectedPortal !== null && next.selectedPortal !== prev.selectedPortal) soundEngine.play('click');
}

export interface PendingAbilityState {
  unitUid: number;
  label: string;
  targets: Array<{ x: number; y: number }>;
}

interface UseBattleCanvasArgs {
  state: BattleState;
  stateRef: MutableRefObject<BattleState>;
  optionsRef: MutableRefObject<GameOptions | undefined>;
  crestRef: MutableRefObject<CoatOfArmsConfig | undefined>;
  isOpponentTurnRef: MutableRefObject<boolean>;
  pendingAbility?: PendingAbilityState | null;
  resetVersion?: number;
  onSelectAbilityTarget?: (tx: number, ty: number) => void;
  onCancelAbility?: () => void;
  onCycleReadyUnit?: () => void;
  onUpdateState: (next: BattleState) => void;
  applyNext: (next: BattleState) => void;
}

const PAN_MAP: Record<string, [number, number]> = {
  ArrowLeft: [1, 0], a: [1, 0], A: [1, 0],
  ArrowRight: [-1, 0], d: [-1, 0], D: [-1, 0],
  ArrowUp: [0, 1], w: [0, 1], W: [0, 1],
  ArrowDown: [0, -1], s: [0, -1], S: [0, -1],
};

export function useBattleCanvas({
  state, stateRef, optionsRef, crestRef, isOpponentTurnRef,
  pendingAbility, resetVersion, onSelectAbilityTarget, onCancelAbility, onCycleReadyUnit, onUpdateState, applyNext,
}: UseBattleCanvasArgs) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [viewport, setViewport] = useState({ w: window.innerWidth, h: window.innerHeight });
  const [hoveredTile, setHoveredTile] = useState<{ x: number; y: number } | null>(null);
  const hoveredRef = useRef(hoveredTile);
  hoveredRef.current = hoveredTile;
  const pendingAbilityRef = useRef(pendingAbility ?? null);
  pendingAbilityRef.current = pendingAbility ?? null;
  const pendingTargetSet = useMemo(
    () => (pendingAbility ? new Set(pendingAbility.targets.map((t) => coordKey(t.x, t.y))) : undefined),
    [pendingAbility],
  );
  const pendingTargetSetRef = useRef(pendingTargetSet);
  pendingTargetSetRef.current = pendingTargetSet;
  const onSelectAbilityRef = useRef(onSelectAbilityTarget);
  onSelectAbilityRef.current = onSelectAbilityTarget;
  const onCancelAbilityRef = useRef(onCancelAbility);
  onCancelAbilityRef.current = onCancelAbility;
  const onCycleReadyRef = useRef(onCycleReadyUnit);
  onCycleReadyRef.current = onCycleReadyUnit;

  const focusPoint = useMemo(() => {
    const p0 = state.units.filter((u) => u.owner === 0 && u.hp > 0);
    return p0.length === 0 ? undefined : { x: p0.reduce((s, u) => s + u.x, 0) / p0.length, y: p0.reduce((s, u) => s + u.y, 0) / p0.length };
  }, [state.campaignId, state.missionId, resetVersion]);

  const camRef = useRef<Camera>(createInitialCamera(state.w, state.h, window.innerWidth, window.innerHeight, focusPoint));
  const dragRef = useRef({ active: false, moved: false, lastX: 0, lastY: 0 });
  const resetCamera = useCallback(() => {
    camRef.current = createInitialCamera(stateRef.current.w, stateRef.current.h, viewport.w, viewport.h, focusPoint);
  }, [viewport.w, viewport.h, focusPoint, stateRef]);

  useEffect(() => {
    camRef.current = createInitialCamera(state.w, state.h, viewport.w, viewport.h, focusPoint);
  }, [state.campaignId, state.missionId, resetVersion]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const updateSize = () => {
      const r = canvas.getBoundingClientRect();
      setViewport({ w: Math.max(320, Math.round(r.width)), h: Math.max(240, Math.round(r.height)) });
    };
    updateSize();
    const ro = new ResizeObserver(updateSize);
    ro.observe(canvas);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const dir = PAN_MAP[e.key];
      if (dir) {
        const step = 36 / camRef.current.zoom;
        camRef.current.x += dir[0] * step;
        camRef.current.y += dir[1] * step;
      } else if (e.key === 'Tab' && stateRef.current.status === 'playing' && isHumanPlayer(stateRef.current, stateRef.current.activePlayer)) {
        e.preventDefault();
        onCycleReadyRef.current?.();
      } else if (e.key === 'Escape' && isHumanPlayer(stateRef.current, stateRef.current.activePlayer)) {
        if (pendingAbilityRef.current) onCancelAbilityRef.current?.();
        else onUpdateState({ ...stateRef.current, selectedUid: null, selectedPortal: null, selectedEquipmentId: null });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onUpdateState, stateRef]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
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
        hoveredTile: hoveredRef.current,
        timeSec: ts / 1000,
        showGridCoords: optionsRef.current?.showGridCoords,
        playerColor: customPrimary,
        animationSpeed: optionsRef.current?.animationSpeed,
        abilityTargets: pendingAbilityRef.current?.targets,
      });
      rafId = requestAnimationFrame(frame);
    };
    rafId = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(rafId);
  }, [viewport, stateRef, optionsRef, crestRef]);

  const toLocal = (cx: number, cy: number) => {
    const r = canvasRef.current?.getBoundingClientRect();
    return r ? { x: cx - r.left, y: cy - r.top } : { x: 0, y: 0 };
  };

  const handlePointerDown = (e: PointerEvent<HTMLCanvasElement>) => {
    if (e.button === 2) return;
    dragRef.current = { active: true, moved: false, lastX: e.clientX, lastY: e.clientY };
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handlePointerMove = (e: PointerEvent<HTMLCanvasElement>) => {
    const local = toLocal(e.clientX, e.clientY);
    if (dragRef.current.active) {
      const dx = e.clientX - dragRef.current.lastX;
      const dy = e.clientY - dragRef.current.lastY;
      if (Math.abs(dx) + Math.abs(dy) > 4) dragRef.current.moved = true;
      if (dragRef.current.moved) {
        camRef.current.x += dx / camRef.current.zoom;
        camRef.current.y += dy / camRef.current.zoom;
        dragRef.current.lastX = e.clientX;
        dragRef.current.lastY = e.clientY;
        return;
      }
    }
    const { tx, ty } = pickTileOrUnitAtScreen(
      stateRef.current, local.x, local.y, camRef.current, viewport.w, viewport.h, pendingTargetSetRef.current,
    );
    setHoveredTile(tx >= 0 && ty >= 0 && tx < state.w && ty < state.h ? (p) => (p?.x === tx && p?.y === ty ? p : { x: tx, y: ty }) : null);
  };

  const handlePointerUp = (e: PointerEvent<HTMLCanvasElement>) => {
    if (e.button === 2) {
      if (pendingAbilityRef.current) {
        onCancelAbilityRef.current?.();
      } else if (!isOpponentTurnRef.current && isHumanPlayer(stateRef.current, stateRef.current.activePlayer)) {
        const cur = stateRef.current;
        if (cur.selectedEquipmentId != null || cur.selectedUid !== null || cur.selectedPortal !== null) {
          onUpdateState({ ...cur, selectedEquipmentId: null, selectedUid: null, selectedPortal: null });
        }
      }
      return;
    }
    const wasDrag = dragRef.current.moved;
    dragRef.current.active = false;
    if (!wasDrag && !isOpponentTurnRef.current && isHumanPlayer(stateRef.current, stateRef.current.activePlayer)) {
      const local = toLocal(e.clientX, e.clientY);
      const { tx, ty } = pickTileOrUnitAtScreen(
        stateRef.current, local.x, local.y, camRef.current, viewport.w, viewport.h, pendingTargetSetRef.current,
      );
      if (tx >= 0 && ty >= 0 && tx < state.w && ty < state.h) {
        if (pendingAbilityRef.current) {
          if (pendingTargetSetRef.current?.has(coordKey(tx, ty))) onSelectAbilityRef.current?.(tx, ty);
          else onCancelAbilityRef.current?.();
        } else {
          applyNext(selectTile(stateRef.current, tx, ty));
        }
      }
    }
  };

  const handleWheel = (e: WheelEvent<HTMLCanvasElement>) => {
    camRef.current.zoom = Math.max(0.45, Math.min(2.2, camRef.current.zoom * (e.deltaY < 0 ? 1.12 : 0.89)));
  };

  const zoomBy = (factor: number) => {
    camRef.current.zoom = Math.max(0.45, Math.min(2.2, camRef.current.zoom * factor));
  };

  const focusTile = useCallback((tx: number, ty: number) => {
    const target = cameraTargetForTile(tx, ty);
    camRef.current.x = target.x;
    camRef.current.y = target.y;
  }, []);

  return {
    canvasRef, camRef, viewport, hoveredTile, resetCamera, zoomBy, focusTile,
    handlePointerDown, handlePointerMove, handlePointerUp, handleWheel,
  };
}
