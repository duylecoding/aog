/**
 * Selected Armies of Gielinor trinkets, spells, and equipment IDs from client.jar (fq.f).
 */
export const TRINKET = {
  NONE: -1,
  MAGICAL_WAVE: 3,
  MAGICAL_BARRAGE: 6,
  MANA_BURST: 9,
  WADERS: 12,
  STRENGTH_M: 15,
  STRENGTH_L: 16,
  RAISE_SOLDIER: 23,
  SPIRITUAL_SHIELD: 25,
  GRAPPLING_HOOK: 28,
  TELE_SHIFT: 34,
  TELEPORT: 35,
  SHRINE_SARADOMIN: 37,
  SHRINE_ZAMORAK: 38,
  SHRINE_GUTHIX: 39,
  SHRINE_SEREN: 40,
  SHRINE_BANDOS: 41,
  SHRINE_MENAPHOS: 42,
  FORTIFY: 43,
  BRIDGER: 44,
  DRACONIC_CHANT: 45,
  REJUVENATE: 46,
  FIREBALL: 47,
  FIRE_SHOWER: 49,
  FIRE_RAIN: 52,
  FIRESTORM: 53,
  HEALING_WAVE: 57,
  HEALING_AURA: 63,
  POISON: 68,
  RING_OF_LIFE: 69,
  STEEL_PLATE: 71,
  MITHRIL_PLATE: 72,
  ADAMANT_PLATE: 73,
  MYSTIC_ROBES: 79,
  INFINITY_ROBES: 81,
  HEAVY_DHIDE: 84,
  WINGED_DHIDE: 85,
  PLATE_RUNE: 87,
  TRIMMED_RUNE: 88,
  BLESSED_RUNE: 89,
  SHADOW_ARMOUR: 93,
  DEFENDER: 94,
  LONGSWORD: 95,
  TWO_HANDED_SWORD: 96,
  BRUTAL_ARROWS: 99,
  STONE_ARMOUR: 103,
  GRANITE_ARMOUR: 104,
  POISONED_BLADE: 105,
  SCABARITE_HAT: 107,
  FLAG: 108,
  SPEED_BOOST: 109,
  BOOTS_OF_ELIDINIS: 110,
  EARTHQUAKE: 114,
  EGG_SAC: 115,
  CHARCOAL: 116,
  PHARMAKOS_BERRIES: 117,
  EYE_DROPS: 118,
  VAMPYRIC_BLOOD: 120,
  ENTANGLE: 123,
  LONGBOW: 124,
  INFINITY_HAT: 125,
  RAZORED_TALONS: 133,
  POISONED_TALONS: 134,
};

export const UNIT_FLAGS = {
  NONE: 0,
  OBJECTIVE: 1,       // Enemy: kill to win; Player/Ally: must survive
  NAMED: 4,           // Custom boss/hero name displayed
  GUARD: 8,           // Stationary / defensive AI posture
  CUSTOM_STR: 16,     // Uses custom str/HP value
  GUARDIAN: 32,       // Optional neutral lair boss (bounty + army blessing on kill)
};

export const MOD_FLAGS = {
  NONE: 0,
  OBJECTIVE: 1,       // Capture tile to win
  NAMED: 4,           // Named tile/fortress
  BONES: 8,           // Pre-placed battlefield Bones
  LOCKED: 8,          // Portal locked
  PERMANENT: 16,      // Uncapturable / permanent structure
};

export const MISSION_FLAGS = {
  STANDARD: 0,
  FOG_OF_WAR: 1,
  FIXED_ARMY: 2,      // No summoning (tactical puzzle!)
};
