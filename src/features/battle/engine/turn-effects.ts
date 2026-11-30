import { ABILITY_ID, GAME_RULES, UNIT_ID } from '@/domain/constants';
import { CAPTURABLE_TERRAINS, getTerrainIncome, TERRAIN } from '@/domain/terrain';
import type { BattleState, UnitInstance } from '@/domain/types';
import { getUnitDef } from '@/domain/units';
import { addBattleEvent } from './capture';
import { areAllies, getUnitAt, manhattan } from './grid';

/** Computes total Mana income per turn for `playerIdx` (base + owned structures, halved if contested). */
export function getPlayerManaIncome(state: BattleState, playerIdx: number): number {
  let income: number = GAME_RULES.BASE_MANA_INCOME;
  for (let i = 0; i < state.terrain.length; i++) {
    if (state.owners[i] !== playerIdx) continue;
    const x = i % state.w;
    const y = Math.floor(i / state.w);
    const occupant = getUnitAt(state, x, y);
    const contested = occupant !== undefined && !areAllies(state, occupant.owner, playerIdx);
    const rawIncome = getTerrainIncome(state.terrain[i]);
    income += contested ? Math.floor(rawIncome / 2) : rawIncome;
  }
  return income;
}

/**
 * Runs authentic Armies of Gielinor turn-start effects for `nextPlayer`:
 * Mana income, Skeleton/over-buff decay, structure/Ent regen, Monk heal/bury, Druid buff, Necromancer reanimation.
 */
export function applyAuthenticTurnStart(state: BattleState, nextPlayer: number): BattleState {
  const nextTurn = nextPlayer === 0 ? state.turn + 1 : state.turn;
  const gold = [...state.gold];
  gold[nextPlayer] += getPlayerManaIncome(state, nextPlayer);

  let shrinePower = 0;
  for (let i = 0; i < state.terrain.length; i++) {
    if (state.owners[i] === nextPlayer && nextPlayer === 0 && (state.terrain[i] === TERRAIN.TEMPLE || state.terrain[i] === TERRAIN.STANDING_STONE)) {
      shrinePower += 6;
    }
  }

  let bones = [...(state.bones ?? [])];
  let nextUid = state.nextUid;
  const newlySpawned: UnitInstance[] = [];
  const events: { log: string | null; float?: { x: number; y: number; text: string; kind: 'damage' | 'heal' | 'gold' | 'capture' | 'buff' } }[] = [];

  let units: UnitInstance[] = state.units.map((u) => {
    if (u.hp <= 0 || u.owner !== nextPlayer) return u;
    const tileIdx = u.y * state.w + u.x;
    const tile = state.terrain[tileIdx];
    let hp = u.hp;

    if (u.defId === UNIT_ID.SKELETON) {
      hp = Math.max(0, hp - 1);
      if (hp <= 0) {
        if (!bones.some((b) => b.x === u.x && b.y === u.y)) bones.push({ x: u.x, y: u.y });
        events.push({ log: 'A Skeleton crumbled to dust.', float: { x: u.x, y: u.y, text: '-1 KO', kind: 'damage' } });
      }
    } else if (hp > u.maxHp) {
      hp = Math.max(u.maxHp, hp - 1);
    } else {
      const onFriendlyStruct = CAPTURABLE_TERRAINS.has(tile) && state.owners[tileIdx] >= 0 && areAllies(state, state.owners[tileIdx], nextPlayer);
      const regen =
        (onFriendlyStruct ? GAME_RULES.STRUCTURE_REGEN_HP : 0) +
        (getUnitDef(u.defId).abilityId === ABILITY_ID.ROOT_MEND ? GAME_RULES.ENT_REGEN_HP : 0);
      hp = Math.min(u.maxHp, hp + regen);
    }

    return { ...u, hp, moved: false, acted: false, capturedThisTurn: false, blessed: false, abilityCooldown: Math.max(0, (u.abilityCooldown ?? 0) - 1) };
  });

  const activeHelpers = units.filter((u) => u.hp > 0 && u.owner === nextPlayer);
  for (const helper of activeHelpers) {
    if (helper.defId === UNIT_ID.MONK) {
      units = units.map((u) =>
        u.hp > 0 && u.uid !== helper.uid && areAllies(state, u.owner, nextPlayer) && manhattan(helper.x, helper.y, u.x, u.y) === 1 && u.hp < u.maxHp
          ? { ...u, hp: Math.min(u.maxHp, u.hp + GAME_RULES.MONK_HEAL_HP), cursed: false }
          : u,
      );
      const boneIdx = bones.findIndex((b) => manhattan(helper.x, helper.y, b.x, b.y) <= 1);
      if (boneIdx >= 0) {
        const buried = bones[boneIdx];
        bones = bones.filter((_, idx) => idx !== boneIdx);
        units = units.map((u) => (u.uid === helper.uid ? { ...u, maxHp: u.maxHp + 1, hp: u.hp + 1 } : u));
        events.push({ log: 'Monk buried bones (+1 max strength)!', float: { x: buried.x, y: buried.y, text: '+1 MAX', kind: 'heal' } });
      }
    }

    if (helper.defId === UNIT_ID.DRUID) {
      units = units.map((u) => {
        if (u.hp > 0 && u.uid !== helper.uid && areAllies(state, u.owner, nextPlayer) && manhattan(helper.x, helper.y, u.x, u.y) === 1) {
          const boosted = Math.min(u.maxHp + GAME_RULES.DRUID_BUFF_STR, u.hp + GAME_RULES.DRUID_BUFF_STR);
          if (boosted > u.hp) events.push({ log: null, float: { x: u.x, y: u.y, text: '+5 STR', kind: 'buff' } });
          return { ...u, hp: boosted, cursed: false };
        }
        return u;
      });
    }

    if (helper.defId === UNIT_ID.NECROMANCER || helper.defId === UNIT_ID.ZEMOUREGAL) {
      units = units.map((u) =>
        u.hp > 0 && u.defId === UNIT_ID.SKELETON && areAllies(state, u.owner, nextPlayer) && manhattan(helper.x, helper.y, u.x, u.y) === 1 && u.hp < u.maxHp
          ? { ...u, hp: u.maxHp }
          : u,
      );
      const boneIdx = bones.findIndex((b) =>
        manhattan(helper.x, helper.y, b.x, b.y) === 1 &&
        !units.some((u) => u.hp > 0 && u.x === b.x && u.y === b.y) &&
        !newlySpawned.some((u) => u.x === b.x && u.y === b.y),
      );
      if (boneIdx >= 0) {
        const spot = bones[boneIdx];
        bones = bones.filter((_, idx) => idx !== boneIdx);
        const skelDef = getUnitDef(UNIT_ID.SKELETON);
        newlySpawned.push({
          uid: nextUid++, defId: UNIT_ID.SKELETON, owner: nextPlayer, x: spot.x, y: spot.y,
          hp: skelDef.maxStr, maxHp: skelDef.maxStr, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false, abilityCooldown: 0,
        });
        events.push({
          log: `${helper.name || getUnitDef(helper.defId).name} reanimated a Skeleton from bones!`,
          float: { x: spot.x, y: spot.y, text: 'RAISED!', kind: 'buff' },
        });
      }
    }
  }

  let next: BattleState = {
    ...state, activePlayer: nextPlayer, turn: nextTurn, gold, bones, nextUid,
    units: [...units, ...newlySpawned],
    godPower: nextPlayer === 0 ? Math.min(GAME_RULES.MAX_GOD_POWER, state.godPower + shrinePower) : state.godPower,
    selectedUid: null, selectedPortal: null, undoSnapshot: null, activeWalk: null,
  };
  for (const ev of events) next = addBattleEvent(next, ev.log, ev.float);
  return next;
}
