import { TERRAIN, THEMES } from '../data/terrain';
import { traceDiamond } from './iso';

interface ThemePalette {
  grassA: string; grassB: string; road: string; forestBase: string;
  treeTop: string; treeDark: string; mountain: string; mountainCap: string;
  water: string; swamp: string; wall: string;
}

const PALETTES: Record<number, ThemePalette> = {
  [THEMES.PLAINS]: {
    grassA: '#627c36', grassB: '#5a7331', road: '#8a8272', forestBase: '#455c27',
    treeTop: '#4e7b31', treeDark: '#2f4e1e', mountain: '#767a80', mountainCap: '#d8dee6',
    water: '#2b73a8', swamp: '#47573c', wall: '#6d6962',
  },
  [THEMES.DESERT]: {
    grassA: '#c2a666', grassB: '#b79b5b', road: '#9d8252', forestBase: '#9d8a4b',
    treeTop: '#567838', treeDark: '#364f21', mountain: '#9c7d55', mountainCap: '#d6bc8e',
    water: '#2b80a6', swamp: '#76724c', wall: '#9b8662',
  },
  [THEMES.BURNT]: {
    grassA: '#4d4642', grassB: '#443d39', road: '#6b625a', forestBase: '#3a3430',
    treeTop: '#55443a', treeDark: '#2b221e', mountain: '#564d4b', mountainCap: '#c95a2a',
    water: '#c84b20', swamp: '#4a3d2b', wall: '#4d4745',
  },
  [THEMES.SWAMP]: {
    grassA: '#4e6138', grassB: '#465832', road: '#6f6c5c', forestBase: '#354727',
    treeTop: '#3e5e2e', treeDark: '#23381a', mountain: '#5e6462', mountainCap: '#9ca8a4',
    water: '#2a5f6b', swamp: '#3a4f38', wall: '#575852',
  },
  [THEMES.ICE]: {
    grassA: '#b8cddb', grassB: '#abc2d2', road: '#8e9ea9', forestBase: '#7c9eb0',
    treeTop: '#3e6f63', treeDark: '#24463f', mountain: '#7c90a1', mountainCap: '#eef6fc',
    water: '#276496', swamp: '#6c828f', wall: '#7b8c99',
  },
};

const FACTION_FLAGS = ['#4ca2ff', '#e04f4f', '#52c46c', '#e6b84c', '#b774f2'];
const GOD_COLORS: Record<number, string> = { 0: '#4ca2ff', 1: '#e54d4d', 2: '#4cc970', 4: '#e5a034' };

export function getFactionColor(
  owner: number,
  godId: number,
  playerColorOverride?: string,
  isAlly?: boolean,
): string {
  if (owner === 0) return playerColorOverride || GOD_COLORS[godId] || '#4ca2ff';
  if (owner < 0) return '#cfc9b8';
  if (isAlly) return '#4fd4e8';
  return FACTION_FLAGS[owner % FACTION_FLAGS.length];
}

function fillPoly(ctx: CanvasRenderingContext2D, pts: [number, number][], fill: string, stroke?: string): void {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.closePath();
  ctx.fillStyle = fill;
  ctx.fill();
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.stroke();
  }
}

function drawRubble(ctx: CanvasRenderingContext2D, cx: number, cy: number, hw: number, hh: number): void {
  const stones: [number, number, number, number, string][] = [
    [-0.34, -0.05, 0.24, 0.16, '#57524c'],
    [0.14, 0.08, 0.28, 0.18, '#6a645c'],
    [-0.08, -0.22, 0.22, 0.15, '#7e786f'],
    [0.24, -0.18, 0.18, 0.12, '#4a4641'],
    [-0.22, 0.18, 0.2, 0.14, '#736d65'],
  ];
  ctx.lineWidth = 1;
  for (const [ox, oy, rx, ry, col] of stones) {
    const sx = cx + ox * hw;
    const sy = cy + oy * hh;
    fillPoly(ctx, [
      [sx - rx * hw, sy], [sx - rx * hw * 0.3, sy - ry * hh * 1.3],
      [sx + rx * hw * 0.7, sy - ry * hh * 0.5], [sx + rx * hw * 0.5, sy + ry * hh * 0.8],
      [sx - rx * hw * 0.6, sy + ry * hh * 0.7],
    ], col, 'rgba(0,0,0,0.35)');
  }
}

function drawStandingStone(
  ctx: CanvasRenderingContext2D, tx: number, ty: number,
  cx: number, cy: number, hw: number, hh: number, timeSec: number,
): void {
  ctx.fillStyle = 'rgba(0,0,0,0.34)';
  ctx.beginPath();
  ctx.ellipse(cx, cy + hh * 0.12, hw * 0.36, hh * 0.26, 0, 0, Math.PI * 2);
  ctx.fill();

  const topY = cy - hh * 1.45;
  const wTop = hw * 0.14;
  const wBot = hw * 0.25;
  fillPoly(ctx, [[cx - wBot, cy + hh * 0.08], [cx, cy + hh * 0.2], [cx, topY - hh * 0.15], [cx - wTop, topY + hh * 0.12]], '#585f6a');
  fillPoly(ctx, [[cx + wBot, cy + hh * 0.08], [cx, cy + hh * 0.2], [cx, topY - hh * 0.15], [cx + wTop, topY + hh * 0.12]], '#7b8390');

  const glow = 0.6 + 0.4 * Math.sin(timeSec * 3.2 + tx * 0.8 + ty * 1.1);
  ctx.save();
  ctx.strokeStyle = `rgba(104, 232, 255, ${glow})`;
  ctx.lineWidth = Math.max(1.4, hw * 0.05);
  ctx.beginPath();
  ctx.moveTo(cx, topY + hh * 0.32);
  ctx.lineTo(cx, cy - hh * 0.18);
  ctx.moveTo(cx - hw * 0.09, topY + hh * 0.55);
  ctx.lineTo(cx + hw * 0.09, topY + hh * 0.42);
  ctx.stroke();
  ctx.restore();
}

export function drawTile(
  ctx: CanvasRenderingContext2D, tx: number, ty: number, terrainType: number, owner: number,
  theme: number, godId: number, cx: number, cy: number, hw: number, hh: number, timeSec: number,
  playerColorOverride?: string, isAlly?: boolean,
): void {
  const pal = PALETTES[theme] ?? PALETTES[THEMES.PLAINS];
  let fill = (tx + ty) % 2 === 0 ? pal.grassA : pal.grassB;
  if (terrainType === TERRAIN.TRACK || terrainType === TERRAIN.BRIDGE) fill = pal.road;
  else if (terrainType === TERRAIN.FOREST) fill = pal.forestBase;
  else if (terrainType === TERRAIN.RIVER || terrainType === TERRAIN.SEA) fill = pal.water;
  else if (terrainType === TERRAIN.SWAMP) fill = pal.swamp;
  else if (terrainType === TERRAIN.WALL || terrainType === TERRAIN.DESTROYED_WALL) fill = pal.wall;

  traceDiamond(ctx, cx, cy, hw, hh);
  ctx.fillStyle = fill;
  ctx.fill();
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.14)';
  ctx.lineWidth = 1;
  ctx.stroke();

  if (terrainType === TERRAIN.RIVER || terrainType === TERRAIN.SEA) {
    const wave = Math.sin(timeSec * 2.4 + tx * 0.9 + ty * 0.7) * hw * 0.15;
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = Math.max(1, hw * 0.04);
    ctx.beginPath();
    ctx.moveTo(cx - hw * 0.32 + wave * 0.5, cy - hh * 0.1);
    ctx.lineTo(cx + hw * 0.22 + wave * 0.5, cy - hh * 0.1);
    ctx.stroke();
  } else if (terrainType === TERRAIN.BRIDGE) {
    ctx.strokeStyle = '#5c4327';
    ctx.lineWidth = Math.max(1.5, hw * 0.06);
    ctx.beginPath();
    ctx.moveTo(cx - hw * 0.45, cy - hh * 0.25);
    ctx.lineTo(cx + hw * 0.45, cy + hh * 0.25);
    ctx.moveTo(cx - hw * 0.45, cy + hh * 0.25);
    ctx.lineTo(cx + hw * 0.45, cy - hh * 0.25);
    ctx.stroke();
  } else if (terrainType === TERRAIN.FOREST) {
    const r = hw * 0.24;
    for (const [ox, oy] of [[-hw * 0.22, -hh * 0.3], [hw * 0.22, -hh * 0.22], [0, -hh * 0.6]]) {
      ctx.fillStyle = '#4e3520';
      ctx.fillRect(cx + ox - r * 0.18, cy + oy + r * 0.4, r * 0.36, r * 0.7);
      ctx.beginPath();
      ctx.arc(cx + ox, cy + oy, r, 0, Math.PI * 2);
      ctx.fillStyle = pal.treeDark;
      ctx.fill();
      ctx.beginPath();
      ctx.arc(cx + ox - r * 0.15, cy + oy - r * 0.18, r * 0.72, 0, Math.PI * 2);
      ctx.fillStyle = pal.treeTop;
      ctx.fill();
    }
  } else if (terrainType === TERRAIN.MOUNTAIN) {
    fillPoly(ctx, [[cx - hw * 0.62, cy + hh * 0.15], [cx, cy - hh * 1.45], [cx + hw * 0.62, cy + hh * 0.15]], pal.mountain);
    fillPoly(ctx, [[cx - hw * 0.2, cy - hh * 0.9], [cx, cy - hh * 1.45], [cx + hw * 0.2, cy - hh * 0.9]], pal.mountainCap);
  } else if (terrainType === TERRAIN.WALL) {
    const wh = hh * 1.05;
    fillPoly(ctx, [[cx - hw * 0.72, cy], [cx, cy + hh * 0.72], [cx, cy + hh * 0.72 - wh], [cx - hw * 0.72, cy - wh]], '#5c5852');
    fillPoly(ctx, [[cx + hw * 0.72, cy], [cx, cy + hh * 0.72], [cx, cy + hh * 0.72 - wh], [cx + hw * 0.72, cy - wh]], '#7b766e');
    traceDiamond(ctx, cx, cy - wh, hw * 0.72, hh * 0.72);
    ctx.fillStyle = '#928c82';
    ctx.fill();
  } else if (terrainType === TERRAIN.DESTROYED_WALL) {
    drawRubble(ctx, cx, cy, hw, hh);
  } else if (terrainType === TERRAIN.STANDING_STONE) {
    drawStandingStone(ctx, tx, ty, cx, cy, hw, hh, timeSec);
  } else if (terrainType === TERRAIN.PORTAL || terrainType === TERRAIN.TEMP_PORTAL) {
    const isTemp = terrainType === TERRAIN.TEMP_PORTAL;
    const ownerCol = owner >= 0 ? getFactionColor(owner, godId, playerColorOverride, isAlly) : '#a875ff';
    const vortexCol = isTemp ? '#2ce6d4' : ownerCol;
    const pulse = 0.85 + Math.sin(timeSec * (isTemp ? 5.5 : 4)) * 0.15;
    ctx.save();
    if (isTemp && owner >= 0) {
      traceDiamond(ctx, cx, cy, hw * 0.68, hh * 0.68);
      ctx.strokeStyle = ownerCol;
      ctx.lineWidth = Math.max(1.5, hw * 0.05);
      ctx.stroke();
    }
    ctx.fillStyle = vortexCol;
    ctx.globalAlpha = (isTemp ? 0.34 : 0.28) * pulse;
    ctx.beginPath();
    ctx.ellipse(cx, cy - hh * 0.35, hw * 0.55, hh * 0.95, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 0.92;
    ctx.strokeStyle = isTemp ? '#7afaf0' : vortexCol;
    ctx.lineWidth = Math.max(2, hw * 0.08);
    if (isTemp) ctx.setLineDash([hw * 0.14, hw * 0.08]);
    ctx.beginPath();
    ctx.ellipse(cx, cy - hh * 0.45, hw * 0.34, hh * 0.72, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = isTemp ? '#d4fffb' : '#ffffff';
    ctx.globalAlpha = 0.72 * pulse;
    ctx.beginPath();
    ctx.ellipse(cx, cy - hh * 0.45, hw * 0.16, hh * 0.36, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  } else if (terrainType === TERRAIN.VILLAGE || terrainType === TERRAIN.TOWER || terrainType === TERRAIN.TEMPLE) {
    const flagCol = owner >= 0 ? getFactionColor(owner, godId, playerColorOverride, isAlly) : '#cfc9b8';
    const bw = hw * 0.42;
    const bh = terrainType === TERRAIN.TOWER ? hh * 1.35 : hh * 0.85;
    ctx.fillStyle = terrainType === TERRAIN.TEMPLE ? '#c7bda6' : terrainType === TERRAIN.TOWER ? '#6e7278' : '#b89f7d';
    ctx.fillRect(cx - bw * 0.55, cy - bh, bw * 1.1, bh);
    const roofCol = terrainType === TERRAIN.TEMPLE ? '#e6c866' : terrainType === TERRAIN.TOWER ? '#4a4e54' : '#8b3e30';
    fillPoly(ctx, [[cx - bw * 0.72, cy - bh], [cx, cy - bh - hh * 0.65], [cx + bw * 0.72, cy - bh]], roofCol);
    ctx.strokeStyle = '#222';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(cx + bw * 0.35, cy - bh - hh * 0.25);
    ctx.lineTo(cx + bw * 0.35, cy - bh - hh * 1.15);
    ctx.stroke();
    fillPoly(ctx, [
      [cx + bw * 0.35, cy - bh - hh * 1.15],
      [cx + bw * 0.95, cy - bh - hh * 0.9],
      [cx + bw * 0.35, cy - bh - hh * 0.68],
    ], flagCol);
  }
}
