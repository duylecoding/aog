import { getStructureMaxHp, TERRAIN } from '@/domain/terrain';
import type { BattleState, UnitFacing, UnitInstance } from '@/domain/types';
import { areAllies, computeVisibility, facingFromDelta, getObjectiveStructureTiles, isHumanPlayer, isUnitOccupyingCapturable } from '../engine';
import { drawActionFx, drawFloatingTexts } from './effects';
import { TILE_H, TILE_W, tileToScreen, traceDiamond, type Camera } from './iso';
import { computeTacticalOverlay, drawRangeAimGuides, drawTileOverlays, type TacticalOverlayState } from './overlays';
import { drawBones, drawBorderSlab, drawTileGround } from './terrain-ground';
import { drawCaptureProgressBar, drawStructureOwnerFlag, drawTileProp } from './terrain-props';
import { drawUnit, drawUnitHud, getTerrainStandOffset } from './unit-draw';

const visibilityCache = new WeakMap<BattleState, Map<number, Uint8Array>>();
let lastOverlayCache: {
  state: BattleState;
  hx: number;
  hy: number;
  abilityTargets: { x: number; y: number }[] | undefined;
  visibility: Uint8Array | null;
  result: TacticalOverlayState;
} | null = null;

function getCachedVisibility(state: BattleState, team: number): Uint8Array | null {
  if (!state.fogEnabled) return null;
  let byTeam = visibilityCache.get(state);
  if (!byTeam) {
    byTeam = new Map();
    visibilityCache.set(state, byTeam);
  }
  let vis = byTeam.get(team);
  if (!vis) {
    vis = computeVisibility(state, team);
    byTeam.set(team, vis);
  }
  return vis;
}

function getCachedOverlay(
  state: BattleState,
  hoveredTile: { x: number; y: number } | null,
  abilityTargets: { x: number; y: number }[] | undefined,
  visibility: Uint8Array | null,
): TacticalOverlayState {
  const hx = hoveredTile ? hoveredTile.x : -999;
  const hy = hoveredTile ? hoveredTile.y : -999;
  if (
    lastOverlayCache &&
    lastOverlayCache.state === state &&
    lastOverlayCache.hx === hx &&
    lastOverlayCache.hy === hy &&
    lastOverlayCache.abilityTargets === abilityTargets &&
    lastOverlayCache.visibility === visibility
  ) {
    return lastOverlayCache.result;
  }
  const result = computeTacticalOverlay(state, hoveredTile, abilityTargets, visibility);
  lastOverlayCache = { state, hx, hy, abilityTargets, visibility, result };
  return result;
}

export interface RenderOptions {
  hoveredTile: { x: number; y: number } | null;
  timeSec: number;
  showGridCoords?: boolean;
  playerColor?: string;
  animationSpeed?: 'normal' | 'fast';
  abilityTargets?: { x: number; y: number }[];
}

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

function drawSmokeClouds(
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

export function renderBattleCanvas(
  ctx: CanvasRenderingContext2D, state: BattleState, cam: Camera,
  width: number, height: number, opts: RenderOptions,
): void {
  const bg = ctx.createRadialGradient(width / 2, height / 2, 40, width / 2, height / 2, Math.max(width, height) * 0.72);
  bg.addColorStop(0, '#1c1d24');
  bg.addColorStop(1, '#0c0d11');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, width, height);

  const hw = (TILE_W / 2) * cam.zoom;
  const hh = (TILE_H / 2) * cam.zoom;
  const viewerPlayer = isHumanPlayer(state, state.activePlayer) ? state.activePlayer : 0;
  const viewerTeam = state.teams?.[viewerPlayer] ?? viewerPlayer;
  const visibility = getCachedVisibility(state, viewerTeam);
  const ov = getCachedOverlay(state, opts.hoveredTile, opts.abilityTargets, visibility);

  // Pass 1: Back border slabs (top-left y=-1, top-right x=w), isometric ground tiles, front border slabs (bottom-left x=-1, bottom-right y=h)
  const backBorder: { x: number; y: number; idx: number }[] = [];
  for (let i = -1; i <= state.w; i++) backBorder.push({ x: i, y: -1, idx: i + 1 });
  for (let j = 0; j < state.h; j++) backBorder.push({ x: state.w, y: j, idx: j + 2 });
  drawSortedBorderSlabs(ctx, backBorder, cam, width, height, hw, hh);

  for (let y = 0; y < state.h; y++) {
    for (let x = state.w - 1; x >= 0; x--) {
      const { sx, sy } = tileToScreen(x, y, cam, width, height);
      if (sx < -hw * 2 || sx > width + hw * 2 || sy < -hh * 4 || sy > height + hh * 4) continue;
      drawTileGround(ctx, state, x, y, state.terrain[y * state.w + x], state.theme, sx, sy, hw, hh, opts.timeSec);
    }
  }

  const frontBorder: { x: number; y: number; idx: number }[] = [];
  for (let j = 0; j <= state.h; j++) frontBorder.push({ x: -1, y: j, idx: j + 5 });
  for (let i = 0; i <= state.w; i++) frontBorder.push({ x: i, y: state.h, idx: i + 7 });
  drawSortedBorderSlabs(ctx, frontBorder, cam, width, height, hw, hh);

  // Pass 2: Tactical overlays, preview walk path & Bones
  drawTileOverlays(ctx, state, ov, visibility, opts.hoveredTile, opts.showGridCoords, cam, width, height, hw, hh, opts.timeSec);

  if (ov.previewPath.length >= 2) {
    ctx.save();
    ctx.beginPath();
    ov.previewPath.forEach((pt, idx) => {
      const { sx, sy } = tileToScreen(pt.x, pt.y, cam, width, height);
      if (idx === 0) ctx.moveTo(sx, sy);
      else ctx.lineTo(sx, sy);
    });
    ctx.strokeStyle = '#ffe56b';
    ctx.lineWidth = Math.max(2.5, 4 * cam.zoom);
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.stroke();
    ctx.restore();
  }

  for (const b of state.bones ?? []) {
    if (visibility && visibility[b.y * state.w + b.x] === 0) continue;
    const { sx, sy } = tileToScreen(b.x, b.y, cam, width, height);
    drawBones(ctx, sx, sy, hw, hh);
  }

  // Pass 3: Depth-sorted 2.5D props, structures & animated units interleaved by (x + y)
  const nowMs = Date.now();
  const stepMs = opts.animationSpeed === 'fast' ? 65 : 115;
  const unitBuckets = new Map<number, {
    unit: UnitInstance;
    drawX: number;
    drawY: number;
    walkFrac: number;
    lungeX: number;
    lungeY: number;
    isAlly: boolean;
    walkFacing?: UnitFacing;
    standOffsetY: number;
    onTower: boolean;
  }[]>();
  const act = state.lastAction;
  const actAge = act && act.type === 'attack' ? (nowMs - act.ts) / 1000 : 99;
  const actDur = opts.animationSpeed === 'fast' ? 0.2 : 0.3;

  for (const unit of state.units) {
    if (unit.hp <= 0) continue;
    const isAlly = unit.owner !== viewerPlayer && areAllies(state, viewerPlayer, unit.owner);
    if (visibility && unit.owner !== viewerPlayer && !isAlly && visibility[unit.y * state.w + unit.x] === 0) continue;

    let drawX = unit.x;
    let drawY = unit.y;
    let walkFrac = -1;
    let walkFacing: UnitFacing | undefined;
    const unitTerrain = state.terrain[unit.y * state.w + unit.x];
    let standOffsetY = getTerrainStandOffset(unitTerrain, hh);
    let onTower = unitTerrain === TERRAIN.TOWER;
    if (state.activeWalk && state.activeWalk.uid === unit.uid && state.activeWalk.path.length >= 2) {
      const elapsed = Math.max(0, nowMs - state.activeWalk.startedAt);
      const segments = state.activeWalk.path.length - 1;
      if (elapsed < segments * stepMs) {
        const segFloat = elapsed / stepMs;
        const segIdx = Math.min(segments - 1, Math.floor(segFloat));
        const frac = segFloat - segIdx;
        const from = state.activeWalk.path[segIdx];
        const to = state.activeWalk.path[segIdx + 1];
        drawX = from.x + (to.x - from.x) * frac;
        drawY = from.y + (to.y - from.y) * frac;
        walkFrac = frac;
        walkFacing = facingFromDelta(from.x, from.y, to.x, to.y, unit.facing ?? 'se');
        const fromTerrain = state.terrain[from.y * state.w + from.x];
        const toTerrain = state.terrain[to.y * state.w + to.x];
        standOffsetY = getTerrainStandOffset(fromTerrain, hh) * (1 - frac) + getTerrainStandOffset(toTerrain, hh) * frac;
        onTower = (frac < 0.5 ? fromTerrain : toTerrain) === TERRAIN.TOWER;
      }
    }

    let lungeX = 0;
    let lungeY = 0;
    if (act && actAge >= 0 && actAge < actDur) {
      const k = Math.sin((actAge / actDur) * Math.PI);
      const fromPt = tileToScreen(act.fromX, act.fromY, cam, width, height);
      const toPt = tileToScreen(act.toX, act.toY, cam, width, height);
      const dx = toPt.sx - fromPt.sx;
      const dy = toPt.sy - fromPt.sy;
      const len = Math.max(1, Math.hypot(dx, dy));
      if (unit.x === act.fromX && unit.y === act.fromY) {
        lungeX = (dx / len) * hw * 0.42 * k;
        lungeY = (dy / len) * hh * 0.42 * k;
      } else if (unit.x === act.toX && unit.y === act.toY) {
        lungeX = (dx / len) * hw * 0.2 * k;
        lungeY = (dy / len) * hh * 0.2 * k;
      }
    }

    const minDiag = -(state.w - 1);
    const maxDiag = state.h - 1;
    const d = Math.max(minDiag, Math.min(maxDiag, Math.floor(drawY - drawX)));
    const entry = { unit, drawX, drawY, walkFrac, lungeX, lungeY, isAlly, walkFacing, standOffsetY, onTower };
    const bucket = unitBuckets.get(d);
    if (bucket) bucket.push(entry);
    else unitBuckets.set(d, [entry]);
  }

  const minDiag = -(state.w - 1);
  const maxDiag = state.h - 1;
  for (let d = minDiag; d <= maxDiag; d++) {
    const xStart = Math.max(0, -d);
    const xEnd = Math.min(state.w - 1, state.h - 1 - d);
    for (let x = xStart; x <= xEnd; x++) {
      const y = x + d;
      const { sx, sy } = tileToScreen(x, y, cam, width, height);
      if (sx < -hw * 2 || sx > width + hw * 2 || sy < -hh * 4 || sy > height + hh * 4) continue;
      const idx = y * state.w + x;
      const tileOwner = state.owners[idx];
      drawTileProp(ctx, state, x, y, state.terrain[idx], tileOwner, state.theme, state.godId, sx, sy, hw, hh, opts.timeSec, opts.playerColor, tileOwner > 0 && areAllies(state, 0, tileOwner), tileOwner >= 0 ? state.factionNames?.[tileOwner] : undefined);
    }

    const bucket = unitBuckets.get(d);
    if (bucket) {
      bucket.sort((a, b) => (a.drawY - a.drawX) - (b.drawY - b.drawX));
      const canShowSelected = isHumanPlayer(state, state.activePlayer) && state.selectedEquipmentId == null && !(opts.abilityTargets?.length);
      for (const { unit, drawX, drawY, walkFrac, lungeX, lungeY, isAlly, walkFacing, standOffsetY, onTower } of bucket) {
        const { sx, sy } = tileToScreen(drawX, drawY, cam, width, height);
        const capturing = isUnitOccupyingCapturable(state, unit);
        const isSelected = Boolean(canShowSelected && unit.uid === state.selectedUid);
        drawUnit(ctx, unit, state.godId, sx, sy, hw, hh, isSelected, ov.attackableIds.has(unit.uid), ov.supportIds.has(unit.uid), opts.timeSec, isAlly, opts.playerColor, { walkFrac, lungeX, lungeY, facing: walkFacing, standOffsetY, onTower }, state.factionNames?.[unit.owner], viewerPlayer, capturing);
      }
    }
  }

  // Pass 4: Always-on-top structure ownership flags, unit HP/Strength HUD, objective beacons, capture bars & FX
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
        opts.playerColor, tileOwner !== viewerPlayer && areAllies(state, viewerPlayer, tileOwner),
        state.factionNames?.[tileOwner],
      );
    }
  }
  for (let d = minDiag; d <= maxDiag; d++) {
    const bucket = unitBuckets.get(d);
    if (!bucket) continue;
    for (const { unit, drawX, drawY, walkFrac, lungeX, lungeY, isAlly, walkFacing, standOffsetY, onTower } of bucket) {
      const { sx, sy } = tileToScreen(drawX, drawY, cam, width, height);
      drawUnitHud(ctx, unit, state.godId, sx, sy, hw, hh, ov.attackableIds.has(unit.uid), opts.timeSec, isAlly, opts.playerColor, { walkFrac, lungeX, lungeY, facing: walkFacing, standOffsetY, onTower }, state.factionNames?.[unit.owner], viewerPlayer);
    }
  }
  for (const idx of getObjectiveStructureTiles(state)) {
    if (visibility && visibility[idx] === 0) continue;
    const { sx, sy } = tileToScreen(idx % state.w, Math.floor(idx / state.w), cam, width, height);
    const bob = Math.sin(opts.timeSec * 4.5 + idx) * 3 * cam.zoom;
    ctx.save();
    ctx.font = `800 ${Math.max(12, Math.round(14 * cam.zoom))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.strokeStyle = 'rgba(0,0,0,0.9)';
    ctx.lineWidth = 3;
    ctx.strokeText('★', sx, sy - hh * 2.15 + bob);
    ctx.fillStyle = '#ffe066';
    ctx.fillText('★', sx, sy - hh * 2.15 + bob);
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
  drawSmokeClouds(ctx, state, visibility, cam, width, height, hw, hh, opts.timeSec);
  if (state.lastAction) {
    drawActionFx(ctx, state.lastAction, cam, width, height, hw, hh, nowMs, opts.animationSpeed === 'fast');
  }
  drawRangeAimGuides(ctx, ov, cam, width, height, hh, opts.timeSec);
  drawFloatingTexts(ctx, state, visibility, cam, width, height, hh, nowMs);
}
