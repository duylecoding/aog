/**
 * Armies of Gielinor terrain types, movement costs (gm.h), and defense multipliers (ri.c).
 */
export const TERRAIN = {
  OPEN: 0,
  TRACK: 1,
  MOUNTAIN: 2,
  FOREST: 3,
  RIVER: 4,
  SWAMP: 5,
  SEA: 6,
  PORTAL: 7,
  VILLAGE: 8,
  TOWER: 9,
  BRIDGE: 10,
  TEMP_PORTAL: 11,
  WALL: 12,
  DESTROYED_WALL: 13,
  TEMPLE: 14,
  STANDING_STONE: 15,
};

export const THEMES = {
  PLAINS: 0,
  DESERT: 1,
  BURNT: 2,
  SWAMP: 3,
  ICE: 4,
};

// Damage taken percentage (from ri.c): lower = stronger defense
export const TERRAIN_DAMAGE_PCT = [
  100, 100, 60, 80, 90, 90, 100, 100, 80, 70, 100, 100, 90, 100, 70, 90,
];

// Movement cost per tile (unit moves = speed * 3) from gm.h; -1 = impassable
export const MOVE_COSTS = [
  [3, 2, -1, 6,  9, 9, -1, 3, 3, 3, 2, 3, -1, 3, 3, -1], // 0: Skirmish
  [3, 2, -1, 6, -1, 9, -1, 3, 3, 3, 2, 3, -1, 3, 3, -1], // 1: Melee
  [3, 2, -1, 6, -1, 9, -1, 3, 3, 3, 2, 3, -1, 3, 3, -1], // 2: Ranged
  [3, 2, -1, 6, -1, 9, -1, 3, 3, 3, 2, 3, -1, 3, 3, -1], // 3: Mage
  [3, 3,  3, 3,  3, 3,  3, 3, 3, 3, 3, 3,  3, 3, 3,  3], // 4: Flying
  [3, 2, -1, 6, -1, 9, -1, 3, 3, 3, 2, 3, -1, 3, 3, -1], // 5: Support
  [3, 3, -1, 3, -1, 3, -1, 3, 3, 3, 3, 3, -1, 3, 3, -1], // 6: Static
  [3, 3, -1, 3,  3, 3, -1, 3, 3, 3, 3, 3, -1, 3, 3, -1], // 7: Titan
];

export const CAPTURABLE_TERRAINS = new Set([
  TERRAIN.PORTAL, TERRAIN.VILLAGE, TERRAIN.TOWER, TERRAIN.TEMPLE,
]);

export function getMoveCost(unit, terrainType) {
  const base = MOVE_COSTS[unit.role]?.[terrainType] ?? -1;
  // Amphibious flag (4096) allows crossing rivers & sea
  if (base < 0 && (unit.flags & 4096) && (terrainType === TERRAIN.RIVER || terrainType === TERRAIN.SEA)) {
    return 3;
  }
  // Guthix units move freely through forest
  if (unit.god === 2 && terrainType === TERRAIN.FOREST) return 3;
  return base;
}
