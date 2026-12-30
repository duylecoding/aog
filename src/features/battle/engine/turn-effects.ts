import { ABILITY_ID, GAME_RULES, UNIT_ID } from '@/domain/constants';
import { CAPTURABLE_TERRAINS, getMoveCost, getStructureMaxHp, getTerrainIncome, TERRAIN, TERRAIN_NAMES } from '@/domain/terrain';
import type { BattleState, FloatingText, UnitInstance } from '@/domain/types';
import { canUnitCapture, getUnitDef } from '@/domain/units';
import { addBattleEvent, getPlayerManaIncome } from './capture';
import { applyBuffedDamage, getEffectiveStrength } from './combat';
import { areAllies, manhattan } from './grid';
import { evaluateOutcome, facingFromDelta } from './state';

export { getPlayerManaIncome };

function tickSmokeTiles(smoke: Record<number, number> | undefined): Record<number, number> {
  if (!smoke) return {};
  const next: Record<number, number> = {};
  for (const [k, v] of Object.entries(smoke)) {
    if (v > 1) next[Number(k)] = v - 1;
  }
  return next;
}

/**
 * Runs authentic Armies of Gielinor turn-start effects for `nextPlayer`:
 * Mana income, smoke/entangle timers, Skeleton/Druid-buff decay, poison ticks,
 * structure/Ent regen, Monk heal/bury/cure, Druid +5 PWR aura, Necromancer reanimation.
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
  const captureHp = { ...(state.captureHp ?? {}) };
  let nextUid = state.nextUid;
  const newlySpawned: UnitInstance[] = [];
  const events: { log: string | null; float?: Omit<FloatingText, 'id' | 'createdAt'> }[] = [];
  const endedPlayer = state.activePlayer;

  const necromancers = state.units.filter(
    (n) => n.hp > 0 && (n.defId === UNIT_ID.NECROMANCER || n.defId === UNIT_ID.ZEMOUREGAL) && areAllies(state, n.owner, nextPlayer),
  );

  let units: UnitInstance[] = state.units.map((u) => {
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
          if (!bones.some((b) => b.x === u.x && b.y === u.y)) bones.push({ x: u.x, y: u.y });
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
      ...u,
      hp,
      decayLost,
      moved: false,
      acted: false,
      capturedThisTurn: false,
      blessed: false,
      shielded: false,
      speedBoost: false,
      vampiric: false,
      abilityCooldown: Math.max(0, (u.abilityCooldown ?? 0) - 1),
    };
  });

  const druids = units.filter((d) => d.hp > 0 && d.defId === UNIT_ID.DRUID && areAllies(state, d.owner, nextPlayer));
  const curers = units.filter((c) => c.hp > 0 && (c.defId === UNIT_ID.DRUID || c.defId === UNIT_ID.MONK || c.defId === UNIT_ID.PRIEST) && areAllies(state, c.owner, nextPlayer));
  const songstresses = units.filter((s) => s.hp > 0 && s.defId === UNIT_ID.ELF_SONGSTRESS && areAllies(state, s.owner, nextPlayer));
  let poisonKilled = false;

  units = units.map((u) => {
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
          if (!bones.some((b) => b.x === nextU.x && b.y === nextU.y)) bones.push({ x: nextU.x, y: nextU.y });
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
        if (
          u.hp > 0 &&
          u.defId === UNIT_ID.SKELETON &&
          areAllies(state, u.owner, nextPlayer) &&
          manhattan(helper.x, helper.y, u.x, u.y) === 1 &&
          lostToDecay > 0
        ) {
          const restored = Math.min(u.maxHp - u.hp, lostToDecay);
          if (restored > 0) {
            events.push({ log: null, float: { x: u.x, y: u.y, text: `+${restored} DECAY`, kind: 'heal' } });
          }
          return { ...u, hp: u.hp + restored, decayLost: 0 };
        }
        return u;
      });
      const skelDef = getUnitDef(UNIT_ID.SKELETON);
      const boneIdx = bones.findIndex((b) =>
        manhattan(helper.x, helper.y, b.x, b.y) === 1 &&
        getMoveCost(skelDef, state.terrain[b.y * state.w + b.x]) >= 0 &&
        !units.some((u) => u.hp > 0 && u.x === b.x && u.y === b.y) &&
        !newlySpawned.some((u) => u.x === b.x && u.y === b.y),
      );
      if (boneIdx >= 0) {
        const spot = bones[boneIdx];
        bones = bones.filter((_, idx) => idx !== boneIdx);
        newlySpawned.push({
          uid: nextUid++, defId: UNIT_ID.SKELETON, owner: nextPlayer, x: spot.x, y: spot.y,
          hp: skelDef.maxStr, maxHp: skelDef.maxStr, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false, abilityCooldown: 0,
          facing: facingFromDelta(helper.x, helper.y, spot.x, spot.y, helper.facing ?? 'se'),
        });
        events.push({
          log: `${helper.name || getUnitDef(helper.defId).name} reanimated a Skeleton from bones!`,
          float: { x: spot.x, y: spot.y, text: 'RAISED!', kind: 'buff' },
        });
      }
    }
  }

  let owners = state.owners;
  let capturedAny = false;
  let captureGodPower = 0;

  // Authentic AoG: standing on an unowned/enemy capturable structure ticks capture at the START of your turn (0 progress on landing).
  units = units.map((u) => {
    if (u.hp <= 0 || u.owner !== nextPlayer || (u.entangledTurns ?? 0) > 0 || !canUnitCapture(u.defId)) return u;
    const tileIdx = u.y * state.w + u.x;
    const tile = state.terrain[tileIdx];
    if (!CAPTURABLE_TERRAINS.has(tile)) return u;
    const own = owners[tileIdx];
    if (own >= 0 && areAllies(state, own, nextPlayer)) return u;

    const maxHp = getStructureMaxHp(tile);
    const curHp = captureHp[tileIdx] ?? maxHp;
    const remaining = Math.max(0, curHp - Math.max(1, getEffectiveStrength(u)));
    const uName = u.name || getUnitDef(u.defId).name;
    const fName = state.factionNames?.[nextPlayer];
    const actorLabel = fName ? `${uName} (${fName})` : uName;
    const sName = TERRAIN_NAMES[tile] ?? 'Structure';
    if (remaining <= 0) {
      if (owners === state.owners) owners = [...state.owners];
      owners[tileIdx] = nextPlayer;
      delete captureHp[tileIdx];
      capturedAny = true;
      if (nextPlayer === 0) captureGodPower += 12;
      const incomeBonus = getTerrainIncome(tile);
      const incomeLabel = incomeBonus > 0 ? ` (+${incomeBonus}★/turn)` : '';
      events.push({
        log: `${actorLabel} captured ${sName}!${incomeLabel}`,
        float: { x: u.x, y: u.y, text: incomeBonus > 0 ? `+${incomeBonus}★/TURN` : 'CAPTURED!', kind: 'capture' },
      });
    } else {
      captureHp[tileIdx] = remaining;
      const progress = maxHp - remaining;
      events.push({
        log: `${actorLabel} is capturing ${sName} (${progress}/${maxHp}).`,
        float: { x: u.x, y: u.y, text: `CAPTURE ${progress}/${maxHp}`, kind: 'capture' },
      });
    }
    return { ...u, capturedThisTurn: true };
  });

  // Authentic AoG: standing on an active enemy-owned Portal deals 5 damage per turn
  // to non-capturing units (Barbarians / Barbarian Spearwomen and neutral portals do not burn).
  let portalKilled = false;
  units = units.map((u) => {
    if (u.hp <= 0 || u.owner !== nextPlayer || canUnitCapture(u.defId)) return u;
    const tileIdx = u.y * state.w + u.x;
    const tile = state.terrain[tileIdx];
    if (tile !== TERRAIN.PORTAL && tile !== TERRAIN.TEMP_PORTAL) return u;
    const own = owners[tileIdx];
    if (own < 0 || areAllies(state, own, nextPlayer)) return u;

    const after = applyBuffedDamage(u.hp, u.druidBuff, GAME_RULES.UNOWNED_PORTAL_DAMAGE);
    const uName = u.name || getUnitDef(u.defId).name;
    if (after.hp <= 0) {
      portalKilled = true;
      if (!bones.some((b) => b.x === u.x && b.y === u.y)) bones.push({ x: u.x, y: u.y });
      delete captureHp[tileIdx];
      events.push({
        log: `${uName} was destroyed by enemy Portal energy (-${GAME_RULES.UNOWNED_PORTAL_DAMAGE} HP)!`,
        float: { x: u.x, y: u.y, text: `-${GAME_RULES.UNOWNED_PORTAL_DAMAGE} KO`, kind: 'damage' },
      });
      return { ...u, hp: 0, druidBuff: 0 };
    }
    events.push({
      log: `${uName} took ${GAME_RULES.UNOWNED_PORTAL_DAMAGE} damage from standing on an enemy Portal.`,
      float: { x: u.x, y: u.y, text: `-${GAME_RULES.UNOWNED_PORTAL_DAMAGE} PORTAL`, kind: 'damage' },
    });
    return { ...u, hp: after.hp, druidBuff: after.druidBuff };
  });

  let next: BattleState = {
    ...state, activePlayer: nextPlayer, turn: nextTurn, gold, owners, bones, captureHp, nextUid,
    units: [...units, ...newlySpawned],
    smokeTiles: tickSmokeTiles(state.smokeTiles),
    godPower: nextPlayer === 0 ? Math.min(GAME_RULES.MAX_GOD_POWER, state.godPower + shrinePower + captureGodPower) : state.godPower,
    selectedUid: null, selectedPortal: null, selectedEquipmentId: null, undoSnapshot: null, lastAction: null, activeWalk: null,
    floating: [],
  };
  for (const ev of events) next = addBattleEvent(next, ev.log, ev.float);
  return poisonKilled || capturedAny || portalKilled ? evaluateOutcome(next) : next;
}
