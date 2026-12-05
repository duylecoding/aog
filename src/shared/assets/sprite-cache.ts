import { SPRITE_CATALOG } from './sprite-manifest';

interface CachedImage {
  img: HTMLImageElement;
  status: 'loading' | 'loaded' | 'error';
  footFrac?: number;
}

const imageCache = new Map<string, CachedImage>();
let probeCanvas: HTMLCanvasElement | null = null;

function measureFootFrac(img: HTMLImageElement): number {
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  if (w <= 0 || h <= 0 || typeof document === 'undefined') return 0.9;
  try {
    if (!probeCanvas) probeCanvas = document.createElement('canvas');
    probeCanvas.width = w;
    probeCanvas.height = h;
    const ctx = probeCanvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) return 0.9;
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0);
    const data = ctx.getImageData(0, 0, w, h).data;
    for (let y = h - 1; y >= 0; y--) {
      const rowStart = y * w * 4;
      for (let x = 0; x < w; x++) {
        if (data[rowStart + x * 4 + 3] > 20) {
          return (y + 1) / h;
        }
      }
    }
  } catch {
    return 0.9;
  }
  return 0.9;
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
      entry.footFrac = measureFootFrac(img);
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
  return `./assets/units/u_${safeId}${suffix}.png?v=posed4`;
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
