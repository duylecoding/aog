import { ABILITY_ID, GOD_ID, UNIT_CAPABILITY } from './constants';
import type { UnitDef } from './types';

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
} as const;

export const THEMES = {
  PLAINS: 0,
  DESERT: 1,
  BURNT: 2,
  SWAMP: 3,
  ICE: 4,
} as const;

export const TERRAIN_NAMES: Record<number, string> = {
  0: 'Open Plains',
  1: 'Stone Road',
  2: 'Mountain',
  3: 'Forest',
  4: 'River',
  5: 'Swamp',
  6: 'Deep Sea',
  7: 'Summoning Portal',
  8: 'Village',
  9: 'Watchtower',
  10: 'Bridge',
  11: 'Temp Portal',
  12: 'Fortress Wall',
  13: 'Breached Wall',
  14: 'Temple',
  15: 'Standing Stone',
};

// Lower = stronger defense (Villages/Portals +25% def, Watchtowers/Temples +35% def, Mountains +40% def)
export const TERRAIN_DAMAGE_PCT = [
  100, 100, 60, 80, 90, 90, 100, 75, 75, 65, 100, 85, 90, 100, 65, 90,
];

// Movement cost per tile (budget = unit.speed * 3); -1 = impassable
export const MOVE_COSTS: number[][] = [
  [3, 2, -1, 6,  9, 9, -1, 3, 3, 3, 2, 3, -1, 3, 3, -1], // 0: Skirmish
  [3, 2, -1, 6, -1, 9, -1, 3, 3, 3, 2, 3, -1, 3, 3, -1], // 1: Melee
  [3, 2, -1, 6, -1, 9, -1, 3, 3, 3, 2, 3, -1, 3, 3, -1], // 2: Ranged
  [3, 2, -1, 6, -1, 9, -1, 3, 3, 3, 2, 3, -1, 3, 3, -1], // 3: Mage
  [3, 3,  3, 3,  3, 3,  3, 3, 3, 3, 3, 3,  3, 3, 3,  3], // 4: Flying
  [3, 2, -1, 6, -1, 9, -1, 3, 3, 3, 2, 3, -1, 3, 3, -1], // 5: Support
  [3, 3, -1, 3, -1, 3, -1, 3, 3, 3, 3, 3, -1, 3, 3, -1], // 6: Static
  [3, 3, -1, 3,  3, 3, -1, 3, 3, 3, 3, 3, -1, 3, 3, -1], // 7: Titan
];

export const CAPTURABLE_TERRAINS = new Set<number>([
  TERRAIN.PORTAL,
  TERRAIN.TEMP_PORTAL,
  TERRAIN.VILLAGE,
  TERRAIN.TOWER,
  TERRAIN.TEMPLE,
]);

export function getTerrainDefenseBonusPct(terrainType: number): number {
  const dmgPct = TERRAIN_DAMAGE_PCT[terrainType] ?? 100;
  return Math.max(0, 100 - dmgPct);
}

export function getMoveCost(unit: UnitDef, terrainType: number, trinketId = -1): number {
  if (unit.abilityId === ABILITY_ID.EARTHSHAKER && terrainType === TERRAIN.MOUNTAIN) return 3;
  if (trinketId === 12 && (terrainType === TERRAIN.RIVER || terrainType === TERRAIN.SWAMP) && unit.role !== 6) return 3;
  if (trinketId === 28 && terrainType === TERRAIN.MOUNTAIN && unit.role !== 6) return 6;
  const base = MOVE_COSTS[unit.role]?.[terrainType] ?? -1;
  if (base < 0 && (unit.flags & UNIT_CAPABILITY.AMPHIBIOUS) !== 0 && (terrainType === TERRAIN.RIVER || terrainType === TERRAIN.SEA)) {
    return 3;
  }
  if (unit.god === GOD_ID.GUTHIX && terrainType === TERRAIN.FOREST) return 3;
  return base;
}

export function getTerrainIncome(terrainType: number): number {
  if (terrainType === TERRAIN.VILLAGE) return 50;
  if (terrainType === TERRAIN.PORTAL) return 75;
  if (terrainType === TERRAIN.TOWER) return 100;
  if (terrainType === TERRAIN.TEMPLE) return 100;
  return 0;
}

/** Authentic AoG structure capture defense HP (Barbarian Str 5 -> Village/Tower 2t, Portal 3t, Temple 4t). */
export function getStructureMaxHp(terrainType: number): number {
  if (terrainType === TERRAIN.VILLAGE || terrainType === TERRAIN.TEMP_PORTAL || terrainType === TERRAIN.TOWER) return 10;
  if (terrainType === TERRAIN.PORTAL) return 15;
  if (terrainType === TERRAIN.TEMPLE) return 20;
  return 0;
}
