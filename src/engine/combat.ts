import { TERRAIN_DAMAGE_PCT } from '../data/terrain';
import { getTrinket } from '../data/trinkets';
import { getUnitDef, ROLES } from '../data/units';
import type { BattleState, CombatPreview, UnitDef, UnitInstance } from '../types/game';
import { manhattan } from './grid';

function getRoleMultiplier(atk: UnitDef, def: UnitDef): number {
  if (atk.role === ROLES.RANGED && def.role === ROLES.FLYING) return 1.3;
  if (atk.role === ROLES.MAGE && (def.role === ROLES.TITAN || def.size >= 1)) return 1.25;
  if (atk.role === ROLES.SKIRMISH && (def.role === ROLES.RANGED || def.role === ROLES.MAGE)) return 1.25;
  if (atk.role === ROLES.MELEE && def.role === ROLES.SKIRMISH) return 1.15;
  if (atk.abilityId === 4 || atk.abilityId === 12 || atk.abilityId === 13) return 1.15;
  return 1.0;
}

function calcStrikeDamage(
  attacker: UnitInstance,
  defender: UnitInstance,
  defenderTerrain: number,
  isCounter: boolean,
): number {
  const atkDef = getUnitDef(attacker.defId);
  const defDef = getUnitDef(defender.defId);
  const isVerac = attacker.defId === 87;

  // AoG core principle: unit strength (current HP) scales offensive power, with a minimum punch
  const basePower = attacker.hp * 0.58 + atkDef.level * 1.1;
  const roleMult = getRoleMultiplier(atkDef, defDef);

  // Verac (87) Defiler: ignores terrain defense bonuses (< 100)
  let terrainPct = TERRAIN_DAMAGE_PCT[defenderTerrain] ?? 100;
  if (isVerac && terrainPct < 100) {
    terrainPct = 100;
  }
  // Dragonfire / Cursed targets lose terrain defense protection
  if (defender.cursed || atkDef.abilityId === 11) {
    terrainPct = Math.min(115, terrainPct + 25);
  }

  let atkMod = 1.0;
  if (attacker.blessed) atkMod += 0.25;
  // Dharok (83) Wretched Strength: up to +60% bonus damage proportional to missing HP
  if (attacker.defId === 83) {
    const missingRatio = Math.max(0, 1 - attacker.hp / Math.max(1, attacker.maxHp));
    atkMod *= 1 + 0.6 * missingRatio;
  }
  const atkTrinket = getTrinket(attacker.trinket);
  if (atkTrinket?.atkBonusPct) atkMod += atkTrinket.atkBonusPct / 100;

  let defMod = 1.0;
  const defTrinket = getTrinket(defender.trinket);
  // Verac (87) ignores trinket defense reduction
  if (!isVerac && defTrinket?.defBonusPct) defMod -= defTrinket.defBonusPct / 100;
  if (defDef.abilityId === 17) defMod -= 0.15; // Kalphite chitin armor
  if (defender.cursed) defMod += 0.15;
  defMod = Math.max(0.5, defMod);

  const counterScale = isCounter ? 0.72 : 1.0;
  const raw = basePower * roleMult * (terrainPct / 100) * atkMod * defMod * counterScale;
  return Math.max(1, Math.round(raw));
}

export function previewCombat(
  state: BattleState,
  attacker: UnitInstance,
  defender: UnitInstance,
): CombatPreview {
  const defTerrain = state.terrain[defender.y * state.w + defender.x];
  const atkTerrain = state.terrain[attacker.y * state.w + attacker.x];
  const dmgToDef = calcStrikeDamage(attacker, defender, defTerrain, false);
  const defRemaining = Math.max(0, defender.hp - dmgToDef);

  const dist = manhattan(attacker.x, attacker.y, defender.x, defender.y);
  const defDef = getUnitDef(defender.defId);
  const canCounter =
    defRemaining > 0 &&
    defDef.maxRange > 0 &&
    dist >= defDef.minRange &&
    dist <= defDef.maxRange;

  let dmgToAtk = 0;
  if (canCounter) {
    const survivingDef = { ...defender, hp: defRemaining };
    dmgToAtk = calcStrikeDamage(survivingDef, attacker, atkTerrain, true);
  }

  const attackerSurvives = attacker.hp - dmgToAtk > 0;
  const hasLifeDrain = attacker.defId === 84 || attacker.defId === 28;
  const attackerHeal =
    hasLifeDrain && attackerSurvives && dmgToDef > 0
      ? Math.max(1, Math.round(dmgToDef * 0.3))
      : 0;

  return {
    attackerUid: attacker.uid,
    defenderUid: defender.uid,
    damageToDefender: dmgToDef,
    damageToAttacker: dmgToAtk,
    defenderDies: defRemaining <= 0,
    attackerDies: !attackerSurvives,
    canCounter,
    terrainDefensePct:
      attacker.defId === 87 ? 0 : Math.max(0, 100 - (TERRAIN_DAMAGE_PCT[defTerrain] ?? 100)),
    attackerHeal,
  };
}
