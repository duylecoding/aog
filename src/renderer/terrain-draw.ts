import { getStructureMaxHp, TERRAIN, THEMES } from '../data/terrain';
import { traceDiamond } from './iso';
import { getSpriteImage } from './sprite-cache';

const BIOME_GROUND_FID: Record<number, number> = {
  [THEMES.PLAINS]: 89,
  [THEMES.DESERT]: 90,
  [THEMES.BURNT]: 104,
  [THEMES.SWAMP]: 152,
  [THEMES.ICE]: 88,
};

const BIOME_PROP_FID: Record<number, number> = {
  [THEMES.PLAINS]: 91,
  [THEMES.DESERT]: 99,
  [THEMES.BURNT]: 105,
  [THEMES.SWAMP]: 153,
  [THEMES.ICE]: 95,
};

const FALLBACK_COLORS: Record<number, string> = {
  [THEMES.PLAINS]: '#4c531f',
  [THEMES.DESERT]: '#b5975c',
  [THEMES.BURNT]: '#2e2b29',
  [THEMES.SWAMP]: '#425236',
  [THEMES.ICE]: '#b8cddb',
};

const FACTION_FLAGS = ['#4ca2ff', '#e04f4f', '#52c46c', '#e6b84c', '#b774f2'];
const ALLIED_NPC_COLOR = '#4fd4e8';

export interface MapGridRef {
  w: number;
  h: number;
  terrain: number[];
}

export function getFactionColor(
  owner: number,
  godId: number,
  playerColorOverride?: string,
  isAlly?: boolean,
): string {
  if (owner === 0) {
    if (playerColorOverride) return playerColorOverride;
    if (godId === 0) return '#4ca2ff';
    if (godId === 1) return '#e54d4d';
    if (godId === 2) return '#4cc970';
    if (godId === 4) return '#e5a034';
    return '#4ca2ff';
  }
  if (isAlly) return ALLIED_NPC_COLOR;
  // Avoid same-color clash when Player 0 is Zamorak Red (make Enemy 1 Saradomin Blue!) or Guthix Green
  if (owner === 1 && godId === 1 && !playerColorOverride) return '#4ca2ff';
  if (owner === 2 && godId === 2 && !playerColorOverride) return '#e04f4f';
  return FACTION_FLAGS[owner % FACTION_FLAGS.length];
}

function tileAt(grid: MapGridRef, x: number, y: number): number {
  if (x < 0 || y < 0 || x >= grid.w || y >= grid.h) return -1;
  return grid.terrain[y * grid.w + x];
}

/**
 * Draws a 4-quadrant official Jagex autotiled layer (20 frames per layer:
 * 20..39 road, 40..59 river, 80..99 sea, 100..119 swamp).
 */
function drawAutotileLayer(
  ctx: CanvasRenderingContext2D,
  groundFid: number,
  baseOffset: number,
  grid: MapGridRef,
  tx: number,
  ty: number,
  matches: (t: number) => boolean,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  const nTR = matches(tileAt(grid, tx, ty - 1));
  const nTL = matches(tileAt(grid, tx - 1, ty));
  const nBL = matches(tileAt(grid, tx, ty + 1));
  const nBR = matches(tileAt(grid, tx + 1, ty));
  const dT = matches(tileAt(grid, tx - 1, ty - 1));
  const dL = matches(tileAt(grid, tx - 1, ty + 1));
  const dR = matches(tileAt(grid, tx + 1, ty - 1));
  const dB = matches(tileAt(grid, tx + 1, ty + 1));

  const quadrants: [boolean, boolean, boolean][] = [
    [nTR, nTL, dT], // q=0 Top corner
    [nBL, nTL, dL], // q=1 Left corner
    [nTR, nBR, dR], // q=2 Right corner
    [nBL, nBR, dB], // q=3 Bottom corner
  ];

  for (let q = 0; q < 4; q++) {
    const [a, b, d] = quadrants[q];
    const state = !a && !b ? 0 : a && !b ? 1 : !a && b ? 2 : !d ? 3 : 4;
    const img = getSpriteImage(`./assets/sprites/g0_f${groundFid}_${baseOffset + state * 4 + q}.png`);
    if (img) ctx.drawImage(img, x, y, w, h);
  }
}

export function drawBorderSlab(
  ctx: CanvasRenderingContext2D,
  idx: number,
  cx: number,
  cy: number,
  hw: number,
  hh: number,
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
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  hw: number,
  hh: number,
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

function drawFlagPennant(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  hw: number,
  hh: number,
  color: string,
): void {
  ctx.save();
  ctx.strokeStyle = '#1a1a1a';
  ctx.lineWidth = Math.max(1.4, hw * 0.045);
  ctx.beginPath();
  ctx.moveTo(x, y + hh * 0.6);
  ctx.lineTo(x, y - hh * 0.6);
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x, y - hh * 0.6);
  ctx.lineTo(x + hw * 0.38, y - hh * 0.36);
  ctx.lineTo(x, y - hh * 0.12);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

const isWater = (t: number) => t === TERRAIN.RIVER || t === TERRAIN.SEA || t === TERRAIN.BRIDGE;
const isRoad = (t: number) => t === TERRAIN.TRACK || t === TERRAIN.BRIDGE;
const isSwamp = (t: number) => t === TERRAIN.SWAMP;
const isWall = (t: number) => t === TERRAIN.WALL || t === TERRAIN.DESTROYED_WALL;

/** Pass 1: Flat isometric ground & 4-quadrant official Jagex autotiled roads/water/swamps. */
export function drawTileGround(
  ctx: CanvasRenderingContext2D,
  grid: MapGridRef,
  tx: number,
  ty: number,
  terrainType: number,
  theme: number,
  cx: number,
  cy: number,
  hw: number,
  hh: number,
  timeSec: number,
): void {
  const groundFid = BIOME_GROUND_FID[theme] ?? 89;
  // Slight +0.8px overlap eliminates diagonal anti-alias seams between adjacent diamonds at fractional zoom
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
    const waterBase = terrainType === TERRAIN.SEA ? 80 : 40;
    drawAutotileLayer(ctx, groundFid, waterBase, grid, tx, ty, isWater, dx, dy, dw, dh);
    if (terrainType !== TERRAIN.BRIDGE) {
      const wave = Math.sin(timeSec * 2.2 + tx * 0.8 + ty * 0.6) * hw * 0.1;
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = Math.max(1, hw * 0.035);
      ctx.beginPath();
      ctx.moveTo(cx - hw * 0.22 + wave, cy - hh * 0.05);
      ctx.lineTo(cx + hw * 0.18 + wave, cy - hh * 0.05);
      ctx.stroke();
    }
  }

  if (terrainType === TERRAIN.TRACK || terrainType === TERRAIN.BRIDGE) {
    drawAutotileLayer(ctx, groundFid, 20, grid, tx, ty, isRoad, dx, dy, dw, dh);
    if (terrainType === TERRAIN.BRIDGE) {
      traceDiamond(ctx, cx, cy, hw * 0.72, hh * 0.72);
      ctx.fillStyle = 'rgba(136, 98, 56, 0.78)';
      ctx.fill();
      ctx.strokeStyle = '#4e351c';
      ctx.lineWidth = Math.max(1.4, hw * 0.05);
      ctx.stroke();
    }
  } else if (terrainType === TERRAIN.SWAMP) {
    drawAutotileLayer(ctx, groundFid, 100, grid, tx, ty, isSwamp, dx, dy, dw, dh);
  }
}

/** Pass 3: 3D vertical props & structures aligned to Jagex's exact 80x80 (40,60) tile origin. */
export function drawTileProp(
  ctx: CanvasRenderingContext2D,
  grid: MapGridRef,
  tx: number,
  ty: number,
  terrainType: number,
  owner: number,
  theme: number,
  godId: number,
  cx: number,
  cy: number,
  hw: number,
  hh: number,
  timeSec: number,
  playerColorOverride?: string,
  isAlly?: boolean,
): void {
  const propFid = BIOME_PROP_FID[theme] ?? 91;
  // Every official 80x80 prop/structure sprite has its ground diamond centered at pixel (40, 60)
  const px = cx - hw;
  const py = cy - hh * 3;
  const pw = hw * 2;
  const ph = hh * 4;

  if (terrainType === TERRAIN.SWAMP) {
    const reed = getSpriteImage(`./assets/sprites/g0_f${propFid}_12.png`);
    if (reed) ctx.drawImage(reed, px, py, pw, ph);
    return;
  }

  if (terrainType === TERRAIN.FOREST) {
    const f1 = (tx * 3 + ty * 7) % 6;
    const f2 = (tx * 5 + ty * 2 + 2) % 6;
    const t1 = getSpriteImage(`./assets/sprites/g0_f${propFid}_${f1}.png`);
    const t2 = getSpriteImage(`./assets/sprites/g0_f${propFid}_${f2}.png`);
    if (t1) ctx.drawImage(t1, px - hw * 0.14, py - hh * 0.1, pw, ph);
    if (t2) ctx.drawImage(t2, px + hw * 0.14, py + hh * 0.08, pw, ph);
    return;
  }

  if (terrainType === TERRAIN.MOUNTAIN) {
    const mtn = getSpriteImage(`./assets/sprites/g0_f${propFid}_${16 + ((tx * 3 + ty * 5) % 4)}.png`);
    if (mtn) ctx.drawImage(mtn, px, py, pw, ph);
    return;
  }

  if (terrainType === TERRAIN.STANDING_STONE) {
    const stone = getSpriteImage(`./assets/sprites/g0_f${propFid}_24.png`);
    if (stone) ctx.drawImage(stone, px, py, pw, ph);
    return;
  }

  if (terrainType === TERRAIN.WALL || terrainType === TERRAIN.DESTROYED_WALL) {
    const runsAlongX = isWall(tileAt(grid, tx - 1, ty)) || isWall(tileAt(grid, tx + 1, ty));
    const runsAlongY = isWall(tileAt(grid, tx, ty - 1)) || isWall(tileAt(grid, tx, ty + 1));
    const useXAxis = runsAlongX && !runsAlongY;
    const frame = terrainType === TERRAIN.WALL ? (useXAxis ? 25 : 26) : (useXAxis ? 33 : 34);
    const wall = getSpriteImage(`./assets/sprites/g0_f93_${frame}.png`);
    if (wall) ctx.drawImage(wall, px, py, pw, ph);
    return;
  }

  if (terrainType === TERRAIN.PORTAL || terrainType === TERRAIN.TEMP_PORTAL) {
    const isTemp = terrainType === TERRAIN.TEMP_PORTAL;
    const color = isTemp ? '#4fe8d8' : owner >= 0 ? getFactionColor(owner, godId, playerColorOverride, isAlly) : '#a875ff';
    const baseImg = getSpriteImage('./assets/sprites/g0_f93_17.png');
    if (baseImg) ctx.drawImage(baseImg, px, py, pw, ph);
    const pulse = 0.85 + Math.sin(timeSec * 4) * 0.15;
    ctx.save();
    ctx.fillStyle = color;
    ctx.globalAlpha = 0.38 * pulse;
    ctx.beginPath();
    ctx.ellipse(cx, cy - hh * 0.55, hw * 0.42, hh * 0.88, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.9;
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(2, hw * 0.08);
    ctx.beginPath();
    ctx.ellipse(cx, cy - hh * 0.6, hw * 0.26, hh * 0.64, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.globalAlpha = 0.72 * pulse;
    ctx.beginPath();
    ctx.ellipse(cx, cy - hh * 0.6, hw * 0.11, hh * 0.28, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
    return;
  }

  if (terrainType === TERRAIN.VILLAGE || terrainType === TERRAIN.TOWER || terrainType === TERRAIN.TEMPLE) {
    const frame = terrainType === TERRAIN.TOWER ? 8 : terrainType === TERRAIN.TEMPLE ? 12 : ((tx + ty) % 3) * 2;
    const img = getSpriteImage(`./assets/sprites/g0_f93_${frame}.png`);
    if (img) ctx.drawImage(img, px, py, pw, ph);
    if (owner >= 0) {
      drawFlagPennant(ctx, cx + hw * 0.26, cy - hh * 1.45, hw, hh, getFactionColor(owner, godId, playerColorOverride, isAlly));
    }
  }
}

/** Pass 4 overlay: draws a crisp amber capture meter ABOVE any partially captured Village/Portal/Tower/Temple. */
export function drawCaptureProgressBar(
  ctx: CanvasRenderingContext2D,
  terrainType: number,
  captureRemaining: number,
  cx: number,
  cy: number,
  hw: number,
  hh: number,
): void {
  const maxStructHp = getStructureMaxHp(terrainType);
  if (maxStructHp <= 0 || captureRemaining >= maxStructHp) return;
  const bw = Math.max(32, hw * 1.15);
  const bh = Math.max(5, hh * 0.3);
  const bx = cx - bw / 2;
  const by = cy - hh * 2.55;
  const pct = Math.max(0, Math.min(1, captureRemaining / maxStructHp));
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,0.9)';
  ctx.fillRect(bx - 1.5, by - 1.5, bw + 3, bh + 3);
  ctx.fillStyle = '#3a2a12';
  ctx.fillRect(bx, by, bw, bh);
  ctx.fillStyle = '#f5b83d';
  ctx.fillRect(bx, by, bw * pct, bh);
  ctx.font = `800 ${Math.max(9, Math.round(hw * 0.3))}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  ctx.strokeStyle = 'rgba(0,0,0,0.95)';
  ctx.lineWidth = 2.8;
  const label = `⚑ ${captureRemaining}/${maxStructHp}`;
  ctx.strokeText(label, cx, by - 2);
  ctx.fillStyle = '#ffe588';
  ctx.fillText(label, cx, by - 2);
  ctx.restore();
}
