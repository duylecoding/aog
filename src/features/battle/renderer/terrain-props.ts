import { getStructureMaxHp, TERRAIN } from '@/domain/terrain';
import { getSpriteImage } from '@/shared/assets/sprite-cache';
import { BIOME_PROP_FID, getFactionColor, tileAt, type MapGridRef } from './terrain-palette';

const isWall = (t: number) => t === TERRAIN.WALL || t === TERRAIN.DESTROYED_WALL;

function drawFlagPennant(
  ctx: CanvasRenderingContext2D, x: number, y: number, hw: number, hh: number, color: string,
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

/** Pass 3: 3D vertical props & structures aligned to Jagex's exact 80x80 (40,60) tile origin. */
export function drawTileProp(
  ctx: CanvasRenderingContext2D, grid: MapGridRef, tx: number, ty: number,
  terrainType: number, owner: number, theme: number, godId: number,
  cx: number, cy: number, hw: number, hh: number, timeSec: number,
  playerColorOverride?: string, isAlly?: boolean, factionName?: string,
): void {
  const propFid = BIOME_PROP_FID[theme] ?? 91;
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
    const t1 = getSpriteImage(`./assets/sprites/g0_f${propFid}_${(tx * 3 + ty * 7) % 6}.png`);
    const t2 = getSpriteImage(`./assets/sprites/g0_f${propFid}_${(tx * 5 + ty * 2 + 2) % 6}.png`);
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
    const useSeNwAxis = runsAlongY && !runsAlongX;
    const frame = terrainType === TERRAIN.WALL ? (useSeNwAxis ? 25 : 26) : (useSeNwAxis ? 33 : 34);
    const wall = getSpriteImage(`./assets/sprites/g0_f93_${frame}.png`);
    if (wall) ctx.drawImage(wall, px, py, pw, ph);
    return;
  }
  if (terrainType === TERRAIN.PORTAL || terrainType === TERRAIN.TEMP_PORTAL) {
    const isTemp = terrainType === TERRAIN.TEMP_PORTAL;
    const baseImg = getSpriteImage('./assets/sprites/g0_f93_17.png');
    if (baseImg) ctx.drawImage(baseImg, px, py, pw, ph);
    if (!isTemp && owner < 0) return; // Unclaimed portals are empty stone rings with no color
    const color = owner >= 0 ? getFactionColor(owner, godId, playerColorOverride, isAlly, factionName) : '#4fe8d8';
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
    if (img) {
      if (terrainType === TERRAIN.TOWER) {
        // Keep Watchtowers slightly more compact vertically so ground-level units garrisoned on them read cleanly
        const th = ph * 0.82;
        ctx.drawImage(img, px, cy + hh - th, pw, th);
      } else {
        ctx.drawImage(img, px, py, pw, ph);
      }
    }
  }
}

/** Pass 4 overlay: draws structure ownership flag ABOVE units so captured structures remain unmistakably visible while occupied. */
export function drawStructureOwnerFlag(
  ctx: CanvasRenderingContext2D, terrainType: number, owner: number, godId: number,
  cx: number, cy: number, hw: number, hh: number,
  playerColorOverride?: string, isAlly?: boolean, factionName?: string,
): void {
  if (owner < 0) return;
  if (
    terrainType !== TERRAIN.VILLAGE &&
    terrainType !== TERRAIN.TOWER &&
    terrainType !== TERRAIN.TEMPLE &&
    terrainType !== TERRAIN.PORTAL &&
    terrainType !== TERRAIN.TEMP_PORTAL
  ) {
    return;
  }
  const color = getFactionColor(owner, godId, playerColorOverride, isAlly, factionName);
  drawFlagPennant(ctx, cx + hw * 0.44, cy - hh * 1.52, hw, hh, color);
}

/** Pass 4 overlay: draws a crisp amber capture progress meter ABOVE any structure being captured (0 -> max). */
export function drawCaptureProgressBar(
  ctx: CanvasRenderingContext2D, terrainType: number, captureRemaining: number,
  cx: number, cy: number, hw: number, hh: number, forceShow = false,
): void {
  const maxStructHp = getStructureMaxHp(terrainType);
  if (maxStructHp <= 0 || (!forceShow && captureRemaining >= maxStructHp)) return;
  const progress = Math.max(0, Math.min(maxStructHp, maxStructHp - captureRemaining));
  const bw = Math.max(32, hw * 1.15);
  const bh = Math.max(5, hh * 0.3);
  const bx = cx - bw / 2;
  const by = cy - hh * (terrainType === TERRAIN.TOWER ? 2.95 : 2.55);
  const pct = progress / maxStructHp;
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
  const label = `CAP ${progress}/${maxStructHp}`;
  ctx.strokeText(label, cx, by - 2);
  ctx.fillStyle = '#ffe588';
  ctx.fillText(label, cx, by - 2);
  ctx.restore();
}
