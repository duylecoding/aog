// Campaign, mission, map seed, and progression save-store domain types.
import type { GodId } from './unit-types';

export interface TileMod {
  x: number; y: number; name?: string; mf: number; ownr: number; tag: number; god: number;
}

export interface MapUnitSeed {
  c: number; o: number; str: number; max: number; x: number; y: number;
  mf: number; tag: number; obj: number; tnk: number; nm?: string;
}

export interface CompactMap {
  w: number;
  h: number;
  theme: number;
  numPlayers: number;
  terrain: number[];
  owners: [number, number, number][];
  mods: TileMod[];
  units: MapUnitSeed[];
}

export interface FactionDef {
  id: number;
  name: string;
  units: number[];
}

export type MissionObjective =
  | { kind: 'defeat_boss' }
  | { kind: 'capture_portal' }
  | { kind: 'capture_structures'; terrain: number; count: number; label: string }
  | { kind: 'dominate'; targetCount: number }
  | { kind: 'eliminate_all' };

export interface MissionDef {
  id: number;
  mid: number;
  name: string;
  desc: string;
  difficulty: number;
  w: number;
  h: number;
  theme: number;
  neighbors: number[];
  participants: number[];
  team?: number[];
  rewards: number[];
  trinket: number;
  flags: number;
  goldTurnTarget: number;
  goldDamageTarget: number;
  objective?: MissionObjective;
  map: CompactMap;
}

export interface CampaignIndexEntry {
  id: string;
  order: number;
  official: boolean;
  name: string;
  godId: GodId;
  leader: string;
  desc: string;
  missionCount: number;
  startingUnits: number[];
}

export interface CampaignData extends Omit<CampaignIndexEntry, 'missionCount'> {
  factions: FactionDef[];
  missions: MissionDef[];
}

export interface CampaignProgress {
  completedMissionIds: number[];
  unlockedUnitIds: number[];
  unlockedTrinketIds?: number[];
  medals: Record<number, 'gold' | 'silver' | 'bronze'>;
}

export type SaveStore = Record<string, CampaignProgress>;
