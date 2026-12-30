/**
 * Terrain-crafting utilities for hand-crafted organic AoG maps
 * (winding rivers, road networks, walled fortresses, bridges, and landmarks).
 */

/** Draws an organic winding path (river or road) through an array of [x, y] waypoints. */
export function drawPolyline(c, points, ch, width = 1) {
  for (let i = 0; i < points.length - 1; i++) {
    const [x0, y0] = points[i];
    const [x1, y1] = points[i + 1];
    c.line(x0, y0, x1, y1, ch, width);
  }
}

/** Draws a road network polyline without overwriting existing structures/bridges/walls. */
export function drawRoad(c, points) {
  const preserve = new Set(['P', 'V', 'O', 'A', '=', '#', 'x', 'p', 'S']);
  for (let i = 0; i < points.length - 1; i++) {
    const [x0, y0] = points[i];
    const [x1, y1] = points[i + 1];
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let s = 0; s <= steps; s++) {
      const x = Math.round(x0 + ((x1 - x0) * s) / steps);
      const y = Math.round(y0 + ((y1 - y0) * s) / steps);
      const cur = c.get(x, y);
      if (cur === null || preserve.has(cur)) continue;
      if (cur === '~' || cur === 'W') {
        c.set(x, y, '=');
      } else {
        c.set(x, y, ':');
      }
    }
  }
}

/** Builds a walled fortress rectangle with clear interior and specified gate openings [x, y, ch]. */
export function drawFortress(c, x0, y0, x1, y1, gates = [], interior = '.') {
  c.rect(x0, y0, x1, y1, '#');
  if (x1 - x0 >= 2 && y1 - y0 >= 2) {
    c.rect(x0 + 1, y0 + 1, x1 - 1, y1 - 1, interior);
  }
  for (const g of gates) {
    c.set(g[0], g[1], g[2] ?? ':');
  }
}

/** Places a 2-tile-wide stone bridge across a river at (x, y) oriented horizontally or vertically. */
export function drawBridge(c, x, y, horizontal = true, len = 2) {
  for (let i = 0; i < len; i++) {
    if (horizontal) {
      c.set(x + i, y, '=');
      c.set(x + i, y + 1, '=');
    } else {
      c.set(x, y + i, '=');
      c.set(x + 1, y + i, '=');
    }
  }
}

/** Places an array of terrain tiles [x, y, ch] cleanly. */
export function stampTiles(c, list) {
  for (const [x, y, ch] of list) {
    c.set(x, y, ch);
  }
}

/**
 * Carves an organic asymmetric void (Deep Sea 'W' or impassable Mountain '^') into a corner or region
 * using a wobbly sine-modulated ellipse so maps break out of boxy rectangles into L-shapes,
 * peninsulas, fjords, and curved coastlines.
 */
export function carveCornerVoid(c, corner, rx, ry, ch = 'W', seed = 1) {
  const cx = corner.includes('e') ? c.w - 1 : 0;
  const cy = corner.includes('s') ? c.h - 1 : 0;
  for (let y = 0; y < c.h; y++) {
    for (let x = 0; x < c.w; x++) {
      const dx = (x - cx) / Math.max(1, rx);
      const dy = (y - cy) / Math.max(1, ry);
      const wobble = 0.14 * Math.sin((x + seed * 3) * 0.45) + 0.12 * Math.cos((y + seed * 5) * 0.42);
      if (dx * dx + dy * dy <= 1 + wobble) {
        c.set(x, y, ch);
      }
    }
  }
}

/**
 * Carves any tiles matching `predicate(x, y, w, h)` into `ch` ('W' Deep Sea or '^' Mountain)
 * to create diagonal canyons, crescent islands, coastal coves, or narrow catacomb gauntlets.
 */
export function carveRegion(c, predicate, ch = '^') {
  for (let y = 0; y < c.h; y++) {
    for (let x = 0; x < c.w; x++) {
      if (predicate(x, y, c.w, c.h)) {
        c.set(x, y, ch);
      }
    }
  }
}
