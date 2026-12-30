// Always-on-top unit HUD overlay rendering: HP bars, faction pips, strength numbers, and status badges.
import type { UnitInstance } from '@/domain/types';
import { getUnitDef, ROLES, UNIT_FLAGS } from '@/domain/units';
import { getEffectiveStrength } from '../engine';
import { getFactionColor } from './terrain-palette';
import { getUnitSpriteSizeScale, type UnitAnimPose } from './unit-metrics';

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

/**
 * Draws the unit's always-on-top HUD overlay (HP bar, faction pip, Strength number, badges, crown, crosshair)
 * in Pass 4 so tall terrain props like Watchtowers and Walls never obscure unit HP or ownership.
 */
export function drawUnitHud(
  ctx: CanvasRenderingContext2D, unit: UnitInstance, godId: number,
  cx: number, cy: number, hw: number, hh: number,
  isAttackable: boolean, timeSec: number, isAlly?: boolean, playerColor?: string, pose?: UnitAnimPose, factionName?: string, viewerPlayer = 0,
): void {
  const def = getUnitDef(unit.defId);
  const teamCol = getFactionColor(unit.owner, godId, playerColor, isAlly, factionName);
  const isBoss = (unit.flags & UNIT_FLAGS.OBJECTIVE) !== 0;
  const isFlying = def.role === ROLES.FLYING;
  const sizeScale = getUnitSpriteSizeScale(def.id, def.size, isBoss);
  const figSize = hw * sizeScale;
  const baseR = hw * (def.size >= 2 ? 0.56 : def.size === 1 || isBoss ? 0.48 : 0.4);
  const footY = cy + hh * 0.18 + (pose?.standOffsetY ?? 0);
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
    ctx.fillText('🛡', cx + baseR * 0.52, topMarkerY + hh * 0.25);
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
  if (unit.owner === viewerPlayer) {
    ctx.strokeStyle = teamCol;
    ctx.lineWidth = 1;
    ctx.strokeRect(barX - pipW - 1.5, barY - 1, barW + pipW + 2.5, barH + 2);
  }

  if (unit.owner === viewerPlayer && !unit.acted && entangledTurns === 0) {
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
