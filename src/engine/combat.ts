import { TERRAIN_DAMAGE_PCT } from '../data/terrain';
import { getTrinket } from '../data/trinkets';
import { canUnitHitFlying, getUnitDef, ROLES } from '../data/units';
import type { BattleState, CombatPreview, UnitDef, UnitInstance } from '../types/game';
import { areAllies, manhattan } from './grid';

/**
 * Official Armies of Gielinor + RuneScape Combat Triangle class matchup strength percentage:
 * Strong Advantage = 0.90, Neutral = 0.50, Severe Disadvantage = 0.25.
 * Triangle: Melee > Ranged > Mage > Melee; Ranged/Mage/Anti-Air > Flying; Titans crush ground.
 */
export function getAoGClassPct(atk: UnitDef, def: UnitDef): number {
  if (atk.role === ROLES.SUPPORT || atk.role === ROLES.STATIC) return 0.25;

  // Anti-Air ground warriors (Hobgoblin, Dagannoth, Deployed Dwarf Cannon) shred Flying units!
  if (def.role === ROLES.FLYING && ((atk.flags & 2048) !== 0 || atk.id === 75)) return 0.9;

  // Strong Advantages (90%)
  if (atk.role === ROLES.MELEE && (def.role === ROLES.RANGED || def.role === ROLES.SKIRMISH || def.role === ROLES.SUPPORT || def.role === ROLES.STATIC)) return 0.9;
  if (atk.role === ROLES.RANGED && (def.role === ROLES.MAGE || def.role === ROLES.FLYING || def.role === ROLES.SUPPORT)) return 0.9;
  if (atk.role === ROLES.MAGE && (def.role === ROLES.MELEE || def.role === ROLES.TITAN || def.role === ROLES.FLYING)) return 0.9;
  if (atk.role === ROLES.SKIRMISH && (def.role === ROLES.RANGED || def.role === ROLES.SUPPORT)) return 0.9;
  if (atk.role === ROLES.FLYING && (def.role === ROLES.SKIRMISH || def.role === ROLES.SUPPORT || def.role === ROLES.STATIC)) return 0.9;
  if (atk.role === ROLES.TITAN && (def.role === ROLES.MELEE || def.role === ROLES.SKIRMISH || def.role === ROLES.RANGED || def.role === ROLES.SUPPORT || def.role === ROLES.STATIC)) return 0.9;

  // Severe Disadvantages (25%)
  if (atk.role === ROLES.MELEE && (def.role === ROLES.MAGE || def.role === ROLES.TITAN || def.role === ROLES.FLYING)) return 0.25;
  if (atk.role === ROLES.RANGED && (def.role === ROLES.MELEE || def.role === ROLES.TITAN)) return 0.25;
  if (atk.role === ROLES.MAGE && def.role === ROLES.RANGED) return 0.25;
  if (atk.role === ROLES.SKIRMISH && (def.role === ROLES.MELEE || def.role === ROLES.TITAN || def.role === ROLES.FLYING)) return 0.25;
  if (atk.role === ROLES.FLYING && (def.role === ROLES.RANGED || def.role === ROLES.TITAN)) return 0.25;

  return 0.5;
}

/**
 * Checks if an enemy Goblin High Priest (defId 53) is within 2 tiles of `defender`,
 * activating its authentic AoG Confuse aura (strips all terrain defense bonuses).
 */
export function isConfusedByGoblinPriest(state: BattleState, defender: UnitInstance): boolean {
  return state.units.some(
    (u) =>
      u.hp > 0 &&
      u.defId === 53 &&
      !areAllies(state, u.owner, defender.owner) &&
      manhattan(u.x, u.y, defender.x, defender.y) <= 2,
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
  const isVerac = attacker.defId === 87;
  const confused = isConfusedByGoblinPriest(state, defender);

  // Authentic AoG: current Strength directly drives damage via class matchup %
  const classPct = getAoGClassPct(atkDef, defDef);
  const basePower = attacker.hp * classPct + atkDef.level * 0.6;

  // Verac (87), Confuse aura (Goblin High Priest), Curse, or Dragonfire strip terrain defense
  let terrainPct = TERRAIN_DAMAGE_PCT[defenderTerrain] ?? 100;
  if (isVerac || confused || defender.cursed || atkDef.abilityId === 11) {
    terrainPct = Math.max(100, terrainPct);
  }

  let atkMod = 1.0;
  if (attacker.blessed) atkMod += 0.2;
  if (attacker.defId === 83) {
    const missingRatio = Math.max(0, 1 - attacker.hp / Math.max(1, attacker.maxHp));
    atkMod *= 1 + 0.6 * missingRatio;
  }
  const atkTrinket = getTrinket(attacker.trinket);
  if (atkTrinket?.atkBonusPct) atkMod += atkTrinket.atkBonusPct / 100;

  let defMod = 1.0;
  const defTrinket = getTrinket(defender.trinket);
  if (!isVerac && defTrinket?.defBonusPct) defMod -= defTrinket.defBonusPct / 100;
  if (defDef.abilityId === 17) defMod -= 0.15;
  defMod = Math.max(0.5, defMod);

  const counterScale = isCounter ? 0.72 : 1.0;
  const raw = basePower * (terrainPct / 100) * atkMod * defMod * counterScale;
  return Math.max(1, Math.round(raw));
}

export function previewCombat(
  state: BattleState,
  attacker: UnitInstance,
  defender: UnitInstance,
): CombatPreview {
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
  // Authentic AoG: only adjacent melee attacks (dist === 1) trigger a counter-attack,
  // only if the defender can fight at range 1 (minRange <= 1), AND can hit the attacker (e.g. flying requires anti-air/flyer)!
  const canCounter =
    defRemaining > 0 &&
    dist === 1 &&
    defDef.maxRange > 0 &&
    defDef.minRange <= 1 &&
    (atkDef.role !== ROLES.FLYING || canUnitHitFlying(defDef));

  let dmgToAtk = 0;
  if (canCounter) {
    const survivingDef = { ...defender, hp: defRemaining };
    dmgToAtk = calcStrikeDamage(state, survivingDef, attacker, atkTerrain, true);
  }

  const attackerSurvives = attacker.hp - dmgToAtk > 0;
  const hasLifeDrain = attacker.defId === 84 || attacker.defId === 28;
  const attackerHeal =
    hasLifeDrain && attackerSurvives && dmgToDef > 0
      ? Math.max(1, Math.round(dmgToDef * 0.3))
      : 0;

  const stripped = attacker.defId === 87 || defender.cursed || isConfusedByGoblinPriest(state, defender);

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
