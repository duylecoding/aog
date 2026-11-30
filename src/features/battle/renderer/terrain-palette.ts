import { GOD_ID } from '@/domain/constants';
import { THEMES } from '@/domain/terrain';

export const BIOME_GROUND_FID: Record<number, number> = {
  [THEMES.PLAINS]: 89,
  [THEMES.DESERT]: 90,
  [THEMES.BURNT]: 104,
  [THEMES.SWAMP]: 152,
  [THEMES.ICE]: 88,
};

export const BIOME_PROP_FID: Record<number, number> = {
  [THEMES.PLAINS]: 91,
  [THEMES.DESERT]: 99,
  [THEMES.BURNT]: 105,
  [THEMES.SWAMP]: 153,
  [THEMES.ICE]: 95,
};

export const FALLBACK_COLORS: Record<number, string> = {
  [THEMES.PLAINS]: '#4c531f',
  [THEMES.DESERT]: '#b5975c',
  [THEMES.BURNT]: '#2e2b29',
  [THEMES.SWAMP]: '#425236',
  [THEMES.ICE]: '#b8cddb',
};

const FACTION_FLAGS = ['#4ca2ff', '#e04f4f', '#52c46c', '#e6b84c', '#b774f2'];
const ALLIED_NPC_COLOR = '#4fd4e8';

export interface MapGridRef {
  w: number;
  h: number;
  terrain: number[];
}

export function tileAt(grid: MapGridRef, x: number, y: number): number {
  if (x < 0 || y < 0 || x >= grid.w || y >= grid.h) return -1;
  return grid.terrain[y * grid.w + x];
}

export function getFactionColor(
  owner: number, godId: number, playerColorOverride?: string, isAlly?: boolean,
): string {
  if (owner === 0) {
    if (playerColorOverride) return playerColorOverride;
    if (godId === GOD_ID.SARADOMIN) return '#4ca2ff';
    if (godId === GOD_ID.ZAMORAK) return '#e54d4d';
    if (godId === GOD_ID.GUTHIX) return '#4cc970';
    if (godId === GOD_ID.BANDOS) return '#e5a034';
    return '#4ca2ff';
  }
  if (isAlly) return ALLIED_NPC_COLOR;
  if (owner === 1 && godId === GOD_ID.ZAMORAK && !playerColorOverride) return '#4ca2ff';
  if (owner === 2 && godId === GOD_ID.GUTHIX && !playerColorOverride) return '#e04f4f';
  return FACTION_FLAGS[owner % FACTION_FLAGS.length];
}
