import type { GodId } from './types';

export type TrinketCategory = 'spell' | 'potion' | 'item';
export type TrinketTargetMode = 'ally' | 'enemy' | 'tile' | 'self';

export interface TrinketDef {
  id: number;
  name: string;
  desc: string;
  category: TrinketCategory;
  turnUnlocked: number;
  targetMode?: TrinketTargetMode;
  effect?: string;
  shrineGodId?: GodId;
  atkBonusPct?: number;
  defBonusPct?: number;
  moveBonus?: number;
  power?: number;
  radius?: number;
  poisonOnHit?: boolean;
}

// Tuple: [name, category, turnUnlocked, targetMode, effect, desc, power?, radius?, atk?, def?, move?, shrineGod?, poison?]
type RawTrinket = [
  string, TrinketCategory, number, TrinketTargetMode | undefined, string | undefined, string,
  number?, number?, number?, number?, number?, GodId?, boolean?,
];

const RAW_TRINKETS: Record<number, RawTrinket> = {
  0:   ['Magical Bolt', 'spell', 1, 'enemy', 'magic_bolt', 'Deals 4 magic damage to an enemy unit.', 4],
  1:   ['Magical Blast', 'spell', 2, 'enemy', 'magic_bolt', 'Deals 6 magic damage to an enemy unit.', 6],
  2:   ['Magical Rush', 'spell', 2, 'enemy', 'magic_bolt', 'Deals 7 magic damage to an enemy unit.', 7],
  3:   ['Magical Wave', 'spell', 3, 'enemy', 'magic_bolt', 'Deals 8 magic damage to an enemy unit.', 8],
  4:   ['Magical Burst', 'spell', 3, 'enemy', 'magic_bolt', 'Deals 9 magic damage to an enemy unit.', 9],
  5:   ['Magical Blitz', 'spell', 4, 'enemy', 'magic_bolt', 'Deals 11 magic damage to an enemy unit.', 11],
  6:   ['Magical Barrage', 'spell', 4, 'enemy', 'magic_barrage', 'Deals 10 magic damage and 5 splash to adjacent foes.', 10, 1],
  7:   ['Mana Rush', 'spell', 1, 'self', 'mana_burst', 'Channel +100★ Mana immediately.', 100],
  8:   ['Mana Wave', 'spell', 2, 'self', 'mana_burst', 'Channel +150★ Mana immediately.', 150],
  9:   ['Mana Burst', 'spell', 2, 'self', 'mana_burst', 'Channel +200★ Mana immediately.', 200],
  10:  ['Mana Blitz', 'spell', 3, 'self', 'mana_burst', 'Channel +250★ Mana immediately.', 250],
  11:  ['Mana Barrage', 'spell', 4, 'self', 'mana_burst', 'Channel +300★ Mana immediately.', 300],
  12:  ['Waders', 'item', 1, 'ally', 'equip_item', '+1 movement and lets ground units cross rivers & swamps.', 0, 0, 0, 0, 1],
  13:  ['Strength XS', 'potion', 1, 'ally', 'str_m', 'Grants +2 bonus strength (decays -1/turn).', 2],
  14:  ['Strength S', 'potion', 1, 'ally', 'str_m', 'Grants +3 bonus strength (decays -1/turn).', 3],
  15:  ['Strength M', 'potion', 2, 'ally', 'str_m', 'Grants +5 bonus strength (decays -1/turn).', 5],
  16:  ['Strength L', 'potion', 3, 'ally', 'str_l', 'Grants +10 bonus strength (decays -1/turn).', 10],
  17:  ['Strength XL', 'potion', 4, 'ally', 'str_l', 'Grants +15 bonus strength (decays -1/turn).', 15],
  18:  ['Weakness XS', 'potion', 1, 'enemy', 'weakness', 'Curses target enemy and deals 1 damage.', 1],
  19:  ['Weakness S', 'potion', 1, 'enemy', 'weakness', 'Curses target enemy and deals 2 damage.', 2],
  20:  ['Weakness M', 'potion', 2, 'enemy', 'weakness', 'Curses target enemy and deals 3 damage.', 3],
  21:  ['Weakness L', 'potion', 3, 'enemy', 'weakness', 'Curses target enemy and deals 4 damage.', 4],
  22:  ['Weakness XL', 'potion', 4, 'enemy', 'weakness', 'Curses target enemy and deals 5 damage.', 5],
  23:  ['Raise Soldier', 'spell', 2, 'tile', 'raise_skeleton', 'Summons a ready Skeleton on an empty walkable tile.', 1],
  24:  ['Raise Army', 'spell', 4, 'tile', 'raise_skeleton', 'Summons up to 3 Skeletons on empty walkable tiles.', 3],
  25:  ['Spiritual Shield', 'spell', 2, 'ally', 'shield', 'Protects an ally with -40% incoming damage for 1 turn.', 0],
  26:  ['Spiritual Barrier', 'spell', 3, 'ally', 'shield', 'Protects allies in a 3×3 area with -40% incoming damage.', undefined, 1],
  27:  ['Revolt', 'spell', 3, 'enemy', 'revolt', 'Deals 6 damage and curses the enemy unit.', 6],
  28:  ['Grappling hook', 'item', 1, 'ally', 'equip_item', '+1 movement, +5% defense, and climbs mountains.', 0, 0, 0, 5, 1],
  29:  ['Clone 1', 'spell', 2, 'ally', 'clone', 'Conjures an illusion warrior beside the target ally.', 1],
  30:  ['Clone 2', 'spell', 3, 'ally', 'clone', 'Conjures illusion support and blesses the ally.', 1],
  31:  ['Clone 3', 'spell', 3, 'ally', 'clone', 'Conjures illusion support and empowers the ally.', 2],
  32:  ['Clone 4', 'spell', 4, 'ally', 'clone', 'Conjures illusion support with shield.', 2],
  33:  ['Clone 5', 'spell', 5, 'ally', 'clone', 'Conjures an empowered illusion guard.', 3],
  34:  ['Tele-shift', 'spell', 2, 'ally', 'teleport_short', 'Teleports an ally up to 3 tiles away.', 3],
  35:  ['Teleport', 'spell', 3, 'ally', 'teleport', 'Teleports an ally to any empty walkable tile on the map.', 99],
  36:  ['Mind Warp', 'spell', 3, 'enemy', 'mind_warp', 'Deals 5 damage, curses, and entangles the enemy for 1 turn.', 5],
  37:  ['Shrine of Saradomin', 'spell', 1, 'self', 'shrine', 'Raises your Saradomin Faction Rank by +1.', 1, 0, 0, 0, 0, 0],
  38:  ['Shrine of Zamorak', 'spell', 1, 'self', 'shrine', 'Raises your Zamorak Faction Rank by +1.', 1, 0, 0, 0, 0, 1],
  39:  ['Shrine of Guthix', 'spell', 1, 'self', 'shrine', 'Raises your Guthix Faction Rank by +1.', 1, 0, 0, 0, 0, 2],
  40:  ['Shrine of Seren', 'spell', 1, 'self', 'shrine', 'Raises your Seren Faction Rank by +1.', 1, 0, 0, 0, 0, 3],
  41:  ['Shrine of Bandos', 'spell', 1, 'self', 'shrine', 'Raises your Bandos Faction Rank by +1.', 1, 0, 0, 0, 0, 4],
  42:  ['Shrine of Menaphos', 'spell', 1, 'self', 'shrine', 'Raises your Menaphos Faction Rank by +1.', 1, 0, 0, 0, 0, 5],
  43:  ['Fortify', 'spell', 2, 'tile', 'fortify', 'Upgrades an owned Village into a Watchtower (+35% def, +1 range).', 1],
  44:  ['Bridger', 'spell', 1, 'tile', 'bridger', 'Builds a stone Bridge across a River tile.', 1],
  45:  ['Draconic Chant', 'spell', 3, 'self', 'draconic_chant', 'Blesses & grants +5 PWR to allied Dragons (or vanguard).', 5],
  46:  ['Rejuvenate', 'spell', 3, 'ally', 'rejuvenate', 'Refreshes an exhausted ally so it can move and act again.', 1],
  47:  ['Fireball', 'spell', 2, 'tile', 'fireball', 'Deals 6 fire damage to enemies in a 3×3 blast.', 6, 1],
  48:  ['Large fireball', 'spell', 3, 'tile', 'fireball', 'Deals 8 fire damage to enemies in a 3×3 blast.', 8, 1],
  49:  ['Fire Shower', 'spell', 3, 'tile', 'fire_shower', 'Rains fire for 9 damage to enemies in a 3×3 area.', 9, 1],
  50:  ['Greater Fire Shower', 'spell', 4, 'tile', 'fire_shower', 'Rains fire for 9 damage across a 5×5 area.', 9, 2],
  51:  ['Fire Rain', 'spell', 4, 'tile', 'fire_shower', 'Scorches enemies for 10 damage across a 5×5 area.', 10, 2],
  52:  ['Greater Fire Rain', 'spell', 5, 'tile', 'fire_shower', 'Scorches enemies for 11 damage across a 5×5 area.', 11, 2],
  53:  ['Firestorm', 'spell', 6, 'tile', 'firestorm', 'Cataclysmic 5×5 inferno dealing 13 damage to all foes.', 13, 2],
  54:  ['Healing Spark', 'spell', 1, 'ally', 'heal_single', 'Restores +4 HP and cures poison & curses on an ally.', 4],
  55:  ['Healing Ray', 'spell', 1, 'ally', 'heal_single', 'Restores +5 HP and cures poison & curses on an ally.', 5],
  56:  ['Healing Beam', 'spell', 2, 'ally', 'heal_single', 'Restores +6 HP and cures poison & curses on an ally.', 6],
  57:  ['Healing Wave', 'spell', 2, 'ally', 'heal_single', 'Restores +8 HP and cures poison & curses on an ally.', 8],
  58:  ['Healing Light', 'spell', 3, 'ally', 'heal_single', 'Restores +10 HP and cures poison & curses on an ally.', 10],
  59:  ['Healing Glare', 'spell', 3, 'ally', 'heal_single', 'Restores +11 HP and cures poison & curses on an ally.', 11],
  60:  ['Healing Blaze', 'spell', 4, 'ally', 'heal_single', 'Restores +13 HP and cures poison & curses on an ally.', 13],
  61:  ['Healing Glow', 'spell', 2, 'ally', 'heal_aoe', 'Restores +5 HP and cures allies in a 3×3 area.', 5, 1],
  62:  ['Greater Healing Glow', 'spell', 3, 'ally', 'heal_aoe', 'Restores +6 HP and cures allies in a 3×3 area.', 6, 1],
  63:  ['Healing Aura', 'spell', 3, 'ally', 'heal_aoe', 'Restores +7 HP and cures allies in a 3×3 area.', 7, 1],
  64:  ['Greater Healing Aura', 'spell', 4, 'ally', 'heal_aoe', 'Restores +8 HP and cures allies in a 5×5 area.', 8, 2],
  65:  ['Healing Radiance', 'spell', 4, 'ally', 'heal_aoe', 'Restores +10 HP and cures allies in a 5×5 area.', 10, 2],
  66:  ['Greater Healing Radiance', 'spell', 5, 'ally', 'heal_aoe', 'Restores +12 HP and cures allies in a 5×5 area.', 12, 2],
  67:  ['Healing Brilliance', 'spell', 6, 'ally', 'heal_aoe', 'Restores +15 HP and cures allies in a 5×5 area.', 15, 2],
  68:  ['Poison', 'spell', 2, 'enemy', 'poison', 'Poisons an enemy for 2 damage/turn until cured by Monk or Druid.', 2],
  69:  ['Ring of life', 'item', 1, 'ally', 'equip_item', '+15% defense against incoming strikes.', 0, 0, 0, 15],
  70:  ['Iron plate armour', 'item', 1, 'ally', 'equip_item', '+10% defense against incoming strikes.', 0, 0, 0, 10],
  71:  ['Steel plate armour', 'item', 1, 'ally', 'equip_item', '+15% defense against incoming strikes.', 0, 0, 0, 15],
  72:  ['Mithril plate armour', 'item', 2, 'ally', 'equip_item', '+20% defense against incoming strikes.', 0, 0, 0, 20],
  73:  ['Adamant plate armour', 'item', 2, 'ally', 'equip_item', '+25% defense against incoming strikes.', 0, 0, 0, 25],
  74:  ['Leather armour', 'item', 1, 'ally', 'equip_item', '+8% defense against incoming strikes.', 0, 0, 0, 8],
  75:  ['Hard leather armour', 'item', 1, 'ally', 'equip_item', '+12% defense against incoming strikes.', 0, 0, 0, 12],
  76:  ['Studded leather armour', 'item', 2, 'ally', 'equip_item', '+15% defense against incoming strikes.', 0, 0, 0, 15],
  77:  ['Snakeskin armour', 'item', 2, 'ally', 'equip_item', '+18% defense against incoming strikes.', 0, 0, 0, 18],
  78:  ['Wizard robes', 'item', 1, 'ally', 'equip_item', '+8% attack & +5% defense.', 0, 0, 8, 5],
  79:  ['Mystic robes', 'item', 2, 'ally', 'equip_item', '+12% attack & +8% defense.', 0, 0, 12, 8],
  80:  ['Enchanted robes', 'item', 2, 'ally', 'equip_item', '+15% attack & +12% defense.', 0, 0, 15, 12],
  81:  ['Infinity robes', 'item', 3, 'ally', 'equip_item', '+20% attack & +15% defense.', 0, 0, 20, 15],
  82:  ['Light dragonhide armour', 'item', 1, 'ally', 'equip_item', '+10% defense.', 0, 0, 0, 10],
  83:  ['Medium dragonhide armour', 'item', 2, 'ally', 'equip_item', '+14% defense.', 0, 0, 0, 14],
  84:  ['Heavy dragonhide armour', 'item', 2, 'ally', 'equip_item', '+18% defense.', 0, 0, 0, 18],
  85:  ['Winged dragonhide armour', 'item', 3, 'ally', 'equip_item', '+18% defense & +1 movement.', 0, 0, 0, 18, 1],
  86:  ['Chain rune armour', 'item', 2, 'ally', 'equip_item', '+20% defense against incoming strikes.', 0, 0, 0, 20],
  87:  ['Plate rune armour', 'item', 3, 'ally', 'equip_item', '+25% defense against incoming strikes.', 0, 0, 0, 25],
  88:  ['Trimmed rune armour', 'item', 3, 'ally', 'equip_item', '+25% defense & +5% attack.', 0, 0, 5, 25],
  89:  ['Blessed rune armour', 'item', 4, 'ally', 'equip_item', '+28% defense & +10% attack.', 0, 0, 10, 28],
  90:  ['Murky armour', 'item', 1, 'ally', 'equip_item', '+10% defense.', 0, 0, 0, 10],
  91:  ['Shrouded armour', 'item', 2, 'ally', 'equip_item', '+15% defense.', 0, 0, 0, 15],
  92:  ['Gloomy armour', 'item', 2, 'ally', 'equip_item', '+20% defense.', 0, 0, 0, 20],
  93:  ['Shadow armour', 'item', 3, 'ally', 'equip_item', '+25% defense against incoming strikes.', 0, 0, 0, 25],
  94:  ['Defender', 'item', 1, 'ally', 'equip_item', '+10% attack & +10% defense.', 0, 0, 10, 10],
  95:  ['Longsword', 'item', 1, 'ally', 'equip_item', '+15% attack damage.', 0, 0, 15],
  96:  ['Two-handed sword', 'item', 2, 'ally', 'equip_item', '+25% attack damage.', 0, 0, 25],
  97:  ['Hunting arrows', 'item', 1, 'ally', 'equip_item', '+10% attack damage.', 0, 0, 10],
  98:  ['Steel arrows', 'item', 2, 'ally', 'equip_item', '+15% attack damage.', 0, 0, 15],
  99:  ['Brutal arrows', 'item', 3, 'ally', 'equip_item', '+25% attack damage.', 0, 0, 25],
  100: ['Wizard hat', 'item', 1, 'ally', 'equip_item', '+8% attack damage.', 0, 0, 8],
  101: ['Mystic hat', 'item', 2, 'ally', 'equip_item', '+12% attack damage.', 0, 0, 12],
  102: ['Enchanted hat', 'item', 2, 'ally', 'equip_item', '+16% attack damage.', 0, 0, 16],
  103: ['Stone armour', 'item', 2, 'ally', 'equip_item', '+20% defense against incoming strikes.', 0, 0, 0, 20],
  104: ['Granite armour', 'item', 3, 'ally', 'equip_item', '+30% defense against incoming strikes.', 0, 0, 0, 30],
  105: ['Poisoned blade', 'item', 2, 'ally', 'equip_item', '+15% attack & inflicts Poison on hit.', 0, 0, 15, 0, 0, undefined, true],
  106: ['Poisoned arrows', 'item', 2, 'ally', 'equip_item', '+15% attack & inflicts Poison on hit.', 0, 0, 15, 0, 0, undefined, true],
  107: ['Scabarite hat', 'item', 2, 'ally', 'equip_item', '+15% attack & +10% defense.', 0, 0, 15, 10],
  108: ['Flag', 'item', 1, 'ally', 'equip_item', '+10% attack & +10% defense.', 0, 0, 10, 10],
  109: ['Speed Boost', 'potion', 2, 'ally', 'speed_boost', 'Grants +2 movement speed for this turn.', 2],
  110: ['Boots of Elidinis', 'item', 2, 'ally', 'equip_item', '+1 movement & +5% defense.', 0, 0, 0, 5, 1],
  111: ['Forestation', 'spell', 2, 'tile', 'forestation', 'Grows Forest cover (+20% def) across a 3×3 area.', 1, 1],
  112: ['Quagmire', 'spell', 2, 'tile', 'quagmire', 'Turns a 3×3 area into Swamp to slow enemy ground forces.', 1, 1],
  113: ['Flood', 'spell', 2, 'tile', 'flood', 'Floods an empty open tile into a River.', 1],
  114: ['Earthquake', 'spell', 3, 'tile', 'earthquake', 'Flattens Mountains in 3×3 to Plains & deals 4 dmg to foes.', 4, 1],
  115: ['Egg sac', 'item', 2, 'ally', 'equip_item', '+10% attack & +20% defense.', 0, 0, 10, 20],
  116: ['Charcoal', 'potion', 1, 'tile', 'fireball', 'Deals 4 fire damage to enemies in a 3×3 area.', 4, 1],
  117: ['Pharmakos berries', 'potion', 1, 'ally', 'cure_heal', 'Cures poison & curses and restores +6 HP.', 6],
  118: ['Eye drops', 'potion', 1, 'ally', 'cure_heal', 'Cures poison & curses and restores +5 HP.', 5],
  119: ['Crystal lozenge', 'potion', 2, 'ally', 'cure_heal', 'Cures poison & curses and restores +8 HP.', 8],
  120: ['Vampyric blood', 'potion', 2, 'ally', 'vampiric', 'Grants 30% life drain on attacks this turn.', 30],
  121: ['Bind', 'spell', 1, 'enemy', 'entangle', 'Roots an enemy in place for 1 turn (cannot move or attack).', 0],
  122: ['Snare', 'spell', 2, 'enemy', 'entangle', 'Deals 2 damage and roots an enemy for 1 turn.', 2],
  123: ['Entangle', 'spell', 3, 'enemy', 'entangle', 'Deals 3 damage and roots an enemy for 1 turn.', 3],
  124: ['Longbow', 'item', 2, 'ally', 'equip_item', '+20% attack damage.', 0, 0, 20],
  125: ['Infinity hat', 'item', 3, 'ally', 'equip_item', '+20% attack & +10% defense.', 0, 0, 20, 10],
  126: ['Swamp tar', 'potion', 1, 'enemy', 'entangle', 'Slows & roots target enemy for 1 turn.', 0],
  127: ['Bitumen', 'potion', 2, 'enemy', 'poison', 'Poisons target enemy (2 dmg/turn until cured).', 2],
  128: ['Potassium', 'potion', 2, 'tile', 'fireball', 'Alchemical blast dealing 6 fire damage in 3×3.', 6, 1],
  129: ['Magnesium', 'potion', 2, 'self', 'mana_burst', 'Flash reaction granting +150★ Mana.', 150],
  130: ['Sulphur', 'potion', 2, 'tile', 'fireball', 'Brimstone blast dealing 7 fire damage in 3×3.', 7, 1],
  131: ['Pointed talons', 'item', 1, 'ally', 'equip_item', '+10% attack damage.', 0, 0, 10],
  132: ['Sharpened talons', 'item', 2, 'ally', 'equip_item', '+15% attack damage.', 0, 0, 15],
  133: ['Razored talons', 'item', 3, 'ally', 'equip_item', '+25% attack damage.', 0, 0, 25],
  134: ['Poisoned talons', 'item', 2, 'ally', 'equip_item', '+15% attack & inflicts Poison on hit.', 0, 0, 15, 0, 0, undefined, true],
};

export const TRINKETS: Record<number, TrinketDef> = {
  [-1]: { id: -1, name: 'None', desc: 'No trinket equipped.', category: 'item', turnUnlocked: 1 },
  ...Object.fromEntries(
    Object.entries(RAW_TRINKETS).map(([k, r]) => {
      const id = Number(k);
      return [id, {
        id, name: r[0], category: r[1], turnUnlocked: r[2], targetMode: r[3], effect: r[4], desc: r[5],
        ...(r[6] !== undefined ? { power: r[6] } : {}),
        ...(r[7] !== undefined ? { radius: r[7] } : {}),
        ...(r[8] ? { atkBonusPct: r[8] } : {}),
        ...(r[9] ? { defBonusPct: r[9] } : {}),
        ...(r[10] ? { moveBonus: r[10] } : {}),
        ...(r[11] !== undefined ? { shrineGodId: r[11] } : {}),
        ...(r[12] ? { poisonOnHit: true } : {}),
      }];
    }),
  ),
};

export function getTrinket(id: number): TrinketDef | null {
  if (id < 0) return null;
  return TRINKETS[id] ?? { id, name: `Relic #${id}`, desc: '+10% combat prowess.', category: 'item', turnUnlocked: 1, targetMode: 'ally', effect: 'equip_item', atkBonusPct: 10 };
}

export function getCampaignStarterTrinkets(godId: number): number[] {
  if (godId === 4) return [15, 114];  // Bandos: Strength M + Earthquake
  if (godId === 0) return [57, 25];   // Saradomin: Healing Wave + Spiritual Shield
  if (godId === 1) return [47, 23];   // Zamorak: Fireball + Raise Soldier
  if (godId === 2) return [123, 109]; // Guthix: Entangle + Speed Boost
  if (godId === 3) return [46, 35];   // Seren: Rejuvenate + Teleport
  if (godId === 5) return [68, 63];   // Menaphos: Poison + Healing Aura
  return [15, 57];                    // Neutral: Strength M + Healing Wave
}
