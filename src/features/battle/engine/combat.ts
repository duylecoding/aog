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

/** Returns effective combat/capture strength (current HP plus any active Druid/Potion power buff). */
export function getEffectiveStrength(u: UnitInstance): number {
  return u.hp + (u.druidBuff ?? 0);
}

/** Absorbs incoming damage with `druidBuff` first before reducing unit HP. */
export function applyBuffedDamage(
  hp: number,
  druidBuff: number | undefined,
  dmg: number,
): { hp: number; druidBuff: number; absorbed: number } {
  const buff = druidBuff ?? 0;
  const clamped = Math.max(0, dmg);
  const absorbed = Math.min(buff, clamped);
  return { hp: Math.max(0, hp - (clamped - absorbed)), druidBuff: buff - absorbed, absorbed };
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
  const basePower = getEffectiveStrength(attacker) * classPct + atkDef.level * 0.6;

  const rawTerrainPct = TERRAIN_DAMAGE_PCT[defenderTerrain] ?? 100;
  let terrainPct = rawTerrainPct;
  if (isVerac || confused || defender.cursed || atkDef.abilityId === ABILITY_ID.DRAGONFIRE) {
    terrainPct = Math.max(100, rawTerrainPct);
  } else if (atkDef.abilityId === ABILITY_ID.SHADOW_CLOAK && rawTerrainPct < 100) {
    terrainPct = 100 - Math.floor((100 - rawTerrainPct) / 2);
  }

  let atkMod = 1.0;
  if (attacker.blessed) atkMod += GAME_RULES.BLESS_ATTACK_BONUS;
  if (attacker.cursed) atkMod -= GAME_RULES.CURSE_ATTACK_PENALTY;
  if (attacker.defId === UNIT_ID.DHAROK) {
    const missingRatio = Math.max(0, 1 - attacker.hp / Math.max(1, attacker.maxHp));
    atkMod *= 1 + GAME_RULES.DHAROK_MAX_BERSERK_BONUS * missingRatio;
  }
  const atkTrinket = getTrinket(attacker.trinket);
  if (atkTrinket?.atkBonusPct) atkMod += atkTrinket.atkBonusPct / 100;
  atkMod = Math.max(0.25, atkMod);

  let defMod = 1.0;
  const defTrinket = getTrinket(defender.trinket);
  if (!isVerac && defTrinket?.defBonusPct) defMod -= defTrinket.defBonusPct / 100;
  if (defDef.abilityId === ABILITY_ID.CHITIN_ARMOR) defMod -= GAME_RULES.CHITIN_DAMAGE_REDUCTION;
  defMod = Math.max(0.5, defMod);
  if (defender.shielded) defMod *= 1 - GAME_RULES.SPIRITUAL_SHIELD_REDUCTION;

  const counterScale = isCounter ? GAME_RULES.COUNTER_DAMAGE_SCALE : 1.0;
  return Math.max(1, Math.round(basePower * (terrainPct / 100) * atkMod * defMod * counterScale));
}

export function previewCombat(state: BattleState, attacker: UnitInstance, defender: UnitInstance): CombatPreview {
  const defTerrain = state.terrain[defender.y * state.w + defender.x];
  const atkTerrain = state.terrain[attacker.y * state.w + attacker.x];
  const dmgToDef = calcStrikeDamage(state, attacker, defender, defTerrain, false);
  const defAfter = applyBuffedDamage(defender.hp, defender.druidBuff, dmgToDef);

  const dist = manhattan(attacker.x, attacker.y, defender.x, defender.y);
  const atkDef = getUnitDef(attacker.defId);
  const defDef = getUnitDef(defender.defId);
  const matchupPct = getAoGClassPct(atkDef, defDef);
  const matchupTier: 'strong' | 'neutral' | 'weak' =
    matchupPct >= 0.85 ? 'strong' : matchupPct <= 0.3 ? 'weak' : 'neutral';

  const canCounter =
    defAfter.hp > 0 &&
    dist === 1 &&
    defDef.maxRange > 0 &&
    defDef.minRange <= 1 &&
    (atkDef.role !== ROLES.FLYING || canUnitHitFlying(defDef));

  let dmgToAtk = 0;
  if (canCounter) {
    dmgToAtk = calcStrikeDamage(state, { ...defender, hp: defAfter.hp, druidBuff: defAfter.druidBuff }, attacker, atkTerrain, true);
  }

  const atkAfter = applyBuffedDamage(attacker.hp, attacker.druidBuff, dmgToAtk);
  const attackerSurvives = atkAfter.hp > 0;
  const hasLifeDrain = attacker.defId === UNIT_ID.GUTHAN || attacker.defId === UNIT_ID.VYREWATCH || Boolean(attacker.vampiric);
  const attackerHeal = hasLifeDrain && attackerSurvives && dmgToDef > 0
    ? Math.max(1, Math.round(dmgToDef * GAME_RULES.LIFE_DRAIN_RATIO))
    : 0;

  const stripped =
    attacker.defId === UNIT_ID.VERAC ||
    defender.cursed ||
    isConfusedByGoblinPriest(state, defender) ||
    atkDef.abilityId === ABILITY_ID.DRAGONFIRE;
  const rawDefPct = Math.max(0, 100 - (TERRAIN_DAMAGE_PCT[defTerrain] ?? 100));
  const terrainDefensePct = stripped
    ? 0
    : atkDef.abilityId === ABILITY_ID.SHADOW_CLOAK
      ? Math.floor(rawDefPct / 2)
      : rawDefPct;

  return {
    attackerUid: attacker.uid,
    defenderUid: defender.uid,
    damageToDefender: dmgToDef,
    damageToAttacker: dmgToAtk,
    defenderDies: defAfter.hp <= 0,
    attackerDies: !attackerSurvives,
    canCounter,
    terrainDefensePct,
    attackerHeal,
    matchupPct,
    matchupTier,
  };
}
