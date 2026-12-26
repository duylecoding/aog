import { ABILITY_ID, GAME_RULES, UNIT_ID } from '@/domain/constants';
import { getTrinket } from '@/domain/trinkets';
import type { BattleState, UnitInstance } from '@/domain/types';
import { getUnitDef, ROLES, UNIT_FLAGS } from '@/domain/units';
import { addBattleEvent } from './capture';
import { applyBuffedDamage, previewCombat } from './combat';
import { areAllies, manhattan } from './grid';
import { evaluateOutcome, facingFromDelta } from './state';
import { getAttackableTargets } from './targeting';

export function resolveAttackUnit(state: BattleState, attackerUid: number, defenderUid: number): BattleState {
  const attacker = state.units.find((u) => u.uid === attackerUid && u.hp > 0);
  const defender = state.units.find((u) => u.uid === defenderUid && u.hp > 0);
  if (!attacker || !defender || attacker.owner !== state.activePlayer || attacker.acted || (attacker.entangledTurns ?? 0) > 0) {
    return state;
  }
  if (!getAttackableTargets(state, attacker).some((t) => t.uid === defenderUid)) return state;

  const p = previewCombat(state, attacker, defender);
  const defAfter = applyBuffedDamage(defender.hp, defender.druidBuff, p.damageToDefender);
  const atkAfter = applyBuffedDamage(attacker.hp, attacker.druidBuff, p.damageToAttacker);
  const atkDef = getUnitDef(attacker.defId);
  const brainwashed =
    atkDef.abilityId === ABILITY_ID.BRAINWASH &&
    (defender.flags & UNIT_FLAGS.OBJECTIVE) === 0 &&
    p.damageToDefender > 0 &&
    (defender.hp <= 4 || (defAfter.hp > 0 && defAfter.hp <= 4));
  const newDefHp = brainwashed ? Math.max(1, defAfter.hp) : defAfter.hp;
  const rawAtkHp = atkAfter.hp;
  const lifeDrain = p.attackerHeal ?? 0;
  const killBonus = rawAtkHp > 0 && newDefHp <= 0 ? 1 : 0;
  const newAtkMaxHp = attacker.maxHp + killBonus;
  const newAtkHp = rawAtkHp > 0 ? Math.min(Math.max(newAtkMaxHp, attacker.hp), rawAtkHp + lifeDrain + killBonus) : 0;

  const isSplash = attacker.defId === UNIT_ID.PYRELORD || attacker.defId === UNIT_ID.KING_BLACK_DRAGON;
  const splashDmg = isSplash ? Math.max(1, Math.round(p.damageToDefender * GAME_RULES.SPLASH_DAMAGE_RATIO)) : 0;
  const splashHits: UnitInstance[] = [];
  const bones = [...(state.bones ?? [])];
  const dropBones = (bx: number, by: number) => {
    if (!bones.some((b) => b.x === bx && b.y === by)) bones.push({ x: bx, y: by });
  };
  let extraDefeated = 0;
  let extraLost = 0;
  let extraDmg = 0;
  let extraTaken = 0;

  const captureHp = { ...(state.captureHp ?? {}) };
  if (newDefHp <= 0) { dropBones(defender.x, defender.y); delete captureHp[defender.y * state.w + defender.x]; }
  if (newAtkHp <= 0) { dropBones(attacker.x, attacker.y); delete captureHp[attacker.y * state.w + attacker.x]; }

  const atkFacing = facingFromDelta(attacker.x, attacker.y, defender.x, defender.y, attacker.facing ?? 'se');
  const defFacing = facingFromDelta(defender.x, defender.y, attacker.x, attacker.y, defender.facing ?? 'nw');
  const hitLanded = newDefHp > 0 && p.damageToDefender > 0;
  const inflictsPoison = hitLanded && Boolean(getTrinket(attacker.trinket)?.poisonOnHit);
  const inflictsRoot = hitLanded && atkDef.abilityId === ABILITY_ID.ROOT_SNARE;
  if (brainwashed) delete captureHp[defender.y * state.w + defender.x];

  const units = state.units.map((u) => {
    if (u.uid === defenderUid) {
      return {
        ...u,
        hp: newDefHp,
        druidBuff: defAfter.druidBuff,
        facing: defFacing,
        poisoned: inflictsPoison ? true : u.poisoned,
        entangledTurns: inflictsRoot ? Math.max(u.entangledTurns ?? 0, 1) : u.entangledTurns,
        owner: brainwashed ? attacker.owner : u.owner,
        moved: brainwashed ? true : u.moved,
        acted: brainwashed ? true : u.acted,
        flags: brainwashed ? (u.flags & ~UNIT_FLAGS.GUARD) : u.flags,
      };
    }
    if (u.uid === attackerUid) {
      return { ...u, hp: newAtkHp, maxHp: newAtkMaxHp, druidBuff: atkAfter.druidBuff, moved: true, acted: true, facing: atkFacing };
    }
    if (isSplash && u.hp > 0 && !areAllies(state, u.owner, attacker.owner) && manhattan(u.x, u.y, defender.x, defender.y) === 1) {
      if (attacker.defId === UNIT_ID.PYRELORD && getUnitDef(u.defId).role === ROLES.FLYING) return u;
      const splashAfter = applyBuffedDamage(u.hp, u.druidBuff, splashDmg);
      splashHits.push(u);
      if (attacker.owner === 0) extraDmg += splashDmg;
      if (u.owner === 0) extraTaken += splashDmg;
      if (!areAllies(state, u.owner, 0) && splashAfter.hp <= 0) extraDefeated++;
      if (u.owner === 0 && splashAfter.hp <= 0) extraLost++;
      if (splashAfter.hp <= 0) { dropBones(u.x, u.y); delete captureHp[u.y * state.w + u.x]; }
      return { ...u, hp: splashAfter.hp, druidBuff: splashAfter.druidBuff };
    }
    return u;
  });

  const atkName = attacker.name || atkDef.name;
  const defName = defender.name || getUnitDef(defender.defId).name;
  const isRanged = manhattan(attacker.x, attacker.y, defender.x, defender.y) > 1;
  const guardianSlain = (defender.flags & UNIT_FLAGS.GUARDIAN) !== 0 && newDefHp <= 0 && !brainwashed;
  const gold = guardianSlain ? [...state.gold] : state.gold;
  let finalUnits = units;
  if (guardianSlain) {
    gold[attacker.owner] = (gold[attacker.owner] ?? 0) + 250;
    finalUnits = units.map((u) => {
      if (u.hp <= 0 || u.owner !== attacker.owner) return u;
      const isSlayer = u.uid === attackerUid;
      const maxHp = isSlayer ? u.maxHp + 1 : u.maxHp;
      return { ...u, maxHp, hp: Math.min(maxHp, u.hp + 3), blessed: true };
    });
  }
  let next: BattleState = {
    ...state, units: finalUnits, gold, bones, captureHp, selectedUid: null, selectedPortal: null, undoSnapshot: null, activeWalk: null,
    lastAction: { type: 'attack', fromX: attacker.x, fromY: attacker.y, toX: defender.x, toY: defender.y, ts: Date.now() },
    lastClash: {
      id: state.nextEventId, theme: state.theme,
      attackerDefId: attacker.defId, attackerName: atkName, attackerOwner: attacker.owner,
      attackerHpBefore: attacker.hp, attackerHpAfter: newAtkHp, attackerMaxHp: newAtkMaxHp,
      defenderDefId: defender.defId, defenderName: defName, defenderOwner: defender.owner,
      defenderHpBefore: defender.hp, defenderHpAfter: newDefHp, defenderMaxHp: defender.maxHp,
      damageToDefender: p.damageToDefender, damageToAttacker: p.damageToAttacker, canCounter: p.canCounter, isRanged, ts: Date.now(),
    },
    godPower: Math.min(GAME_RULES.MAX_GOD_POWER, state.godPower + (attacker.owner === 0 ? 10 + (p.defenderDies ? 10 : 0) : 5)),
    damageDealt: state.damageDealt + (attacker.owner === 0 ? p.damageToDefender : 0) + extraDmg,
    damageTaken: state.damageTaken + (defender.owner === 0 ? p.damageToDefender : 0) + (attacker.owner === 0 ? p.damageToAttacker : 0) + extraTaken,
    enemiesDefeated: state.enemiesDefeated + (!areAllies(state, defender.owner, 0) && newDefHp <= 0 ? 1 : 0) + extraDefeated,
    unitsLost: state.unitsLost + (attacker.owner === 0 && newAtkHp <= 0 ? 1 : 0) + (defender.owner === 0 && newDefHp <= 0 ? 1 : 0) + extraLost,
  };
  next = addBattleEvent(
    next,
    `${atkName} hit ${defName} for ${p.damageToDefender}${p.defenderDies ? ' (KO! +1 Max Str)' : p.canCounter ? ` (counter: ${p.damageToAttacker})` : ''}`,
    { x: defender.x, y: defender.y, text: `-${p.damageToDefender}`, kind: 'damage' },
  );
  if (guardianSlain) {
    next = addBattleEvent(
      next,
      `Guardian ${defName} slain by ${atkName}! +250 Gold & Army Blessed (+20% DMG, +3 HP)!`,
      { x: defender.x, y: defender.y, text: '+250★ BLESSED!', kind: 'gold' },
    );
  }
  if (brainwashed) next = addBattleEvent(next, `${atkName} brainwashed ${defName}!`, { x: defender.x, y: defender.y, text: 'BRAINWASHED!', kind: 'buff' });
  if (inflictsRoot) next = addBattleEvent(next, null, { x: defender.x, y: defender.y, text: 'ROOTED!', kind: 'buff' });
  if (p.canCounter && p.damageToAttacker > 0) next = addBattleEvent(next, null, { x: attacker.x, y: attacker.y, text: `-${p.damageToAttacker}`, kind: 'damage' });
  if (rawAtkHp > 0 && lifeDrain > 0) next = addBattleEvent(next, null, { x: attacker.x, y: attacker.y, text: `+${lifeDrain}`, kind: 'heal' });
  for (const s of splashHits) next = addBattleEvent(next, null, { x: s.x, y: s.y, text: `-${splashDmg}`, kind: 'damage' });
  return evaluateOutcome(next);
}
