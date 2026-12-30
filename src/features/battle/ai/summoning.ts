import { ABILITY_ID, UNIT_CAPABILITY, UNIT_ID } from '@/domain/constants';
import { CAPTURABLE_TERRAINS, TERRAIN } from '@/domain/terrain';
import type { BattleState, UnitDef } from '@/domain/types';
import { canUnitCapture, canUnitHitFlying, getUnitDef, ROLES } from '@/domain/units';
import { areAllies, canSummonUnitByRank, getPlayerManaIncome, summonUnitAtPortal, willSummonRankUp } from '../engine';
import type { AiWeights } from './weights';

function isUtilityUnit(def: UnitDef): boolean {
  return (
    def.abilityId === ABILITY_ID.BRAINWASH ||
    def.id === UNIT_ID.PORTAL_MAGE ||
    def.id === UNIT_ID.JADE_VINE ||
    def.role === ROLES.SUPPORT
  );
}

function isAntiAirCounter(def: UnitDef): boolean {
  if (!canUnitHitFlying(def)) return false;
  return (
    def.role === ROLES.RANGED ||
    def.role === ROLES.MAGE ||
    (def.flags & UNIT_CAPABILITY.ANTI_AIR) !== 0 ||
    def.maxStr >= 15
  );
}

function combatValue(def: UnitDef): number {
  const utilityPenalty = isUtilityUnit(def) ? 0.55 : 1;
  return Math.round((def.cost + def.maxStr * 8) * utilityPenalty);
}

/**
 * Picks the best unlocked unit to summon at an owned portal, balancing:
 * - Anti-air response when enemies field Flying units (Owls, Icyenes, Aviansies, Dragons)
 * - Utility/support caps so cheap high-level utility units (e.g. Lv 3 Sea Slug) aren't spammed
 * - Capturer maintenance for neutral structures / rival portals
 * - Faction Rank-Up progression & combat value (cost + strength)
 */
export function pickSummonCandidate(
  state: BattleState,
  playerIdx: number,
  w: AiWeights,
): { pick: UnitDef | null; shouldSave: boolean } {
  const roster = playerIdx === 0 ? state.playerRoster : (state.enemyRosters[playerIdx] ?? []);
  if (roster.length === 0) return { pick: null, shouldSave: false };

  const unlockedDefs = roster.filter((id) => canSummonUnitByRank(state, playerIdx, id)).map((id) => getUnitDef(id));
  if (unlockedDefs.length === 0) return { pick: null, shouldSave: false };

  const ownUnits = state.units.filter((u) => u.hp > 0 && u.owner === playerIdx);
  const enemies = state.units.filter((u) => u.hp > 0 && !areAllies(state, u.owner, playerIdx));
  const aliveCount = ownUnits.length;
  const gold = state.gold[playerIdx] ?? 0;
  const income = getPlayerManaIncome(state, playerIdx);

  const enemyFlyers = enemies.filter((e) => getUnitDef(e.defId).role === ROLES.FLYING).length;
  const ourAntiAir = ownUnits.filter((u) => isAntiAirCounter(getUnitDef(u.defId))).length;
  const neededAntiAir = enemyFlyers > 0 ? Math.min(3, Math.max(2, Math.ceil(enemyFlyers * 0.6))) : 0;
  const wantsAntiAir = neededAntiAir > ourAntiAir;

  const isOverCap = (def: UnitDef): boolean => {
    const sameCount = ownUnits.filter((u) => u.defId === def.id).length;
    if (def.abilityId === ABILITY_ID.BRAINWASH || def.id === UNIT_ID.PORTAL_MAGE || def.id === UNIT_ID.JADE_VINE) {
      return sameCount >= (aliveCount >= 8 ? 2 : 1);
    }
    if (def.role === ROLES.SUPPORT) {
      const totalSupport = ownUnits.filter((u) => getUnitDef(u.defId).role === ROLES.SUPPORT).length;
      return totalSupport >= (aliveCount >= 5 ? 2 : 1);
    }
    return false;
  };

  const scoreDef = (def: UnitDef): number => {
    let sc = combatValue(def);
    if (willSummonRankUp(state, playerIdx, def.id)) sc += isUtilityUnit(def) ? 140 : 280;
    if (wantsAntiAir && isAntiAirCounter(def)) sc += 320 + (def.role === ROLES.RANGED || def.role === ROLES.MAGE ? 90 : 0);
    if (isOverCap(def)) sc -= 600;
    return sc;
  };

  const ranked = [...unlockedDefs].sort((a, b) => scoreDef(b) - scoreDef(a) || b.cost - a.cost);

  const hasNeutralStructs = state.terrain.some((t, idx) => {
    if (!CAPTURABLE_TERRAINS.has(t) || state.owners[idx] >= 0) return false;
    const occ = state.units.find((u) => u.hp > 0 && u.x === idx % state.w && u.y === Math.floor(idx / state.w));
    return !occ || areAllies(state, occ.owner, playerIdx);
  });
  const hasEnemyPortals = state.terrain.some(
    (t, idx) =>
      (t === TERRAIN.PORTAL || t === TERRAIN.TEMP_PORTAL) &&
      state.owners[idx] >= 0 &&
      !areAllies(state, state.owners[idx], playerIdx),
  );
  const hasObjectiveStructures =
    state.objective?.kind === 'capture_structures' || state.objective?.kind === 'dominate';
  const hasCapturer = ownUnits.some((u) => canUnitCapture(u.defId));
  const needsCapturer =
    ((hasNeutralStructs && aliveCount >= 2) ||
      ((hasEnemyPortals || hasObjectiveStructures) && aliveCount >= 2)) &&
    !(wantsAntiAir && ourAntiAir === 0 && ranked.some((u) => isAntiAirCounter(u)));

  const capturerDef = needsCapturer && !hasCapturer ? ranked.find((u) => canUnitCapture(u) && u.cost <= gold) : undefined;
  if (capturerDef) return { pick: capturerDef, shouldSave: false };

  const topTarget = ranked[0];
  const shouldSave =
    w.terrainDefenseBonus > 0 &&
    (aliveCount >= 2 || (wantsAntiAir && ourAntiAir === 0 && isAntiAirCounter(topTarget))) &&
    topTarget &&
    topTarget.cost > gold &&
    topTarget.cost <= gold + income * 2;

  if (shouldSave) return { pick: null, shouldSave: true };
  return { pick: ranked.find((u) => u.cost <= gold) ?? null, shouldSave: false };
}

export function summonAtOwnedPortals(
  state: BattleState,
  playerIdx: number,
  w: AiWeights,
  onStep?: (next: BattleState) => void,
): BattleState {
  if (state.fixedArmy || (w.portalCaptureBonus <= 5 && playerIdx === 0)) return state;
  let next = state;
  for (let i = 0; i < next.terrain.length; i++) {
    const t = next.terrain[i];
    if ((t !== TERRAIN.PORTAL && t !== TERRAIN.TEMP_PORTAL) || next.owners[i] !== playerIdx) continue;
    const { pick, shouldSave } = pickSummonCandidate(next, playerIdx, w);
    if (shouldSave || !pick) continue;
    const after = summonUnitAtPortal(next, i % next.w, Math.floor(i / next.w), pick.id);
    if (after !== next) {
      next = after;
      onStep?.(next);
    }
  }
  return next;
}
