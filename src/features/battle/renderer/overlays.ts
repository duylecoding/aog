import { OVERLAY_COLORS } from '@/domain/constants';
import type { BattleState, UnitInstance } from '@/domain/types';
import { canUnitHitFlying, getUnitDef, ROLES } from '@/domain/units';
import {
  areAllies, computeUnitThreatZone, computeWalkingGrid, coordKey,
  getAttackableTargets, getBreachWallTargets, getEffectiveRange, getSupportTargets,
  manhattan, reconstructPath, type ReachableMap, type TileCoord,
} from '../engine';
import { tileToScreen, traceDiamond, type Camera } from './iso';

export interface TacticalOverlayState {
  walkingGrid: ReachableMap | null;
  enemyThreat: { moveKeys: Set<string>; attackKeys: Set<string> } | null;
  attackableIds: Set<number>;
  attackableTiles: Set<string>;
  supportIds: Set<number>;
  breachTargets: Set<string>;
  previewPath: TileCoord[];
  rangeOrigin: TileCoord | null;
  rangeBounds: { minRange: number; maxRange: number } | null;
  hoverWalkable: boolean;
  previewAttackTiles: Set<string>;
  previewTargetUnits: UnitInstance[];
}

export function computeTacticalOverlay(
  state: BattleState,
  hoveredTile: TileCoord | null,
): TacticalOverlayState {
  const selected = state.selectedUid !== null
    ? state.units.find((u) => u.uid === state.selectedUid && u.hp > 0)
    : undefined;
  const isPlayerTurn = Boolean(selected && selected.owner === 0 && state.activePlayer === 0);
  const isEnemyInspect = Boolean(selected && !areAllies(state, selected.owner, 0));
  const enemyThreat = isEnemyInspect && selected ? computeUnitThreatZone(state, selected) : null;
  const walkingGrid = isPlayerTurn && selected ? computeWalkingGrid(state, selected) : null;
  const attackableTargets = isPlayerTurn && selected ? getAttackableTargets(state, selected) : [];
  const attackableIds = new Set<number>(attackableTargets.map((u) => u.uid));
  const attackableTiles = new Set<string>(attackableTargets.map((u) => coordKey(u.x, u.y)));
  const supportIds = new Set<number>(isPlayerTurn && selected ? getSupportTargets(state, selected).targets.map((u) => u.uid) : []);
  const breachTargets = new Set<string>(isPlayerTurn && selected ? getBreachWallTargets(state, selected).map((t) => coordKey(t.x, t.y)) : []);
  const previewPath = walkingGrid && hoveredTile ? reconstructPath(walkingGrid, hoveredTile.x, hoveredTile.y) : [];

  let rangeOrigin: TileCoord | null = null;
  let rangeBounds: { minRange: number; maxRange: number } | null = null;
  let hoverWalkable = false;
  const previewAttackTiles = new Set<string>();
  const previewTargetUnits: UnitInstance[] = [];

  if (isPlayerTurn && selected && !selected.acted) {
    hoverWalkable = Boolean(walkingGrid && hoveredTile && walkingGrid.costs.has(coordKey(hoveredTile.x, hoveredTile.y)));
    const ox = hoverWalkable && hoveredTile ? hoveredTile.x : selected.x;
    const oy = hoverWalkable && hoveredTile ? hoveredTile.y : selected.y;
    const eff = getEffectiveRange(state, selected, ox, oy);
    if (eff.maxRange >= 2 || (hoverWalkable && eff.maxRange >= 1) || (selected.moved && attackableTargets.length > 0)) {
      rangeOrigin = { x: ox, y: oy };
      rangeBounds = eff;
      const atkDef = getUnitDef(selected.defId);
      for (const u of state.units) {
        if (u.hp <= 0 || areAllies(state, u.owner, 0)) continue;
        if (getUnitDef(u.defId).role === ROLES.FLYING && !canUnitHitFlying(atkDef)) continue;
        const d = manhattan(ox, oy, u.x, u.y);
        if (d >= eff.minRange && d <= eff.maxRange) {
          previewAttackTiles.add(coordKey(u.x, u.y));
          previewTargetUnits.push(u);
        }
      }
    }
  }

  return {
    walkingGrid, enemyThreat, attackableIds, attackableTiles, supportIds, breachTargets,
    previewPath, rangeOrigin, rangeBounds, hoverWalkable, previewAttackTiles, previewTargetUnits,
  };
}

export function drawTileOverlays(
  ctx: CanvasRenderingContext2D, state: BattleState, ov: TacticalOverlayState,
  visibility: Uint8Array | null, hoveredTile: TileCoord | null, showGridCoords: boolean | undefined,
  cam: Camera, width: number, height: number, hw: number, hh: number, timeSec: number,
): void {
  for (let y = 0; y < state.h; y++) {
    for (let x = 0; x < state.w; x++) {
      const { sx, sy } = tileToScreen(x, y, cam, width, height);
      if (sx < -hw * 2 || sx > width + hw * 2 || sy < -hh * 4 || sy > height + hh * 4) continue;
      const key = coordKey(x, y);

      if (visibility && visibility[y * state.w + x] === 0) {
        traceDiamond(ctx, sx, sy, hw, hh);
        ctx.fillStyle = OVERLAY_COLORS.FOG_FILL;
        ctx.fill();
      }
      if (ov.walkingGrid?.costs.has(key)) {
        traceDiamond(ctx, sx, sy, hw * 0.92, hh * 0.92);
        ctx.fillStyle = OVERLAY_COLORS.WALK_FILL;
        ctx.fill();
        ctx.strokeStyle = OVERLAY_COLORS.WALK_STROKE;
        ctx.lineWidth = Math.max(1.2, 1.8 * cam.zoom);
        ctx.stroke();
      }
      if (ov.enemyThreat) {
        if (ov.enemyThreat.moveKeys.has(key)) {
          traceDiamond(ctx, sx, sy, hw * 0.92, hh * 0.92);
          ctx.fillStyle = OVERLAY_COLORS.ENEMY_MOVE_FILL;
          ctx.fill();
          ctx.strokeStyle = OVERLAY_COLORS.ENEMY_MOVE_STROKE;
          ctx.lineWidth = Math.max(1.2, 1.7 * cam.zoom);
          ctx.stroke();
        } else if (ov.enemyThreat.attackKeys.has(key)) {
          traceDiamond(ctx, sx, sy, hw * 0.9, hh * 0.9);
          ctx.fillStyle = OVERLAY_COLORS.ENEMY_ATTACK_FILL;
          ctx.fill();
          ctx.strokeStyle = OVERLAY_COLORS.ENEMY_ATTACK_STROKE;
          ctx.lineWidth = Math.max(1.1, 1.5 * cam.zoom);
          ctx.stroke();
        }
      }
      if (ov.rangeOrigin && ov.rangeBounds) {
        const d = manhattan(ov.rangeOrigin.x, ov.rangeOrigin.y, x, y);
        if (d >= ov.rangeBounds.minRange && d <= ov.rangeBounds.maxRange) {
          traceDiamond(ctx, sx, sy, hw * 0.9, hh * 0.9);
          ctx.fillStyle = ov.hoverWalkable ? OVERLAY_COLORS.RANGE_HOVER_FILL : OVERLAY_COLORS.RANGE_IDLE_FILL;
          ctx.fill();
          ctx.strokeStyle = ov.hoverWalkable ? OVERLAY_COLORS.RANGE_HOVER_STROKE : OVERLAY_COLORS.RANGE_IDLE_STROKE;
          ctx.lineWidth = Math.max(1.2, 1.8 * cam.zoom);
          ctx.stroke();
        } else if (d > 0 && d < ov.rangeBounds.minRange) {
          traceDiamond(ctx, sx, sy, hw * 0.86, hh * 0.86);
          ctx.fillStyle = OVERLAY_COLORS.DEADZONE_FILL;
          ctx.fill();
          ctx.strokeStyle = OVERLAY_COLORS.DEADZONE_STROKE;
          ctx.lineWidth = Math.max(1, 1.2 * cam.zoom);
          ctx.stroke();
        }
      }
      if (ov.attackableTiles.has(key) || ov.previewAttackTiles.has(key)) {
        const pulse = 0.65 + 0.35 * Math.sin(timeSec * 7);
        const direct = ov.attackableTiles.has(key);
        traceDiamond(ctx, sx, sy, hw * 0.94, hh * 0.94);
        ctx.fillStyle = `rgba(255, 58, 58, ${(direct ? 0.42 : 0.28) * pulse})`;
        ctx.fill();
        ctx.strokeStyle = `rgba(255, 130, 115, ${(direct ? 0.98 : 0.82) * pulse})`;
        ctx.lineWidth = Math.max(2, 2.6 * cam.zoom);
        ctx.stroke();
      }
      if (ov.breachTargets.has(key)) {
        const pulse = 0.65 + 0.35 * Math.sin(timeSec * 6);
        traceDiamond(ctx, sx, sy, hw * 0.92, hh * 0.92);
        ctx.fillStyle = `rgba(245, 166, 35, ${0.32 * pulse})`;
        ctx.fill();
        ctx.strokeStyle = `rgba(255, 206, 79, ${0.95 * pulse})`;
        ctx.lineWidth = Math.max(1.5, 2.2 * cam.zoom);
        ctx.stroke();
      }
      if (showGridCoords && cam.zoom >= 0.85) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
        ctx.font = `600 ${Math.max(8, Math.round(9 * cam.zoom))}px monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`${x},${y}`, sx, sy + hh * 0.42);
      }
      if (hoveredTile && hoveredTile.x === x && hoveredTile.y === y) {
        traceDiamond(ctx, sx, sy, hw * 0.96, hh * 0.96);
        ctx.strokeStyle = OVERLAY_COLORS.HOVER_STROKE;
        ctx.lineWidth = Math.max(1.8, 2.4 * cam.zoom);
        ctx.stroke();
      }
    }
  }
}

export function drawRangeAimGuides(
  ctx: CanvasRenderingContext2D, ov: TacticalOverlayState,
  cam: Camera, width: number, height: number, hh: number, timeSec: number,
): void {
  if (!ov.rangeOrigin || !ov.rangeBounds || (!ov.hoverWalkable && ov.rangeBounds.maxRange < 2)) return;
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
  if (!ov.hoverWalkable) return;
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
