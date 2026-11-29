import { getUnitDef } from '../data/units';
import type { BattleState, GodId } from '../types/game';

const GOD_IDS: GodId[] = [0, 1, 2, 3, 4, 5];

/**
 * Initializes authentic Armies of Gielinor Faction Ranks (God Favour Levels 1..5).
 * Every faction starts at Rank 1 (or the lowest available unit level in that faction's roster
 * so a faction with only higher-level unlocks is never soft-locked).
 */
export function createInitialFactionRanks(
  numPlayers: number,
  playerRoster: number[],
  enemyRosters: Record<number, number[]>,
): Record<number, Record<number, number>> {
  const ranks: Record<number, Record<number, number>> = {};
  for (let p = 0; p < numPlayers; p++) {
    const roster = p === 0 ? playerRoster : (enemyRosters[p] ?? []);
    const byGod: Record<number, number> = {};
    for (const g of GOD_IDS) {
      const levels = roster.map((id) => getUnitDef(id)).filter((d) => d.god === g).map((d) => d.level);
      byGod[g] = levels.length > 0 ? Math.max(1, Math.min(...levels)) : 1;
    }
    ranks[p] = byGod;
  }
  return ranks;
}

/**
 * Returns the player's current unlocked Faction Rank (1..5) for `godId`.
 * Neutral units (`godId === -1`) unlock up to the highest Rank achieved with ANY god.
 */
export function getEffectiveFactionRank(
  state: Pick<BattleState, 'factionRanks'>,
  playerIdx: number,
  godId: GodId | number,
): number {
  const playerRanks = state.factionRanks?.[playerIdx];
  if (!playerRanks) return 1;
  if (godId < 0) {
    let best = 1;
    for (const g of GOD_IDS) {
      const r = playerRanks[g] ?? 1;
      if (r > best) best = r;
    }
    return best;
  }
  return playerRanks[godId] ?? 1;
}

/** Returns true if `playerIdx` has reached the required Faction Rank to summon `defId`. */
export function canSummonUnitByRank(
  state: Pick<BattleState, 'factionRanks'>,
  playerIdx: number,
  defId: number,
): boolean {
  const def = getUnitDef(defId);
  return def.level <= getEffectiveFactionRank(state, playerIdx, def.god);
}

/**
 * Authentic AoG progression: summoning a unit whose level matches your current highest unlocked
 * Faction Rank for that god increases that god's Rank by +1 (up to Rank 5), unlocking the next tier!
 */
export function willSummonRankUp(
  state: Pick<BattleState, 'factionRanks'>,
  playerIdx: number,
  defId: number,
): boolean {
  const def = getUnitDef(defId);
  if (def.god < 0) return false;
  const cur = getEffectiveFactionRank(state, playerIdx, def.god);
  return def.level === cur && cur < 5;
}

export function applySummonRankUp(
  factionRanks: Record<number, Record<number, number>> | undefined,
  playerIdx: number,
  defId: number,
): { nextRanks: Record<number, Record<number, number>>; rankedUpTo: number | null } {
  const base = factionRanks ?? {};
  const playerMap = { ...(base[playerIdx] ?? { 0: 1, 1: 1, 2: 1, 3: 1, 4: 1, 5: 1 }) };
  const def = getUnitDef(defId);
  if (def.god >= 0) {
    const cur = playerMap[def.god] ?? 1;
    if (def.level === cur && cur < 5) {
      playerMap[def.god] = cur + 1;
      return { nextRanks: { ...base, [playerIdx]: playerMap }, rankedUpTo: cur + 1 };
    }
  }
  return { nextRanks: { ...base, [playerIdx]: playerMap }, rankedUpTo: null };
}
