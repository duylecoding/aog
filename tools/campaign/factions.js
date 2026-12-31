import { UNIT } from '../data/units.js';

function faction(id, name, units, coatA = [0,0,0,0,0,0], coatB = [1,2,3,4,5,6], equip = [0,0,0,0,0,0]) {
  return { id, name, units, coatA, coatB, equip, extra: [], items: [] };
}

/**
 * Enemy & allied RuneScape factions for "Wrath of Bandos".
 */
export const BANDOS_FACTIONS = [
  faction(0,  'Goblin Rebels',     [UNIT.BARBARIAN, UNIT.GOBLIN, UNIT.HOBGOBLIN, UNIT.OGRE], [2,1,0,0,0,0], [4,2,1,0,0,0]),
  faction(1,  'Saradomin Guard',   [UNIT.BARBARIAN, UNIT.PALADIN, UNIT.MONK, UNIT.SARA_RANGER], [0,1,2,0,0,0], [1,5,2,0,0,0]),
  faction(2,  'Armadyl Vanguard',  [UNIT.BARBARIAN, UNIT.AVIANSIE, UNIT.OWL, UNIT.SARA_RANGER, UNIT.PALADIN], [0,4,3,0,0,0], [5,1,2,0,0,0]),
  faction(3,  'Slug-Lord Brood',   [UNIT.BARBARIAN, UNIT.SEA_SLUG, UNIT.WEREWOLF, UNIT.ZAM_RANGER, UNIT.SKELETON], [3,2,1,0,0,0], [6,3,1,0,0,0]),
  faction(4,  'Isafdar Elves',     [UNIT.BARBARIAN, UNIT.FALCON, UNIT.BEAR, UNIT.ELF_PIKEMEN, UNIT.ELF_ARCHER], [1,3,2,0,0,0], [5,2,4,0,0,0]),
  faction(5,  'Black Guard',       [UNIT.BARBARIAN, UNIT.DWARF, UNIT.CANNON, UNIT.VOID_KNIGHT], [4,2,0,0,0,0], [3,6,2,0,0,0]),
  faction(6,  'Waterbirth Brood',  [UNIT.BARBARIAN, UNIT.GOBLIN, UNIT.SEA_SLUG, UNIT.DAGANNOTH, UNIT.MOGRE], [2,4,1,0,0,0], [2,5,3,0,0,0]),
  faction(7,  'Kalphite Swarm',    [UNIT.BARBARIAN, UNIT.MENAPHITE_THUG, UNIT.LOCUST, UNIT.SCABARITE_MAGE, UNIT.CROCODILE, UNIT.MUMMY], [5,3,2,0,0,0], [6,4,1,0,0,0]),
  faction(8,  'TzHaar Legion',     [UNIT.BARBARIAN, UNIT.WEREWOLF, UNIT.ZAM_RANGER, UNIT.HELLHOUND, UNIT.TZHAAR_KET], [6,1,2,0,0,0], [1,6,3,0,0,0]),
  faction(9,  'Menaphos',          [UNIT.BARBARIAN, UNIT.MENAPHITE_THUG, UNIT.BEDABIN, UNIT.ICTHLARIN_WARRIOR, UNIT.MUMMY], [5,2,4,0,0,0], [4,6,2,0,0,0]),
  faction(10, 'Zamorak Raiders',   [UNIT.BARBARIAN, UNIT.WEREWOLF, UNIT.ZAM_RANGER, UNIT.BLACK_KNIGHT, UNIT.HELLHOUND], [1,4,0,0,0,0], [1,2,6,0,0,0]),
  faction(11, 'Barrows Crypt',     [UNIT.BARBARIAN, UNIT.SKELETON, UNIT.NECROMANCER, UNIT.ZAM_MAGE, UNIT.BLACK_KNIGHT], [3,1,4,0,0,0], [6,1,3,0,0,0]),
  faction(12, 'Ape Atoll Allies',  [UNIT.BARBARIAN, UNIT.GORILLA, UNIT.JOGRE, UNIT.SPEARWOMAN], [2,3,1,0,0,0], [3,4,2,0,0,0]),
  faction(13, 'Gnome & Saradomin', [UNIT.BARBARIAN, UNIT.PALADIN, UNIT.GLIDER_GNOME, UNIT.TORTOISE, UNIT.CENTAUR, UNIT.WHITE_KNIGHT], [0,3,2,0,0,0], [1,5,4,0,0,0]),
  faction(14, 'Dragonkin',         [UNIT.BARBARIAN, UNIT.WEREWOLF, UNIT.ZAM_RANGER, UNIT.ZAM_MAGE, UNIT.HELLHOUND, UNIT.VYREWATCH], [6,4,1,0,0,0], [1,3,6,0,0,0]),
  faction(15, 'Zemouregal Host',   [UNIT.BARBARIAN, UNIT.SKELETON, UNIT.NECROMANCER, UNIT.BLACK_KNIGHT, UNIT.BLACK_DEMON, UNIT.VYREWATCH], [1,3,2,0,0,0], [6,1,4,0,0,0]),
  faction(16, 'Armadyl Eyrie',     [UNIT.BARBARIAN, UNIT.OWL, UNIT.PALADIN, UNIT.AVIANSIE, UNIT.SARA_RANGER, UNIT.CENTAUR, UNIT.ICYENE], [0,4,3,0,0,0], [5,1,2,0,0,0]),
  faction(17, 'Saradomin Citadel', [UNIT.BARBARIAN, UNIT.PALADIN, UNIT.MONK, UNIT.WHITE_KNIGHT, UNIT.SARA_RANGER, UNIT.SARA_MAGE, UNIT.LION, UNIT.CENTAUR, UNIT.PRIEST], [0,1,4,0,0,0], [1,5,3,0,0,0]),
  faction(18, 'Zamorak God Wars',  [UNIT.BARBARIAN, UNIT.WEREWOLF, UNIT.SKELETON, UNIT.BLACK_KNIGHT, UNIT.ZAM_MAGE, UNIT.HELLHOUND, UNIT.BLACK_DEMON, UNIT.VYREWATCH, UNIT.PYRELORD], [1,2,5,0,0,0], [1,6,4,0,0,0]),
  faction(19, 'Allied Coalition',  [UNIT.BARBARIAN, UNIT.PALADIN, UNIT.WHITE_KNIGHT, UNIT.ELF_ARCHER, UNIT.ELF_LORD, UNIT.SARA_MAGE, UNIT.ICYENE, UNIT.CENTAUR], [0,3,5,0,0,0], [5,1,4,0,0,0]),
  faction(20, 'Wilderness Guardians', [], [4,5,6,0,0,0], [6,4,2,0,0,0]),
];
