export type GodId = -1 | 0 | 1 | 2 | 3 | 4 | 5;

export type UnitRole = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;

export type UnitFacing = 'se' | 'sw' | 'nw' | 'ne';

export interface UnitDef {
  id: number; name: string; role: UnitRole; god: GodId; level: number;
  speed: number; maxStr: number; vision: number; minRange: number; maxRange: number;
  cost: number; size: number; flags: number; rankReq: number; abilityId: number;
  abilityName?: string; abilityDesc?: string;
}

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

export interface UnitInstance {
  uid: number;
  defId: number;
  owner: number;
  x: number;
  y: number;
  hp: number;
  maxHp: number;
  moved: boolean;
  acted: boolean;
  capturedThisTurn?: boolean;
  trinket: number;
  flags: number;
  name?: string;
  blessed: boolean;
  cursed: boolean;
  poisoned?: boolean;
  decayLost?: number;
  druidBuff?: number;
  entangledTurns?: number;
  shielded?: boolean;
  speedBoost?: boolean;
  vampiric?: boolean;
  abilityCooldown?: number;
  facing?: UnitFacing;
}

export interface CombatPreview {
  attackerUid: number;
  defenderUid: number;
  damageToDefender: number;
  damageToAttacker: number;
  defenderDies: boolean;
  attackerDies: boolean;
  canCounter: boolean;
  terrainDefensePct: number;
  attackerHeal?: number;
  matchupPct?: number;
  matchupTier?: 'strong' | 'neutral' | 'weak';
}

export interface LastBattleAction {
  type: 'move' | 'attack' | 'ability' | 'summon';
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  ts: number;
}

export interface WalkAnimation {
  uid: number;
  path: { x: number; y: number }[];
  startedAt: number;
}

export interface BattleClashEvent {
  id: number;
  theme: number;
  attackerDefId: number;
  attackerName: string;
  attackerOwner: number;
  attackerHpBefore: number;
  attackerHpAfter: number;
  attackerMaxHp: number;
  defenderDefId: number;
  defenderName: string;
  defenderOwner: number;
  defenderHpBefore: number;
  defenderHpAfter: number;
  defenderMaxHp: number;
  damageToDefender: number;
  damageToAttacker: number;
  canCounter: boolean;
  isRanged: boolean;
  ts: number;
}

export interface FloatingText {
  id: number;
  x: number;
  y: number;
  text: string;
  kind: 'damage' | 'heal' | 'gold' | 'capture' | 'buff';
  createdAt: number;
}

export interface BattleLogEntry {
  id: number;
  turn: number;
  text: string;
}

export interface BattleState {
  campaignId: string;
  missionId: number;
  missionName: string;
  missionDesc: string;
  godId: GodId;
  w: number;
  h: number;
  theme: number;
  terrain: number[];
  owners: number[]; // -1 = neutral, 0 = player, 1+ = enemy factions
  captureHp?: Record<number, number>; // tile index -> remaining structure HP while being captured
  mods: TileMod[];
  bones: { x: number; y: number }[];
  units: UnitInstance[];
  nextUid: number;
  turn: number;
  activePlayer: number;
  numPlayers: number;
  teams: number[];
  fixedArmy: boolean;
  fogEnabled?: boolean;
  fogOfWar?: boolean;
  skirmishDifficulty?: 'casual' | 'tactical' | 'master';
  humanPlayers?: number[];
  gold: number[]; // Mana (MP) per faction
  godPower: number; // God Favour 0..100
  availableEquipment?: number[];
  usedEquipment?: number[];
  selectedEquipmentId?: number | null;
  smokeTiles?: Record<number, number>; // tileIdx -> remaining turns
  factionRanks?: Record<number, Record<number, number>>; // playerIdx -> godId -> unlocked rank (1..5)
  playerRoster: number[];
  enemyRosters: Record<number, number[]>;
  factionNames: Record<number, string>;
  selectedUid: number | null;
  selectedPortal: { x: number; y: number } | null;
  undoSnapshot: BattleState | null;
  lastAction?: LastBattleAction | null;
  activeWalk?: WalkAnimation | null;
  lastClash?: BattleClashEvent | null;
  status: 'playing' | 'victory' | 'defeat';
  objective: MissionObjective;
  objectiveText: string;
  damageTaken: number;
  damageDealt: number;
  unitsLost: number;
  enemiesDefeated: number;
  log: BattleLogEntry[];
  floating: FloatingText[];
  nextEventId: number;
}

export interface CampaignProgress {
  completedMissionIds: number[];
  unlockedUnitIds: number[];
  unlockedTrinketIds?: number[];
  medals: Record<number, 'gold' | 'silver' | 'bronze'>;
}

export type SaveStore = Record<string, CampaignProgress>;
