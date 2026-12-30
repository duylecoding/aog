// Board ground pass (border slabs + isometric ground tiles) and Pass 4 structure/smoke overlays.
import { getStructureMaxHp, TERRAIN } from '@/domain/terrain';
import type { BattleState } from '@/domain/types';
import { areAllies, getObjectiveStructureTiles, isUnitOccupyingCapturable } from '../engine';
import { tileToScreen, traceDiamond, type Camera } from './iso';
import { drawBorderSlab, drawTileGround } from './terrain-ground';
import { drawCaptureProgressBar, drawStructureOwnerFlag } from './terrain-props';

function drawSortedBorderSlabs(
  ctx: CanvasRenderingContext2D, slabs: { x: number; y: number; idx: number }[],
  cam: Camera, width: number, height: number, hw: number, hh: number,
): void {
  slabs.sort((a, b) => (a.y - a.x) - (b.y - b.x));
  for (const s of slabs) {
    const { sx, sy } = tileToScreen(s.x, s.y, cam, width, height);
    if (sx < -hw * 2 || sx > width + hw * 2 || sy < -hh * 4 || sy > height + hh * 4) continue;
    drawBorderSlab(ctx, s.idx, sx, sy, hw, hh);
  }
}

export function drawBoardGroundPass(
  ctx: CanvasRenderingContext2D, state: BattleState,
  cam: Camera, width: number, height: number, hw: number, hh: number, timeSec: number,
): void {
  const backBorder: { x: number; y: number; idx: number }[] = [];
  for (let i = -1; i <= state.w; i++) backBorder.push({ x: i, y: -1, idx: i + 1 });
  for (let j = 0; j < state.h; j++) backBorder.push({ x: state.w, y: j, idx: j + 2 });
  drawSortedBorderSlabs(ctx, backBorder, cam, width, height, hw, hh);

  for (let y = 0; y < state.h; y++) {
    for (let x = state.w - 1; x >= 0; x--) {
      const { sx, sy } = tileToScreen(x, y, cam, width, height);
      if (sx < -hw * 2 || sx > width + hw * 2 || sy < -hh * 4 || sy > height + hh * 4) continue;
      drawTileGround(ctx, state, x, y, state.terrain[y * state.w + x], state.theme, sx, sy, hw, hh, timeSec);
    }
  }

  const frontBorder: { x: number; y: number; idx: number }[] = [];
  for (let j = 0; j <= state.h; j++) frontBorder.push({ x: -1, y: j, idx: j + 5 });
  for (let i = 0; i <= state.w; i++) frontBorder.push({ x: i, y: state.h, idx: i + 7 });
  drawSortedBorderSlabs(ctx, frontBorder, cam, width, height, hw, hh);
}

export function drawSmokeClouds(
  ctx: CanvasRenderingContext2D, state: BattleState, visibility: Uint8Array | null,
  cam: Camera, width: number, height: number, hw: number, hh: number, timeSec: number,
): void {
  if (!state.smokeTiles) return;
  for (const [idxStr, turns] of Object.entries(state.smokeTiles)) {
    if (!turns || turns <= 0) continue;
    const idx = Number(idxStr);
    if (visibility && visibility[idx] === 0) continue;
    const { sx, sy } = tileToScreen(idx % state.w, Math.floor(idx / state.w), cam, width, height);
    if (sx < -hw * 2 || sx > width + hw * 2 || sy < -hh * 4 || sy > height + hh * 4) continue;

    ctx.save();
    traceDiamond(ctx, sx, sy, hw * 0.96, hh * 0.96);
    ctx.fillStyle = 'rgba(20, 22, 28, 0.42)';
    ctx.fill();

    for (let i = 0; i < 5; i++) {
      const ang = (i / 5) * Math.PI * 2 + timeSec * 0.55 + idx * 0.7;
      const driftX = Math.cos(ang) * hw * 0.28;
      const driftY = Math.sin(ang) * hh * 0.24 - hh * (0.28 + 0.14 * Math.sin(timeSec * 1.6 + i + idx));
      const rx = hw * (0.34 + 0.06 * Math.sin(timeSec * 2 + i));
      const ry = hh * (0.38 + 0.08 * Math.cos(timeSec * 1.8 + i));
      ctx.beginPath();
      ctx.ellipse(sx + driftX, sy + driftY, rx, ry, 0, 0, Math.PI * 2);
      ctx.fillStyle = i % 2 === 0 ? 'rgba(42, 46, 56, 0.48)' : 'rgba(84, 90, 106, 0.34)';
      ctx.fill();
    }
    ctx.restore();
  }
}

export function drawStructurePass4Overlays(
  ctx: CanvasRenderingContext2D, state: BattleState, visibility: Uint8Array | null, viewerPlayer: number,
  cam: Camera, width: number, height: number, hw: number, hh: number, timeSec: number, playerColor?: string,
): void {
  for (let y = 0; y < state.h; y++) {
    for (let x = 0; x < state.w; x++) {
      const idx = y * state.w + x;
      const tileOwner = state.owners[idx];
      if (tileOwner < 0) continue;
      if (visibility && visibility[idx] === 0) continue;
      const { sx, sy } = tileToScreen(x, y, cam, width, height);
      if (sx < -hw * 2 || sx > width + hw * 2 || sy < -hh * 4 || sy > height + hh * 4) continue;
      drawStructureOwnerFlag(
        ctx, state.terrain[idx], tileOwner, state.godId, sx, sy, hw, hh,
        playerColor, tileOwner !== viewerPlayer && areAllies(state, viewerPlayer, tileOwner),
        state.factionNames?.[tileOwner],
      );
    }
  }
  const occupiedTiles = new Set(state.units.filter((u) => u.hp > 0).map((u) => u.y * state.w + u.x));
  for (const idx of getObjectiveStructureTiles(state)) {
    if (visibility && visibility[idx] === 0) continue;
    const { sx, sy } = tileToScreen(idx % state.w, Math.floor(idx / state.w), cam, width, height);
    const bob = Math.sin(timeSec * 4.5 + idx) * 3 * cam.zoom;
    const isTower = state.terrain[idx] === TERRAIN.TOWER;
    const isOccupied = occupiedTiles.has(idx);
    const starLift = isTower ? (isOccupied ? 4.45 : 2.85) : (isOccupied ? 3.15 : 2.15);
    ctx.save();
    ctx.font = `800 ${Math.max(12, Math.round(14 * cam.zoom))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.strokeStyle = 'rgba(0,0,0,0.9)';
    ctx.lineWidth = 3;
    ctx.strokeText('★', sx, sy - hh * starLift + bob);
    ctx.fillStyle = '#ffe066';
    ctx.fillText('★', sx, sy - hh * starLift + bob);
    ctx.restore();
  }
  const drawnCaptureIdx = new Set<number>();
  if (state.captureHp) {
    for (const [idxStr, rem] of Object.entries(state.captureHp)) {
      const idx = Number(idxStr);
      if (visibility && visibility[idx] === 0) continue;
      drawnCaptureIdx.add(idx);
      const { sx, sy } = tileToScreen(idx % state.w, Math.floor(idx / state.w), cam, width, height);
      drawCaptureProgressBar(ctx, state.terrain[idx], rem, sx, sy, hw, hh);
    }
  }
  for (const unit of state.units) {
    if (!isUnitOccupyingCapturable(state, unit)) continue;
    const idx = unit.y * state.w + unit.x;
    if (drawnCaptureIdx.has(idx) || (visibility && visibility[idx] === 0)) continue;
    const { sx, sy } = tileToScreen(unit.x, unit.y, cam, width, height);
    drawCaptureProgressBar(ctx, state.terrain[idx], getStructureMaxHp(state.terrain[idx]), sx, sy, hw, hh, true);
  }
}
