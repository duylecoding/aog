export type ShieldShape = 'heater' | 'kite' | 'round' | 'tower';
export type HeraldryPattern = 'solid' | 'halves' | 'quarters' | 'chevron' | 'cross' | 'diagonal';
export type HeraldryEmblem = 'sword' | 'crown' | 'skull' | 'dragon' | 'star' | 'tree' | 'hammer' | 'shield';
export type HeraldrySupporter = 'none' | 'swords' | 'axes' | 'hammers' | 'spears' | 'staves';

export interface CoatOfArmsConfig {
  shieldShape: ShieldShape;
  pattern: HeraldryPattern;
  primaryColor: string;
  secondaryColor: string;
  trimColor: string;
  emblem: HeraldryEmblem;
  supporters: HeraldrySupporter;
  motto: string;
}

export interface HeraldryColor { name: string; hex: string; }

export const HERALDRY_COLORS: HeraldryColor[] = [
  { name: 'Zamorak Crimson', hex: '#9e1f24' }, { name: 'Saradomin Azure', hex: '#2357a8' },
  { name: 'Guthix Emerald', hex: '#236e3d' }, { name: 'Bandos Ochre', hex: '#a6651c' },
  { name: 'Seren Crystal', hex: '#2c8c99' }, { name: 'Royal Amethyst', hex: '#5f2d82' },
  { name: 'Obsidian Night', hex: '#1a1d26' }, { name: 'Barrows Charcoal', hex: '#393f4d' },
  { name: 'Gilded Gold', hex: '#d4af4c' }, { name: 'Bright Electrum', hex: '#f0cc68' },
  { name: 'Mithril Silver', hex: '#c8d1de' }, { name: 'Parchment Ivory', hex: '#ece0c4' },
];

export const DEFAULT_COAT_OF_ARMS: CoatOfArmsConfig = {
  shieldShape: 'heater', pattern: 'quarters', primaryColor: '#2357a8', secondaryColor: '#9e1f24',
  trimColor: '#d4af4c', emblem: 'sword', supporters: 'swords', motto: 'FOR GIELINOR',
};

function fillAndStroke(ctx: CanvasRenderingContext2D): void {
  ctx.fill();
  ctx.stroke();
}

function tracePoly(ctx: CanvasRenderingContext2D, pts: [number, number][]): void {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i === 0 ? ctx.moveTo(x, y) : ctx.lineTo(x, y)));
  ctx.closePath();
}

function traceShield(ctx: CanvasRenderingContext2D, shape: ShieldShape, cx: number, cy: number, w: number, h: number): void {
  const [l, r, t, b] = [cx - w / 2, cx + w / 2, cy - h / 2, cy + h / 2];
  ctx.beginPath();
  if (shape === 'round') {
    ctx.arc(cx, cy, Math.min(w, h) * 0.48, 0, Math.PI * 2);
  } else if (shape === 'tower') {
    ctx.moveTo(l + 4, t);
    ctx.lineTo(r - 4, t);
    ctx.quadraticCurveTo(r, t, r, t + 6);
    ctx.lineTo(r, cy + h * 0.16);
    ctx.quadraticCurveTo(r, b - h * 0.08, cx, b);
    ctx.quadraticCurveTo(l, b - h * 0.08, l, cy + h * 0.16);
    ctx.lineTo(l, t + 6);
    ctx.quadraticCurveTo(l, t, l + 4, t);
  } else if (shape === 'kite') {
    ctx.moveTo(l, t + h * 0.1);
    ctx.quadraticCurveTo(cx, t - h * 0.08, r, t + h * 0.1);
    ctx.bezierCurveTo(r + w * 0.04, cy, cx + w * 0.2, b - h * 0.12, cx, b);
    ctx.bezierCurveTo(cx - w * 0.2, b - h * 0.12, l - w * 0.04, cy, l, t + h * 0.1);
  } else {
    ctx.moveTo(l, t + h * 0.05);
    ctx.quadraticCurveTo(cx, t - h * 0.04, r, t + h * 0.05);
    ctx.lineTo(r, cy - h * 0.02);
    ctx.bezierCurveTo(r, cy + h * 0.34, cx + w * 0.14, b - h * 0.08, cx, b);
    ctx.bezierCurveTo(cx - w * 0.14, b - h * 0.08, l, cy + h * 0.34, l, cy - h * 0.02);
  }
  ctx.closePath();
}

function drawPattern(ctx: CanvasRenderingContext2D, cfg: CoatOfArmsConfig, cx: number, cy: number, w: number, h: number): void {
  const [l, t, fw, fh] = [cx - w / 2 - 4, cy - h / 2 - 4, w + 8, h + 8];
  ctx.fillStyle = cfg.primaryColor;
  ctx.fillRect(l, t, fw, fh);
  ctx.fillStyle = cfg.secondaryColor;
  if (cfg.pattern === 'halves') ctx.fillRect(cx, t, fw / 2, fh);
  else if (cfg.pattern === 'quarters') { ctx.fillRect(cx, t, fw / 2, fh / 2); ctx.fillRect(l, cy, fw / 2, fh / 2); }
  else if (cfg.pattern === 'chevron') {
    tracePoly(ctx, [[l, cy + h * 0.18], [cx, cy - h * 0.22], [l + fw, cy + h * 0.18], [l + fw, cy + h * 0.4], [cx, cy], [l, cy + h * 0.4]]);
    ctx.fill();
  } else if (cfg.pattern === 'cross') {
    const bw = w * 0.22;
    ctx.fillRect(cx - bw / 2, t, bw, fh);
    ctx.fillRect(l, cy - bw / 2, fw, bw);
  } else if (cfg.pattern === 'diagonal') {
    tracePoly(ctx, [[l + fw, t], [l + fw, t + fh], [l, t + fh]]);
    ctx.fill();
  }
}

function drawSupporterWeapon(ctx: CanvasRenderingContext2D, kind: HeraldrySupporter, len: number): void {
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#5c4328';
  ctx.lineWidth = len * 0.055;
  ctx.beginPath();
  ctx.moveTo(0, len * 0.52);
  ctx.lineTo(0, -len * 0.45);
  ctx.stroke();
  ctx.fillStyle = '#d8e0eb';
  ctx.strokeStyle = '#2a2f3b';
  ctx.lineWidth = 1.2;
  if (kind === 'swords') {
    tracePoly(ctx, [[-len * 0.045, len * 0.22], [0, -len * 0.56], [len * 0.045, len * 0.22]]);
    fillAndStroke(ctx);
    ctx.fillStyle = '#d4af4c';
    ctx.fillRect(-len * 0.14, len * 0.2, len * 0.28, len * 0.05);
  } else if (kind === 'axes') {
    ctx.beginPath();
    ctx.moveTo(0, -len * 0.44);
    ctx.quadraticCurveTo(len * 0.22, -len * 0.36, len * 0.17, -len * 0.18);
    ctx.lineTo(0, -len * 0.26);
    ctx.closePath();
    fillAndStroke(ctx);
  } else if (kind === 'hammers') {
    ctx.fillStyle = '#8d96a8';
    ctx.fillRect(-len * 0.14, -len * 0.48, len * 0.28, len * 0.15);
    ctx.strokeRect(-len * 0.14, -len * 0.48, len * 0.28, len * 0.15);
  } else if (kind === 'spears') {
    tracePoly(ctx, [[-len * 0.055, -len * 0.34], [0, -len * 0.58], [len * 0.055, -len * 0.34]]);
    fillAndStroke(ctx);
  } else if (kind === 'staves') {
    ctx.fillStyle = '#57c2ff';
    ctx.beginPath();
    ctx.arc(0, -len * 0.46, len * 0.08, 0, Math.PI * 2);
    ctx.strokeStyle = '#d4af4c';
    ctx.lineWidth = 2;
    fillAndStroke(ctx);
  }
}

function drawEmblem(ctx: CanvasRenderingContext2D, emblem: HeraldryEmblem, cx: number, cy: number, r: number, trim: string): void {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
  ctx.shadowBlur = r * 0.16;
  ctx.shadowOffsetY = r * 0.06;
  ctx.fillStyle = trim;
  ctx.strokeStyle = '#15120d';
  ctx.lineWidth = Math.max(1.2, r * 0.055);
  ctx.lineJoin = 'round';
  if (emblem === 'sword') {
    tracePoly(ctx, [[0, -r * 0.9], [r * 0.13, -r * 0.62], [r * 0.1, r * 0.35], [-r * 0.1, r * 0.35], [-r * 0.13, -r * 0.62]]);
    fillAndStroke(ctx);
    ctx.fillRect(-r * 0.4, r * 0.32, r * 0.8, r * 0.14);
    ctx.strokeRect(-r * 0.4, r * 0.32, r * 0.8, r * 0.14);
    ctx.fillRect(-r * 0.09, r * 0.46, r * 0.18, r * 0.36);
  } else if (emblem === 'crown') {
    tracePoly(ctx, [[-r * 0.72, r * 0.42], [-r * 0.82, -r * 0.35], [-r * 0.36, r * 0.05], [0, -r * 0.58], [r * 0.36, r * 0.05], [r * 0.82, -r * 0.35], [r * 0.72, r * 0.42]]);
    fillAndStroke(ctx);
  } else if (emblem === 'star') {
    tracePoly(ctx, Array.from({ length: 8 }, (_, i) => {
      const ang = (i * Math.PI) / 4 - Math.PI / 2;
      const rad = i % 2 === 0 ? r * 0.85 : r * 0.32;
      return [Math.cos(ang) * rad, Math.sin(ang) * rad] as [number, number];
    }));
    fillAndStroke(ctx);
  } else if (emblem === 'skull') {
    ctx.beginPath();
    ctx.arc(0, -r * 0.12, r * 0.56, Math.PI * 0.85, Math.PI * 0.15);
    ctx.lineTo(r * 0.32, r * 0.65);
    ctx.lineTo(-r * 0.32, r * 0.65);
    ctx.closePath();
    fillAndStroke(ctx);
    ctx.fillStyle = '#15120d';
    ctx.beginPath();
    ctx.arc(-r * 0.22, -r * 0.05, r * 0.13, 0, Math.PI * 2);
    ctx.arc(r * 0.22, -r * 0.05, r * 0.13, 0, Math.PI * 2);
    ctx.fill();
  } else if (emblem === 'hammer') {
    ctx.fillRect(-r * 0.11, -r * 0.25, r * 0.22, r * 1.05);
    ctx.strokeRect(-r * 0.11, -r * 0.25, r * 0.22, r * 1.05);
    ctx.fillRect(-r * 0.62, -r * 0.68, r * 1.24, r * 0.48);
    ctx.strokeRect(-r * 0.62, -r * 0.68, r * 1.24, r * 0.48);
  } else if (emblem === 'tree') {
    ctx.fillRect(-r * 0.12, r * 0.15, r * 0.24, r * 0.65);
    ctx.beginPath();
    ctx.arc(0, -r * 0.3, r * 0.45, 0, Math.PI * 2);
    ctx.arc(-r * 0.35, -r * 0.05, r * 0.35, 0, Math.PI * 2);
    ctx.arc(r * 0.35, -r * 0.05, r * 0.35, 0, Math.PI * 2);
    fillAndStroke(ctx);
  } else if (emblem === 'dragon') {
    tracePoly(ctx, [[-r * 0.65, r * 0.45], [-r * 0.55, -r * 0.35], [-r * 0.1, -r * 0.65], [r * 0.35, -r * 0.82], [r * 0.22, -r * 0.35], [r * 0.72, -r * 0.22], [r * 0.25, r * 0.1], [r * 0.25, r * 0.62], [-r * 0.25, r * 0.72]]);
    fillAndStroke(ctx);
  } else {
    traceShield(ctx, 'heater', 0, 0, r * 1.15, r * 1.35);
    fillAndStroke(ctx);
  }
  ctx.restore();
}

export function drawCoatOfArms(ctx: CanvasRenderingContext2D, config: CoatOfArmsConfig, size: number): void {
  ctx.clearRect(0, 0, size, size);
  const cx = size / 2;
  const hasMotto = config.motto.trim().length > 0;
  const [cy, sw, sh] = [hasMotto ? size * 0.45 : size * 0.5, size * 0.58, size * 0.66];
  if (config.supporters !== 'none') {
    for (const dir of [-1, 1]) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate(dir * 0.58);
      if (dir === -1) ctx.scale(-1, 1);
      drawSupporterWeapon(ctx, config.supporters, size * 0.68);
      ctx.restore();
    }
  }
  ctx.save();
  ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
  ctx.shadowBlur = size * 0.06;
  ctx.shadowOffsetY = size * 0.03;
  traceShield(ctx, config.shieldShape, cx, cy, sw, sh);
  ctx.fillStyle = config.primaryColor;
  ctx.fill();
  ctx.restore();
  ctx.save();
  traceShield(ctx, config.shieldShape, cx, cy, sw, sh);
  ctx.clip();
  drawPattern(ctx, config, cx, cy, sw, sh);
  const sheen = ctx.createLinearGradient(cx - sw / 2, cy - sh / 2, cx + sw / 2, cy + sh / 2);
  sheen.addColorStop(0, 'rgba(255, 255, 255, 0.2)');
  sheen.addColorStop(0.5, 'rgba(255, 255, 255, 0)');
  sheen.addColorStop(1, 'rgba(0, 0, 0, 0.28)');
  ctx.fillStyle = sheen;
  ctx.fillRect(cx - sw / 2, cy - sh / 2, sw, sh);
  ctx.restore();
  traceShield(ctx, config.shieldShape, cx, cy, sw, sh);
  ctx.strokeStyle = config.trimColor;
  ctx.lineWidth = Math.max(2, size * 0.032);
  ctx.stroke();
  drawEmblem(ctx, config.emblem, cx, cy - sh * 0.03, Math.min(sw, sh) * 0.34, config.trimColor);
  if (hasMotto) {
    const [y, rw, h] = [size * 0.81, size * 0.84, size * 0.14];
    ctx.save();
    ctx.fillStyle = '#e7d5af';
    ctx.strokeStyle = config.trimColor;
    ctx.lineWidth = Math.max(1.2, h * 0.12);
    tracePoly(ctx, [[cx - rw / 2, y], [cx + rw / 2, y], [cx + rw / 2 - h * 0.35, y + h / 2], [cx + rw / 2, y + h], [cx - rw / 2, y + h], [cx - rw / 2 + h * 0.35, y + h / 2]]);
    fillAndStroke(ctx);
    ctx.fillStyle = '#241a0d';
    ctx.font = `700 ${Math.max(7, Math.round(h * 0.56))}px Cinzel, Georgia, serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(config.motto.slice(0, 22).toUpperCase(), cx, y + h / 2 + 0.5, rw * 0.8);
    ctx.restore();
  }
}
