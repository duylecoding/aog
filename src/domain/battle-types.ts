// Active battle state, animation, clash, and combat log domain types.
import type { MissionObjective, TileMod } from './campaign-types';
import type { GodId, UnitInstance } from './unit-types';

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
