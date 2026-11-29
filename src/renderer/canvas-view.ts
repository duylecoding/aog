import { getBreachWallTargets } from '../engine/abilities';
import { computeVisibility } from '../engine/fog';
import { areAllies, computeWalkingGrid, coordKey, getAttackableTargets, getSupportTargets, reconstructPath } from '../engine/grid';
import type { BattleState, LastBattleAction } from '../types/game';
import { TILE_H, TILE_W, tileToScreen, traceDiamond, type Camera } from './iso';
import { drawTile } from './terrain-draw';
import { drawUnit } from './unit-draw';

export interface RenderOptions {
  hoveredTile: { x: number; y: number } | null;
  timeSec: number;
  showGridCoords?: boolean;
  playerColor?: string;
  animationSpeed?: 'normal' | 'fast';
}

function drawActionFx(
  ctx: CanvasRenderingContext2D, act: LastBattleAction, cam: Camera,
  width: number, height: number, hw: number, hh: number, now: number, fast: boolean,
): void {
  const duration = fast ? 0.25 : 0.45;
  const elapsed = (now - act.ts) / 1000;
  if (elapsed < 0 || elapsed > duration) return;

  const t = Math.min(1, elapsed / duration);
  const from = tileToScreen(act.fromX, act.fromY, cam, width, height);
  const to = tileToScreen(act.toX, act.toY, cam, width, height);
  ctx.save();

  if (act.type === 'attack' || act.type === 'ability') {
    const glowCol = act.type === 'ability' ? '108, 224, 255' : '255, 178, 72';
    if (act.fromX !== act.toX || act.fromY !== act.toY) {
      const fxY0 = from.sy - hh * 0.4;
      const fxY1 = to.sy - hh * 0.4;
      const headT = Math.min(1, t * 1.45);
      const tailT = Math.max(0, headT - 0.42);
      const hx = from.sx + (to.sx - from.sx) * headT;
      const hy = fxY0 + (fxY1 - fxY0) * headT;
      const tx = from.sx + (to.sx - from.sx) * tailT;
      const ty = fxY0 + (fxY1 - fxY0) * tailT;
      const alpha = Math.max(0, 1 - Math.max(0, t - 0.55) / 0.45);

      ctx.lineCap = 'round';
      ctx.strokeStyle = `rgba(${glowCol}, ${0.75 * alpha})`;
      ctx.lineWidth = Math.max(4, 7 * cam.zoom);
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(hx, hy);
      ctx.stroke();

      ctx.strokeStyle = `rgba(255, 255, 255, ${0.95 * alpha})`;
      ctx.lineWidth = Math.max(1.8, 2.8 * cam.zoom);
      ctx.stroke();

      ctx.fillStyle = `rgba(255, 255, 255, ${alpha})`;
      ctx.beginPath();
      ctx.arc(hx, hy, Math.max(3, 4.5 * cam.zoom), 0, Math.PI * 2);
      ctx.fill();
    }

    const ringT = act.fromX === act.toX && act.fromY === act.toY ? t : Math.max(0, (t - 0.22) / 0.78);
    if (ringT > 0) {
      ctx.strokeStyle = `rgba(${glowCol}, ${0.9 * (1 - ringT)})`;
      ctx.lineWidth = Math.max(2, 3.4 * cam.zoom * (1 - ringT * 0.5));
      ctx.beginPath();
      ctx.ellipse(to.sx, to.sy - hh * 0.2, hw * (0.28 + ringT * 0.85), hh * (0.28 + ringT * 0.85), 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (act.type === 'summon') {
    const fade = 1 - t;
    traceDiamond(ctx, to.sx, to.sy, hw * (0.55 + t * 0.45), hh * (0.55 + t * 0.45));
    ctx.fillStyle = `rgba(255, 224, 102, ${0.38 * fade})`;
    ctx.fill();
    ctx.strokeStyle = `rgba(255, 244, 179, ${0.95 * fade})`;
    ctx.lineWidth = Math.max(2, 3 * cam.zoom);
    ctx.stroke();
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2 + t * 2.5;
      const mx = to.sx + Math.cos(ang) * hw * 0.42;
      const my = to.sy - hh * (0.2 + t * 1.1) + Math.sin(ang) * hh * 0.3;
      ctx.fillStyle = `rgba(255, 240, 150, ${fade})`;
      ctx.beginPath();
      ctx.arc(mx, my, Math.max(1.8, 2.8 * cam.zoom), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

export function renderBattleCanvas(
  ctx: CanvasRenderingContext2D, state: BattleState, cam: Camera,
  width: number, height: number, opts: RenderOptions,
): void {
  const bg = ctx.createRadialGradient(width / 2, height / 2, 40, width / 2, height / 2, Math.max(width, height) * 0.72);
  bg.addColorStop(0, '#1c1d24');
  bg.addColorStop(1, '#0c0d11');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  const hw = (TILE_W / 2) * cam.zoom;
  const hh = (TILE_H / 2) * cam.zoom;
  const visibility = state.fogEnabled ? computeVisibility(state) : null;

  const selected = state.selectedUid !== null
    ? state.units.find((u) => u.uid === state.selectedUid && u.hp > 0)
    : undefined;
  const isPlayerTurn = Boolean(selected && selected.owner === 0 && state.activePlayer === 0);
  const walkingGrid = isPlayerTurn && selected ? computeWalkingGrid(state, selected) : null;
  const attackableIds = new Set<number>(isPlayerTurn && selected ? getAttackableTargets(state, selected).map((u) => u.uid) : []);
  const supportIds = new Set<number>(isPlayerTurn && selected ? getSupportTargets(state, selected).targets.map((u) => u.uid) : []);
  const breachTargets = new Set<string>(isPlayerTurn && selected ? getBreachWallTargets(state, selected).map((t) => coordKey(t.x, t.y)) : []);
  const previewPath = walkingGrid && opts.hoveredTile ? reconstructPath(walkingGrid, opts.hoveredTile.x, opts.hoveredTile.y) : [];

  // Stone board plinth around map perimeter
  const top = tileToScreen(-0.5, -0.5, cam, width, height);
  const right = tileToScreen(state.w - 0.5, -0.5, cam, width, height);
  const bottom = tileToScreen(state.w - 0.5, state.h - 0.5, cam, width, height);
  const left = tileToScreen(-0.5, state.h - 0.5, cam, width, height);
  ctx.save();
  ctx.beginPath();
  ctx.moveTo(top.sx, top.sy - 6 * cam.zoom);
  ctx.lineTo(right.sx + 10 * cam.zoom, right.sy);
  ctx.lineTo(bottom.sx, bottom.sy + 14 * cam.zoom);
  ctx.lineTo(left.sx - 10 * cam.zoom, left.sy);
  ctx.closePath();
  ctx.fillStyle = '#3a3731';
  ctx.fill();
  ctx.strokeStyle = '#c8a64b';
  ctx.lineWidth = Math.max(1.5, 2 * cam.zoom);
  ctx.stroke();
  ctx.restore();

  // 1. Isometric terrain back-to-front
  for (let y = 0; y < state.h; y++) {
    for (let x = 0; x < state.w; x++) {
      const { sx, sy } = tileToScreen(x, y, cam, width, height);
      if (sx < -hw * 2 || sx > width + hw * 2 || sy < -hh * 4 || sy > height + hh * 4) continue;

      const idx = y * state.w + x;
      const tileOwner = state.owners[idx];
      const tileIsAlly = tileOwner > 0 && areAllies(state, 0, tileOwner);
      drawTile(
        ctx, x, y, state.terrain[idx], tileOwner, state.theme, state.godId,
        sx, sy, hw, hh, opts.timeSec, opts.playerColor, tileIsAlly,
      );

      if (visibility && visibility[idx] === 0) {
        traceDiamond(ctx, sx, sy, hw, hh);
        ctx.fillStyle = 'rgba(8, 10, 14, 0.62)';
        ctx.fill();
      }

      const key = coordKey(x, y);
      if (walkingGrid && walkingGrid.costs.has(key)) {
        traceDiamond(ctx, sx, sy, hw * 0.92, hh * 0.92);
        ctx.fillStyle = 'rgba(56, 224, 118, 0.36)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(134, 255, 174, 0.92)';
        ctx.lineWidth = Math.max(1.2, 1.8 * cam.zoom);
        ctx.stroke();
      }

      if (breachTargets.has(key)) {
        const pulse = 0.65 + 0.35 * Math.sin(opts.timeSec * 6);
        traceDiamond(ctx, sx, sy, hw * 0.92, hh * 0.92);
        ctx.fillStyle = `rgba(245, 166, 35, ${0.32 * pulse})`;
        ctx.fill();
        ctx.strokeStyle = `rgba(255, 206, 79, ${0.95 * pulse})`;
        ctx.lineWidth = Math.max(1.5, 2.2 * cam.zoom);
        ctx.stroke();
      }

      if (opts.showGridCoords && cam.zoom >= 0.85) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
        ctx.font = `600 ${Math.max(8, Math.round(9 * cam.zoom))}px monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`${x},${y}`, sx, sy + hh * 0.42);
      }

      if (opts.hoveredTile && opts.hoveredTile.x === x && opts.hoveredTile.y === y) {
        traceDiamond(ctx, sx, sy, hw * 0.96, hh * 0.96);
        ctx.strokeStyle = '#ffe56b';
        ctx.lineWidth = Math.max(1.8, 2.4 * cam.zoom);
        ctx.stroke();
      }
    }
  }

  // 2. Movement path preview
  if (previewPath.length >= 2) {
    ctx.save();
    ctx.beginPath();
    previewPath.forEach((pt, idx) => {
      const { sx, sy } = tileToScreen(pt.x, pt.y, cam, width, height);
      if (idx === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    });
    ctx.strokeStyle = '#ffe56b';
    ctx.lineWidth = Math.max(2.5, 4 * cam.zoom);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.restore();
  }

  // 3. Alive units back-to-front (hiding shrouded enemies)
  const aliveUnits = state.units.filter((u) => u.hp > 0).sort((a, b) => a.x + a.y - (b.x + b.y));
  for (const unit of aliveUnits) {
    const isAlly = unit.owner !== 0 && areAllies(state, 0, unit.owner);
    if (visibility && unit.owner !== 0 && !isAlly && visibility[unit.y * state.w + unit.x] === 0) continue;
    const { sx, sy } = tileToScreen(unit.x, unit.y, cam, width, height);
    drawUnit(
      ctx, unit, state.godId, sx, sy, hw, hh,
      unit.uid === state.selectedUid, attackableIds.has(unit.uid), supportIds.has(unit.uid),
      opts.timeSec, isAlly, opts.playerColor,
    );
  }

  // 4. Combat & ability FX + floating popups
  const now = Date.now();
  if (state.lastAction) {
    drawActionFx(ctx, state.lastAction, cam, width, height, hw, hh, now, opts.animationSpeed === 'fast');
  }

  for (const f of state.floating) {
    if (visibility && visibility[f.y * state.w + f.x] === 0) continue;
    const age = (now - f.createdAt) / 1000;
    if (age > 1.4) continue;
    const { sx, sy } = tileToScreen(f.x, f.y, cam, width, height);
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - age / 1.4);
    ctx.font = `800 ${Math.round(14 * Math.max(0.9, cam.zoom))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillStyle =
      f.kind === 'damage' ? '#ff5e5e'
        : f.kind === 'heal' ? '#57f287'
          : f.kind === 'capture' ? '#ffe066' : '#6ec6ff';
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 3;
    const fy = sy - hh * 1.4 - age * 28;
    ctx.strokeText(f.text, sx, fy);
    ctx.fillText(f.text, sx, fy);
    ctx.restore();
  }
}
