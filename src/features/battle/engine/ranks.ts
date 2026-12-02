import { GAME_RULES, PLAYABLE_GOD_IDS } from '@/domain/constants';
import type { BattleState, GodId } from '@/domain/types';
import { getUnitDef } from '@/domain/units';

/** Initializes authentic Armies of Gielinor Faction Ranks (God Favour Levels 1..5). */
export function createInitialFactionRanks(
  numPlayers: number,
  playerRoster: number[],
  enemyRosters: Record<number, number[]>,
): Record<number, Record<number, number>> {
  const ranks: Record<number, Record<number, number>> = {};
  for (let p = 0; p < numPlayers; p++) {
    const roster = p === 0 ? playerRoster : (enemyRosters[p] ?? []);
    const byGod: Record<number, number> = {};
    for (const g of PLAYABLE_GOD_IDS) {
      const levels = roster.map((id) => getUnitDef(id)).filter((d) => d.god === g).map((d) => d.level);
      byGod[g] = levels.length > 0 ? Math.max(1, Math.min(...levels)) : 1;
    }
    ranks[p] = byGod;
  }
  return ranks;
}

/** Returns current unlocked Faction Rank (1..5) for `godId` (Neutral matches highest God Rank). */
export function getEffectiveFactionRank(
  state: Pick<BattleState, 'factionRanks'>,
  playerIdx: number,
  godId: GodId | number,
): number {
  const playerRanks = state.factionRanks?.[playerIdx];
  if (!playerRanks) return 1;
  if (godId < 0) {
    let best = 1;
    for (const g of PLAYABLE_GOD_IDS) {
      const r = playerRanks[g] ?? 1;
      if (r > best) best = r;
    }
    return best;
  }
  return playerRanks[godId] ?? 1;
}

export function canSummonUnitByRank(
  state: Pick<BattleState, 'factionRanks'>,
  playerIdx: number,
  defId: number,
): boolean {
  const def = getUnitDef(defId);
  return def.level <= getEffectiveFactionRank(state, playerIdx, def.god);
}

function getHighestSummonableLevel(roster: number[] | undefined, godId: number, curRank: number): number {
  if (!roster || roster.length === 0) return curRank;
  const levels = roster.map((id) => getUnitDef(id)).filter((d) => d.god === godId && d.level <= curRank).map((d) => d.level);
  return levels.length > 0 ? Math.max(...levels) : curRank;
}

export function willSummonRankUp(
  state: Pick<BattleState, 'factionRanks'> & Partial<Pick<BattleState, 'playerRoster' | 'enemyRosters'>>,
  playerIdx: number,
  defId: number,
): boolean {
  const def = getUnitDef(defId);
  if (def.god < 0) return false;
  const cur = getEffectiveFactionRank(state, playerIdx, def.god);
  if (cur >= GAME_RULES.MAX_FACTION_RANK) return false;
  const roster = playerIdx === 0 ? state.playerRoster : state.enemyRosters?.[playerIdx];
  return def.level === getHighestSummonableLevel(roster, def.god, cur);
}

export function applySummonRankUp(
  factionRanks: Record<number, Record<number, number>> | undefined,
  playerIdx: number,
  defId: number,
  roster?: number[],
): { nextRanks: Record<number, Record<number, number>>; rankedUpTo: number | null } {
  const base = factionRanks ?? {};
  const playerMap = { ...(base[playerIdx] ?? { 0: 1, 1: 1, 2: 1, 3: 1, 4: 1, 5: 1 }) };
  const def = getUnitDef(defId);
  if (def.god >= 0) {
    const cur = playerMap[def.god] ?? 1;
    if (cur < GAME_RULES.MAX_FACTION_RANK && def.level === getHighestSummonableLevel(roster, def.god, cur)) {
      playerMap[def.god] = cur + 1;
      return { nextRanks: { ...base, [playerIdx]: playerMap }, rankedUpTo: cur + 1 };
    }
  }
  return { nextRanks: { ...base, [playerIdx]: playerMap }, rankedUpTo: null };
}
