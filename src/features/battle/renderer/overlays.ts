// Tactical overlay state computation (movement, threat, attack/support range) and base tile overlay rendering.
import { OVERLAY_COLORS } from '@/domain/constants';
import { getTrinket } from '@/domain/trinkets';
import type { BattleState, UnitInstance } from '@/domain/types';
import { canUnitHitFlying, getUnitDef, ROLES } from '@/domain/units';
import {
  areAllies, computeUnitThreatZone, computeWalkingGrid, coordKey,
  findBestMoveTileForAttack, getBreachWallTargets, getEffectiveRange, getEquipmentTargets,
  getMoveAndAttackTargets, getSupportTargets, isHumanPlayer, isTileSmoked, manhattan, reconstructPath,
  type TileCoord,
} from '../engine';
import {
  drawTargetingTileOverlay, getAoeCursorColors, paintDiamond,
  type TacticalOverlayState,
} from './combat-preview-overlay';
import { tileToScreen, traceDiamond, type Camera } from './iso';

export { drawRangeAimGuides, type TacticalOverlayState } from './combat-preview-overlay';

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

      const visible = !visibility || visibility[y * state.w + x] > 0;
      drawTargetingTileOverlay(ctx, ov, x, y, key, visible, hoveredTile, hoverVisible, aoeColors, sx, sy, hw, hh, cam.zoom, timeSec);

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
