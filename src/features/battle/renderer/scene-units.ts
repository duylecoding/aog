// Unit scene-pass helper: walk interpolation, attack lunge offsets, diagonal depth bucketing, and HUD/sprite passes.
import { TERRAIN } from '@/domain/terrain';
import type { BattleState, UnitFacing, UnitInstance } from '@/domain/types';
import { areAllies, facingFromDelta, isHumanPlayer, isUnitOccupyingCapturable } from '../engine';
import { tileToScreen, type Camera } from './iso';
import type { TacticalOverlayState } from './overlays';
import { drawUnit, drawUnitHud, getTerrainStandOffset } from './unit-draw';

export interface UnitRenderEntry {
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
}

export function buildUnitBuckets(
  state: BattleState, viewerPlayer: number, visibility: Uint8Array | null,
  cam: Camera, width: number, height: number, hh: number, hw: number,
  nowMs: number, animationSpeed?: 'normal' | 'fast',
): Map<number, UnitRenderEntry[]> {
  const stepMs = animationSpeed === 'fast' ? 65 : 115;
  const unitBuckets = new Map<number, UnitRenderEntry[]>();
  const act = state.lastAction;
  const actAge = act && act.type === 'attack' ? (nowMs - act.ts) / 1000 : 99;
  const actDur = animationSpeed === 'fast' ? 0.2 : 0.3;
  const minDiag = -(state.w - 1);
  const maxDiag = state.h - 1;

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

    const d = Math.max(minDiag, Math.min(maxDiag, Math.floor(drawY - drawX)));
    const entry: UnitRenderEntry = { unit, drawX, drawY, walkFrac, lungeX, lungeY, isAlly, walkFacing, standOffsetY, onTower };
    const bucket = unitBuckets.get(d);
    if (bucket) bucket.push(entry);
    else unitBuckets.set(d, [entry]);
  }
  return unitBuckets;
}

export function drawUnitBucketSprites(
  ctx: CanvasRenderingContext2D, state: BattleState, bucket: UnitRenderEntry[], ov: TacticalOverlayState,
  viewerPlayer: number, cam: Camera, width: number, height: number, hw: number, hh: number,
  timeSec: number, playerColor?: string, abilityTargets?: { x: number; y: number }[],
): void {
  bucket.sort((a, b) => (a.drawY - a.drawX) - (b.drawY - b.drawX));
  const canShowSelected = isHumanPlayer(state, state.activePlayer) && state.selectedEquipmentId == null && !(abilityTargets?.length);
  for (const { unit, drawX, drawY, walkFrac, lungeX, lungeY, isAlly, walkFacing, standOffsetY, onTower } of bucket) {
    const { sx, sy } = tileToScreen(drawX, drawY, cam, width, height);
    const capturing = isUnitOccupyingCapturable(state, unit);
    const isSelected = Boolean(canShowSelected && unit.uid === state.selectedUid);
    drawUnit(
      ctx, unit, state.godId, sx, sy, hw, hh, isSelected, ov.attackableIds.has(unit.uid), ov.supportIds.has(unit.uid),
      timeSec, isAlly, playerColor, { walkFrac, lungeX, lungeY, facing: walkFacing, standOffsetY, onTower },
      state.factionNames?.[unit.owner], viewerPlayer, capturing,
    );
  }
}

export function drawUnitBucketHuds(
  ctx: CanvasRenderingContext2D, state: BattleState, unitBuckets: Map<number, UnitRenderEntry[]>,
  ov: TacticalOverlayState, viewerPlayer: number, cam: Camera, width: number, height: number, hw: number, hh: number,
  timeSec: number, playerColor?: string,
): void {
  const minDiag = -(state.w - 1);
  const maxDiag = state.h - 1;
  for (let d = minDiag; d <= maxDiag; d++) {
    const bucket = unitBuckets.get(d);
    if (!bucket) continue;
    for (const { unit, drawX, drawY, walkFrac, lungeX, lungeY, isAlly, walkFacing, standOffsetY, onTower } of bucket) {
      const { sx, sy } = tileToScreen(drawX, drawY, cam, width, height);
      drawUnitHud(
        ctx, unit, state.godId, sx, sy, hw, hh, ov.attackableIds.has(unit.uid),
        timeSec, isAlly, playerColor, { walkFrac, lungeX, lungeY, facing: walkFacing, standOffsetY, onTower },
        state.factionNames?.[unit.owner], viewerPlayer,
      );
    }
  }
}
