import { getUnitDef, ROLES, UNIT_FLAGS } from '../data/units';
import type { UnitInstance } from '../types/game';
import { getUnitFigureImage } from './sprite-cache';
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

export interface UnitAnimPose {
  /** 0..1 progress within current single-tile walk step, or -1 if standing */
  walkFrac?: number;
  /** Screen-pixel lunge/recoil offset during attack animation */
  lungeX?: number;
  lungeY?: number;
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
  pose?: UnitAnimPose,
): void {
  const def = getUnitDef(unit.defId);
  const teamCol = getFactionColor(unit.owner, godId, playerColor, isAlly);
  const isBoss = (unit.flags & UNIT_FLAGS.OBJECTIVE) !== 0;
  const isEnemy = unit.owner > 0 && !isAlly;
  const isFlying = def.role === ROLES.FLYING;
  const isSpent = unit.acted && unit.owner === 0;
  const faceLeft = unit.facing ? unit.facing === 'left' : isEnemy;
  const sizeScale = def.size >= 2 ? 2.9 : def.size === 1 || isBoss ? 2.5 : 2.15;
  const figSize = hw * sizeScale;
  const baseR = hw * (def.size >= 2 ? 0.56 : def.size === 1 || isBoss ? 0.48 : 0.4);

  const walkFrac = pose?.walkFrac ?? -1;
  const isWalking = walkFrac >= 0;
  const lungeX = pose?.lungeX ?? 0;
  const lungeY = pose?.lungeY ?? 0;
  const phase = unit.uid * 1.37;

  // Ground units stay FIRMLY PLANTED on the floor (zero vertical ghost floating!);
  // only Flying units hover gently above a smaller ground shadow.
  const footY = cy + hh * 0.18;
  const hoverLift = isFlying ? hh * 0.34 + Math.sin(timeSec * 3.8 + phase) * hh * 0.12 : 0;
  const strideLift = !isFlying && isWalking ? Math.abs(Math.sin(walkFrac * Math.PI * 2)) * hh * 0.14 : 0;

  // Organic foot-pivoted idle breathing & stance sway (keeps boots 100% glued to the shadow!)
  let scaleX = 1;
  let scaleY = 1;
  let skewX = 0;
  let tiltRad = 0;

  if (isWalking) {
    // Crisp alternating left/right marching stride
    tiltRad = Math.sin(walkFrac * Math.PI * 2) * 0.085;
    scaleY = 1 + Math.sin(walkFrac * Math.PI * 4) * 0.035;
    scaleX = 1 - Math.sin(walkFrac * Math.PI * 4) * 0.02;
  } else if (isFlying) {
    // Rhythmic wingbeat pulse
    const flap = Math.sin(timeSec * 5.4 + phase);
    scaleY = 1 + flap * 0.04;
    scaleX = 1 - flap * 0.025;
  } else if (isSpent) {
    // Calm resting breath (slightly hunched so spent units look visibly rested)
    const rest = Math.sin(timeSec * 1.4 + phase);
    scaleY = 0.965 + rest * 0.012;
    scaleX = 1.015 - rest * 0.006;
  } else {
    // Alive, alert breathing + subtle weapon-ready sway (livelier when selected)
    const speed = isSelected ? 4.4 : 2.9;
    const amp = isSelected ? 0.042 : 0.028;
    const breath = Math.sin(timeSec * speed + phase);
    scaleY = 1 + breath * amp;
    scaleX = 1 - breath * (amp * 0.5);
    skewX = Math.sin(timeSec * (speed * 0.5) + phase) * (isSelected ? 0.032 : 0.02);
  }

  ctx.save();
  if (isSpent) ctx.globalAlpha = 0.56;

  // Ground contact shadow & faction ring directly beneath the unit's boots
  const shadowScale = isFlying ? 0.82 - (hoverLift / Math.max(1, hh)) * 0.15 : 1;
  ctx.beginPath();
  ctx.ellipse(cx + lungeX * 0.5, footY + lungeY * 0.5, baseR * 1.12 * shadowScale, baseR * 0.5 * shadowScale, 0, 0, Math.PI * 2);
  ctx.fillStyle = isFlying ? 'rgba(0,0,0,0.3)' : 'rgba(0,0,0,0.52)';
  ctx.fill();
  ctx.lineWidth = isSelected ? 2.8 : isBoss ? 2.5 : isSpent ? 1.5 : 2.1;
  ctx.strokeStyle = isSelected ? '#ffe56b' : isAttackable ? '#ff4444' : isSupportTarget ? '#57d4ff' : isSpent ? '#6d7380' : isBoss ? '#ffd34e' : teamCol;
  ctx.stroke();

  // Pulsing ground target / selection ring
  if (isSelected || isAttackable || isSupportTarget) {
    const pulse = 1 + Math.sin(timeSec * 7) * 0.1;
    ctx.beginPath();
    ctx.ellipse(cx, footY, baseR * 1.38 * pulse, baseR * 0.64 * pulse, 0, 0, Math.PI * 2);
    ctx.strokeStyle = isSelected
      ? 'rgba(255, 229, 107, 0.92)'
      : isAttackable
        ? 'rgba(255, 72, 72, 0.94)'
        : 'rgba(87, 212, 255, 0.92)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }

  // Bless / Curse ground aura ring
  if (unit.blessed || unit.cursed) {
    const haloPulse = 0.65 + Math.sin(timeSec * 4.5) * 0.3;
    ctx.beginPath();
    ctx.ellipse(cx, footY, baseR * 1.24, baseR * 0.58, 0, 0, Math.PI * 2);
    ctx.strokeStyle = unit.blessed
      ? `rgba(86, 240, 158, ${0.8 * haloPulse})`
      : `rgba(200, 108, 255, ${0.8 * haloPulse})`;
    ctx.lineWidth = 2.4;
    ctx.stroke();
  }

  // Real 3D RuneScape figure pivoted strictly at the boot soles (cx, footY)
  const figure = getUnitFigureImage(unit.defId);
  const pivotX = cx + lungeX;
  const pivotY = footY + lungeY - hoverLift - strideLift;
  if (figure) {
    ctx.save();
    if (isSpent && 'filter' in ctx) ctx.filter = 'saturate(0.32) brightness(0.68)';
    ctx.translate(pivotX, pivotY);
    if (tiltRad !== 0) ctx.rotate(tiltRad);
    ctx.transform(scaleX * (faceLeft ? -1 : 1), 0, skewX, scaleY, 0, 0);
    // Boot soles sit at 90% down the 96x96 sprite -> anchor -figSize * 0.90 directly onto pivot (0, 0)!
    ctx.drawImage(figure, -figSize * 0.5, -figSize * 0.9, figSize, figSize);
    ctx.restore();
  } else {
    ctx.fillStyle = teamCol;
    ctx.font = `700 ${Math.max(12, Math.round(hw * 0.55))}px system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(getRoleSymbol(def.role, def.id), pivotX, pivotY - 2);
  }

  const topMarkerY = pivotY - figSize * 0.84;

  // Overhead target crosshair when this enemy is in attack range
  if (isAttackable) {
    const pulse = 0.8 + 0.2 * Math.sin(timeSec * 8);
    ctx.save();
    ctx.globalAlpha = pulse;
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

  // Boss crown / Guard shield overhead marker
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

  // Compact strength badge + HP bar right below the unit's feet
  const barW = Math.max(24, hw * 0.88);
  const barH = Math.max(3.5, Math.round(hw * 0.12));
  const barX = cx - barW / 2;
  const barY = footY + baseR * 0.46;
  const ratio = Math.max(0, Math.min(1, unit.hp / Math.max(1, unit.maxHp)));

  ctx.fillStyle = 'rgba(0,0,0,0.85)';
  ctx.fillRect(barX - 1, barY - 1, barW + 2, barH + 2);
  ctx.fillStyle = ratio > 0.55 ? '#52d669' : ratio > 0.28 ? '#e8b93c' : '#e84848';
  ctx.fillRect(barX, barY, barW * ratio, barH);

  // Subtle gold ready-pip beside HP bar for Player 0 units that can still act
  if (unit.owner === 0 && !unit.acted) {
    ctx.fillStyle = '#ffe56b';
    ctx.beginPath();
    ctx.arc(barX - 4.5, barY + barH * 0.5, Math.max(2.3, barH * 0.62), 0, Math.PI * 2);
    ctx.fill();
  }

  // Crisp outlined numeric strength directly under HP bar (green if Druid-buffed above maxHp)
  const fontSize = Math.max(9, Math.round(hw * 0.32));
  ctx.font = `800 ${fontSize}px system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.lineWidth = 2.6;
  ctx.strokeStyle = 'rgba(0,0,0,0.92)';
  const hpText = `${unit.hp}`;
  ctx.strokeText(hpText, cx, barY + barH + 1);
  ctx.fillStyle = unit.hp > unit.maxHp ? '#78f59d' : '#ffffff';
  ctx.fillText(hpText, cx, barY + barH + 1);

  ctx.restore();
}
