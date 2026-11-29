import { getUnitDef, ROLES, UNIT_FLAGS } from '../data/units';
import type { UnitInstance } from '../types/game';
import { getUnitPortraitImage } from './sprite-cache';
import { getFactionColor } from './terrain-draw';

function getRoleSymbol(role: number, defId: number): string {
  if (defId === 74 || defId === 4 || defId === 81) return '🐉';
  if (role === ROLES.RANGED) return '🏹';
  if (role === ROLES.MAGE) return '✦';
  if (role === ROLES.FLYING) return '▲';
  if (role === ROLES.SUPPORT) return '✚';
  if (role === ROLES.TITAN) return '★';
  if (role === ROLES.SKIRMISH) return '⚡';
  return '⚔';
}

export function drawUnit(
  ctx: CanvasRenderingContext2D,
  unit: UnitInstance,
  godId: number,
  cx: number,
  cy: number,
  hw: number,
  hh: number,
  isSelected: boolean,
  isAttackable: boolean,
  isSupportTarget: boolean,
  timeSec: number,
  isAlly?: boolean,
  playerColor?: string,
): void {
  const def = getUnitDef(unit.defId);
  const teamCol = getFactionColor(unit.owner, godId, playerColor, isAlly);
  const isBoss = (unit.flags & UNIT_FLAGS.OBJECTIVE) !== 0;
  const scale = def.size >= 2 || isBoss ? 1.2 : def.size === 1 ? 1.08 : 0.94;
  const r = hw * 0.38 * scale;
  const bob = isSelected ? Math.sin(timeSec * 6) * hh * 0.14 : 0;

  ctx.save();
  if (unit.acted && unit.owner === 0) {
    ctx.globalAlpha = 0.68;
  }

  // Ground shadow & faction base ring
  ctx.beginPath();
  ctx.ellipse(cx, cy + hh * 0.1, r * 1.15, r * 0.56, 0, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(0,0,0,0.42)';
  ctx.fill();
  ctx.lineWidth = isSelected ? 3 : 2;
  ctx.strokeStyle = isSelected ? '#ffe56b' : isAttackable ? '#ff4444' : isSupportTarget ? '#57d4ff' : teamCol;
  ctx.stroke();

  // Pulsing outer ring for selected or attackable units
  if (isSelected || isAttackable) {
    const pulse = 1 + Math.sin(timeSec * 7) * 0.1;
    ctx.beginPath();
    ctx.ellipse(cx, cy + hh * 0.1, r * 1.38 * pulse, r * 0.68 * pulse, 0, 0, Math.PI * 2);
    ctx.strokeStyle = isSelected ? 'rgba(255, 229, 107, 0.85)' : 'rgba(255, 72, 72, 0.9)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  const bodyY = cy - r * 0.78 + bob;

  // Bless / Curse aura halo around token
  if (unit.blessed || unit.cursed) {
    const haloPulse = 0.72 + Math.sin(timeSec * 4.5) * 0.28;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, bodyY, r * 1.16, 0, Math.PI * 2);
    ctx.strokeStyle = unit.blessed
      ? `rgba(86, 240, 158, ${0.7 * haloPulse})`
      : `rgba(200, 108, 255, ${0.7 * haloPulse})`;
    ctx.lineWidth = Math.max(2, r * 0.14);
    ctx.stroke();
    ctx.restore();
  }

  // Armored battle token backdrop
  const grad = ctx.createRadialGradient(cx - r * 0.3, bodyY - r * 0.3, r * 0.1, cx, bodyY, r);
  grad.addColorStop(0, '#3e424d');
  grad.addColorStop(1, '#16181f');
  ctx.beginPath();
  ctx.arc(cx, bodyY, r, 0, Math.PI * 2);
  ctx.fillStyle = grad;
  ctx.fill();

  const portrait = getUnitPortraitImage(unit.defId);
  if (portrait) {
    // Official 40x40 RuneScape unit portrait clipped crisply inside token
    const innerR = r * 0.9;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, bodyY, innerR, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(portrait, cx - innerR, bodyY - innerR, innerR * 2, innerR * 2);
    ctx.restore();

    // Subtle metallic inner bevel rim
    ctx.beginPath();
    ctx.arc(cx, bodyY, innerR, 0, Math.PI * 2);
    ctx.lineWidth = Math.max(1, r * 0.09);
    ctx.strokeStyle = 'rgba(235, 224, 195, 0.42)';
    ctx.stroke();
  } else {
    // Fallback role emblem before image load or in headless environments
    ctx.fillStyle = '#f5ecd4';
    ctx.font = `700 ${Math.max(10, Math.round(r * 0.82))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(getRoleSymbol(def.role, def.id), cx, bodyY + 1);
  }

  // Outer faction / boss ring
  ctx.beginPath();
  ctx.arc(cx, bodyY, r, 0, Math.PI * 2);
  ctx.lineWidth = isBoss ? 3 : 2.2;
  ctx.strokeStyle = isBoss ? '#ffd34e' : teamCol;
  ctx.stroke();

  // Boss crown / Guard shield icon
  if (isBoss) {
    ctx.fillStyle = '#ffd34e';
    ctx.font = `700 ${Math.max(10, Math.round(r * 0.72))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('👑', cx, bodyY - r - 5);
  } else if ((unit.flags & UNIT_FLAGS.GUARD) !== 0) {
    ctx.fillStyle = '#a6c4e8';
    ctx.font = `700 ${Math.max(9, Math.round(r * 0.58))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('🛡', cx + r * 0.78, bodyY - r * 0.68);
  }

  // Bless / Curse corner pip
  if (unit.blessed || unit.cursed) {
    ctx.fillStyle = unit.blessed ? '#56f09e' : '#c86cff';
    ctx.beginPath();
    ctx.arc(cx - r * 0.75, bodyY - r * 0.65, Math.max(3.5, r * 0.24), 0, Math.PI * 2);
    ctx.fill();
  }

  // Crisp HP bar + numeric strength pill
  const barW = Math.max(26, r * 2.05);
  const barH = Math.max(4, Math.round(r * 0.32));
  const barX = cx - barW / 2;
  const barY = cy + hh * 0.22;
  const ratio = Math.max(0, Math.min(1, unit.hp / Math.max(1, unit.maxHp)));

  ctx.fillStyle = 'rgba(0,0,0,0.82)';
  ctx.fillRect(barX - 1, barY - 1, barW + 2, barH + 2);
  ctx.fillStyle = ratio > 0.55 ? '#52d669' : ratio > 0.28 ? '#e8b93c' : '#e84848';
  ctx.fillRect(barX, barY, barW * ratio, barH);

  ctx.fillStyle = '#ffffff';
  ctx.font = `700 ${Math.max(9, Math.round(r * 0.54))}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillText(`${unit.hp}`, cx, barY + barH + 1);

  ctx.restore();
}
