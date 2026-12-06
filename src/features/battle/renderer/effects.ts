import type { BattleState, LastBattleAction } from '@/domain/types';
import { manhattan } from '../engine';
import { tileToScreen, traceDiamond, type Camera } from './iso';

export function drawActionFx(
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
      const distTiles = manhattan(act.fromX, act.fromY, act.toX, act.toY);
      const arcPeak = distTiles > 1 ? Math.min(72, 16 + distTiles * 12) * cam.zoom : 0;
      const headT = Math.min(1, t * 1.45);
      const tailT = Math.max(0, headT - 0.35);
      const hx = from.sx + (to.sx - from.sx) * headT;
      const hy = fxY0 + (fxY1 - fxY0) * headT - Math.sin(headT * Math.PI) * arcPeak;
      const tx = from.sx + (to.sx - from.sx) * tailT;
      const ty = fxY0 + (fxY1 - fxY0) * tailT - Math.sin(tailT * Math.PI) * arcPeak;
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

export function drawFloatingTexts(
  ctx: CanvasRenderingContext2D, state: BattleState, visibility: Uint8Array | null,
  cam: Camera, width: number, height: number, hh: number, nowMs: number,
): void {
  for (const f of state.floating) {
    if (visibility && visibility[f.y * state.w + f.x] === 0) continue;
    const age = (nowMs - f.createdAt) / 1000;
    if (age < 0 || age > 1.4) continue;
    const { sx, sy } = tileToScreen(f.x, f.y, cam, width, height);
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - age / 1.4);
    ctx.font = `800 ${Math.round(14 * Math.max(0.9, cam.zoom))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillStyle = f.kind === 'damage' ? '#ff5e5e' : f.kind === 'heal' ? '#57f287' : f.kind === 'capture' ? '#ffe066' : '#6ec6ff';
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 3;
    ctx.strokeText(f.text, sx, sy - hh * 1.4 - age * 28);
    ctx.fillText(f.text, sx, sy - hh * 1.4 - age * 28);
    ctx.restore();
  }
}
