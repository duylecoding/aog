/**
 * Centralized domain constants — eliminates magic unit IDs, ability IDs, bitmask flags,
 * combat multipliers, and canvas overlay colors across engine, AI, and renderer slices.
 */

export const GOD_ID = {
  NEUTRAL: -1,
  SARADOMIN: 0,
  ZAMORAK: 1,
  GUTHIX: 2,
  SEREN: 3,
  BANDOS: 4,
  MENAPHOS: 5,
} as const;

export const PLAYABLE_GOD_IDS = [
  GOD_ID.SARADOMIN,
  GOD_ID.ZAMORAK,
  GOD_ID.GUTHIX,
  GOD_ID.SEREN,
  GOD_ID.BANDOS,
  GOD_ID.MENAPHOS,
] as const;

/** Named special unit definition IDs referenced by game mechanics */
export const UNIT_ID = {
  BARBARIAN: 0,
  RED_DRAGON: 4,
  DAGANNOTH: 6,
  PORTAL_MAGE: 7,
  PALADIN: 8,
  MONK: 10,
  SARADOMIN_MAGE: 11,
  SARADOMIN_RANGER: 16,
  PRIEST: 17,
  SKELETON: 20,
  NECROMANCER: 21,
  ZAMORAK_MAGE: 22,
  SEA_SLUG: 27,
  VYREWATCH: 28,
  PYRELORD: 29,
  DRUID: 32,
  DWARF_CANNON: 34,
  JADE_VINE: 39,
  ELF_SONGSTRESS: 43,
  SHADOW_CREATURE: 51,
  GOBLIN: 52,
  GOBLIN_HIGH_PRIEST: 53,
  OGRE: 54,
  HOBGOBLIN: 57,
  OGRE_SHAMAN: 58,
  CYCLOPS: 59,
  ORK: 60,
  OURG: 62,
  MUMMY: 65,
  ELEMENTAL_OF_ELIDINIS: 73,
  KING_BLACK_DRAGON: 74,
  DWARF_CANNON_DEPLOYED: 75,
  BLUE_DRAGON: 81,
  DHAROK: 83,
  GUTHAN: 84,
  VERAC: 87,
  ZEMOUREGAL: 88,
} as const;

/** Named unit ability IDs */
export const ABILITY_ID = {
  NONE: -1,
  HEAL_AND_BURY: 0,
  NATURES_MIGHT: 1,
  REANIMATE_DEAD: 2,
  CONFUSE_AURA: 3,
  BOULDER_SMASH: 4,
  BATTLE_HYMN: 5,
  DESERT_SWARM: 6,
  SHADOW_CLOAK: 7,
  ROOT_SNARE: 8,
  BRAINWASH: 9,
  ANTI_AIR_SPEAR: 10,
  DRAGONFIRE: 11,
  EARTHSHAKER: 12,
  INFERNO: 13,
  ROOT_MEND: 14,
  TIDAL_GRACE: 15,
  SMOKE_CLOUD: 16,
  CHITIN_ARMOR: 17,
  UNDEAD_DECAY: 18,
  CAPTURE: 19,
  AMPHIBIOUS: 20,
  SPINED_VOLLEY: 21,
  DIVINE_GRACE: 22,
} as const;

/** Authentic AoG support units (Monk, Priest, Druid, Necromancer, Elf Songstress, Goblin High Priest) trigger their abilities passively at turn start or via aura. */
export const HEAL_SUPPORT_ABILITIES = new Set<number>();

export const CURSE_SUPPORT_ABILITIES = new Set<number>();

/** Bitmask capability flags stored on `UnitDef.flags` */
export const UNIT_CAPABILITY = {
  CAPTURES_STRUCTURES: 512,
  ANTI_AIR: 2048,
  AMPHIBIOUS: 4096,
} as const;

/** Bitmask flags stored on `TileMod.mf` */
export const MOD_FLAGS = {
  NONE: 0,
  OBJECTIVE: 1,
  NAMED: 4,
  BONES: 8,
  LOCKED: 8,
  PERMANENT: 16,
} as const;

/** Core Armies of Gielinor combat & economy tuning constants */
export const GAME_RULES = {
  BASE_MANA_INCOME: 25,
  STARTING_MANA: 150,
  STARTING_GOD_POWER: 25,
  MAX_GOD_POWER: 100,
  MAX_FACTION_RANK: 5,
  RAISE_SKELETON_COST: 50,
  RAISE_SKELETON_COOLDOWN: 2,
  TEMP_PORTAL_COOLDOWN: 2,
  SMOKE_CLOUD_COOLDOWN: 2,
  SMOKE_DURATION: 2,
  PARALYZE_COOLDOWN: 2,
  CYCLOPS_PARALYZE_RANGE: 2,
  POISON_TICK_DMG: 2,
  CURSE_ATTACK_PENALTY: 0.2,
  SPIRITUAL_SHIELD_REDUCTION: 0.4,
  SPEED_BOOST_BONUS: 2,
  STRONG_MATCHUP_PCT: 0.9,
  NEUTRAL_MATCHUP_PCT: 0.5,
  WEAK_MATCHUP_PCT: 0.25,
  COUNTER_DAMAGE_SCALE: 0.72,
  BLESS_ATTACK_BONUS: 0.2,
  DHAROK_MAX_BERSERK_BONUS: 0.6,
  CHITIN_DAMAGE_REDUCTION: 0.15,
  LIFE_DRAIN_RATIO: 0.3,
  SPLASH_DAMAGE_RATIO: 0.2,
  STRUCTURE_REGEN_HP: 2,
  UNOWNED_PORTAL_DAMAGE: 5,
  ENT_REGEN_HP: 4,
  TIDAL_GRACE_HEAL_HP: 3,
  MONK_HEAL_HP: 3,
  PRIEST_HEAL_HP: 2,
  DRUID_BUFF_STR: 5,
  SUPPORT_HEAL_HP: 7,
  CONFUSE_AURA_RANGE: 2,
  SUPPORT_ABILITY_RANGE: 2,
  MOVE_COST_SCALE: 3,
} as const;

/** Semantic canvas overlay colors for tactical battlefield rendering */
export const OVERLAY_COLORS = {
  FOG_FILL: 'rgba(8, 10, 14, 0.62)',
  WALK_FILL: 'rgba(56, 224, 118, 0.36)',
  WALK_STROKE: 'rgba(134, 255, 174, 0.92)',
  ENEMY_MOVE_FILL: 'rgba(255, 168, 48, 0.30)',
  ENEMY_MOVE_STROKE: 'rgba(255, 204, 102, 0.88)',
  ENEMY_ATTACK_FILL: 'rgba(235, 58, 68, 0.24)',
  ENEMY_ATTACK_STROKE: 'rgba(255, 110, 118, 0.78)',
  RANGE_HOVER_FILL: 'rgba(244, 67, 54, 0.34)',
  RANGE_HOVER_STROKE: 'rgba(255, 130, 118, 0.95)',
  RANGE_IDLE_FILL: 'rgba(235, 72, 62, 0.28)',
  RANGE_IDLE_STROKE: 'rgba(255, 122, 108, 0.72)',
  DEADZONE_FILL: 'rgba(20, 24, 34, 0.26)',
  DEADZONE_STROKE: 'rgba(180, 190, 210, 0.42)',
  HOVER_STROKE: '#ffe56b',
  SIGHTLINE_STROKE: 'rgba(255, 112, 96, 0.92)',
} as const;
