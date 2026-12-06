import { useEffect, useRef, type PointerEvent } from 'react';
import { TERRAIN, THEMES } from '@/domain/terrain';
import type { BattleState } from '@/domain/types';
import { areAllies, computeVisibility } from '../engine';
import { getFactionFlagColor } from '../renderer';
import styles from './BattleMinimap.module.css';

interface BattleMinimapProps {
  state: BattleState;
  onFocusTile: (x: number, y: number) => void;
}

const THEME_OPEN_COLOR: Record<number, string> = {
  [THEMES.PLAINS]: '#5a7833',
  [THEMES.DESERT]: '#bfa062',
  [THEMES.BURNT]: '#3a3430',
  [THEMES.SWAMP]: '#465836',
  [THEMES.ICE]: '#b9cedc',
};

const TERRAIN_COLORS: Record<number, string> = {
  [TERRAIN.TRACK]: '#9b917d',
  [TERRAIN.MOUNTAIN]: '#7b8088',
  [TERRAIN.FOREST]: '#294c1f',
  [TERRAIN.RIVER]: '#2b78b5',
  [TERRAIN.SWAMP]: '#3f5234',
  [TERRAIN.SEA]: '#1d568a',
  [TERRAIN.PORTAL]: '#a8adb8',
  [TERRAIN.VILLAGE]: '#d9b24c',
  [TERRAIN.TOWER]: '#a4acb8',
  [TERRAIN.BRIDGE]: '#ae8752',
  [TERRAIN.TEMP_PORTAL]: '#4fe8d8',
  [TERRAIN.WALL]: '#5c5850',
  [TERRAIN.DESTROYED_WALL]: '#7d7567',
  [TERRAIN.TEMPLE]: '#f5d96e',
  [TERRAIN.STANDING_STONE]: '#969696',
};

const PAD = 5;

function getIsoMetrics(w: number, h: number) {
  const span = Math.max(1, w + h);
  const halfW = Math.max(2.2, Math.min(4.6, 176 / span));
  const halfH = halfW * 0.5;
  return {
    halfW,
    halfH,
    canvasW: Math.ceil(span * halfW) + PAD * 2,
    canvasH: Math.ceil(span * halfH) + PAD * 2,
  };
}

function drawMiniDiamond(ctx: CanvasRenderingContext2D, cx: number, cy: number, hw: number, hh: number): void {
  ctx.beginPath();
  ctx.moveTo(cx, cy - hh);
  ctx.lineTo(cx + hw, cy);
  ctx.lineTo(cx, cy + hh);
  ctx.lineTo(cx - hw, cy);
  ctx.closePath();
  ctx.fill();
}

export function BattleMinimap({ state, onFocusTile }: BattleMinimapProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const draggingRef = useRef(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    const { halfW, halfH, canvasW, canvasH } = getIsoMetrics(state.w, state.h);
    canvas.width = canvasW;
    canvas.height = canvasH;

    ctx.fillStyle = '#0c1017';
    ctx.fillRect(0, 0, canvasW, canvasH);

    const openCol = THEME_OPEN_COLOR[state.theme] ?? '#5a7833';
    const viewerTeam = state.teams?.[state.activePlayer] ?? state.activePlayer;
    const vis = state.fogEnabled ? computeVisibility(state, viewerTeam) : null;

    // Draw isometric diamond matching iso.ts: (0,0)=left, (w-1,0)=top, (w-1,h-1)=right, (0,h-1)=bottom
    for (let y = 0; y < state.h; y++) {
      for (let x = 0; x < state.w; x++) {
        const i = y * state.w + x;
        const cx = PAD + (x + y + 1) * halfW;
        const cy = PAD + (y - x + state.w) * halfH;
        const tile = state.terrain[i];

        ctx.fillStyle = tile === TERRAIN.OPEN ? openCol : (TERRAIN_COLORS[tile] ?? openCol);
        drawMiniDiamond(ctx, cx, cy, halfW + 0.35, halfH + 0.35);

        const own = state.owners[i];
        if (own >= 0 && (!vis || vis[i] === 1 || areAllies(state, own, state.activePlayer))) {
          const isAlly = own !== state.activePlayer && areAllies(state, own, state.activePlayer);
          ctx.fillStyle = getFactionFlagColor(own, state.godId, isAlly, undefined, state.factionNames?.[own]);
          drawMiniDiamond(ctx, cx, cy, Math.max(2, halfW * 0.9), Math.max(1.2, halfH * 0.9));
        }

        if (vis && vis[i] === 0) {
          ctx.fillStyle = 'rgba(8, 10, 14, 0.7)';
          drawMiniDiamond(ctx, cx, cy, halfW + 0.35, halfH + 0.35);
        }
      }
    }

    const dotR = Math.max(2.3, halfW * 0.72);
    for (const u of state.units) {
      if (u.hp <= 0) continue;
      const idx = u.y * state.w + u.x;
      if (vis && !areAllies(state, u.owner, state.activePlayer) && vis[idx] === 0) continue;
      const cx = PAD + (u.x + u.y + 1) * halfW;
      const cy = PAD + (u.y - u.x + state.w) * halfH;
      const isAlly = u.owner !== state.activePlayer && areAllies(state, u.owner, state.activePlayer);
      ctx.beginPath();
      ctx.arc(cx, cy, dotR, 0, Math.PI * 2);
      ctx.fillStyle = getFactionFlagColor(u.owner, state.godId, isAlly, undefined, state.factionNames?.[u.owner]);
      ctx.fill();
      ctx.strokeStyle = u.uid === state.selectedUid ? '#ffe56b' : '#0b0e14';
      ctx.lineWidth = u.uid === state.selectedUid ? 1.8 : 1;
      ctx.stroke();
    }
  }, [state]);

  const jumpFromPointer = (e: PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const { halfW, halfH, canvasW, canvasH } = getIsoMetrics(state.w, state.h);
    const lx = ((e.clientX - rect.left) / rect.width) * canvasW;
    const ly = ((e.clientY - rect.top) / rect.height) * canvasH;
    const ux = (lx - PAD) / halfW - 1;
    const uy = (ly - PAD) / halfH - state.w;
    const tx = Math.max(0, Math.min(state.w - 1, Math.round((ux - uy) / 2)));
    const ty = Math.max(0, Math.min(state.h - 1, Math.round((ux + uy) / 2)));
    onFocusTile(tx, ty);
  };

  return (
    <div className={styles.wrap} aria-label="Tactical Minimap">
      <div className={styles.header}>
        <span>Map</span>
        <span>{state.w}×{state.h}</span>
      </div>
      <canvas
        ref={canvasRef}
        className={styles.canvas}
        aria-label="Battlefield minimap — click to pan camera"
        onPointerDown={(e) => {
          draggingRef.current = true;
          jumpFromPointer(e);
        }}
        onPointerMove={(e) => {
          if (draggingRef.current) jumpFromPointer(e);
        }}
        onPointerUp={() => { draggingRef.current = false; }}
        onPointerLeave={() => { draggingRef.current = false; }}
      />
    </div>
  );
}
