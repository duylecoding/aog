export interface SpriteAssetEntry {
  readonly url: string;
  readonly width: number;
  readonly height: number;
  readonly frames: number;
  readonly description: string;
  readonly frameUrl?: (frame: number) => string;
}

export interface BgAssetEntry {
  readonly url: string;
  readonly width: number;
  readonly height: number;
  readonly label: string;
}

export interface CampaignRegionMapEntry {
  readonly url: string;
  readonly maskUrl: string;
  readonly width: number;
  readonly height: number;
  readonly label: string;
}

export const MENU_BG_URL = './assets/bg_25.jpg' as const;

export const CAMPAIGN_OVERWORLD_MAPS: Record<string, string> = {
  zamorak: './assets/sprites/g71_f1_0.png',
  saradomin: './assets/sprites/g71_f11_0.png',
  guthix: './assets/sprites/g71_f14_0.png',
  bandos: './assets/bandos_overworld.jpg',
};

export const CAMPAIGN_REGION_MAPS = {
  zamorak: {
    url: './assets/bg_4.jpg',
    maskUrl: './assets/sprites/g71_f9_0.png',
    width: 236,
    height: 200,
    label: 'Morytania & Eastern Wastes (Zamorak)',
  },
  saradomin: {
    url: './assets/bg_5.jpg',
    maskUrl: './assets/sprites/g71_f18_0.png',
    width: 236,
    height: 200,
    label: 'Misthalin & Asgarnia (Saradomin)',
  },
  guthix: {
    url: './assets/bg_6.jpg',
    maskUrl: './assets/sprites/g71_f5_0.png',
    width: 236,
    height: 200,
    label: 'Fremennik & Central Lands (Guthix)',
  },
} as const satisfies Record<string, CampaignRegionMapEntry>;

export const BIOME_BACKDROPS = {
  0: { url: './assets/bg_0.jpg', width: 640, height: 480, label: 'Grasslands' },
  2: { url: './assets/bg_2.jpg', width: 640, height: 480, label: 'Swamp' },
  3: { url: './assets/bg_3.jpg', width: 640, height: 480, label: 'Volcanic Wasteland' },
  13: { url: './assets/bg_13.jpg', width: 640, height: 480, label: 'Desert' },
  14: { url: './assets/bg_14.jpg', width: 640, height: 480, label: 'Snow Tundra' },
} as const satisfies Record<number, BgAssetEntry>;

const MURAL_WIDTHS: readonly number[] = [
  257, 257, 256, 257, 257, 257, 257, 256,
  257, 257, 257, 257, 256, 257, 256, 257,
];

export const INTRO_MURAL_STRIPS: readonly BgAssetEntry[] = MURAL_WIDTHS.map((width, idx) => {
  const id = 32 + idx;
  return {
    url: `./assets/bg_${id}.jpg`,
    width,
    height: 480,
    label: `Intro Mural Strip ${idx + 1}`,
  };
});

export const SPRITE_CATALOG = {
  mainLogo: {
    url: './assets/sprites/g0_f81_0.png',
    width: 307,
    height: 235,
    frames: 1,
    description: 'Armies of Gielinor shield & crossed-swords crest logo',
  },
  compactLogo: {
    url: './assets/sprites/g0_f135_0.png',
    width: 202,
    height: 90,
    frames: 1,
    description: 'Armies of Gielinor compact gold title plate',
  },
  combatTriangleStrip: {
    url: './assets/sprites/g0_f9_0.png',
    width: 305,
    height: 67,
    frames: 1,
    description: 'Combat triangle medallion strip',
  },
  compassRing: {
    url: './assets/sprites/g0_f39_0.png',
    width: 160,
    height: 160,
    frames: 1,
    description: 'Silver circular crest / compass ring frame',
  },
  parchmentCard: {
    url: './assets/sprites/g0_f142_0.png',
    width: 253,
    height: 247,
    frames: 1,
    description: 'Weathered parchment card with drop shadow',
  },
  parchmentCardRotated: {
    url: './assets/sprites/g0_f141_0.png',
    width: 420,
    height: 420,
    frames: 1,
    description: 'Diagonal weathered parchment card with drop shadow',
  },
  tutorialBanner: {
    url: './assets/sprites/g0_f150_0.png',
    width: 622,
    height: 196,
    frames: 5,
    description: 'How-to-play annotated battlefield frames',
    frameUrl: (frame: number) => `./assets/sprites/g0_f150_${frame}.png`,
  },
  tutorialPreview: {
    url: './assets/sprites/g0_f119_0.png',
    width: 225,
    height: 98,
    frames: 1,
    description: 'Isometric battlefield preview thumbnail',
  },
  orbGuthix: {
    url: './assets/sprites/g71_f3_0.png',
    width: 40,
    height: 40,
    frames: 1,
    description: 'Guthix rune orb icon',
  },
  orbZamorak: {
    url: './assets/sprites/g71_f16_0.png',
    width: 40,
    height: 40,
    frames: 1,
    description: 'Zamorak rune orb icon',
  },
  orbSaradomin: {
    url: './assets/sprites/g71_f17_0.png',
    width: 40,
    height: 40,
    frames: 1,
    description: 'Saradomin rune orb icon',
  },
  orbNeutral: {
    url: './assets/sprites/g0_f82_0.png',
    width: 40,
    height: 40,
    frames: 1,
    description: 'Neutral silver sphere orb',
  },
  orbRevealEye: {
    url: './assets/sprites/g0_f57_0.png',
    width: 40,
    height: 40,
    frames: 1,
    description: 'Red eye / reveal power orb',
  },
  turnSunMoon: {
    url: './assets/sprites/g0_f22_0.png',
    width: 24,
    height: 24,
    frames: 4,
    description: 'Day/night turn indicator icons',
    frameUrl: (frame: number) => `./assets/sprites/g0_f22_${frame}.png`,
  },
  unitSlotFrame: {
    url: './assets/sprites/g0_f68_0.png',
    width: 39,
    height: 39,
    frames: 1,
    description: 'Beveled stone unit slot frame',
  },
  funorbOrbs: {
    url: './assets/sprites/a01_g15_f3_0.png',
    width: 324,
    height: 84,
    frames: 1,
    description: 'FunOrb reward, trophy, and chat orb medallions',
  },
  unitIcons: {
    url: './assets/sprites/g0_f84_0.png',
    width: 40,
    height: 40,
    frames: 75,
    description: '40x40 unit portrait icon frames',
    frameUrl: (frame: number) => `./assets/sprites/g0_f84_${frame}.png`,
  },
  abilityOrbs: {
    url: './assets/sprites/g0_f146_0.png',
    width: 40,
    height: 40,
    frames: 171,
    description: '40x40 special ability & UI orb frames',
    frameUrl: (frame: number) => `./assets/sprites/g0_f146_${frame}.png`,
  },
  trinketPedestals: {
    url: './assets/sprites/g0_f45_0.png',
    width: 128,
    height: 128,
    frames: 56,
    description: '128x128 achievement & trinket pedestal frames',
    frameUrl: (frame: number) => `./assets/sprites/g0_f45_${frame}.png`,
  },
  statusIcons: {
    url: './assets/sprites/g0_f25_0.png',
    width: 30,
    height: 30,
    frames: 23,
    description: '30x30 combat & status effect icons',
    frameUrl: (frame: number) => `./assets/sprites/g0_f25_${frame}.png`,
  },
  siegeIcons: {
    url: './assets/sprites/g0_f26_0.png',
    width: 40,
    height: 40,
    frames: 5,
    description: '40x40 siege & special weapon icons',
    frameUrl: (frame: number) => `./assets/sprites/g0_f26_${frame}.png`,
  },
} as const satisfies Record<string, SpriteAssetEntry>;

/**
 * Exact trinketId -> g0_f146 orb frame mapping extracted from Jagex client.jar (uc.d[id][2]).
 */
const TRINKET_ICON_FRAMES: readonly number[] = [
  72, 73, 74, 75, 76, 77, 78, 97, 98, 99, 100, 101, 49, 113, 114, 115, 116, 117,
  118, 119, 120, 121, 122, 109, 110, 107, 108, 112, 52, 123, 124, 125, 126, 127,
  79, 80, 88, 90, 91, 92, 93, 94, 95, 111, 106, 96, 134, 81, 84, 82, 85, 83, 86,
  87, 54, 55, 56, 57, 58, 59, 60, 63, 66, 64, 67, 65, 68, 69, 71, 51, 0, 1, 2, 3,
  4, 5, 6, 7, 9, 10, 11, 12, 13, 14, 15, 16, 22, 23, 24, 25, 18, 19, 20, 21, 26,
  27, 28, 30, 31, 32, 39, 40, 41, 8, 17, 29, 33, 42, 53, 89, 50, 102, 103, 104,
  105, 128, 129, 130, 131, 132, 133, 61, 62, 70, 34, 43, 48, 44, 45, 46, 47, 35,
  36, 37, 38,
];

/** Returns the authentic 40x40 Jagex spell/potion/trinket orb icon URL for a trinket ID. */
export function getTrinketIconUrl(trinketId: number): string {
  const mapped = TRINKET_ICON_FRAMES[trinketId];
  const frame = mapped !== undefined
    ? mapped
    : Math.max(0, Math.min(SPRITE_CATALOG.abilityOrbs.frames - 1, trinketId));
  return SPRITE_CATALOG.abilityOrbs.frameUrl(frame);
}
