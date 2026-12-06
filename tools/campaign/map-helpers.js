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
