// Core unit, god, facing, and combat preview domain types shared across battles and codex.
export type GodId = -1 | 0 | 1 | 2 | 3 | 4 | 5;

export type UnitRole = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7;

export type UnitFacing = 'se' | 'sw' | 'nw' | 'ne';

export interface UnitDef {
  id: number; name: string; role: UnitRole; god: GodId; level: number;
  speed: number; maxStr: number; vision: number; minRange: number; maxRange: number;
  cost: number; size: number; flags: number; rankReq: number; abilityId: number;
  abilityName?: string; abilityDesc?: string;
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
