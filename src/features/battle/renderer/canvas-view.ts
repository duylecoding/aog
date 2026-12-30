// Top-level 4-pass battle canvas coordinator with visibility and tactical overlay memoization.
import type { BattleState } from '@/domain/types';
import { areAllies, computeVisibility, isHumanPlayer } from '../engine';
import { drawActionFx, drawFloatingTexts } from './effects';
import { TILE_H, TILE_W, tileToScreen, type Camera } from './iso';
import { computeTacticalOverlay, drawRangeAimGuides, drawTileOverlays, type TacticalOverlayState } from './overlays';
import { drawBoardGroundPass, drawSmokeClouds, drawStructurePass4Overlays } from './scene-layers';
import { buildUnitBuckets, drawUnitBucketHuds, drawUnitBucketSprites } from './scene-units';
import { drawBones } from './terrain-ground';
import { drawTileProp } from './terrain-props';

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

  // Pass 1: Back border slabs, isometric ground tiles, and front border slabs
  drawBoardGroundPass(ctx, state, cam, width, height, hw, hh, opts.timeSec);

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

  // Pass 3: Depth-sorted 2.5D props, structures & animated units interleaved by (y - x)
  const nowMs = Date.now();
  const unitBuckets = buildUnitBuckets(state, viewerPlayer, visibility, cam, width, height, hh, hw, nowMs, opts.animationSpeed);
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
      drawTileProp(
        ctx, state, x, y, state.terrain[idx], tileOwner, state.theme, state.godId, sx, sy, hw, hh,
        opts.timeSec, opts.playerColor, tileOwner > 0 && areAllies(state, 0, tileOwner),
        tileOwner >= 0 ? state.factionNames?.[tileOwner] : undefined,
      );
    }

    const bucket = unitBuckets.get(d);
    if (bucket) {
      drawUnitBucketSprites(ctx, state, bucket, ov, viewerPlayer, cam, width, height, hw, hh, opts.timeSec, opts.playerColor, opts.abilityTargets);
    }
  }

  // Pass 4: Always-on-top structure flags, unit HP/Strength HUD, objective beacons, capture bars & FX
  drawStructurePass4Overlays(ctx, state, visibility, viewerPlayer, cam, width, height, hw, hh, opts.timeSec, opts.playerColor);
  drawUnitBucketHuds(ctx, state, unitBuckets, ov, viewerPlayer, cam, width, height, hw, hh, opts.timeSec, opts.playerColor);
  drawSmokeClouds(ctx, state, visibility, cam, width, height, hw, hh, opts.timeSec);
  if (state.lastAction) {
    drawActionFx(ctx, state.lastAction, cam, width, height, hw, hh, nowMs, opts.animationSpeed === 'fast');
  }
  drawRangeAimGuides(ctx, ov, cam, width, height, hh, opts.timeSec);
  drawFloatingTexts(ctx, state, visibility, cam, width, height, hh, nowMs);
}
