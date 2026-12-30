import { UNIT_ID } from '@/domain/constants';
import { TERRAIN } from '@/domain/terrain';
import type { UnitFacing, UnitInstance } from '@/domain/types';
import { getUnitDef, ROLES, UNIT_FLAGS } from '@/domain/units';
import { getUnitFigureFootFrac, getUnitFigureFootXFrac, getUnitFigureImage } from '@/shared/assets/sprite-cache';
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

/**
 * Per-unit sprite size & foot-plant tuning:
 * - Quadrupeds scale down slightly and drop `footDrop` so all 4 paws sit on the ground.
 * - Small creatures (Goblins, Sea Slug, Owl, Falcon, Dwarf, Gnome, Scarab) scale proportionally
 *   below humanoids so they don't tower over Paladins or Ogres.
 * - Wide-stance brutes (Ogres, Giants, Cyclops, Black Demon, etc.) use a subtle `footDrop`
 *   so both wide-set feet anchor inside the tile shadow ellipse.
 */
const UNIT_SPRITE_TUNE: Record<number, { scale: number; footDrop: number }> = {
  // Quadrupeds
  13: { scale: 0.78, footDrop: 0.10 }, // Unicorn
  14: { scale: 0.88, footDrop: 0.08 }, // Centaur Bowman
  15: { scale: 0.82, footDrop: 0.10 }, // Lion
  26: { scale: 0.76, footDrop: 0.11 }, // Hellhound
  30: { scale: 0.86, footDrop: 0.07 }, // Mounted Terrorbird
  31: { scale: 0.74, footDrop: 0.11 }, // Wolf
  37: { scale: 0.84, footDrop: 0.10 }, // Battle Tortoise
  42: { scale: 0.78, footDrop: 0.10 }, // Black Bear
  45: { scale: 0.68, footDrop: 0.09 }, // Grenwall
  46: { scale: 0.78, footDrop: 0.11 }, // Dire Wolf
  63: { scale: 0.86, footDrop: 0.08 }, // Kalphite Queen
  64: { scale: 0.74, footDrop: 0.11 }, // Jackal
  70: { scale: 0.80, footDrop: 0.10 }, // Crocodile
  72: { scale: 0.84, footDrop: 0.09 }, // Sphinx
  // Small units
  52: { scale: 0.72, footDrop: 0.055 }, // Goblin
  53: { scale: 0.76, footDrop: 0.055 }, // Goblin High Priest
  27: { scale: 0.66, footDrop: 0.08 },  // Sea Slug
  9:  { scale: 0.72, footDrop: 0 },     // Saradomin Owl
  41: { scale: 0.72, footDrop: 0 },     // Falcon
  33: { scale: 0.80, footDrop: 0.05 },  // Black Guard Dwarf
  38: { scale: 0.80, footDrop: 0.05 },  // Glider Gnome
  66: { scale: 0.74, footDrop: 0.08 },  // Scarab
  // Wide-stance large brutes
  5:  { scale: 1.0, footDrop: 0.068 },  // TzHaar-Ket
  24: { scale: 1.0, footDrop: 0.068 },  // Black Demon
  29: { scale: 1.0, footDrop: 0.068 },  // Pyrelord
  35: { scale: 1.0, footDrop: 0.068 },  // Moss Giant
  40: { scale: 1.0, footDrop: 0.068 },  // Ent
  54: { scale: 1.0, footDrop: 0.068 },  // Ogre
  55: { scale: 1.0, footDrop: 0.068 },  // Jogre
  56: { scale: 1.0, footDrop: 0.068 },  // Mogre
  58: { scale: 1.0, footDrop: 0.068 },  // Ogre Shaman
  59: { scale: 1.0, footDrop: 0.068 },  // Cyclops
  60: { scale: 1.0, footDrop: 0.068 },  // Ork
  61: { scale: 1.0, footDrop: 0.068 },  // Ogress
  62: { scale: 1.0, footDrop: 0.068 },  // Ourg
};

export function getTerrainStandOffset(terrainType: number, hh: number): number {
  return terrainType === TERRAIN.TOWER ? -hh * 1.78 : 0;
}

export function getUnitSpriteSizeScale(defId: number, defSize: number, isBoss: boolean): number {
  const base = defSize >= 2 ? 2.9 : defSize === 1 || isBoss ? 2.5 : 2.15;
  const tune = UNIT_SPRITE_TUNE[defId];
  return tune ? base * tune.scale : base;
}

export interface UnitAnimPose {
  walkFrac?: number;
  lungeX?: number;
  lungeY?: number;
  facing?: UnitFacing;
  standOffsetY?: number;
  onTower?: boolean;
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
  const footDrop = UNIT_SPRITE_TUNE[def.id]?.footDrop ?? (isFlying ? 0 : 0.045);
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
