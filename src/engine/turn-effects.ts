import { getTerrainIncome, TERRAIN } from '../data/terrain';
import { getUnitDef } from '../data/units';
import type { BattleState, UnitInstance } from '../types/game';
import { addBattleEvent } from './abilities';
import { areAllies, getUnitAt, manhattan } from './grid';

/**
 * Runs authentic Armies of Gielinor turn-start effects for `playerIdx`:
 * - Mana income from owned structures (halved if an enemy stands on the structure!)
 * - Skeleton (20) natural -1 strength decay per turn (crumbles at 0, dropping Bones)
 * - Druid over-buffed units (hp > maxHp) decay -1 per turn toward maxHp
 * - Druid (32) Nature's Might: +5 strength (up to maxHp + 5) to adjacent allies + cures curse
 * - Monk (10): heals adjacent allies +3, buries adjacent Bones for permanent +1 maxHp
 * - Necromancer (21) / Zemouregal (88): fully heals adjacent Skeletons & reanimates adjacent Bones into free Skeletons!
 */
export function applyAuthenticTurnStart(state: BattleState, nextPlayer: number): BattleState {
  const nextTurn = nextPlayer === 0 ? state.turn + 1 : state.turn;
  const gold = [...state.gold];
  let income = 25;
  let shrinePower = 0;

  for (let i = 0; i < state.terrain.length; i++) {
    if (state.owners[i] !== nextPlayer) continue;
    const x = i % state.w;
    const y = Math.floor(i / state.w);
    const occupant = getUnitAt(state, x, y);
    const contested = occupant !== undefined && !areAllies(state, occupant.owner, nextPlayer);
    const rawIncome = getTerrainIncome(state.terrain[i]);
    income += contested ? Math.floor(rawIncome / 2) : rawIncome;

    if (nextPlayer === 0 && (state.terrain[i] === TERRAIN.TEMPLE || state.terrain[i] === TERRAIN.STANDING_STONE)) {
      shrinePower += 6;
    }
  }
  gold[nextPlayer] += income;

  let bones = [...(state.bones ?? [])];
  let nextUid = state.nextUid;
  const newlySpawned: UnitInstance[] = [];
  const events: { log: string | null; float?: { x: number; y: number; text: string; kind: 'damage' | 'heal' | 'gold' | 'capture' | 'buff' } }[] = [];

  // 1. Refresh units, apply Skeleton decay (-1/turn), Druid over-buff decay (-1/turn), and village/Ent regen
  let units: UnitInstance[] = state.units.map((u) => {
    if (u.hp <= 0 || u.owner !== nextPlayer) return u;
    const tile = state.terrain[u.y * state.w + u.x];
    let hp = u.hp;

    // Authentic Skeleton decay (-1 per turn)
    if (u.defId === 20) {
      hp = Math.max(0, hp - 1);
      if (hp <= 0) {
        if (!bones.some((b) => b.x === u.x && b.y === u.y)) bones.push({ x: u.x, y: u.y });
        events.push({ log: 'A Skeleton crumbled to dust.', float: { x: u.x, y: u.y, text: '-1 KO', kind: 'damage' } });
      }
    } else if (hp > u.maxHp) {
      // Druid Nature's Might bonus decays by 1 per turn when above base max
      hp = Math.max(u.maxHp, hp - 1);
    } else {
      const regen = (tile === TERRAIN.VILLAGE || tile === TERRAIN.TEMPLE ? 2 : 0) + (getUnitDef(u.defId).abilityId === 14 ? 4 : 0);
      hp = Math.min(u.maxHp, hp + regen);
    }

    return {
      ...u,
      hp,
      moved: false,
      acted: false,
      blessed: false,
      abilityCooldown: Math.max(0, (u.abilityCooldown ?? 0) - 1),
    };
  });

  // 2. Apply authentic passive helper auras (Monk, Druid, Necromancer/Zemouregal)
  const activeHelpers = units.filter((u) => u.hp > 0 && u.owner === nextPlayer);
  for (const helper of activeHelpers) {
    // MONK (10): Heal adjacent allies +3 & bury adjacent Bones (+1 permanent maxHp)
    if (helper.defId === 10) {
      units = units.map((u) => {
        if (u.hp > 0 && u.uid !== helper.uid && areAllies(state, u.owner, nextPlayer) && manhattan(helper.x, helper.y, u.x, u.y) === 1 && u.hp < u.maxHp) {
          return { ...u, hp: Math.min(u.maxHp, u.hp + 3), cursed: false };
        }
        return u;
      });
      const boneIdx = bones.findIndex((b) => manhattan(helper.x, helper.y, b.x, b.y) <= 1);
      if (boneIdx >= 0) {
        const buried = bones[boneIdx];
        bones = bones.filter((_, idx) => idx !== boneIdx);
        units = units.map((u) => (u.uid === helper.uid ? { ...u, maxHp: u.maxHp + 1, hp: u.hp + 1 } : u));
        events.push({ log: 'Monk buried bones (+1 max strength)!', float: { x: buried.x, y: buried.y, text: '+1 MAX', kind: 'heal' } });
      }
    }

    // DRUID (32): Nature's Might — +5 strength (up to maxHp + 5) to all adjacent allies & cure curse
    if (helper.defId === 32) {
      units = units.map((u) => {
        if (u.hp > 0 && u.uid !== helper.uid && areAllies(state, u.owner, nextPlayer) && manhattan(helper.x, helper.y, u.x, u.y) === 1) {
          const cap = u.maxHp + 5;
          const boosted = Math.min(cap, u.hp + 5);
          if (boosted > u.hp) {
            events.push({ log: null, float: { x: u.x, y: u.y, text: '+5 STR', kind: 'buff' } });
          }
          return { ...u, hp: boosted, cursed: false };
        }
        return u;
      });
    }

    // NECROMANCER (21) & ZEMOUREGAL (88): Fully heal adjacent Skeletons + auto-reanimate adjacent Bones into free Skeletons
    if (helper.defId === 21 || helper.defId === 88) {
      units = units.map((u) => {
        if (u.hp > 0 && u.defId === 20 && areAllies(state, u.owner, nextPlayer) && manhattan(helper.x, helper.y, u.x, u.y) === 1 && u.hp < u.maxHp) {
          return { ...u, hp: u.maxHp };
        }
        return u;
      });
      const boneIdx = bones.findIndex((b) => {
        if (manhattan(helper.x, helper.y, b.x, b.y) !== 1) return false;
        const occupied = units.some((u) => u.hp > 0 && u.x === b.x && u.y === b.y) || newlySpawned.some((u) => u.x === b.x && u.y === b.y);
        return !occupied;
      });
      if (boneIdx >= 0) {
        const spot = bones[boneIdx];
        bones = bones.filter((_, idx) => idx !== boneIdx);
        const skelDef = getUnitDef(20);
        newlySpawned.push({
          uid: nextUid++,
          defId: 20,
          owner: nextPlayer,
          x: spot.x,
          y: spot.y,
          hp: skelDef.maxStr,
          maxHp: skelDef.maxStr,
          moved: false,
          acted: false,
          trinket: -1,
          flags: 0,
          blessed: false,
          cursed: false,
          abilityCooldown: 0,
        });
        events.push({
          log: `${helper.name || getUnitDef(helper.defId).name} reanimated a Skeleton from bones!`,
          float: { x: spot.x, y: spot.y, text: 'RAISED!', kind: 'buff' },
        });
      }
    }
  }

  let next: BattleState = {
    ...state,
    activePlayer: nextPlayer,
    turn: nextTurn,
    gold,
    bones,
    nextUid,
    units: [...units, ...newlySpawned],
    godPower: nextPlayer === 0 ? Math.min(100, state.godPower + shrinePower) : state.godPower,
    selectedUid: null,
    selectedPortal: null,
    undoSnapshot: null,
    activeWalk: null,
  };

  for (const ev of events) {
    next = addBattleEvent(next, ev.log, ev.float);
  }
  return next;
}
