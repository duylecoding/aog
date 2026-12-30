import { OVERLAY_COLORS } from '@/domain/constants';
import { getTrinket } from '@/domain/trinkets';
import type { BattleState, UnitInstance } from '@/domain/types';
import { canUnitHitFlying, getUnitDef, ROLES } from '@/domain/units';
import {
  areAllies, computeUnitThreatZone, computeWalkingGrid, coordKey,
  findBestMoveTileForAttack, getBreachWallTargets, getEffectiveRange, getEquipmentTargets,
  getMoveAndAttackTargets, getSupportTargets, isHumanPlayer, isTileSmoked, manhattan, reconstructPath,
  type ReachableMap, type TileCoord,
} from '../engine';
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

export function computeTacticalOverlay(
  state: BattleState,
  hoveredTile: TileCoord | null,
  abilityTargetCoords?: TileCoord[],
  visibility?: Uint8Array | null,
): TacticalOverlayState {
  const selectedEquipDef = state.selectedEquipmentId != null ? getTrinket(state.selectedEquipmentId) : null;
  const aoeEquipCursor = selectedEquipDef && selectedEquipDef.targetMode === 'tile' && selectedEquipDef.radius && selectedEquipDef.radius > 0
    ? { radius: selectedEquipDef.radius, effect: selectedEquipDef.effect ?? 'fireball' }
    : null;
  const equipmentTargets = new Set<string>(
    state.selectedEquipmentId != null && !aoeEquipCursor
      ? getEquipmentTargets(state, state.selectedEquipmentId).map((t) => coordKey(t.x, t.y))
      : [],
  );
  const abilityTargets = new Set<string>(
    abilityTargetCoords ? abilityTargetCoords.map((t) => coordKey(t.x, t.y)) : [],
  );
  const suppressUnitOverlays = state.selectedEquipmentId != null || abilityTargets.size > 0;
  const selected = !suppressUnitOverlays && state.selectedUid !== null
    ? state.units.find((u) => u.uid === state.selectedUid && u.hp > 0)
    : undefined;
  const viewerPlayer = isHumanPlayer(state, state.activePlayer) ? state.activePlayer : 0;
  const isPlayerTurn = Boolean(selected && isHumanPlayer(state, state.activePlayer) && selected.owner === state.activePlayer);
  const isEnemyInspect = Boolean(selected && !areAllies(state, selected.owner, viewerPlayer));
  const enemyThreat = isEnemyInspect && selected ? computeUnitThreatZone(state, selected) : null;
  const walkingGrid = isPlayerTurn && selected ? computeWalkingGrid(state, selected) : null;
  const attackableTargets = isPlayerTurn && selected && !selected.acted ? getMoveAndAttackTargets(state, selected, visibility) : [];
  const attackableIds = new Set<number>(attackableTargets.map((u) => u.uid));
  const attackableTiles = new Set<string>(attackableTargets.map((u) => coordKey(u.x, u.y)));
  const supportIds = new Set<number>(isPlayerTurn && selected ? getSupportTargets(state, selected).targets.map((u) => u.uid) : []);
  const breachTargets = new Set<string>(isPlayerTurn && selected ? getBreachWallTargets(state, selected).map((t) => coordKey(t.x, t.y)) : []);
  const hoveredEnemy = isPlayerTurn && selected && !selected.acted && hoveredTile && attackableTiles.has(coordKey(hoveredTile.x, hoveredTile.y))
    ? attackableTargets.find((u) => u.x === hoveredTile.x && u.y === hoveredTile.y)
    : undefined;
  const moveDest = hoveredEnemy && selected ? findBestMoveTileForAttack(state, selected, hoveredEnemy.x, hoveredEnemy.y, visibility) : null;
  const autoMoveTile = moveDest && selected && (moveDest.x !== selected.x || moveDest.y !== selected.y) ? moveDest : null;
  const pathTarget = autoMoveTile ?? hoveredTile;
  const previewPath = walkingGrid && pathTarget ? reconstructPath(walkingGrid, pathTarget.x, pathTarget.y) : [];

  let rangeOrigin: TileCoord | null = null;
  let rangeBounds: { minRange: number; maxRange: number } | null = null;
  let hoverWalkable = false;
  const previewAttackTiles = new Set<string>();
  const previewTargetUnits: UnitInstance[] = [];

  if (isPlayerTurn && selected && !selected.acted) {
    hoverWalkable = Boolean(walkingGrid && hoveredTile && walkingGrid.costs.has(coordKey(hoveredTile.x, hoveredTile.y)));
    const originTile = autoMoveTile ?? (hoverWalkable ? hoveredTile : null);
    const ox = originTile ? originTile.x : selected.x;
    const oy = originTile ? originTile.y : selected.y;
    const eff = getEffectiveRange(state, selected, ox, oy);
    if (eff.maxRange >= 2 || (Boolean(originTile) && eff.maxRange >= 1) || (selected.moved && attackableTargets.length > 0)) {
      rangeOrigin = { x: ox, y: oy };
      rangeBounds = eff;
      const atkDef = getUnitDef(selected.defId);
      const originSmoked = isTileSmoked(state, ox, oy);
      for (const u of state.units) {
        if (u.hp <= 0 || areAllies(state, u.owner, viewerPlayer)) continue;
        if (visibility && visibility[u.y * state.w + u.x] === 0) continue;
        if (getUnitDef(u.defId).role === ROLES.FLYING && !canUnitHitFlying(atkDef)) continue;
        const d = manhattan(ox, oy, u.x, u.y);
        if (d >= eff.minRange && d <= eff.maxRange) {
          if ((atkDef.minRange > 1 || d > 1) && (originSmoked || isTileSmoked(state, u.x, u.y))) continue;
          previewAttackTiles.add(coordKey(u.x, u.y));
          previewTargetUnits.push(u);
        }
      }
    }
  }

  return {
    walkingGrid, enemyThreat, attackableIds, attackableTiles, supportIds, breachTargets, equipmentTargets, aoeEquipCursor,
    abilityTargets, previewPath, autoMoveTile, rangeOrigin, rangeBounds, hoverWalkable, previewAttackTiles, previewTargetUnits,
  };
}

function paintDiamond(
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

function getAoeCursorColors(effect: string, pulse: number): { fill: string; stroke: string } {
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

export function drawTileOverlays(
  ctx: CanvasRenderingContext2D, state: BattleState, ov: TacticalOverlayState,
  visibility: Uint8Array | null, hoveredTile: TileCoord | null, showGridCoords: boolean | undefined,
  cam: Camera, width: number, height: number, hw: number, hh: number, timeSec: number,
): void {
  const hoverVisible = Boolean(
    hoveredTile &&
    hoveredTile.x >= 0 && hoveredTile.y >= 0 && hoveredTile.x < state.w && hoveredTile.y < state.h &&
    (!visibility || visibility[hoveredTile.y * state.w + hoveredTile.x] > 0),
  );
  const aoeColors = ov.aoeEquipCursor ? getAoeCursorColors(ov.aoeEquipCursor.effect, 0.78 + 0.22 * Math.sin(timeSec * 6.5)) : null;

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
        paintDiamond(ctx, sx, sy, hw * 0.92, hh * 0.92, OVERLAY_COLORS.WALK_FILL, OVERLAY_COLORS.WALK_STROKE, Math.max(1.2, 1.8 * cam.zoom));
      }
      if (ov.enemyThreat) {
        if (ov.enemyThreat.moveKeys.has(key)) {
          paintDiamond(ctx, sx, sy, hw * 0.92, hh * 0.92, OVERLAY_COLORS.ENEMY_MOVE_FILL, OVERLAY_COLORS.ENEMY_MOVE_STROKE, Math.max(1.2, 1.7 * cam.zoom));
        } else if (ov.enemyThreat.attackKeys.has(key)) {
          paintDiamond(ctx, sx, sy, hw * 0.9, hh * 0.9, OVERLAY_COLORS.ENEMY_ATTACK_FILL, OVERLAY_COLORS.ENEMY_ATTACK_STROKE, Math.max(1.1, 1.5 * cam.zoom));
        }
      }
      if (ov.rangeOrigin && ov.rangeBounds) {
        const d = manhattan(ov.rangeOrigin.x, ov.rangeOrigin.y, x, y);
        if (d >= ov.rangeBounds.minRange && d <= ov.rangeBounds.maxRange) {
          paintDiamond(
            ctx, sx, sy, hw * 0.9, hh * 0.9,
            ov.hoverWalkable ? OVERLAY_COLORS.RANGE_HOVER_FILL : OVERLAY_COLORS.RANGE_IDLE_FILL,
            ov.hoverWalkable ? OVERLAY_COLORS.RANGE_HOVER_STROKE : OVERLAY_COLORS.RANGE_IDLE_STROKE,
            Math.max(1.2, 1.8 * cam.zoom),
          );
        } else if (d > 0 && d < ov.rangeBounds.minRange) {
          paintDiamond(ctx, sx, sy, hw * 0.86, hh * 0.86, OVERLAY_COLORS.DEADZONE_FILL, OVERLAY_COLORS.DEADZONE_STROKE, Math.max(1, 1.2 * cam.zoom));
        }
      }
      if (ov.autoMoveTile && ov.autoMoveTile.x === x && ov.autoMoveTile.y === y) {
        const pulse = 0.72 + 0.28 * Math.sin(timeSec * 8);
        paintDiamond(ctx, sx, sy, hw * 0.94, hh * 0.94, `rgba(255, 229, 107, ${(0.38 * pulse).toFixed(3)})`, '#ffe56b', Math.max(2.2, 2.8 * cam.zoom));
      }
      if (ov.attackableTiles.has(key) || ov.previewAttackTiles.has(key)) {
        const pulse = 0.65 + 0.35 * Math.sin(timeSec * 7);
        const direct = ov.attackableTiles.has(key);
        paintDiamond(
          ctx, sx, sy, hw * 0.94, hh * 0.94,
          `rgba(255, 58, 58, ${(direct ? 0.42 : 0.28) * pulse})`,
          `rgba(255, 130, 115, ${(direct ? 0.98 : 0.82) * pulse})`,
          Math.max(2, 2.6 * cam.zoom),
        );
      }
      if (ov.breachTargets.has(key)) {
        const pulse = 0.65 + 0.35 * Math.sin(timeSec * 6);
        paintDiamond(ctx, sx, sy, hw * 0.92, hh * 0.92, `rgba(245, 166, 35, ${0.32 * pulse})`, `rgba(255, 206, 79, ${0.95 * pulse})`, Math.max(1.5, 2.2 * cam.zoom));
      }
      const visible = !visibility || visibility[y * state.w + x] > 0;
      if (ov.equipmentTargets.has(key) && visible) {
        const pulse = 0.78 + 0.22 * Math.sin(timeSec * 6.5);
        paintDiamond(ctx, sx, sy, hw * 0.94, hh * 0.94, `rgba(210, 145, 255, ${(0.36 * pulse).toFixed(3)})`, '#e4b8ff', Math.max(1.8, 2.5 * cam.zoom));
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
            Math.max(isCenter ? 2.4 : 1.6, (isCenter ? 3.2 : 2.2) * cam.zoom),
          );
        }
      }
      if (ov.abilityTargets.has(key) && visible) {
        const pulse = 0.78 + 0.22 * Math.sin(timeSec * 6.5);
        paintDiamond(ctx, sx, sy, hw * 0.94, hh * 0.94, `rgba(64, 224, 240, ${(0.36 * pulse).toFixed(3)})`, '#ffe56b', Math.max(2, 2.8 * cam.zoom));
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
