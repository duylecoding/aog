// Turn start/end lifecycle orchestration: mana income, structure capture, portal burn, and outcome checks.
import { GAME_RULES } from '@/domain/constants';
import { CAPTURABLE_TERRAINS, getStructureMaxHp, getTerrainIncome, TERRAIN, TERRAIN_NAMES } from '@/domain/terrain';
import type { BattleState } from '@/domain/types';
import { canUnitCapture, getUnitDef } from '@/domain/units';
import { addBattleEvent, getPlayerManaIncome } from './capture';
import { applyBuffedDamage, getEffectiveStrength } from './combat';
import { areAllies } from './grid';
import { evaluateOutcome } from './state';
import { runUnitTurnUpkeep } from './turn-upkeep';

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
 * Mana income, unit status upkeep, structure capture progression, enemy portal burn, and outcome transitions.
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

  const upkeep = runUnitTurnUpkeep(state, nextPlayer);
  let { units, nextUid } = upkeep;
  const { bones, captureHp, events, newlySpawned, poisonKilled } = upkeep;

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
