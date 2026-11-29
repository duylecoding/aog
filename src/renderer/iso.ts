import { getUnitDef, UNIT_FLAGS } from '../data/units';
import { computeWalkingGrid, coordKey, getAttackableTargets, getSupportTargets } from '../engine/grid';
import type { BattleState, UnitInstance } from '../types/game';

export interface Camera {
  /** World-space screen offset in pixels (pre-zoom) */
  x: number;
  y: number;
  zoom: number;
}

export const TILE_W = 64;
export const TILE_H = 32;

/**
 * Projects map tile `(tx, ty)` center into screen coordinates `(sx, sy)`.
 */
export function tileToScreen(
  tx: number,
  ty: number,
  cam: Camera,
  viewportW: number,
  viewportH: number,
): { sx: number; sy: number } {
  const isoX = (tx - ty) * (TILE_W / 2);
  const isoY = (tx + ty) * (TILE_H / 2);
  return {
    sx: viewportW / 2 + (isoX + cam.x) * cam.zoom,
    sy: viewportH / 2 + (isoY + cam.y) * cam.zoom,
  };
}

/**
 * Unprojects screen pixel `(sx, sy)` back into exact integer tile coordinates `(tx, ty)`.
 */
export function screenToTile(
  sx: number,
  sy: number,
  cam: Camera,
  viewportW: number,
  viewportH: number,
): { tx: number; ty: number } {
  const isoX = (sx - viewportW / 2) / cam.zoom - cam.x;
  const isoY = (sy - viewportH / 2) / cam.zoom - cam.y;
  const halfW = TILE_W / 2;
  const halfH = TILE_H / 2;
  const fx = (isoX / halfW + isoY / halfH) / 2;
  const fy = (isoY / halfH - isoX / halfW) / 2;
  return { tx: Math.round(fx), ty: Math.round(fy) };
}

function hitTestUnit(
  unit: UnitInstance,
  sx: number,
  sy: number,
  cam: Camera,
  viewportW: number,
  viewportH: number,
): boolean {
  const hw = (TILE_W / 2) * cam.zoom;
  const hh = (TILE_H / 2) * cam.zoom;
  const def = getUnitDef(unit.defId);
  const isBoss = (unit.flags & UNIT_FLAGS.OBJECTIVE) !== 0;
  const sizeScale = def.size >= 2 ? 2.9 : def.size === 1 || isBoss ? 2.5 : 2.15;
  const figSize = hw * sizeScale;
  const { sx: ux, sy: uy } = tileToScreen(unit.x, unit.y, cam, viewportW, viewportH);
  const footY = uy + hh * 0.14;
  const halfHitW = figSize * 0.32;
  const topHitY = footY - figSize * 0.84;
  const botHitY = footY + hh * 0.24;
  return sx >= ux - halfHitW && sx <= ux + halfHitW && sy >= topHitY && sy <= botHitY;
}

/**
 * Smart isometric picker:
 * 1. If a player unit is selected, prioritize attackable/supportable target sprites first.
 * 2. Next, if the cursor is over a GREEN walkable destination tile, ALWAYS pick that empty tile
 *    so a tall unit standing in front of it can never block movement!
 * 3. Otherwise, hit-test tall 3D unit figures front-to-back, falling back to exact ground tile.
 */
export function pickTileOrUnitAtScreen(
  state: BattleState,
  sx: number,
  sy: number,
  cam: Camera,
  viewportW: number,
  viewportH: number,
): { tx: number; ty: number } {
  const ground = screenToTile(sx, sy, cam, viewportW, viewportH);
  const alive = state.units
    .filter((u) => u.hp > 0)
    .sort((a, b) => (b.x + b.y) - (a.x + a.y));

  const selected = state.activePlayer === 0 && state.selectedUid !== null
    ? state.units.find((u) => u.uid === state.selectedUid && u.owner === 0 && u.hp > 0)
    : undefined;

  if (selected) {
    const targetIds = new Set<number>([
      ...getAttackableTargets(state, selected).map((u) => u.uid),
      ...getSupportTargets(state, selected).targets.map((u) => u.uid),
    ]);
    for (const unit of alive) {
      if (targetIds.has(unit.uid) && hitTestUnit(unit, sx, sy, cam, viewportW, viewportH)) {
        return { tx: unit.x, ty: unit.y };
      }
    }
    const grid = computeWalkingGrid(state, selected);
    if (grid.costs.has(coordKey(ground.tx, ground.ty))) {
      return ground;
    }
  }

  for (const unit of alive) {
    if (hitTestUnit(unit, sx, sy, cam, viewportW, viewportH)) {
      return { tx: unit.x, ty: unit.y };
    }
  }

  return ground;
}

/**
 * Computes a centered camera framing the whole map or focusing on Player 0's starting area.
 */
export function createInitialCamera(
  mapW: number,
  mapH: number,
  viewportW: number,
  viewportH: number,
  focus?: { x: number; y: number },
): Camera {
  const boardPxW = (mapW + mapH) * (TILE_W / 2) + 120;
  const boardPxH = (mapW + mapH) * (TILE_H / 2) + 140;
  const fitZoom = Math.min(viewportW / boardPxW, viewportH / boardPxH);
  const zoom = Math.max(0.75, Math.min(1.25, mapW <= 20 ? Math.max(fitZoom, 0.92) : Math.max(fitZoom, 0.82)));

  const fx = focus ? focus.x : (mapW - 1) / 2;
  const fy = focus ? focus.y : (mapH - 1) / 2;
  const isoX = (fx - fy) * (TILE_W / 2);
  const isoY = (fx + fy) * (TILE_H / 2);

  return { x: -isoX, y: -isoY, zoom };
}

export function traceDiamond(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  hw: number,
  hh: number,
): void {
  ctx.beginPath();
  ctx.moveTo(cx, cy - hh);
  ctx.lineTo(cx + hw, cy);
  ctx.lineTo(cx, cy + hh);
  ctx.lineTo(cx - hw, cy);
  ctx.closePath();
}
