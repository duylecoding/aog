// Isometric projection math, camera framing, diamond tracing, and screen-to-tile/unit hit-testing.
import type { BattleState, UnitInstance } from '@/domain/types';
import { getUnitDef, ROLES, UNIT_FLAGS } from '@/domain/units';
import { computeWalkingGrid, coordKey, getAttackableTargets, getEquipmentTargets, getSupportTargets, isHumanPlayer } from '../engine';
import { getTerrainStandOffset, getUnitSpriteSizeScale } from './unit-draw';

export interface Camera {
  /** World-space screen offset in pixels (pre-zoom) */
  x: number;
  y: number;
  zoom: number;
}

export const TILE_W = 64;
export const TILE_H = 32;

export function tileToScreen(
  tx: number, ty: number, cam: Camera, viewportW: number, viewportH: number,
): { sx: number; sy: number } {
  // Authentic Armies of Gielinor isometric orientation:
  // (0,0) = left, (w-1,0) = top, (w-1,h-1) = right, (0,h-1) = bottom.
  const isoX = (tx + ty) * (TILE_W / 2);
  const isoY = (ty - tx) * (TILE_H / 2);
  return {
    sx: viewportW / 2 + (isoX + cam.x) * cam.zoom,
    sy: viewportH / 2 + (isoY + cam.y) * cam.zoom,
  };
}

export function cameraTargetForTile(tx: number, ty: number): { x: number; y: number } {
  return {
    x: -(tx + ty) * (TILE_W / 2),
    y: -(ty - tx) * (TILE_H / 2),
  };
}

function screenToTile(
  sx: number, sy: number, cam: Camera, viewportW: number, viewportH: number,
): { tx: number; ty: number } {
  const isoX = (sx - viewportW / 2) / cam.zoom - cam.x;
  const isoY = (sy - viewportH / 2) / cam.zoom - cam.y;
  const halfW = TILE_W / 2;
  const halfH = TILE_H / 2;
  const fx = (isoX / halfW - isoY / halfH) / 2;
  const fy = (isoX / halfW + isoY / halfH) / 2;
  return { tx: Math.round(fx), ty: Math.round(fy) };
}

function hitTestUnit(
  unit: UnitInstance, terrainType: number, sx: number, sy: number, cam: Camera, viewportW: number, viewportH: number,
): boolean {
  const hw = (TILE_W / 2) * cam.zoom;
  const hh = (TILE_H / 2) * cam.zoom;
  const def = getUnitDef(unit.defId);
  const isBoss = (unit.flags & UNIT_FLAGS.OBJECTIVE) !== 0;
  const isFlying = def.role === ROLES.FLYING;
  const sizeScale = getUnitSpriteSizeScale(def.id, def.size, isBoss);
  const figSize = hw * sizeScale;
  const { sx: ux, sy: uy } = tileToScreen(unit.x, unit.y, cam, viewportW, viewportH);
  const footY = uy + hh * 0.14 + getTerrainStandOffset(terrainType, hh);
  const hoverLift = isFlying ? hh * 0.44 : 0;
  const topRatio = isFlying || def.size >= 1 || isBoss ? 0.94 : 0.86;
  const halfHitW = figSize * (isFlying ? 0.36 : 0.32);
  return sx >= ux - halfHitW && sx <= ux + halfHitW && sy >= footY - hoverLift - figSize * topRatio && sy <= footY + hh * 0.24;
}

export function pickTileOrUnitAtScreen(
  state: BattleState, sx: number, sy: number, cam: Camera, viewportW: number, viewportH: number,
  priorityTargets?: Set<string>,
): { tx: number; ty: number } {
  const ground = screenToTile(sx, sy, cam, viewportW, viewportH);
  if (priorityTargets?.has(coordKey(ground.tx, ground.ty))) return ground;
  if (
    state.selectedEquipmentId != null &&
    getEquipmentTargets(state, state.selectedEquipmentId).some((t) => t.x === ground.tx && t.y === ground.ty)
  ) {
    return ground;
  }

  const alive = state.units.filter((u) => u.hp > 0).sort((a, b) => (b.y - b.x) - (a.y - a.x));
  const selected = state.selectedEquipmentId == null && !priorityTargets?.size && isHumanPlayer(state, state.activePlayer) && state.selectedUid !== null
    ? state.units.find((u) => u.uid === state.selectedUid && u.owner === state.activePlayer && u.hp > 0)
    : undefined;

  if (selected) {
    const targetIds = new Set<number>([
      ...getAttackableTargets(state, selected).map((u) => u.uid),
      ...getSupportTargets(state, selected).targets.map((u) => u.uid),
    ]);
    for (const unit of alive) {
      if (targetIds.has(unit.uid) && hitTestUnit(unit, state.terrain[unit.y * state.w + unit.x], sx, sy, cam, viewportW, viewportH)) {
        return { tx: unit.x, ty: unit.y };
      }
    }
    const targetAtGround = alive.find((u) => u.x === ground.tx && u.y === ground.ty && targetIds.has(u.uid));
    if (targetAtGround) return ground;

    // Reachable empty blue tiles always win over non-target unit sprites sticking up from tiles in front
    const grid = computeWalkingGrid(state, selected);
    if (grid.costs.has(coordKey(ground.tx, ground.ty))) return ground;
  }

  for (const unit of alive) {
    if (hitTestUnit(unit, state.terrain[unit.y * state.w + unit.x], sx, sy, cam, viewportW, viewportH)) return { tx: unit.x, ty: unit.y };
  }
  return ground;
}

export function createInitialCamera(
  mapW: number, mapH: number, viewportW: number, viewportH: number, focus?: { x: number; y: number },
): Camera {
  const boardPxW = (mapW + mapH) * (TILE_W / 2) + 120;
  const boardPxH = (mapW + mapH) * (TILE_H / 2) + 140;
  const fitZoom = Math.min(viewportW / boardPxW, viewportH / boardPxH);
  const zoom = Math.max(0.75, Math.min(1.25, mapW <= 20 ? Math.max(fitZoom, 0.92) : Math.max(fitZoom, 0.82)));
  const fx = focus ? focus.x : (mapW - 1) / 2;
  const fy = focus ? focus.y : (mapH - 1) / 2;
  const target = cameraTargetForTile(fx, fy);
  return { x: target.x, y: target.y, zoom };
}

export function traceDiamond(ctx: CanvasRenderingContext2D, cx: number, cy: number, hw: number, hh: number): void {
  ctx.beginPath();
  ctx.moveTo(cx, cy - hh);
  ctx.lineTo(cx + hw, cy);
  ctx.lineTo(cx, cy + hh);
  ctx.lineTo(cx - hw, cy);
  ctx.closePath();
}
