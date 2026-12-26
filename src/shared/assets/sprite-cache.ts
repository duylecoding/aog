import { SPRITE_CATALOG } from './sprite-manifest';

interface CachedImage {
  img: HTMLImageElement;
  status: 'loading' | 'loaded' | 'error';
  footFrac?: number;
  footXFrac?: number;
}

const imageCache = new Map<string, CachedImage>();
let probeCanvas: HTMLCanvasElement | null = null;

function measureFootAnchor(img: HTMLImageElement): { footY: number; footX: number } {
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  if (w <= 0 || h <= 0 || typeof document === 'undefined') return { footY: 0.9, footX: 0.5 };
  try {
    if (!probeCanvas) probeCanvas = document.createElement('canvas');
    probeCanvas.width = w;
    probeCanvas.height = h;
    const ctx = probeCanvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return { footY: 0.9, footX: 0.5 };
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0);
    const data = ctx.getImageData(0, 0, w, h).data;
    let bottomY = -1;
    for (let y = h - 1; y >= 0; y--) {
      const rowStart = y * w * 4;
      for (let x = 0; x < w; x++) {
        if (data[rowStart + x * 4 + 3] > 20) {
          bottomY = y;
          break;
        }
      }
      if (bottomY >= 0) break;
    }
    if (bottomY < 0) return { footY: 0.9, footX: 0.5 };
    // Measure the horizontal center of the unit's actual feet (bottom 14% band)
    // so long horizontal spears/weapons/tails don't push the unit's feet off its tile shadow!
    const bandTop = Math.max(0, bottomY - Math.max(6, Math.round(h * 0.14)));
    let minX = w;
    let maxX = -1;
    for (let y = bandTop; y <= bottomY; y++) {
      const rowStart = y * w * 4;
      for (let x = 0; x < w; x++) {
        if (data[rowStart + x * 4 + 3] > 20) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
        }
      }
    }
    const footX = maxX >= minX ? ((minX + maxX) * 0.5) / w : 0.5;
    return { footY: (bottomY + 1) / h, footX };
  } catch {
    return { footY: 0.9, footX: 0.5 };
  }
}

const SPECIAL_PORTRAIT_MAP: Record<number, number> = {
  75: 34, // Deployed Dwarf Cannon -> Dwarf Cannon
  81: 4,  // Blue Dragon -> Red Dragon
  82: 22, // Ahrim -> Zamorak Mage
  83: 23, // Dharok -> Black Knight
  84: 12, // Guthan -> White Knight
  85: 25, // Karil -> Zamorak Ranger
  86: 12, // Torag -> White Knight
  87: 23, // Verac -> Black Knight
  88: 21, // Zemouregal -> Necromancer
};

export function resolveUnitPortraitFrame(defId: number): number | null {
  if (defId >= 0 && defId < SPRITE_CATALOG.unitIcons.frames) {
    return defId;
  }
  return SPECIAL_PORTRAIT_MAP[defId] ?? null;
}

export function getSpriteImage(url: string): HTMLImageElement | null {
  if (!url || typeof window === 'undefined' || typeof Image === 'undefined') {
    return null;
  }

  const cached = imageCache.get(url);
  if (cached) {
    return cached.status === 'loaded' && cached.img.complete && cached.img.naturalWidth > 0
      ? cached.img
      : null;
  }

  const img = new Image();
  const entry: CachedImage = { img, status: 'loading' };
  imageCache.set(url, entry);

  img.onload = () => {
    entry.status = img.naturalWidth > 0 ? 'loaded' : 'error';
    if (entry.status === 'loaded' && url.includes('/units/u_')) {
      const anchor = measureFootAnchor(img);
      entry.footFrac = anchor.footY;
      entry.footXFrac = anchor.footX;
    }
  };
  img.onerror = () => {
    entry.status = 'error';
  };
  img.src = url;

  return entry.status === 'loaded' && img.complete && img.naturalWidth > 0 ? img : null;
}

export function getUnitPortraitImage(defId: number): HTMLImageElement | null {
  const frame = resolveUnitPortraitFrame(defId);
  if (frame === null) return null;
  return getSpriteImage(SPRITE_CATALOG.unitIcons.frameUrl(frame));
}

export function getUnitFigureUrl(defId: number, back = false): string {
  const safeId = defId >= 0 && defId < 90 ? defId : 8;
  const suffix = back ? '_b' : '';
  return `./assets/units/u_${safeId}${suffix}.png?v=hd256`;
}

export function getUnitFigureImage(defId: number, back = false): HTMLImageElement | null {
  if (back) {
    const backImg = getSpriteImage(getUnitFigureUrl(defId, true));
    if (backImg) return backImg;
  }
  return getSpriteImage(getUnitFigureUrl(defId, false));
}

/** Returns the exact normalized Y coordinate (0..1) of the sprite's lowest opaque pixel so feet plant cleanly on the tile shadow. */
export function getUnitFigureFootFrac(defId: number, back = false): number {
  if (back) {
    const backEntry = imageCache.get(getUnitFigureUrl(defId, true));
    if (backEntry?.status === 'loaded' && backEntry.footFrac !== undefined) return backEntry.footFrac;
  }
  const frontEntry = imageCache.get(getUnitFigureUrl(defId, false));
  return frontEntry?.footFrac ?? 0.9;
}

/** Returns the exact normalized X coordinate (0..1) of the unit's feet so wide weapons/spears never push the body off-center. */
export function getUnitFigureFootXFrac(defId: number, back = false): number {
  if (back) {
    const backEntry = imageCache.get(getUnitFigureUrl(defId, true));
    if (backEntry?.status === 'loaded' && backEntry.footXFrac !== undefined) return backEntry.footXFrac;
  }
  const frontEntry = imageCache.get(getUnitFigureUrl(defId, false));
  return frontEntry?.footXFrac ?? 0.5;
}
