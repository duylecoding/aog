// Shared terrain, minimap, and faction flag color palettes for the battle renderer and HUD.
import { GOD_ID } from '@/domain/constants';
import { TERRAIN, THEMES } from '@/domain/terrain';

export const MINIMAP_THEME_COLORS: Record<number, string> = {
  [THEMES.PLAINS]: '#5a7833',
  [THEMES.DESERT]: '#bfa062',
  [THEMES.BURNT]: '#3a3430',
  [THEMES.SWAMP]: '#465836',
  [THEMES.ICE]: '#b9cedc',
};

export const MINIMAP_TERRAIN_COLORS: Record<number, string> = {
  [TERRAIN.TRACK]: '#9b917d',
  [TERRAIN.MOUNTAIN]: '#7b8088',
  [TERRAIN.FOREST]: '#294c1f',
  [TERRAIN.RIVER]: '#2b78b5',
  [TERRAIN.SWAMP]: '#3f5234',
  [TERRAIN.SEA]: '#1d568a',
  [TERRAIN.PORTAL]: '#a8adb8',
  [TERRAIN.VILLAGE]: '#d9b24c',
  [TERRAIN.TOWER]: '#a4acb8',
  [TERRAIN.BRIDGE]: '#ae8752',
  [TERRAIN.TEMP_PORTAL]: '#4fe8d8',
  [TERRAIN.WALL]: '#5c5850',
  [TERRAIN.DESTROYED_WALL]: '#7d7567',
  [TERRAIN.TEMPLE]: '#f5d96e',
  [TERRAIN.STANDING_STONE]: '#969696',
};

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
const GOD_FLAG_PALETTES: Partial<Record<number, string[]>> = {
  [GOD_ID.ZAMORAK]: ['#e54d4d', '#4ca2ff', '#52c46c', '#e6b84c', '#b774f2'],
  [GOD_ID.GUTHIX]: ['#4cc970', '#e04f4f', '#4ca2ff', '#e6b84c', '#b774f2'],
  [GOD_ID.BANDOS]: ['#e5a034', '#9ba3ae', '#52c46c', '#4ca2ff', '#b774f2'],
};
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

const MIRROR_NEUTRAL_COLOR = '#9ba3ae';

function inferGodColorFromName(factionName?: string): string | null {
  if (!factionName) return null;
  if (/guardian|wilderness/i.test(factionName)) return '#d8c79e';
  if (/armadyl|eyrie|aviansie/i.test(factionName)) return '#b774f2';
  if (/saradomin|white knight|citadel/i.test(factionName)) return '#4ca2ff';
  if (/zamorak|barrows|zemouregal|tzhaar|dragonkin/i.test(factionName)) return '#e04f4f';
  if (/guthix|black guard|gnome|ape atoll|waterbirth|druid/i.test(factionName)) return '#52c46c';
  if (/seren|isafdar|elf|elven/i.test(factionName)) return '#5fd4de';
  if (/menaphos|kalphite|kharidian/i.test(factionName)) return '#e6b84c';
  if (/bandos|goblin|ogre|ork|hobgoblin/i.test(factionName)) return '#e5a034';
  return null;
}

export function getFactionFlagColor(
  owner: number, godId: number, isAlly?: boolean, playerColorOverride?: string, factionName?: string,
): string {
  const palette = GOD_FLAG_PALETTES[godId] ?? FACTION_FLAGS;
  const playerCol = playerColorOverride ?? palette[0];
  if (owner === 0) return playerCol;
  if (owner > 0 && isAlly) return ALLIED_NPC_COLOR;
  const inferred = inferGodColorFromName(factionName);
  if (inferred) {
    return inferred.toLowerCase() === playerCol.toLowerCase() ? MIRROR_NEUTRAL_COLOR : inferred;
  }
  return palette[((owner % palette.length) + palette.length) % palette.length];
}

export function getFactionColor(
  owner: number, godId: number, playerColorOverride?: string, isAlly?: boolean, factionName?: string,
): string {
  return getFactionFlagColor(owner, godId, isAlly, playerColorOverride, factionName);
}
