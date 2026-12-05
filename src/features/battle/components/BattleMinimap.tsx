import { useEffect, useRef, type PointerEvent } from 'react';
import { TERRAIN } from '@/domain/terrain';
import type { BattleState } from '@/domain/types';
import { areAllies, computeVisibility } from '../engine';
import { getFactionFlagColor } from '../renderer';
import styles from './BattleMinimap.module.css';

interface BattleMinimapProps {
  state: BattleState;
  onFocusTile: (x: number, y: number) => void;
}

const TERRAIN_COLORS: Record<number, string> = {
  [TERRAIN.OPEN]: '#5a7833',
  [TERRAIN.TRACK]: '#948b78',
  [TERRAIN.MOUNTAIN]: '#7b8088',
  [TERRAIN.FOREST]: '#2f5222',
  [TERRAIN.RIVER]: '#2b78b5',
  [TERRAIN.SWAMP]: '#45583a',
  [TERRAIN.SEA]: '#1d568a',
  [TERRAIN.PORTAL]: '#c864f5',
  [TERRAIN.VILLAGE]: '#d9b24c',
  [TERRAIN.TOWER]: '#a4acb8',
  [TERRAIN.BRIDGE]: '#ae8752',
  [TERRAIN.TEMP_PORTAL]: '#d682ff',
  [TERRAIN.WALL]: '#5c5850',
  [TERRAIN.DESTROYED_WALL]: '#7d7567',
  [TERRAIN.TEMPLE]: '#f5d96e',
  [TERRAIN.STANDING_STONE]: '#969696',
};

export function BattleMinimap({ state, onFocusTile }: BattleMinimapProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const draggingRef = useRef(false);

  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    const scale = Math.max(4, Math.min(8, Math.floor(156 / Math.max(state.w, state.h, 1))));
    canvas.width = state.w * scale;
    canvas.height = state.h * scale;

    const viewerTeam = state.teams?.[state.activePlayer] ?? state.activePlayer;
    const vis = state.fogEnabled ? computeVisibility(state, viewerTeam) : null;

    for (let y = 0; y < state.h; y++) {
      for (let x = 0; x < state.w; x++) {
        const i = y * state.w + x;
        ctx.fillStyle = TERRAIN_COLORS[state.terrain[i]] ?? '#5a7833';
        ctx.fillRect(x * scale, y * scale, scale, scale);

        const own = state.owners[i];
        if (own >= 0 && (!vis || vis[i] === 1 || areAllies(state, own, state.activePlayer))) {
          const isAlly = own !== state.activePlayer && areAllies(state, own, state.activePlayer);
          ctx.fillStyle = getFactionFlagColor(own, state.godId, isAlly, undefined, state.factionNames?.[own]);
          ctx.fillRect(x * scale + 1, y * scale + 1, Math.max(2, scale - 2), Math.max(2, scale - 2));
        }

        if (vis && vis[i] === 0) {
          ctx.fillStyle = 'rgba(8, 10, 14, 0.68)';
          ctx.fillRect(x * scale, y * scale, scale, scale);
        }
      }
    }

    for (const u of state.units) {
      if (u.hp <= 0) continue;
      const idx = u.y * state.w + u.x;
      if (vis && !areAllies(state, u.owner, state.activePlayer) && vis[idx] === 0) continue;
      const isAlly = u.owner !== state.activePlayer && areAllies(state, u.owner, state.activePlayer);
      ctx.fillStyle = getFactionFlagColor(u.owner, state.godId, isAlly, undefined, state.factionNames?.[u.owner]);
      ctx.fillRect(u.x * scale, u.y * scale, scale, scale);
      ctx.strokeStyle = u.uid === state.selectedUid ? '#ffe56b' : '#0f1218';
      ctx.lineWidth = u.uid === state.selectedUid ? 2 : 1;
      ctx.strokeRect(u.x * scale + 0.5, u.y * scale + 0.5, scale - 1, scale - 1);
    }
  }, [state]);

  const jumpFromPointer = (e: PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const tx = Math.max(0, Math.min(state.w - 1, Math.floor(((e.clientX - rect.left) / rect.width) * state.w)));
    const ty = Math.max(0, Math.min(state.h - 1, Math.floor(((e.clientY - rect.top) / rect.height) * state.h)));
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
