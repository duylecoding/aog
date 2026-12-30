// Isometric unit sprite rendering: ground shadows, status rings, facing flips, and walk/lunge animation.
import { UNIT_ID } from '@/domain/constants';
import type { UnitFacing, UnitInstance } from '@/domain/types';
import { getUnitDef, ROLES, UNIT_FLAGS } from '@/domain/units';
import { getUnitFigureFootFrac, getUnitFigureFootXFrac, getUnitFigureImage } from '@/shared/assets/sprite-cache';
import { getFactionColor } from './terrain-palette';
import { getUnitFootDrop, getUnitSpriteSizeScale, type UnitAnimPose } from './unit-metrics';

export { getTerrainStandOffset, getUnitSpriteSizeScale, type UnitAnimPose } from './unit-metrics';
export { drawUnitHud } from './unit-hud';

function getRoleSymbol(role: number, defId: number): string {
  if (defId === UNIT_ID.KING_BLACK_DRAGON || defId === UNIT_ID.RED_DRAGON || defId === UNIT_ID.BLUE_DRAGON) return '🐉';
  if (role === ROLES.RANGED) return '🏹';
  if (role === ROLES.MAGE) return '✦';
  if (role === ROLES.FLYING) return '▲';
  if (role === ROLES.SUPPORT) return '✚';
  if (role === ROLES.TITAN) return '★';
  if (role === ROLES.SKIRMISH) return '⚡';
  return '⚔';
}

function drawStatusRing(
  ctx: CanvasRenderingContext2D, cx: number, footY: number,
  rx: number, ry: number, strokeStyle: string, lineWidth: number, dash?: number[],
): void {
  ctx.save();
  if (dash) ctx.setLineDash(dash);
  ctx.beginPath();
  ctx.ellipse(cx, footY, rx, ry, 0, 0, Math.PI * 2);
  ctx.strokeStyle = strokeStyle;
  ctx.lineWidth = lineWidth;
  ctx.stroke();
  ctx.restore();
}

export function drawUnit(
  ctx: CanvasRenderingContext2D, unit: UnitInstance, godId: number,
  cx: number, cy: number, hw: number, hh: number,
  isSelected: boolean, isAttackable: boolean, isSupportTarget: boolean,
  timeSec: number, isAlly?: boolean, playerColor?: string, pose?: UnitAnimPose, factionName?: string, viewerPlayer = 0,
  isCapturing = false,
): void {
  const def = getUnitDef(unit.defId);
  const teamCol = getFactionColor(unit.owner, godId, playerColor, isAlly, factionName);
  const isBoss = (unit.flags & UNIT_FLAGS.OBJECTIVE) !== 0;
  const isGuardian = (unit.flags & UNIT_FLAGS.GUARDIAN) !== 0;
  const isEnemy = unit.owner !== viewerPlayer && !isAlly;
  const isFlying = def.role === ROLES.FLYING;
  const isSpent = unit.acted && unit.owner === viewerPlayer;
  const facing: UnitFacing = pose?.facing ?? unit.facing ?? (isEnemy ? 'sw' : 'se');
  const isBack = facing === 'nw' || facing === 'ne';
  const flipX = facing === 'sw' || facing === 'ne';
  const sizeScale = getUnitSpriteSizeScale(def.id, def.size, isBoss);
  const figSize = hw * sizeScale;
  const footDrop = getUnitFootDrop(def.id, isFlying);
  const baseR = hw * (def.size >= 2 ? 0.56 : def.size === 1 || isBoss ? 0.48 : 0.4);

  const walkFrac = pose?.walkFrac ?? -1;
  const isWalking = walkFrac >= 0;
  const lungeX = pose?.lungeX ?? 0;
  const lungeY = pose?.lungeY ?? 0;
  const standOffsetY = pose?.standOffsetY ?? 0;
  const onTower = pose?.onTower ?? false;
  const phase = unit.uid * 1.37;

  const footY = cy + hh * 0.18 + standOffsetY;
  const hoverLift = isFlying ? hh * 0.34 + Math.sin(timeSec * 3.2 + phase) * hh * 0.1 : 0;
  const strideLift = !isFlying && isWalking ? Math.abs(Math.sin(walkFrac * Math.PI * 2)) * hh * 0.16 : 0;
  const selectLift = 0;

  // Crisp, undistorted sprites (no rubbery squash-stretch or jelly skew)
  const scaleX = 1;
  const scaleY = 1;
  const skewX = 0;
  const tiltRad = isWalking ? Math.sin(walkFrac * Math.PI * 2) * 0.045 : 0;

  ctx.save();
  // Keep spent units clearly readable (never ghosted out), and keep actively capturing units crisp!
  if (isSpent) ctx.globalAlpha = isCapturing ? 0.96 : 0.84;

  const towerShadowScale = onTower ? 0.84 : 1;
  const shadowScale = (isFlying ? 0.82 - (hoverLift / Math.max(1, hh)) * 0.15 : 1) * towerShadowScale;
  ctx.beginPath();
  ctx.ellipse(cx + lungeX * 0.5, footY + lungeY * 0.5, baseR * 1.16 * shadowScale, baseR * 0.52 * shadowScale, 0, 0, Math.PI * 2);
  ctx.fillStyle = isFlying ? 'rgba(0,0,0,0.3)' : 'rgba(0,0,0,0.56)';
  ctx.fill();
  // Subtle faction-colored medallion tint so ownership reads clearly even in mirror matches
  ctx.save();
  ctx.globalAlpha *= isSpent ? 0.18 : 0.32;
  ctx.fillStyle = teamCol;
  ctx.fill();
  ctx.restore();
  ctx.lineWidth = isSelected ? 3 : isBoss ? 2.8 : isSpent ? 2 : 2.6;
  ctx.strokeStyle = isSelected ? '#ffe56b' : isAttackable ? '#ff4444' : isSupportTarget ? '#57d4ff' : isBoss ? '#ffd34e' : teamCol;
  ctx.stroke();

  if (isSelected || isAttackable || isSupportTarget) {
    const pulse = 1 + Math.sin(timeSec * 7) * 0.1;
    drawStatusRing(
      ctx, cx, footY, baseR * 1.38 * pulse, baseR * 0.64 * pulse,
      isSelected ? 'rgba(255, 229, 107, 0.92)' : isAttackable ? 'rgba(255, 72, 72, 0.94)' : 'rgba(87, 212, 255, 0.92)',
      2,
    );
  }

  const druidBuff = unit.druidBuff ?? 0;
  const entangledTurns = unit.entangledTurns ?? 0;
  const haloPulse = 0.65 + Math.sin(timeSec * 4.5 + phase) * 0.3;

  if (unit.blessed || unit.cursed) {
    drawStatusRing(
      ctx, cx, footY, baseR * 1.24, baseR * 0.58,
      unit.blessed ? `rgba(86, 240, 158, ${0.8 * haloPulse})` : `rgba(200, 108, 255, ${0.8 * haloPulse})`,
      2.4,
    );
  }
  if (druidBuff > 0) {
    drawStatusRing(ctx, cx, footY, baseR * 1.32, baseR * 0.61, `rgba(110, 255, 150, ${0.82 * haloPulse})`, 2.2);
  }
  if (unit.shielded) {
    drawStatusRing(ctx, cx, footY, baseR * 1.18, baseR * 0.54, `rgba(72, 226, 255, ${0.86 * haloPulse})`, 2.2);
  }
  if (entangledTurns > 0) {
    drawStatusRing(ctx, cx, footY, baseR * 1.26, baseR * 0.59, `rgba(218, 132, 255, ${0.88 * haloPulse})`, 2.2, [5, 3]);
  }

  if (isGuardian) {
    const gPulse = 1 + Math.sin(timeSec * 4) * 0.08;
    drawStatusRing(ctx, cx, footY, baseR * 1.44 * gPulse, baseR * 0.68 * gPulse, 'rgba(255, 224, 130, 0.88)', 2.4, [4, 3]);
  }
  if (isCapturing) {
    const capPulse = 1 + Math.sin(timeSec * 6) * 0.08;
    drawStatusRing(ctx, cx, footY, baseR * 1.42 * capPulse, baseR * 0.66 * capPulse, 'rgba(245, 148, 36, 0.92)', 2.4, [4, 4]);
  }
  const figure = getUnitFigureImage(def.id, isBack);
  const pivotX = cx + lungeX;
  const pivotY = footY + lungeY - hoverLift - strideLift - selectLift;
  if (figure) {
    const footFrac = getUnitFigureFootFrac(def.id, isBack);
    const footXFrac = getUnitFigureFootXFrac(def.id, isBack);
    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    if (isSpent && !isCapturing && 'filter' in ctx) ctx.filter = 'saturate(0.55) brightness(0.84)';
    ctx.translate(pivotX, pivotY);
    if (tiltRad !== 0) ctx.rotate(tiltRad);
    ctx.transform(scaleX * (flipX ? -1 : 1), 0, skewX, scaleY, 0, 0);
    ctx.drawImage(figure, -figSize * footXFrac, -figSize * (footFrac - footDrop) + hh * 0.1, figSize, figSize);
    ctx.restore();
  } else {
    ctx.fillStyle = teamCol;
    ctx.font = `700 ${Math.max(12, Math.round(hw * 0.55))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(getRoleSymbol(def.role, def.id), pivotX, pivotY - 2);
  }

  ctx.restore();
}
