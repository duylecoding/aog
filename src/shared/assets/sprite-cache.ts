import { SPRITE_CATALOG } from './sprite-manifest';

interface CachedImage {
  img: HTMLImageElement;
  status: 'loading' | 'loaded' | 'error';
}

const imageCache = new Map<string, CachedImage>();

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
