// Unit-level turn-start upkeep: decay, regen, poison, auras, and helper abilities.
import { ABILITY_ID, GAME_RULES, UNIT_ID } from '@/domain/constants';
import { CAPTURABLE_TERRAINS, getMoveCost, TERRAIN } from '@/domain/terrain';
import type { BattleState, FloatingText, UnitInstance } from '@/domain/types';
import { getUnitDef } from '@/domain/units';
import { areAllies, manhattan } from './grid';
import { facingFromDelta } from './state';

export interface TurnUpkeepEvent {
  log: string | null;
  float?: Omit<FloatingText, 'id' | 'createdAt'>;
}

export interface TurnUpkeepResult {
  units: UnitInstance[];
  newlySpawned: UnitInstance[];
  bones: { x: number; y: number }[];
  captureHp: Record<number, number>;
  nextUid: number;
  events: TurnUpkeepEvent[];
  poisonKilled: boolean;
}

function addBoneOnce(bones: { x: number; y: number }[], x: number, y: number): void {
  if (!bones.some((b) => b.x === x && b.y === y)) bones.push({ x, y });
}

function applyDecayAndRegen(
  state: BattleState, nextPlayer: number, endedPlayer: number,
  bones: { x: number; y: number }[], captureHp: Record<number, number>, events: TurnUpkeepEvent[],
): UnitInstance[] {
  const necromancers = state.units.filter(
    (n) => n.hp > 0 && (n.defId === UNIT_ID.NECROMANCER || n.defId === UNIT_ID.ZEMOUREGAL) && areAllies(state, n.owner, nextPlayer),
  );

  return state.units.map((u) => {
    if (u.hp <= 0) return u;
    if (u.owner === endedPlayer && (u.entangledTurns ?? 0) > 0) {
      u = { ...u, entangledTurns: Math.max(0, (u.entangledTurns ?? 0) - 1) };
    }
    if (u.owner !== nextPlayer) return u;

    const tileIdx = u.y * state.w + u.x;
    const tile = state.terrain[tileIdx];
    const def = getUnitDef(u.defId);
    let hp = u.hp;
    let decayLost = u.decayLost ?? 0;

    if (def.abilityId === ABILITY_ID.UNDEAD_DECAY) {
      const sustainedByNecro =
        u.defId === UNIT_ID.SKELETON &&
        necromancers.some((n) => n.uid !== u.uid && manhattan(n.x, n.y, u.x, u.y) === 1);
      if (!sustainedByNecro) {
        hp = Math.max(0, hp - 1);
        decayLost += 1;
        if (hp <= 0) {
          addBoneOnce(bones, u.x, u.y);
          delete captureHp[tileIdx];
          events.push({ log: `${u.name || def.name} crumbled to dust.`, float: { x: u.x, y: u.y, text: '-1 KO', kind: 'damage' } });
        }
      }
    } else {
      const onFriendlyStruct = CAPTURABLE_TERRAINS.has(tile) && state.owners[tileIdx] >= 0 && areAllies(state, state.owners[tileIdx], nextPlayer);
      const onWater = tile === TERRAIN.RIVER || tile === TERRAIN.SEA;
      const regen =
        (onFriendlyStruct ? GAME_RULES.STRUCTURE_REGEN_HP : 0) +
        (def.abilityId === ABILITY_ID.ROOT_MEND ? GAME_RULES.ENT_REGEN_HP : 0) +
        (def.abilityId === ABILITY_ID.TIDAL_GRACE && onWater ? GAME_RULES.TIDAL_GRACE_HEAL_HP : 0);
      hp = Math.min(u.maxHp, hp + regen);
    }

    return {
      ...u, hp, decayLost, moved: false, acted: false, capturedThisTurn: false,
      blessed: false, shielded: false, speedBoost: false, vampiric: false,
      abilityCooldown: Math.max(0, (u.abilityCooldown ?? 0) - 1),
    };
  });
}

function applyPoisonAndAuras(
  state: BattleState, units: UnitInstance[], nextPlayer: number,
  bones: { x: number; y: number }[], captureHp: Record<number, number>, events: TurnUpkeepEvent[],
): { units: UnitInstance[]; poisonKilled: boolean } {
  const druids = units.filter((d) => d.hp > 0 && d.defId === UNIT_ID.DRUID && areAllies(state, d.owner, nextPlayer));
  const curers = units.filter((c) => c.hp > 0 && (c.defId === UNIT_ID.DRUID || c.defId === UNIT_ID.MONK || c.defId === UNIT_ID.PRIEST) && areAllies(state, c.owner, nextPlayer));
  const songstresses = units.filter((s) => s.hp > 0 && s.defId === UNIT_ID.ELF_SONGSTRESS && areAllies(state, s.owner, nextPlayer));
  let poisonKilled = false;

  const nextUnits = units.map((u) => {
    if (u.hp <= 0 || u.owner !== nextPlayer) return u;
    let nextU = u;

    if (nextU.poisoned) {
      const cured = curers.some((c) => c.uid !== nextU.uid && manhattan(c.x, c.y, nextU.x, nextU.y) === 1);
      if (cured) {
        nextU = { ...nextU, poisoned: false, cursed: false };
        events.push({ log: null, float: { x: nextU.x, y: nextU.y, text: 'CURED', kind: 'heal' } });
      } else {
        const nextHp = Math.max(0, nextU.hp - GAME_RULES.POISON_TICK_DMG);
        if (nextHp <= 0) {
          poisonKilled = true;
          addBoneOnce(bones, nextU.x, nextU.y);
          delete captureHp[nextU.y * state.w + nextU.x];
          events.push({ log: `${nextU.name || getUnitDef(nextU.defId).name} succumbed to poison!`, float: { x: nextU.x, y: nextU.y, text: '-2 KO', kind: 'damage' } });
          return { ...nextU, hp: 0, poisoned: false };
        }
        events.push({ log: null, float: { x: nextU.x, y: nextU.y, text: `-${GAME_RULES.POISON_TICK_DMG} PSN`, kind: 'damage' } });
        nextU = { ...nextU, hp: nextHp };
      }
    }

    const nearDruid = druids.some((d) => d.uid !== nextU.uid && manhattan(d.x, d.y, nextU.x, nextU.y) === 1);
    if (nearDruid) {
      const prevBuff = nextU.druidBuff ?? 0;
      const nextBuff = Math.max(prevBuff, GAME_RULES.DRUID_BUFF_STR);
      if (prevBuff < GAME_RULES.DRUID_BUFF_STR) {
        events.push({ log: null, float: { x: nextU.x, y: nextU.y, text: '+5 PWR', kind: 'buff' } });
      }
      nextU = { ...nextU, druidBuff: nextBuff, cursed: false, poisoned: false };
    } else if ((nextU.druidBuff ?? 0) > 0) {
      nextU = { ...nextU, druidBuff: Math.max(0, (nextU.druidBuff ?? 0) - 1) };
    }
    if (songstresses.some((s) => s.uid !== nextU.uid && manhattan(s.x, s.y, nextU.x, nextU.y) === 1)) {
      nextU = { ...nextU, blessed: true };
    }
    return nextU;
  });

  return { units: nextUnits, poisonKilled };
}

/** Runs per-unit turn-start upkeep (decay, regen, cooldowns, poison, auras, and support/reanimation helpers). */
export function runUnitTurnUpkeep(state: BattleState, nextPlayer: number): TurnUpkeepResult {
  let bones = [...(state.bones ?? [])];
  const captureHp = { ...(state.captureHp ?? {}) };
  let nextUid = state.nextUid;
  const newlySpawned: UnitInstance[] = [];
  const events: TurnUpkeepEvent[] = [];

  const afterDecay = applyDecayAndRegen(state, nextPlayer, state.activePlayer, bones, captureHp, events);
  const { units: afterPoison, poisonKilled } = applyPoisonAndAuras(state, afterDecay, nextPlayer, bones, captureHp, events);
  let units = afterPoison;

  const activeHelpers = units.filter((u) => u.hp > 0 && u.owner === nextPlayer);
  for (const helper of activeHelpers) {
    if (helper.defId === UNIT_ID.MONK || helper.defId === UNIT_ID.PRIEST) {
      const healAmt = helper.defId === UNIT_ID.MONK ? GAME_RULES.MONK_HEAL_HP : GAME_RULES.PRIEST_HEAL_HP;
      units = units.map((u) =>
        u.hp > 0 && u.uid !== helper.uid && areAllies(state, u.owner, nextPlayer) && manhattan(helper.x, helper.y, u.x, u.y) === 1 && (u.hp < u.maxHp || u.cursed || u.poisoned)
          ? { ...u, hp: Math.min(u.maxHp, u.hp + healAmt), cursed: false, poisoned: false }
          : u,
      );
      if (helper.defId === UNIT_ID.MONK) {
        const boneIdx = bones.findIndex((b) => manhattan(helper.x, helper.y, b.x, b.y) <= 1);
        if (boneIdx >= 0) {
          const buried = bones[boneIdx];
          bones = bones.filter((_, idx) => idx !== boneIdx);
          units = units.map((u) => (u.uid === helper.uid ? { ...u, maxHp: u.maxHp + 1, hp: u.hp + 1 } : u));
          events.push({ log: 'Monk buried bones (+1 max strength)!', float: { x: buried.x, y: buried.y, text: '+1 MAX', kind: 'heal' } });
        }
      }
    }
    if (helper.defId === UNIT_ID.ELF_SONGSTRESS) {
      units = units.map((u) =>
        u.hp > 0 && u.uid !== helper.uid && areAllies(state, u.owner, nextPlayer) && manhattan(helper.x, helper.y, u.x, u.y) === 1
          ? { ...u, blessed: true }
          : u,
      );
    }
    if (helper.defId === UNIT_ID.NECROMANCER || helper.defId === UNIT_ID.ZEMOUREGAL) {
      units = units.map((u) => {
        const lostToDecay = u.decayLost ?? 0;
        if (u.hp > 0 && u.defId === UNIT_ID.SKELETON && areAllies(state, u.owner, nextPlayer) && manhattan(helper.x, helper.y, u.x, u.y) === 1 && lostToDecay > 0) {
          const restored = Math.min(u.maxHp - u.hp, lostToDecay);
          if (restored > 0) events.push({ log: null, float: { x: u.x, y: u.y, text: `+${restored} DECAY`, kind: 'heal' } });
          return { ...u, hp: u.hp + restored, decayLost: 0 };
        }
        return u;
      });
      const skelDef = getUnitDef(UNIT_ID.SKELETON);
      const boneIdx = bones.findIndex((b) =>
        manhattan(helper.x, helper.y, b.x, b.y) === 1 && getMoveCost(skelDef, state.terrain[b.y * state.w + b.x]) >= 0 &&
        !units.some((u) => u.hp > 0 && u.x === b.x && u.y === b.y) && !newlySpawned.some((u) => u.x === b.x && u.y === b.y),
      );
      if (boneIdx >= 0) {
        const spot = bones[boneIdx];
        bones = bones.filter((_, idx) => idx !== boneIdx);
        newlySpawned.push({
          uid: nextUid++, defId: UNIT_ID.SKELETON, owner: nextPlayer, x: spot.x, y: spot.y,
          hp: skelDef.maxStr, maxHp: skelDef.maxStr, moved: false, acted: false, trinket: -1, flags: 0,
          blessed: false, cursed: false, abilityCooldown: 0, facing: facingFromDelta(helper.x, helper.y, spot.x, spot.y, helper.facing ?? 'se'),
        });
        events.push({ log: `${helper.name || getUnitDef(helper.defId).name} reanimated a Skeleton from bones!`, float: { x: spot.x, y: spot.y, text: 'RAISED!', kind: 'buff' } });
      }
    }
  }

  return { units, newlySpawned, bones, captureHp, nextUid, events, poisonKilled };
}
