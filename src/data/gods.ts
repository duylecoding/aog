import type { GodId } from '../types/game';

export interface GodInfo {
  id: GodId;
  name: string;
  title: string;
  colorVar: string;
  accentHex: string;
  badgeText: string;
  powerName: string;
  powerDesc: string;
}

export const GODS: Record<GodId, GodInfo> = {
  [-1]: {
    id: -1,
    name: 'Neutral',
    title: 'Wilds of Gielinor',
    colorVar: 'var(--god-neutral)',
    accentHex: '#8d8b7e',
    badgeText: 'N',
    powerName: 'Primal Surge',
    powerDesc: 'Restore +5 HP to all allied units.',
  },
  0: {
    id: 0,
    name: 'Saradomin',
    title: 'God of Order & Wisdom',
    colorVar: 'var(--god-saradomin)',
    accentHex: '#4f94e8',
    badgeText: 'S',
    powerName: 'Aegis of Light',
    powerDesc: 'Bless and heal all allied units for +5 HP.',
  },
  1: {
    id: 1,
    name: 'Zamorak',
    title: 'Lord of Chaos',
    colorVar: 'var(--god-zamorak)',
    accentHex: '#d94848',
    badgeText: 'Z',
    powerName: 'Chaos Bloodlust',
    powerDesc: 'Bless all allies (+25% damage) and scorch nearby enemies for 4 HP.',
  },
  2: {
    id: 2,
    name: 'Guthix',
    title: 'Guardian of Balance',
    colorVar: 'var(--god-guthix)',
    accentHex: '#4fb96b',
    badgeText: 'G',
    powerName: 'Nature’s Renewal',
    powerDesc: 'Heal all allied units for +6 HP and grant +150 Gold.',
  },
  3: {
    id: 3,
    name: 'Seren',
    title: 'Crystal Goddess',
    colorVar: 'var(--god-seren)',
    accentHex: '#63d1d9',
    badgeText: 'E',
    powerName: 'Crystal Ward',
    powerDesc: 'Bless all allies and restore +4 HP.',
  },
  4: {
    id: 4,
    name: 'Bandos',
    title: 'Big High War God',
    colorVar: 'var(--god-bandos)',
    accentHex: '#c98b32',
    badgeText: 'B',
    powerName: 'Warcry of Bandos',
    powerDesc: 'Bless all allied warriors (+25% damage) and refresh 1 exhausted ally or heal +4 HP.',
  },
  5: {
    id: 5,
    name: 'Menaphos',
    title: 'Desert Pantheon',
    colorVar: 'var(--god-menaphos)',
    accentHex: '#d8b44c',
    badgeText: 'M',
    powerName: 'Sandstorm',
    powerDesc: 'Curse nearby enemies and heal all allies +3 HP.',
  },
};

export function getGodInfo(godId: number): GodInfo {
  return GODS[(godId as GodId)] ?? GODS[-1];
}
