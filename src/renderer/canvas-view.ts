import { canUnitHitFlying, getUnitDef, ROLES } from '../data/units';
import { getBreachWallTargets } from '../engine/abilities';
import { computeVisibility } from '../engine/fog';
import { areAllies, computeUnitThreatZone, computeWalkingGrid, coordKey, getAttackableTargets, getEffectiveRange, getSupportTargets, manhattan, reconstructPath } from '../engine/grid';
import type { BattleState, LastBattleAction, UnitInstance } from '../types/game';
import { TILE_H, TILE_W, tileToScreen, traceDiamond, type Camera } from './iso';
import { drawBones, drawBorderSlab, drawCaptureProgressBar, drawTileGround, drawTileProp } from './terrain-draw';
import { drawUnit } from './unit-draw';

export interface RenderOptions {
  hoveredTile: { x: number; y: number } | null;
  timeSec: number;
  showGridCoords?: boolean;
  playerColor?: string;
  animationSpeed?: 'normal' | 'fast';
}

function drawActionFx(
  ctx: CanvasRenderingContext2D, act: LastBattleAction, cam: Camera,
  width: number, height: number, hw: number, hh: number, now: number, fast: boolean,
): void {
  const duration = fast ? 0.25 : 0.45;
  const elapsed = (now - act.ts) / 1000;
  if (elapsed < 0 || elapsed > duration) return;

  const t = Math.min(1, elapsed / duration);
  const from = tileToScreen(act.fromX, act.fromY, cam, width, height);
  const to = tileToScreen(act.toX, act.toY, cam, width, height);
  ctx.save();

  if (act.type === 'attack' || act.type === 'ability') {
    const glowCol = act.type === 'ability' ? '108, 224, 255' : '255, 178, 72';
    if (act.fromX !== act.toX || act.fromY !== act.toY) {
      const fxY0 = from.sy - hh * 0.4;
      const fxY1 = to.sy - hh * 0.4;
      const headT = Math.min(1, t * 1.45);
      const tailT = Math.max(0, headT - 0.42);
      const hx = from.sx + (to.sx - from.sx) * headT;
      const hy = fxY0 + (fxY1 - fxY0) * headT;
      const tx = from.sx + (to.sx - from.sx) * tailT;
      const ty = fxY0 + (fxY1 - fxY0) * tailT;
      const alpha = Math.max(0, 1 - Math.max(0, t - 0.55) / 0.45);

      ctx.lineCap = 'round';
      ctx.strokeStyle = `rgba(${glowCol}, ${0.75 * alpha})`;
      ctx.lineWidth = Math.max(4, 7 * cam.zoom);
      ctx.beginPath();
      ctx.moveTo(tx, ty);
      ctx.lineTo(hx, hy);
      ctx.stroke();

      ctx.strokeStyle = `rgba(255, 255, 255, ${0.95 * alpha})`;
      ctx.lineWidth = Math.max(1.8, 2.8 * cam.zoom);
      ctx.stroke();

      ctx.fillStyle = `rgba(255, 255, 255, ${alpha})`;
      ctx.beginPath();
      ctx.arc(hx, hy, Math.max(3, 4.5 * cam.zoom), 0, Math.PI * 2);
      ctx.fill();
    }

    const ringT = act.fromX === act.toX && act.fromY === act.toY ? t : Math.max(0, (t - 0.22) / 0.78);
    if (ringT > 0) {
      ctx.strokeStyle = `rgba(${glowCol}, ${0.9 * (1 - ringT)})`;
      ctx.lineWidth = Math.max(2, 3.4 * cam.zoom * (1 - ringT * 0.5));
      ctx.beginPath();
      ctx.ellipse(to.sx, to.sy - hh * 0.2, hw * (0.28 + ringT * 0.85), hh * (0.28 + ringT * 0.85), 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  } else if (act.type === 'summon') {
    const fade = 1 - t;
    traceDiamond(ctx, to.sx, to.sy, hw * (0.55 + t * 0.45), hh * (0.55 + t * 0.45));
    ctx.fillStyle = `rgba(255, 224, 102, ${0.38 * fade})`;
    ctx.fill();
    ctx.strokeStyle = `rgba(255, 244, 179, ${0.95 * fade})`;
    ctx.lineWidth = Math.max(2, 3 * cam.zoom);
    ctx.stroke();
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * Math.PI * 2 + t * 2.5;
      const mx = to.sx + Math.cos(ang) * hw * 0.42;
      const my = to.sy - hh * (0.2 + t * 1.1) + Math.sin(ang) * hh * 0.3;
      ctx.fillStyle = `rgba(255, 240, 150, ${fade})`;
      ctx.beginPath();
      ctx.arc(mx, my, Math.max(1.8, 2.8 * cam.zoom), 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.restore();
}

function drawSortedBorderSlabs(
  ctx: CanvasRenderingContext2D, slabs: { x: number; y: number; idx: number }[],
  cam: Camera, width: number, height: number, hw: number, hh: number,
): void {
  slabs.sort((a, b) => a.x + a.y - (b.x + b.y));
  for (const s of slabs) {
    const { sx, sy } = tileToScreen(s.x, s.y, cam, width, height);
    if (sx < -hw * 2 || sx > width + hw * 2 || sy < -hh * 4 || sy > height + hh * 4) continue;
    drawBorderSlab(ctx, s.idx, sx, sy, hw, hh);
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
  const visibility = state.fogEnabled ? computeVisibility(state) : null;

  const selected = state.selectedUid !== null
    ? state.units.find((u) => u.uid === state.selectedUid && u.hp > 0)
    : undefined;
  const isPlayerTurn = Boolean(selected && selected.owner === 0 && state.activePlayer === 0);
  const isEnemyInspect = Boolean(selected && !areAllies(state, selected.owner, 0));
  const enemyThreat = isEnemyInspect && selected ? computeUnitThreatZone(state, selected) : null;
  const walkingGrid = isPlayerTurn && selected ? computeWalkingGrid(state, selected) : null;
  const attackableTargets = isPlayerTurn && selected ? getAttackableTargets(state, selected) : [];
  const attackableIds = new Set<number>(attackableTargets.map((u) => u.uid));
  const attackableTiles = new Set<string>(attackableTargets.map((u) => coordKey(u.x, u.y)));
  const supportIds = new Set<number>(isPlayerTurn && selected ? getSupportTargets(state, selected).targets.map((u) => u.uid) : []);
  const breachTargets = new Set<string>(isPlayerTurn && selected ? getBreachWallTargets(state, selected).map((t) => coordKey(t.x, t.y)) : []);
  const previewPath = walkingGrid && opts.hoveredTile ? reconstructPath(walkingGrid, opts.hoveredTile.x, opts.hoveredTile.y) : [];

  // Show ranged firing zone (minRange..maxRange) for selected ranged/mage units (or previewed from hovered walk tile!)
  let rangeOrigin: { x: number; y: number } | null = null;
  let rangeBounds: { minRange: number; maxRange: number } | null = null;
  const previewAttackTiles = new Set<string>();
  if (isPlayerTurn && selected && !selected.acted) {
    const hoverWalkable = Boolean(walkingGrid && opts.hoveredTile && walkingGrid.costs.has(coordKey(opts.hoveredTile.x, opts.hoveredTile.y)));
    const ox = hoverWalkable && opts.hoveredTile ? opts.hoveredTile.x : selected.x;
    const oy = hoverWalkable && opts.hoveredTile ? opts.hoveredTile.y : selected.y;
    const eff = getEffectiveRange(state, selected, ox, oy);
    if (eff.maxRange >= 2 || (selected.moved && attackableTargets.length > 0)) {
      rangeOrigin = { x: ox, y: oy };
      rangeBounds = eff;
      if (hoverWalkable) {
        const atkDef = getUnitDef(selected.defId);
        for (const u of state.units) {
          if (u.hp <= 0 || areAllies(state, u.owner, 0)) continue;
          if (getUnitDef(u.defId).role === ROLES.FLYING && !canUnitHitFlying(atkDef)) continue;
          const d = manhattan(ox, oy, u.x, u.y);
          if (d >= eff.minRange && d <= eff.maxRange) previewAttackTiles.add(coordKey(u.x, u.y));
        }
      }
    }
  }

  // Pass 1A: Back carved rune stone border slabs (sorted strictly back-to-front)
  const backBorder: { x: number; y: number; idx: number }[] = [];
  for (let i = -1; i <= state.w; i++) backBorder.push({ x: i, y: -1, idx: i + 1 });
  for (let j = 0; j < state.h; j++) backBorder.push({ x: -1, y: j, idx: j + 5 });
  drawSortedBorderSlabs(ctx, backBorder, cam, width, height, hw, hh);

  // Pass 1B: Flat isometric ground & 4-quadrant autotiled roads/rivers/seas/swamps
  for (let y = 0; y < state.h; y++) {
    for (let x = 0; x < state.w; x++) {
      const { sx, sy } = tileToScreen(x, y, cam, width, height);
      if (sx < -hw * 2 || sx > width + hw * 2 || sy < -hh * 4 || sy > height + hh * 4) continue;
      drawTileGround(ctx, state, x, y, state.terrain[y * state.w + x], state.theme, sx, sy, hw, hh, opts.timeSec);
    }
  }

  // Pass 1C: Front carved rune stone border slabs (sorted strictly back-to-front so front corner overlaps cleanly)
  const frontBorder: { x: number; y: number; idx: number }[] = [];
  for (let j = 0; j <= state.h; j++) frontBorder.push({ x: state.w, y: j, idx: j + 2 });
  for (let i = -1; i < state.w; i++) frontBorder.push({ x: i, y: state.h, idx: i + 7 });
  drawSortedBorderSlabs(ctx, frontBorder, cam, width, height, hw, hh);

  // Pass 2: Flat tactical overlays (fog, walking grid, breach targets, coords, hover cursor, path preview, bones)
  for (let y = 0; y < state.h; y++) {
    for (let x = 0; x < state.w; x++) {
      const { sx, sy } = tileToScreen(x, y, cam, width, height);
      if (sx < -hw * 2 || sx > width + hw * 2 || sy < -hh * 4 || sy > height + hh * 4) continue;
      const idx = y * state.w + x;
      const key = coordKey(x, y);

      if (visibility && visibility[idx] === 0) {
        traceDiamond(ctx, sx, sy, hw, hh);
        ctx.fillStyle = 'rgba(8, 10, 14, 0.62)';
        ctx.fill();
      }
      if (walkingGrid && walkingGrid.costs.has(key)) {
        traceDiamond(ctx, sx, sy, hw * 0.92, hh * 0.92);
        ctx.fillStyle = 'rgba(56, 224, 118, 0.36)';
        ctx.fill();
        ctx.strokeStyle = 'rgba(134, 255, 174, 0.92)';
        ctx.lineWidth = Math.max(1.2, 1.8 * cam.zoom);
        ctx.stroke();
      }
      if (enemyThreat) {
        if (enemyThreat.moveKeys.has(key)) {
          traceDiamond(ctx, sx, sy, hw * 0.92, hh * 0.92);
          ctx.fillStyle = 'rgba(255, 168, 48, 0.30)';
          ctx.fill();
          ctx.strokeStyle = 'rgba(255, 204, 102, 0.88)';
          ctx.lineWidth = Math.max(1.2, 1.7 * cam.zoom);
          ctx.stroke();
        } else if (enemyThreat.attackKeys.has(key)) {
          traceDiamond(ctx, sx, sy, hw * 0.9, hh * 0.9);
          ctx.fillStyle = 'rgba(235, 58, 68, 0.24)';
          ctx.fill();
          ctx.strokeStyle = 'rgba(255, 110, 118, 0.78)';
          ctx.lineWidth = Math.max(1.1, 1.5 * cam.zoom);
          ctx.stroke();
        }
      }
      if (rangeOrigin && rangeBounds) {
        const d = manhattan(rangeOrigin.x, rangeOrigin.y, x, y);
        if (d >= rangeBounds.minRange && d <= rangeBounds.maxRange) {
          traceDiamond(ctx, sx, sy, hw * 0.9, hh * 0.9);
          ctx.fillStyle = 'rgba(235, 72, 62, 0.2)';
          ctx.fill();
          ctx.strokeStyle = 'rgba(255, 122, 108, 0.55)';
          ctx.lineWidth = Math.max(1, 1.3 * cam.zoom);
          ctx.stroke();
        }
      }
      if (attackableTiles.has(key) || previewAttackTiles.has(key)) {
        const pulse = 0.65 + 0.35 * Math.sin(opts.timeSec * 7);
        traceDiamond(ctx, sx, sy, hw * 0.94, hh * 0.94);
        ctx.fillStyle = `rgba(255, 58, 58, ${(attackableTiles.has(key) ? 0.42 : 0.28) * pulse})`;
        ctx.fill();
        ctx.strokeStyle = `rgba(255, 130, 115, ${(attackableTiles.has(key) ? 0.98 : 0.82) * pulse})`;
        ctx.lineWidth = Math.max(2, 2.6 * cam.zoom);
        ctx.stroke();
      }
      if (breachTargets.has(key)) {
        const pulse = 0.65 + 0.35 * Math.sin(opts.timeSec * 6);
        traceDiamond(ctx, sx, sy, hw * 0.92, hh * 0.92);
        ctx.fillStyle = `rgba(245, 166, 35, ${0.32 * pulse})`;
        ctx.fill();
        ctx.strokeStyle = `rgba(255, 206, 79, ${0.95 * pulse})`;
        ctx.lineWidth = Math.max(1.5, 2.2 * cam.zoom);
        ctx.stroke();
      }
      if (opts.showGridCoords && cam.zoom >= 0.85) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.42)';
        ctx.font = `600 ${Math.max(8, Math.round(9 * cam.zoom))}px monospace`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`${x},${y}`, sx, sy + hh * 0.42);
      }
      if (opts.hoveredTile && opts.hoveredTile.x === x && opts.hoveredTile.y === y) {
        traceDiamond(ctx, sx, sy, hw * 0.96, hh * 0.96);
        ctx.strokeStyle = '#ffe56b';
        ctx.lineWidth = Math.max(1.8, 2.4 * cam.zoom);
        ctx.stroke();
      }
    }
  }

  if (previewPath.length >= 2) {
    ctx.save();
    ctx.beginPath();
    previewPath.forEach((pt, idx) => {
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

  // Pass 3: True 2.5D depth-sorted props, structures & units interleaved by diagonal slice (x + y)
  const nowMs = Date.now();
  const stepMs = opts.animationSpeed === 'fast' ? 65 : 115;
  const unitBuckets = new Map<number, { unit: UnitInstance; drawX: number; drawY: number; walkFrac: number; lungeX: number; lungeY: number; isAlly: boolean }[]>();

  // Compute brief melee/ranged attack lunge & defender hit recoil offsets
  const act = state.lastAction;
  const actAge = act && act.type === 'attack' ? (nowMs - act.ts) / 1000 : 99;
  const actDur = opts.animationSpeed === 'fast' ? 0.2 : 0.3;

  for (const unit of state.units) {
    if (unit.hp <= 0) continue;
    const isAlly = unit.owner !== 0 && areAllies(state, 0, unit.owner);
    if (visibility && unit.owner !== 0 && !isAlly && visibility[unit.y * state.w + unit.x] === 0) continue;

    let drawX = unit.x;
    let drawY = unit.y;
    let walkFrac = -1;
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

    const d = Math.max(0, Math.min(state.w + state.h - 2, Math.floor(drawX + drawY)));
    const bucket = unitBuckets.get(d);
    const entry = { unit, drawX, drawY, walkFrac, lungeX, lungeY, isAlly };
    if (bucket) bucket.push(entry);
    else unitBuckets.set(d, [entry]);
  }

  const maxDiag = state.w + state.h - 2;
  for (let d = 0; d <= maxDiag; d++) {
    const xStart = Math.max(0, d - (state.h - 1));
    const xEnd = Math.min(state.w - 1, d);
    for (let x = xStart; x <= xEnd; x++) {
      const y = d - x;
      const { sx, sy } = tileToScreen(x, y, cam, width, height);
      if (sx < -hw * 2 || sx > width + hw * 2 || sy < -hh * 4 || sy > height + hh * 4) continue;
      const idx = y * state.w + x;
      const tileOwner = state.owners[idx];
      drawTileProp(
        ctx, state, x, y, state.terrain[idx], tileOwner, state.theme, state.godId,
        sx, sy, hw, hh, opts.timeSec, opts.playerColor, tileOwner > 0 && areAllies(state, 0, tileOwner),
      );
    }

    const bucket = unitBuckets.get(d);
    if (bucket) {
      bucket.sort((a, b) => a.drawX + a.drawY - (b.drawX + b.drawY));
      for (const { unit, drawX, drawY, walkFrac, lungeX, lungeY, isAlly } of bucket) {
        const { sx, sy } = tileToScreen(drawX, drawY, cam, width, height);
        drawUnit(
          ctx, unit, state.godId, sx, sy, hw, hh,
          unit.uid === state.selectedUid, attackableIds.has(unit.uid), supportIds.has(unit.uid),
          opts.timeSec, isAlly, opts.playerColor, { walkFrac, lungeX, lungeY },
        );
      }
    }
  }

  // Pass 4: Structure capture progress bars (drawn ON TOP of units so never occluded!), combat FX & floating popups
  if (state.captureHp) {
    for (const [idxStr, rem] of Object.entries(state.captureHp)) {
      const idx = Number(idxStr);
      if (visibility && visibility[idx] === 0) continue;
      const cxTile = idx % state.w;
      const cyTile = Math.floor(idx / state.w);
      const { sx, sy } = tileToScreen(cxTile, cyTile, cam, width, height);
      drawCaptureProgressBar(ctx, state.terrain[idx], rem, sx, sy, hw, hh);
    }
  }
  if (state.lastAction) {
    drawActionFx(ctx, state.lastAction, cam, width, height, hw, hh, nowMs, opts.animationSpeed === 'fast');
  }
  for (const f of state.floating) {
    if (visibility && visibility[f.y * state.w + f.x] === 0) continue;
    const age = (nowMs - f.createdAt) / 1000;
    if (age > 1.4) continue;
    const { sx, sy } = tileToScreen(f.x, f.y, cam, width, height);
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - age / 1.4);
    ctx.font = `800 ${Math.round(14 * Math.max(0.9, cam.zoom))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.fillStyle = f.kind === 'damage' ? '#ff5e5e' : f.kind === 'heal' ? '#57f287' : f.kind === 'capture' ? '#ffe066' : '#6ec6ff';
    ctx.strokeStyle = '#000';
    ctx.lineWidth = 3;
    ctx.strokeText(f.text, sx, sy - hh * 1.4 - age * 28);
    ctx.fillText(f.text, sx, sy - hh * 1.4 - age * 28);
    ctx.restore();
  }
}
