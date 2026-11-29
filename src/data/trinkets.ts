export interface TrinketDef {
  id: number;
  name: string;
  desc: string;
  atkBonusPct?: number;
  defBonusPct?: number;
  moveBonus?: number;
}

export const TRINKETS: Record<number, TrinketDef> = {
  [-1]: { id: -1, name: 'None', desc: 'No trinket equipped.' },
  0:   { id: 0,   name: 'Bronze Plate', desc: '+10% defense against incoming strikes.', defBonusPct: 10 },
  1:   { id: 1,   name: 'Iron Plate', desc: '+15% defense against incoming strikes.', defBonusPct: 15 },
  2:   { id: 2,   name: 'Steel Plate', desc: '+20% defense against incoming strikes.', defBonusPct: 20 },
  16:  { id: 16,  name: 'Obsidian Shield', desc: '+25% defense against incoming strikes.', defBonusPct: 25 },
  25:  { id: 25,  name: 'Waders', desc: '+1 movement in rough terrain.', moveBonus: 1 },
  32:  { id: 32,  name: 'Dragonfire Shield', desc: '+25% defense & fire resistance.', defBonusPct: 25 },
  42:  { id: 42,  name: 'Ring of Strength', desc: '+20% attack damage.', atkBonusPct: 20 },
  58:  { id: 58,  name: 'Amulet of Fury', desc: '+15% attack & +15% defense.', atkBonusPct: 15, defBonusPct: 15 },
  88:  { id: 88,  name: 'Bandos Tassets', desc: '+20% attack & +10% defense.', atkBonusPct: 20, defBonusPct: 10 },
  112: { id: 112, name: 'Godsword Hilt', desc: '+25% attack damage.', atkBonusPct: 25 },
};

export function getTrinket(id: number): TrinketDef | null {
  if (id < 0) return null;
  return TRINKETS[id] ?? { id, name: `Relic #${id}`, desc: '+10% combat prowess.', atkBonusPct: 10 };
}
