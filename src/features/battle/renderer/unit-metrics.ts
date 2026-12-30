// Per-unit sprite sizing, foot-plant tuning, Watchtower grounding offsets, and animation pose state.
import { TERRAIN } from '@/domain/terrain';
import type { UnitFacing } from '@/domain/types';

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
  return terrainType === TERRAIN.TOWER ? -hh * 1.56 : 0;
}

export function getUnitSpriteSizeScale(defId: number, defSize: number, isBoss: boolean): number {
  const base = defSize >= 2 ? 2.9 : defSize === 1 || isBoss ? 2.5 : 2.15;
  const tune = UNIT_SPRITE_TUNE[defId];
  return tune ? base * tune.scale : base;
}

export function getUnitFootDrop(defId: number, isFlying: boolean): number {
  return UNIT_SPRITE_TUNE[defId]?.footDrop ?? (isFlying ? 0 : 0.045);
}

export interface UnitAnimPose {
  walkFrac?: number;
  lungeX?: number;
  lungeY?: number;
  facing?: UnitFacing;
  standOffsetY?: number;
  onTower?: boolean;
}
