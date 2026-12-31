import { ABILITY_ID, UNIT_CAPABILITY, UNIT_ID } from '@/domain/constants';
import { CAPTURABLE_TERRAINS, TERRAIN } from '@/domain/terrain';
import type { BattleState, UnitDef } from '@/domain/types';
import { canUnitCapture, canUnitHitFlying, getUnitDef, ROLES } from '@/domain/units';
import { areAllies, canSummonUnitByRank, getPlayerManaIncome, manhattan, summonUnitAtPortal, willSummonRankUp } from '../engine';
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
  const ownedPortals: { x: number; y: number }[] = [];
  for (let idx = 0; idx < state.terrain.length; idx++) {
    const t = state.terrain[idx];
    if ((t === TERRAIN.PORTAL || t === TERRAIN.TEMP_PORTAL) && state.owners[idx] === playerIdx) {
      ownedPortals.push({ x: idx % state.w, y: Math.floor(idx / state.w) });
    }
  }
  const distToOwnPortal = (x: number, y: number) =>
    ownedPortals.length > 0 ? Math.min(...ownedPortals.map((p) => manhattan(x, y, p.x, p.y))) : 0;

  let neutralTotal = 0;
  let nearbyHighValue = 0;
  let nearbyTotal = 0;
  let hasEnemyPortals = false;
  for (let idx = 0; idx < state.terrain.length; idx++) {
    const t = state.terrain[idx];
    if (!CAPTURABLE_TERRAINS.has(t)) continue;
    const own = state.owners[idx];
    const isPortal = t === TERRAIN.PORTAL || t === TERRAIN.TEMP_PORTAL;
    if (isPortal && own >= 0 && !areAllies(state, own, playerIdx)) hasEnemyPortals = true;
    if (own >= 0 && areAllies(state, own, playerIdx)) continue;
    const x = idx % state.w;
    const y = Math.floor(idx / state.w);
    const occ = state.units.find((u) => u.hp > 0 && u.x === x && u.y === y);
    if (occ && areAllies(state, occ.owner, playerIdx) && canUnitCapture(occ.defId)) continue;
    const isHighValue = t === TERRAIN.TOWER || t === TERRAIN.TEMPLE || isPortal;
    if (own < 0) neutralTotal++;
    const nearDist = distToOwnPortal(x, y);
    if (nearDist <= 14) {
      nearbyTotal++;
      if (isHighValue && (own < 0 || !occ)) nearbyHighValue++;
    }
  }

  const hasObjectiveStructures =
    state.objective?.kind === 'capture_structures' || state.objective?.kind === 'dominate';
  const capturerCount = ownUnits.filter((u) => canUnitCapture(u.defId)).length;
  const targetCapturers =
    neutralTotal === 0 && !hasEnemyPortals && !hasObjectiveStructures
      ? 0
      : Math.min(3, 1 + (nearbyHighValue >= 2 || nearbyTotal >= 4 ? 1 : 0) + (nearbyHighValue >= 4 || nearbyTotal >= 7 ? 1 : 0));
  const topTarget = ranked[0];
  const antiAirEmergency = wantsAntiAir && ourAntiAir === 0 && ranked.some((u) => isAntiAirCounter(u));
  const affordableCapturer = [...unlockedDefs]
    .filter((u) => canUnitCapture(u) && u.cost <= gold)
    .sort((a, b) => a.cost - b.cost || scoreDef(b) - scoreDef(a))[0];

  let maxEnemyIncome = 0;
  for (let p = 0; p < state.numPlayers; p++) {
    if (!areAllies(state, p, playerIdx)) maxEnemyIncome = Math.max(maxEnemyIncome, getPlayerManaIncome(state, p));
  }

  const needsFirstCapturer = capturerCount === 0 && targetCapturers > 0 && aliveCount >= 1;
  const wantsExtraCapturer =
    capturerCount > 0 &&
    capturerCount < targetCapturers &&
    (nearbyHighValue >= 1 || nearbyTotal >= 3) &&
    (
      // Spend 50g on an extra capturer early instead of sitting idle saving, or when economy lags / multiple portals exist
      (topTarget && gold < topTarget.cost && state.turn <= 8) ||
      (ownedPortals.length >= 2 && topTarget && gold >= topTarget.cost + (affordableCapturer?.cost ?? 50)) ||
      (aliveCount >= 4 && income <= maxEnemyIncome && !(topTarget && gold >= topTarget.cost && willSummonRankUp(state, playerIdx, topTarget.id)))
    );

  if (!antiAirEmergency && affordableCapturer && (needsFirstCapturer || wantsExtraCapturer)) {
    return { pick: affordableCapturer, shouldSave: false };
  }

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
