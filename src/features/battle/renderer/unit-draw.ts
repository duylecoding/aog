import { UNIT_ID } from '@/domain/constants';
import type { UnitFacing, UnitInstance } from '@/domain/types';
import { getUnitDef, ROLES, UNIT_FLAGS } from '@/domain/units';
import { getUnitFigureFootFrac, getUnitFigureImage } from '@/shared/assets/sprite-cache';
import { getEffectiveStrength } from '../engine';
import { getFactionColor } from './terrain-palette';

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

export interface UnitAnimPose {
  walkFrac?: number;
  lungeX?: number;
  lungeY?: number;
  facing?: UnitFacing;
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

function drawOutlinedText(
  ctx: CanvasRenderingContext2D, text: string, x: number, y: number, fontSize: number,
  fillStyle: string, align: CanvasTextAlign = 'center', baseline: CanvasTextBaseline = 'middle', lineWidth = 2.6,
): void {
  ctx.save();
  ctx.font = `800 ${fontSize}px system-ui, sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = baseline;
  ctx.lineWidth = lineWidth;
  ctx.strokeStyle = 'rgba(0,0,0,0.92)';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = fillStyle;
  ctx.fillText(text, x, y);
  ctx.restore();
}

export function drawUnit(
  ctx: CanvasRenderingContext2D, unit: UnitInstance, godId: number,
  cx: number, cy: number, hw: number, hh: number,
  isSelected: boolean, isAttackable: boolean, isSupportTarget: boolean,
  timeSec: number, isAlly?: boolean, playerColor?: string, pose?: UnitAnimPose, factionName?: string,
): void {
  const def = getUnitDef(unit.defId);
  const teamCol = getFactionColor(unit.owner, godId, playerColor, isAlly, factionName);
  const isBoss = (unit.flags & UNIT_FLAGS.OBJECTIVE) !== 0;
  const isEnemy = unit.owner > 0 && !isAlly;
  const isFlying = def.role === ROLES.FLYING;
  const isSpent = unit.acted && unit.owner === 0;
  const facing: UnitFacing = pose?.facing ?? unit.facing ?? (isEnemy ? 'sw' : 'se');
  const isBack = facing === 'nw' || facing === 'ne';
  const flipX = facing === 'sw' || facing === 'ne';
  const sizeScale = def.size >= 2 ? 2.9 : def.size === 1 || isBoss ? 2.5 : 2.15;
  const figSize = hw * sizeScale;
  const baseR = hw * (def.size >= 2 ? 0.56 : def.size === 1 || isBoss ? 0.48 : 0.4);

  const walkFrac = pose?.walkFrac ?? -1;
  const isWalking = walkFrac >= 0;
  const lungeX = pose?.lungeX ?? 0;
  const lungeY = pose?.lungeY ?? 0;
  const phase = unit.uid * 1.37;

  const footY = cy + hh * 0.18;
  const hoverLift = isFlying ? hh * 0.34 + Math.sin(timeSec * 3.8 + phase) * hh * 0.12 : 0;
  const strideLift = !isFlying && isWalking ? Math.abs(Math.sin(walkFrac * Math.PI * 2)) * hh * 0.14 : 0;

  let scaleX = 1;
  let scaleY = 1;
  let skewX = 0;
  let tiltRad = 0;

  if (isWalking) {
    tiltRad = Math.sin(walkFrac * Math.PI * 2) * 0.085;
    scaleY = 1 + Math.sin(walkFrac * Math.PI * 4) * 0.035;
    scaleX = 1 - Math.sin(walkFrac * Math.PI * 4) * 0.02;
  } else if (isFlying) {
    const flap = Math.sin(timeSec * 5.4 + phase);
    scaleY = 1 + flap * 0.04;
    scaleX = 1 - flap * 0.025;
  } else if (isSpent) {
    const rest = Math.sin(timeSec * 1.4 + phase);
    scaleY = 0.965 + rest * 0.012;
    scaleX = 1.015 - rest * 0.006;
  } else {
    const speed = isSelected ? 4.4 : 2.9;
    const amp = isSelected ? 0.042 : 0.028;
    const breath = Math.sin(timeSec * speed + phase);
    scaleY = 1 + breath * amp;
    scaleX = 1 - breath * (amp * 0.5);
    skewX = Math.sin(timeSec * (speed * 0.5) + phase) * (isSelected ? 0.032 : 0.02);
  }

  ctx.save();
  if (isSpent) ctx.globalAlpha = 0.56;

  const shadowScale = isFlying ? 0.82 - (hoverLift / Math.max(1, hh)) * 0.15 : 1;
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

  const figure = getUnitFigureImage(def.id, isBack);
  const pivotX = cx + lungeX;
  const pivotY = footY + lungeY - hoverLift - strideLift;
  if (figure) {
    const footFrac = getUnitFigureFootFrac(def.id, isBack);
    ctx.save();
    if (isSpent && 'filter' in ctx) ctx.filter = 'saturate(0.32) brightness(0.68)';
    ctx.translate(pivotX, pivotY);
    if (tiltRad !== 0) ctx.rotate(tiltRad);
    ctx.transform(scaleX * (flipX ? -1 : 1), 0, skewX, scaleY, 0, 0);
    ctx.drawImage(figure, -figSize * 0.5, -figSize * footFrac + hh * 0.1, figSize, figSize);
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

/**
 * Draws the unit's always-on-top HUD overlay (HP bar, faction pip, Strength number, badges, crown, crosshair)
 * in Pass 4 so tall terrain props like Watchtowers and Walls never obscure unit HP or ownership.
 */
export function drawUnitHud(
  ctx: CanvasRenderingContext2D, unit: UnitInstance, godId: number,
  cx: number, cy: number, hw: number, hh: number,
  isAttackable: boolean, timeSec: number, isAlly?: boolean, playerColor?: string, pose?: UnitAnimPose, factionName?: string,
): void {
  const def = getUnitDef(unit.defId);
  const teamCol = getFactionColor(unit.owner, godId, playerColor, isAlly, factionName);
  const isBoss = (unit.flags & UNIT_FLAGS.OBJECTIVE) !== 0;
  const isFlying = def.role === ROLES.FLYING;
  const sizeScale = def.size >= 2 ? 2.9 : def.size === 1 || isBoss ? 2.5 : 2.15;
  const figSize = hw * sizeScale;
  const baseR = hw * (def.size >= 2 ? 0.56 : def.size === 1 || isBoss ? 0.48 : 0.4);
  const footY = cy + hh * 0.18;
  const phase = unit.uid * 1.37;
  const hoverLift = isFlying ? hh * 0.34 + Math.sin(timeSec * 3.8 + phase) * hh * 0.12 : 0;
  const walkFrac = pose?.walkFrac ?? -1;
  const strideLift = !isFlying && walkFrac >= 0 ? Math.abs(Math.sin(walkFrac * Math.PI * 2)) * hh * 0.14 : 0;
  const pivotY = footY + (pose?.lungeY ?? 0) - hoverLift - strideLift;
  const topMarkerY = pivotY - figSize * 0.84;
  const druidBuff = unit.druidBuff ?? 0;
  const entangledTurns = unit.entangledTurns ?? 0;

  ctx.save();
  if (isAttackable) {
    ctx.save();
    ctx.globalAlpha = 0.8 + 0.2 * Math.sin(timeSec * 8);
    ctx.fillStyle = '#ff4242';
    ctx.strokeStyle = '#1a0404';
    ctx.lineWidth = 2.5;
    ctx.font = `800 ${Math.max(12, Math.round(hw * 0.44))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.strokeText('🎯', cx, topMarkerY + 4);
    ctx.fillText('🎯', cx, topMarkerY + 4);
    ctx.restore();
  }

  if (isBoss) {
    ctx.fillStyle = '#ffd34e';
    ctx.font = `700 ${Math.max(11, Math.round(hw * 0.42))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText('👑', cx, topMarkerY);
  } else if ((unit.flags & UNIT_FLAGS.GUARD) !== 0) {
    ctx.fillStyle = '#a6c4e8';
    ctx.font = `700 ${Math.max(9, Math.round(hw * 0.34))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText('🛡', cx + baseR * 0.72, topMarkerY + hh * 0.6);
  }

  const barW = Math.max(24, hw * 0.88);
  const barH = Math.max(4, Math.round(hw * 0.13));
  const barX = cx - barW / 2;
  const barY = footY + baseR * 0.46;
  const ratio = Math.max(0, Math.min(1, unit.hp / Math.max(1, unit.maxHp)));

  // Faction-colored ownership pip on left of HP bar (clearly distinguishes your units even in mirror matches)
  const pipW = Math.max(4, Math.round(barH * 1.05));
  ctx.fillStyle = 'rgba(0,0,0,0.92)';
  ctx.fillRect(barX - pipW - 2, barY - 1.5, barW + pipW + 3.5, barH + 3);
  ctx.fillStyle = teamCol;
  ctx.fillRect(barX - pipW - 0.5, barY, pipW, barH);
  ctx.fillStyle = ratio > 0.55 ? '#52d669' : ratio > 0.28 ? '#e8b93c' : '#e84848';
  ctx.fillRect(barX + 1, barY, Math.max(0, (barW - 1) * ratio), barH);
  if (unit.owner === 0) {
    ctx.strokeStyle = teamCol;
    ctx.lineWidth = 1;
    ctx.strokeRect(barX - pipW - 1.5, barY - 1, barW + pipW + 2.5, barH + 2);
  }

  if (unit.owner === 0 && !unit.acted && entangledTurns === 0) {
    ctx.fillStyle = '#ffe56b';
    ctx.beginPath();
    ctx.arc(barX - pipW - 5.5, barY + barH * 0.5, Math.max(2.3, barH * 0.58), 0, Math.PI * 2);
    ctx.fill();
  }

  const badgeFont = Math.max(9, Math.round(hw * 0.33));
  if (entangledTurns > 0) drawOutlinedText(ctx, '⛓', cx - baseR * 0.9, footY - hh * 0.28, badgeFont, '#ffcf70');
  if (unit.poisoned) drawOutlinedText(ctx, '☠', cx + baseR * 0.9, footY - hh * 0.28, badgeFont, '#5cff6e');

  const strLabel = `${getEffectiveStrength(unit)}`;
  const fontSize = Math.max(9, Math.round(hw * 0.32));
  const strColor = druidBuff > 0 ? '#6eff96' : unit.hp > unit.maxHp ? '#78f59d' : '#ffffff';
  drawOutlinedText(ctx, strLabel, cx, barY + barH + 1.5, fontSize, strColor, 'center', 'top');

  if (druidBuff > 0) {
    ctx.font = `800 ${fontSize}px system-ui, sans-serif`;
    const strW = ctx.measureText(strLabel).width;
    drawOutlinedText(ctx, `+${druidBuff}`, cx + strW * 0.5 + 2, barY + barH + 1.5, Math.max(8, Math.round(fontSize * 0.78)), '#6eff96', 'left', 'top', 2.2);
  }
  ctx.restore();
}
