import { TERRAIN, THEMES } from '@/domain/terrain';
import { getSpriteImage } from '@/shared/assets/sprite-cache';
import { traceDiamond } from './iso';
import { BIOME_GROUND_FID, FALLBACK_COLORS, tileAt, type MapGridRef } from './terrain-palette';

const isWater = (t: number) => t === TERRAIN.RIVER || t === TERRAIN.SEA || t === TERRAIN.BRIDGE;
const isRoad = (t: number) => t === TERRAIN.TRACK || t === TERRAIN.BRIDGE;
const isSwamp = (t: number) => t === TERRAIN.SWAMP;

function drawAutotileLayer(
  ctx: CanvasRenderingContext2D, groundFid: number, baseOffset: number,
  grid: MapGridRef, tx: number, ty: number, matches: (t: number) => boolean,
  x: number, y: number, w: number, h: number,
): void {
  // Screen-space neighbors under authentic AoG projection: isoX = (tx + ty), isoY = (ty - tx)
  const nTR = matches(tileAt(grid, tx + 1, ty));
  const nTL = matches(tileAt(grid, tx, ty - 1));
  const nBL = matches(tileAt(grid, tx - 1, ty));
  const nBR = matches(tileAt(grid, tx, ty + 1));
  const dT = matches(tileAt(grid, tx + 1, ty - 1));
  const dL = matches(tileAt(grid, tx - 1, ty - 1));
  const dR = matches(tileAt(grid, tx + 1, ty + 1));
  const dB = matches(tileAt(grid, tx - 1, ty + 1));

  const quadrants: [boolean, boolean, boolean][] = [
    [nTR, nTL, dT],
    [nBL, nTL, dL],
    [nTR, nBR, dR],
    [nBL, nBR, dB],
  ];

  for (let q = 0; q < 4; q++) {
    const [a, b, d] = quadrants[q];
    const state = !a && !b ? 0 : a && !b ? 1 : !a && b ? 2 : !d ? 3 : 4;
    const img = getSpriteImage(`./assets/sprites/g0_f${groundFid}_${baseOffset + state * 4 + q}.png`);
    if (img) ctx.drawImage(img, x, y, w, h);
  }
}

export function drawBorderSlab(
  ctx: CanvasRenderingContext2D, idx: number, cx: number, cy: number, hw: number, hh: number,
): void {
  const frame = (Math.abs(idx) % 10) * 2;
  const slab = getSpriteImage(`./assets/sprites/g0_f103_${frame}.png`);
  if (slab) {
    const w = hw * 2.05;
    const h = hh * 2.3;
    ctx.drawImage(slab, cx - w * 0.5, cy - hh, w, h);
  } else {
    traceDiamond(ctx, cx, cy, hw, hh);
    ctx.fillStyle = '#8b8378';
    ctx.fill();
  }
}

export function drawBones(
  ctx: CanvasRenderingContext2D, cx: number, cy: number, hw: number, hh: number,
): void {
  const s = hw * 0.22;
  ctx.save();
  ctx.strokeStyle = '#ece6d4';
  ctx.lineWidth = Math.max(1.8, hw * 0.06);
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(cx - s, cy - hh * 0.08);
  ctx.lineTo(cx + s, cy + hh * 0.22);
  ctx.moveTo(cx + s, cy - hh * 0.08);
  ctx.lineTo(cx - s, cy + hh * 0.22);
  ctx.stroke();
  ctx.fillStyle = '#f5f0e1';
  ctx.beginPath();
  ctx.arc(cx, cy - hh * 0.14, Math.max(2.5, s * 0.55), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawIsometricBridge(
  ctx: CanvasRenderingContext2D, grid: MapGridRef, tx: number, ty: number,
  cx: number, cy: number, hw: number, hh: number,
): void {
  const waterX = tileAt(grid, tx - 1, ty) === TERRAIN.RIVER || tileAt(grid, tx + 1, ty) === TERRAIN.RIVER ||
    tileAt(grid, tx - 1, ty) === TERRAIN.SEA || tileAt(grid, tx + 1, ty) === TERRAIN.SEA;
  const waterY = tileAt(grid, tx, ty - 1) === TERRAIN.RIVER || tileAt(grid, tx, ty + 1) === TERRAIN.RIVER ||
    tileAt(grid, tx, ty - 1) === TERRAIN.SEA || tileAt(grid, tx, ty + 1) === TERRAIN.SEA;
  // Span perpendicular to river flow: along Y (+hw,+hh) if river runs along X, else along X (+hw,-hh)
  const spanAlongY = waterX && !waterY;
  const sx = spanAlongY ? hw * 0.52 : hw * 0.52;
  const sy = spanAlongY ? hh * 0.52 : -hh * 0.52;
  const wx = spanAlongY ? hw * 0.34 : hw * 0.34;
  const wy = spanAlongY ? -hh * 0.34 : hh * 0.34;

  const pt = (along: number, across: number, lift = 0): [number, number] => [
    cx + sx * along + wx * across,
    cy + sy * along + wy * across - lift,
  ];

  ctx.save();
  // Water shadow beneath bridge deck
  ctx.beginPath();
  ctx.moveTo(...pt(-1, -1, -hh * 0.16));
  ctx.lineTo(...pt(1, -1, -hh * 0.16));
  ctx.lineTo(...pt(1, 1, -hh * 0.16));
  ctx.lineTo(...pt(-1, 1, -hh * 0.16));
  ctx.closePath();
  ctx.fillStyle = 'rgba(10, 18, 28, 0.42)';
  ctx.fill();

  // Raised wooden plank deck
  const deckLift = hh * 0.08;
  ctx.beginPath();
  ctx.moveTo(...pt(-1, -1, deckLift));
  ctx.lineTo(...pt(1, -1, deckLift));
  ctx.lineTo(...pt(1, 1, deckLift));
  ctx.lineTo(...pt(-1, 1, deckLift));
  ctx.closePath();
  ctx.fillStyle = '#9c7240';
  ctx.fill();
  ctx.strokeStyle = '#472f18';
  ctx.lineWidth = Math.max(1.2, hw * 0.04);
  ctx.stroke();

  // Individual cross-planks
  ctx.strokeStyle = '#5a3b1d';
  ctx.lineWidth = Math.max(1, hw * 0.032);
  for (let p = -0.68; p <= 0.7; p += 0.34) {
    ctx.beginPath();
    ctx.moveTo(...pt(p, -0.96, deckLift));
    ctx.lineTo(...pt(p, 0.96, deckLift));
    ctx.stroke();
  }

  // Wooden side rails & posts
  const railLift = hh * 0.34;
  for (const side of [-1, 1]) {
    ctx.strokeStyle = '#533519';
    ctx.lineWidth = Math.max(1.5, hw * 0.055);
    for (const end of [-0.85, 0, 0.85]) {
      ctx.beginPath();
      ctx.moveTo(...pt(end, side, deckLift));
      ctx.lineTo(...pt(end, side, railLift));
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(...pt(-0.95, side, railLift));
    ctx.lineTo(...pt(0.95, side, railLift));
    ctx.strokeStyle = '#c4965a';
    ctx.lineWidth = Math.max(1.4, hw * 0.048);
    ctx.stroke();
  }
  ctx.restore();
}

function drawWaterOverlay(
  ctx: CanvasRenderingContext2D, grid: MapGridRef, tx: number, ty: number, theme: number,
  cx: number, cy: number, hw: number, hh: number, timeSec: number,
): void {
  ctx.save();
  traceDiamond(ctx, cx, cy, hw * 0.98, hh * 0.98);
  ctx.clip();

  if (theme === THEMES.BURNT) {
    // Molten lava: warm pulsing amber/orange glow ripples instead of white water streaks
    for (let i = 0; i < 3; i++) {
      const phase = timeSec * 1.6 + tx * 0.95 + ty * 0.75 + i * 2.1;
      const alpha = 0.16 + 0.12 * Math.sin(phase);
      const drift = Math.sin(phase * 0.65) * 0.16;
      const lx = cx + hw * ((i - 1) * 0.24 + drift);
      const ly = cy + hh * ((i === 1 ? -0.22 : 0.18) - drift * 0.5);
      ctx.beginPath();
      ctx.ellipse(lx, ly, hw * 0.26, hh * 0.22, -0.35, 0, Math.PI * 2);
      ctx.fillStyle = i % 2 === 0 ? `rgba(255, 168, 46, ${alpha.toFixed(3)})` : `rgba(255, 92, 24, ${alpha.toFixed(3)})`;
      ctx.fill();
    }
    ctx.restore();
    return;
  }

  // Organic curved isometric wave crests drifting smoothly along the tile flow axis
  const crestRgb = theme === THEMES.ICE ? '225, 248, 255' : theme === THEMES.SWAMP ? '184, 224, 178' : '228, 245, 255';
  ctx.lineCap = 'round';
  ctx.lineWidth = Math.max(1, hw * 0.032);
  for (let i = 0; i < 3; i++) {
    const flow = ((timeSec * 0.26 + tx * 0.37 + ty * 0.53 + i * 0.33) % 1) - 0.5;
    const lane = (i - 1) * 0.34;
    const mx = cx + hw * (flow * 0.42 + lane * 0.48);
    const my = cy + hh * (-flow * 0.42 + lane * 0.48);
    const env = Math.sin((flow + 0.5) * Math.PI);
    const breathe = 0.12 + 0.16 * (0.5 + 0.5 * Math.sin(timeSec * 2.1 + tx * 0.8 + ty * 0.6 + i * 2.0));
    const alpha = Math.max(0.12, Math.min(0.28, breathe * (0.65 + 0.35 * env)));
    const spanX = hw * 0.22;
    const spanY = hh * 0.22;
    const lift = Math.sin(timeSec * 2.8 + i * 1.9 + tx) * hh * 0.06;
    ctx.strokeStyle = `rgba(${crestRgb}, ${alpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.moveTo(mx - spanX, my + spanY);
    ctx.quadraticCurveTo(mx, my - hh * 0.09 + lift, mx + spanX, my - spanY);
    ctx.stroke();
  }

  // Subtle shore-foam highlights along any diamond edge bordering a non-water tile
  const edges: [number, number, number, number, number, number][] = [
    [tx + 1, ty, cx + hw * 0.06, cy - hh * 0.88, cx + hw * 0.88, cy - hh * 0.06], // Top-Right
    [tx, ty - 1, cx - hw * 0.88, cy - hh * 0.06, cx - hw * 0.06, cy - hh * 0.88], // Top-Left
    [tx - 1, ty, cx - hw * 0.88, cy + hh * 0.06, cx - hw * 0.06, cy + hh * 0.88], // Bottom-Left
    [tx, ty + 1, cx + hw * 0.06, cy + hh * 0.88, cx + hw * 0.88, cy + hh * 0.06], // Bottom-Right
  ];
  const foamAlpha = 0.16 + 0.08 * Math.sin(timeSec * 2.4 + tx * 0.7 + ty * 0.9);
  ctx.strokeStyle = `rgba(${crestRgb}, ${foamAlpha.toFixed(3)})`;
  ctx.lineWidth = Math.max(1.2, hw * 0.042);
  for (let e = 0; e < edges.length; e++) {
    const [nx, ny, x1, y1, x2, y2] = edges[e];
    const neighbor = tileAt(grid, nx, ny);
    if (neighbor >= 0 && !isWater(neighbor)) {
      const mx = (x1 + x2) * 0.5;
      const my = (y1 + y2) * 0.5;
      const inwardX = (cx - mx) * 0.12;
      const inwardY = (cy - my) * 0.12;
      ctx.beginPath();
      ctx.moveTo(x1 + inwardX * 0.4, y1 + inwardY * 0.4);
      ctx.quadraticCurveTo(mx + inwardX, my + inwardY, x2 + inwardX * 0.4, y2 + inwardY * 0.4);
      ctx.stroke();
    }
  }
  ctx.restore();
}

/** Pass 1: Flat isometric ground & 4-quadrant official Jagex autotiled roads/water/swamps. */
export function drawTileGround(
  ctx: CanvasRenderingContext2D, grid: MapGridRef, tx: number, ty: number,
  terrainType: number, theme: number, cx: number, cy: number, hw: number, hh: number, timeSec: number,
): void {
  const groundFid = BIOME_GROUND_FID[theme] ?? 89;
  const dx = cx - hw - 0.4;
  const dy = cy - hh - 0.4;
  const dw = hw * 2 + 0.8;
  const dh = hh * 2 + 0.8;

  const baseTile = getSpriteImage(`./assets/sprites/g0_f${groundFid}_0.png`);
  if (baseTile) {
    ctx.drawImage(baseTile, dx, dy, dw, dh);
  } else {
    traceDiamond(ctx, cx, cy, hw + 0.5, hh + 0.5);
    ctx.fillStyle = FALLBACK_COLORS[theme] ?? '#4c531f';
    ctx.fill();
  }

  if (terrainType === TERRAIN.RIVER || terrainType === TERRAIN.SEA || terrainType === TERRAIN.BRIDGE) {
    drawAutotileLayer(ctx, groundFid, terrainType === TERRAIN.SEA ? 80 : 40, grid, tx, ty, isWater, dx, dy, dw, dh);
    if (terrainType !== TERRAIN.BRIDGE) {
      drawWaterOverlay(ctx, grid, tx, ty, theme, cx, cy, hw, hh, timeSec);
    }
  }

  if (terrainType === TERRAIN.TRACK) {
    drawAutotileLayer(ctx, groundFid, 20, grid, tx, ty, isRoad, dx, dy, dw, dh);
  } else if (terrainType === TERRAIN.BRIDGE) {
    drawIsometricBridge(ctx, grid, tx, ty, cx, cy, hw, hh);
  } else if (terrainType === TERRAIN.SWAMP) {
    drawAutotileLayer(ctx, groundFid, 100, grid, tx, ty, isSwamp, dx, dy, dw, dh);
  }
}
