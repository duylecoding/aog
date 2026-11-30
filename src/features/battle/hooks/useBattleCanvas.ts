import { useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject, type PointerEvent, type WheelEvent } from 'react';
import { DEFAULT_COAT_OF_ARMS, type CoatOfArmsConfig } from '@/domain/heraldry';
import type { BattleState } from '@/domain/types';
import type { GameOptions } from '@/shared/storage/profile';
import { selectTile } from '../engine';
import { createInitialCamera, pickTileOrUnitAtScreen, renderBattleCanvas, type Camera } from '../renderer';

interface UseBattleCanvasArgs {
  state: BattleState;
  stateRef: MutableRefObject<BattleState>;
  optionsRef: MutableRefObject<GameOptions | undefined>;
  crestRef: MutableRefObject<CoatOfArmsConfig | undefined>;
  isOpponentTurn: boolean;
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
  state, stateRef, optionsRef, crestRef, isOpponentTurn, onUpdateState, applyNext,
}: UseBattleCanvasArgs) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [viewport, setViewport] = useState({ w: window.innerWidth, h: window.innerHeight });
  const [hoveredTile, setHoveredTile] = useState<{ x: number; y: number } | null>(null);
  const hoveredRef = useRef(hoveredTile);
  hoveredRef.current = hoveredTile;

  const focusPoint = useMemo(() => {
    const p0 = state.units.filter((u) => u.owner === 0 && u.hp > 0);
    return p0.length === 0 ? undefined : { x: p0.reduce((s, u) => s + u.x, 0) / p0.length, y: p0.reduce((s, u) => s + u.y, 0) / p0.length };
  }, [state.campaignId, state.missionId]);

  const camRef = useRef<Camera>(createInitialCamera(state.w, state.h, window.innerWidth, window.innerHeight, focusPoint));
  const dragRef = useRef({ active: false, moved: false, lastX: 0, lastY: 0 });
  const resetCamera = useCallback(() => {
    camRef.current = createInitialCamera(stateRef.current.w, stateRef.current.h, viewport.w, viewport.h, focusPoint);
  }, [viewport.w, viewport.h, focusPoint, stateRef]);

  useEffect(() => {
    camRef.current = createInitialCamera(state.w, state.h, viewport.w, viewport.h, focusPoint);
  }, [state.campaignId, state.missionId]);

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
      } else if (e.key === 'Escape' && stateRef.current.activePlayer === 0) {
        onUpdateState({ ...stateRef.current, selectedUid: null, selectedPortal: null });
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
    const { tx, ty } = pickTileOrUnitAtScreen(stateRef.current, local.x, local.y, camRef.current, viewport.w, viewport.h);
    setHoveredTile(tx >= 0 && ty >= 0 && tx < state.w && ty < state.h ? (p) => (p?.x === tx && p?.y === ty ? p : { x: tx, y: ty }) : null);
  };

  const handlePointerUp = (e: PointerEvent<HTMLCanvasElement>) => {
    const wasDrag = dragRef.current.moved;
    dragRef.current.active = false;
    if (!wasDrag && !isOpponentTurn && stateRef.current.activePlayer === 0) {
      const local = toLocal(e.clientX, e.clientY);
      const { tx, ty } = pickTileOrUnitAtScreen(stateRef.current, local.x, local.y, camRef.current, viewport.w, viewport.h);
      if (tx >= 0 && ty >= 0 && tx < state.w && ty < state.h) applyNext(selectTile(stateRef.current, tx, ty));
    }
  };

  const handleWheel = (e: WheelEvent<HTMLCanvasElement>) => {
    camRef.current.zoom = Math.max(0.45, Math.min(2.2, camRef.current.zoom * (e.deltaY < 0 ? 1.12 : 0.89)));
  };

  const zoomBy = (factor: number) => {
    camRef.current.zoom = Math.max(0.45, Math.min(2.2, camRef.current.zoom * factor));
  };

  return {
    canvasRef, camRef, viewport, hoveredTile, resetCamera, zoomBy,
    handlePointerDown, handlePointerMove, handlePointerUp, handleWheel,
  };
}
