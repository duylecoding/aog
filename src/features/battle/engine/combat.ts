import { ABILITY_ID, GAME_RULES, UNIT_CAPABILITY, UNIT_ID } from '@/domain/constants';
import { TERRAIN_DAMAGE_PCT } from '@/domain/terrain';
import { getTrinket } from '@/domain/trinkets';
import type { BattleState, CombatPreview, UnitDef, UnitInstance } from '@/domain/types';
import { canUnitHitFlying, getUnitDef, ROLES } from '@/domain/units';
import { areAllies, manhattan } from './grid';

/**
 * Official Armies of Gielinor + RuneScape Combat Triangle class matchup strength percentage:
 * Strong Advantage = 0.90, Neutral = 0.50, Severe Disadvantage = 0.25.
 */
export function getAoGClassPct(atk: UnitDef, def: UnitDef): number {
  const { STRONG_MATCHUP_PCT: STRONG, NEUTRAL_MATCHUP_PCT: NEUTRAL, WEAK_MATCHUP_PCT: WEAK } = GAME_RULES;
  if (atk.role === ROLES.SUPPORT || atk.role === ROLES.STATIC) return WEAK;

  if (def.role === ROLES.FLYING && ((atk.flags & UNIT_CAPABILITY.ANTI_AIR) !== 0 || atk.id === UNIT_ID.DWARF_CANNON_DEPLOYED)) {
    return STRONG;
  }

  // Strong Advantages (90%)
  if (atk.role === ROLES.MELEE && (def.role === ROLES.RANGED || def.role === ROLES.SKIRMISH || def.role === ROLES.SUPPORT || def.role === ROLES.STATIC)) return STRONG;
  if (atk.role === ROLES.RANGED && (def.role === ROLES.MAGE || def.role === ROLES.FLYING || def.role === ROLES.SUPPORT)) return STRONG;
  if (atk.role === ROLES.MAGE && (def.role === ROLES.MELEE || def.role === ROLES.TITAN || def.role === ROLES.FLYING)) return STRONG;
  if (atk.role === ROLES.SKIRMISH && (def.role === ROLES.RANGED || def.role === ROLES.SUPPORT)) return STRONG;
  if (atk.role === ROLES.FLYING && (def.role === ROLES.SKIRMISH || def.role === ROLES.SUPPORT || def.role === ROLES.STATIC)) return STRONG;
  if (atk.role === ROLES.TITAN && (def.role === ROLES.MELEE || def.role === ROLES.SKIRMISH || def.role === ROLES.RANGED || def.role === ROLES.SUPPORT || def.role === ROLES.STATIC)) return STRONG;

  // Severe Disadvantages (25%)
  if (atk.role === ROLES.MELEE && (def.role === ROLES.MAGE || def.role === ROLES.TITAN || def.role === ROLES.FLYING)) return WEAK;
  if (atk.role === ROLES.RANGED && (def.role === ROLES.MELEE || def.role === ROLES.TITAN)) return WEAK;
  if (atk.role === ROLES.MAGE && def.role === ROLES.RANGED) return WEAK;
  if (atk.role === ROLES.SKIRMISH && (def.role === ROLES.MELEE || def.role === ROLES.TITAN || def.role === ROLES.FLYING)) return WEAK;
  if (atk.role === ROLES.FLYING && (def.role === ROLES.RANGED || def.role === ROLES.TITAN)) return WEAK;

  return NEUTRAL;
}

/** Checks if an enemy Goblin High Priest is within Confuse aura range, stripping terrain defense. */
export function isConfusedByGoblinPriest(state: BattleState, defender: UnitInstance): boolean {
  return state.units.some(
    (u) =>
      u.hp > 0 &&
      u.defId === UNIT_ID.GOBLIN_HIGH_PRIEST &&
      !areAllies(state, u.owner, defender.owner) &&
      manhattan(u.x, u.y, defender.x, defender.y) <= GAME_RULES.CONFUSE_AURA_RANGE,
  );
}

function calcStrikeDamage(
  state: BattleState,
  attacker: UnitInstance,
  defender: UnitInstance,
  defenderTerrain: number,
  isCounter: boolean,
): number {
  const atkDef = getUnitDef(attacker.defId);
  const defDef = getUnitDef(defender.defId);
  const isVerac = attacker.defId === UNIT_ID.VERAC;
  const confused = isConfusedByGoblinPriest(state, defender);

  const classPct = getAoGClassPct(atkDef, defDef);
  const basePower = attacker.hp * classPct + atkDef.level * 0.6;

  let terrainPct = TERRAIN_DAMAGE_PCT[defenderTerrain] ?? 100;
  if (isVerac || confused || defender.cursed || atkDef.abilityId === ABILITY_ID.DRAGONFIRE) {
    terrainPct = Math.max(100, terrainPct);
  }

  let atkMod = 1.0;
  if (attacker.blessed) atkMod += GAME_RULES.BLESS_ATTACK_BONUS;
  if (attacker.defId === UNIT_ID.DHAROK) {
    const missingRatio = Math.max(0, 1 - attacker.hp / Math.max(1, attacker.maxHp));
    atkMod *= 1 + GAME_RULES.DHAROK_MAX_BERSERK_BONUS * missingRatio;
  }
  const atkTrinket = getTrinket(attacker.trinket);
  if (atkTrinket?.atkBonusPct) atkMod += atkTrinket.atkBonusPct / 100;

  let defMod = 1.0;
  const defTrinket = getTrinket(defender.trinket);
  if (!isVerac && defTrinket?.defBonusPct) defMod -= defTrinket.defBonusPct / 100;
  if (defDef.abilityId === ABILITY_ID.CHITIN_ARMOR) defMod -= GAME_RULES.CHITIN_DAMAGE_REDUCTION;
  defMod = Math.max(0.5, defMod);

  const counterScale = isCounter ? GAME_RULES.COUNTER_DAMAGE_SCALE : 1.0;
  return Math.max(1, Math.round(basePower * (terrainPct / 100) * atkMod * defMod * counterScale));
}

export function previewCombat(state: BattleState, attacker: UnitInstance, defender: UnitInstance): CombatPreview {
  const defTerrain = state.terrain[defender.y * state.w + defender.x];
  const atkTerrain = state.terrain[attacker.y * state.w + attacker.x];
  const dmgToDef = calcStrikeDamage(state, attacker, defender, defTerrain, false);
  const defRemaining = Math.max(0, defender.hp - dmgToDef);

  const dist = manhattan(attacker.x, attacker.y, defender.x, defender.y);
  const atkDef = getUnitDef(attacker.defId);
  const defDef = getUnitDef(defender.defId);
  const matchupPct = getAoGClassPct(atkDef, defDef);
  const matchupTier: 'strong' | 'neutral' | 'weak' =
    matchupPct >= 0.85 ? 'strong' : matchupPct <= 0.3 ? 'weak' : 'neutral';

  const canCounter =
    defRemaining > 0 &&
    dist === 1 &&
    defDef.maxRange > 0 &&
    defDef.minRange <= 1 &&
    (atkDef.role !== ROLES.FLYING || canUnitHitFlying(defDef));

  let dmgToAtk = 0;
  if (canCounter) {
    dmgToAtk = calcStrikeDamage(state, { ...defender, hp: defRemaining }, attacker, atkTerrain, true);
  }

  const attackerSurvives = attacker.hp - dmgToAtk > 0;
  const hasLifeDrain = attacker.defId === UNIT_ID.GUTHAN || attacker.defId === UNIT_ID.VYREWATCH;
  const attackerHeal = hasLifeDrain && attackerSurvives && dmgToDef > 0
    ? Math.max(1, Math.round(dmgToDef * GAME_RULES.LIFE_DRAIN_RATIO))
    : 0;

  const stripped = attacker.defId === UNIT_ID.VERAC || defender.cursed || isConfusedByGoblinPriest(state, defender);

  return {
    attackerUid: attacker.uid,
    defenderUid: defender.uid,
    damageToDefender: dmgToDef,
    damageToAttacker: dmgToAtk,
    defenderDies: defRemaining <= 0,
    attackerDies: !attackerSurvives,
    canCounter,
    terrainDefensePct: stripped ? 0 : Math.max(0, 100 - (TERRAIN_DAMAGE_PCT[defTerrain] ?? 100)),
    attackerHeal,
    matchupPct,
    matchupTier,
  };
}
