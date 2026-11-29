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
