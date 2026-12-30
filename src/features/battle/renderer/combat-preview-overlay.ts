// Equipment/AoE spell cursor overlays, target diamond highlights, and move-attack range aim guides.
import { OVERLAY_COLORS } from '@/domain/constants';
import type { UnitInstance } from '@/domain/types';
import type { ReachableMap, TileCoord } from '../engine';
import { tileToScreen, traceDiamond, type Camera } from './iso';

export interface TacticalOverlayState {
  walkingGrid: ReachableMap | null;
  enemyThreat: { moveKeys: Set<string>; attackKeys: Set<string> } | null;
  attackableIds: Set<number>;
  attackableTiles: Set<string>;
  supportIds: Set<number>;
  breachTargets: Set<string>;
  equipmentTargets: Set<string>;
  aoeEquipCursor: { radius: number; effect: string } | null;
  abilityTargets: Set<string>;
  previewPath: TileCoord[];
  autoMoveTile: TileCoord | null;
  rangeOrigin: TileCoord | null;
  rangeBounds: { minRange: number; maxRange: number } | null;
  hoverWalkable: boolean;
  previewAttackTiles: Set<string>;
  previewTargetUnits: UnitInstance[];
}

export function paintDiamond(
  ctx: CanvasRenderingContext2D, sx: number, sy: number, rx: number, ry: number,
  fillStyle: string, strokeStyle: string, lineWidth: number,
): void {
  traceDiamond(ctx, sx, sy, rx, ry);
  ctx.fillStyle = fillStyle;
  ctx.fill();
  ctx.strokeStyle = strokeStyle;
  ctx.lineWidth = lineWidth;
  ctx.stroke();
}

export function getAoeCursorColors(effect: string, pulse: number): { fill: string; stroke: string } {
  if (effect === 'earthquake') {
    return { fill: `rgba(222, 168, 52, ${(0.34 * pulse).toFixed(3)})`, stroke: '#e8b848' };
  }
  if (effect === 'forestation') {
    return { fill: `rgba(56, 208, 106, ${(0.32 * pulse).toFixed(3)})`, stroke: '#4ee07a' };
  }
  if (effect === 'quagmire') {
    return { fill: `rgba(172, 98, 240, ${(0.34 * pulse).toFixed(3)})`, stroke: '#c07aff' };
  }
  return { fill: `rgba(255, 96, 36, ${(0.36 * pulse).toFixed(3)})`, stroke: '#ff6a2b' };
}

export function drawTargetingTileOverlay(
  ctx: CanvasRenderingContext2D, ov: TacticalOverlayState,
  x: number, y: number, key: string, visible: boolean,
  hoveredTile: TileCoord | null, hoverVisible: boolean,
  aoeColors: { fill: string; stroke: string } | null,
  sx: number, sy: number, hw: number, hh: number, zoom: number, timeSec: number,
): void {
  if (ov.autoMoveTile && ov.autoMoveTile.x === x && ov.autoMoveTile.y === y) {
    const pulse = 0.72 + 0.28 * Math.sin(timeSec * 8);
    paintDiamond(ctx, sx, sy, hw * 0.94, hh * 0.94, `rgba(255, 229, 107, ${(0.38 * pulse).toFixed(3)})`, '#ffe56b', Math.max(2.2, 2.8 * zoom));
  }
  if (ov.attackableTiles.has(key) || ov.previewAttackTiles.has(key)) {
    const pulse = 0.65 + 0.35 * Math.sin(timeSec * 7);
    const direct = ov.attackableTiles.has(key);
    paintDiamond(
      ctx, sx, sy, hw * 0.94, hh * 0.94,
      `rgba(255, 58, 58, ${(direct ? 0.42 : 0.28) * pulse})`,
      `rgba(255, 130, 115, ${(direct ? 0.98 : 0.82) * pulse})`,
      Math.max(2, 2.6 * zoom),
    );
  }
  if (ov.breachTargets.has(key)) {
    const pulse = 0.65 + 0.35 * Math.sin(timeSec * 6);
    paintDiamond(ctx, sx, sy, hw * 0.92, hh * 0.92, `rgba(245, 166, 35, ${0.32 * pulse})`, `rgba(255, 206, 79, ${0.95 * pulse})`, Math.max(1.5, 2.2 * zoom));
  }
  if (ov.equipmentTargets.has(key) && visible) {
    const pulse = 0.78 + 0.22 * Math.sin(timeSec * 6.5);
    paintDiamond(ctx, sx, sy, hw * 0.94, hh * 0.94, `rgba(210, 145, 255, ${(0.36 * pulse).toFixed(3)})`, '#e4b8ff', Math.max(1.8, 2.5 * zoom));
  }
  if (ov.aoeEquipCursor && aoeColors && hoveredTile && hoverVisible) {
    const dx = Math.abs(x - hoveredTile.x);
    const dy = Math.abs(y - hoveredTile.y);
    if (Math.max(dx, dy) <= ov.aoeEquipCursor.radius) {
      const isCenter = dx === 0 && dy === 0;
      paintDiamond(
        ctx, sx, sy, hw * 0.94, hh * 0.94,
        aoeColors.fill,
        isCenter ? '#ffe56b' : aoeColors.stroke,
        Math.max(isCenter ? 2.4 : 1.6, (isCenter ? 3.2 : 2.2) * zoom),
      );
    }
  }
  if (ov.abilityTargets.has(key) && visible) {
    const pulse = 0.78 + 0.22 * Math.sin(timeSec * 6.5);
    paintDiamond(ctx, sx, sy, hw * 0.94, hh * 0.94, `rgba(64, 224, 240, ${(0.36 * pulse).toFixed(3)})`, '#ffe56b', Math.max(2, 2.8 * zoom));
  }
}

export function drawRangeAimGuides(
  ctx: CanvasRenderingContext2D, ov: TacticalOverlayState,
  cam: Camera, width: number, height: number, hh: number, timeSec: number,
): void {
  const showFromMove = ov.hoverWalkable || Boolean(ov.autoMoveTile);
  if (!ov.rangeOrigin || !ov.rangeBounds || (!showFromMove && ov.rangeBounds.maxRange < 2)) return;
  const originPt = tileToScreen(ov.rangeOrigin.x, ov.rangeOrigin.y, cam, width, height);
  if (ov.previewTargetUnits.length > 0) {
    ctx.save();
    ctx.setLineDash([6 * cam.zoom, 4 * cam.zoom]);
    ctx.lineDashOffset = -timeSec * 28;
    ctx.lineWidth = Math.max(1.8, 2.4 * cam.zoom);
    ctx.strokeStyle = OVERLAY_COLORS.SIGHTLINE_STROKE;
    for (const tgt of ov.previewTargetUnits) {
      const tp = tileToScreen(tgt.x, tgt.y, cam, width, height);
      const midX = (originPt.sx + tp.sx) / 2;
      const midY = (originPt.sy + tp.sy) / 2 - (ov.rangeBounds.maxRange >= 2 ? 22 * cam.zoom : 6 * cam.zoom);
      ctx.beginPath();
      ctx.moveTo(originPt.sx, originPt.sy - hh * 0.2);
      ctx.quadraticCurveTo(midX, midY, tp.sx, tp.sy - hh * 0.3);
      ctx.stroke();
    }
    ctx.restore();
  }
  if (!showFromMove) return;
  const rngTxt = ov.rangeBounds.minRange === ov.rangeBounds.maxRange
    ? `${ov.rangeBounds.maxRange}`
    : `${ov.rangeBounds.minRange}–${ov.rangeBounds.maxRange}`;
  const n = ov.previewTargetUnits.length;
  const badge = ov.rangeBounds.maxRange >= 2
    ? `🏹 Rng ${rngTxt}${n > 0 ? ` · ${n} target${n === 1 ? '' : 's'}!` : ''}`
    : n > 0 ? `⚔ ${n} target${n === 1 ? '' : 's'} in reach` : '';
  if (!badge) return;

  ctx.save();
  ctx.font = `700 ${Math.max(11, Math.round(11.5 * Math.min(1.2, cam.zoom)))}px system-ui, sans-serif`;
  const bw = ctx.measureText(badge).width + 16;
  const bh = 22;
  const by = originPt.sy - hh * 1.55 - bh;
  ctx.fillStyle = n > 0 ? 'rgba(34, 16, 18, 0.92)' : 'rgba(18, 22, 30, 0.88)';
  ctx.strokeStyle = n > 0 ? '#ff7c6e' : 'rgba(212, 175, 76, 0.72)';
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  ctx.roundRect(originPt.sx - bw / 2, by, bw, bh, 5);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = n > 0 ? '#ffd2cc' : '#e6e8f0';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(badge, originPt.sx, by + bh / 2);
  ctx.restore();
}
