import type { BattleState, CampaignData, CampaignProgress, MissionDef, SaveStore } from '@/domain/types';

const PROGRESS_KEY = 'aog_progress_v2';
const QUICKSAVE_KEY = 'aog_quicksave_v2';

export function loadProgressStore(): SaveStore {
  try {
    const raw = localStorage.getItem(PROGRESS_KEY);
    return raw ? (JSON.parse(raw) as SaveStore) : {};
  } catch {
    return {};
  }
}

export const EMPTY_PROGRESS: CampaignProgress = {
  completedMissionIds: [],
  unlockedUnitIds: [],
  unlockedTrinketIds: [],
  medals: {},
};

export function getCampaignProgress(
  store: SaveStore,
  campaignId: string,
  _godId?: number,
  missions?: MissionDef[],
): CampaignProgress {
  const existing = store[campaignId];
  if (!existing) {
    return {
      completedMissionIds: [],
      unlockedUnitIds: [],
      unlockedTrinketIds: [],
      medals: {},
    };
  }
  let unlockedTrinketIds: number[];
  if (missions) {
    // Always derive unlocked equipment strictly from beaten missions so stale localStorage
    // entries (e.g. old starter trinkets) can never grant unearned equipment.
    const completed = new Set(existing.completedMissionIds);
    const earned = new Set<number>();
    for (const m of missions) {
      if (completed.has(m.id) && m.trinket >= 0) earned.add(m.trinket);
    }
    unlockedTrinketIds = [...earned];
  } else {
    unlockedTrinketIds = Array.isArray(existing.unlockedTrinketIds) ? existing.unlockedTrinketIds : [];
  }
  return { ...existing, unlockedTrinketIds };
}

export function recordMissionVictory(
  campaign: CampaignData,
  mission: MissionDef,
  battle: BattleState,
): SaveStore {
  const store = loadProgressStore();
  const prev = getCampaignProgress(store, campaign.id, campaign.godId, campaign.missions);
  const completed = new Set(prev.completedMissionIds);
  completed.add(mission.id);

  const unlocked = new Set([...prev.unlockedUnitIds, ...mission.rewards]);
  const unlockedTrinkets = new Set([...(prev.unlockedTrinketIds ?? [])]);
  if (mission.trinket >= 0) unlockedTrinkets.add(mission.trinket);

  const medal: 'gold' | 'silver' | 'bronze' =
    battle.turn <= mission.goldTurnTarget && battle.damageTaken <= mission.goldDamageTarget
      ? 'gold'
      : battle.turn <= mission.goldTurnTarget + 5
        ? 'silver'
        : 'bronze';

  const rankOrder = { bronze: 1, silver: 2, gold: 3 };
  const prevMedal = prev.medals[mission.id];
  const bestMedal = prevMedal && rankOrder[prevMedal] > rankOrder[medal] ? prevMedal : medal;

  const updated: SaveStore = {
    ...store,
    [campaign.id]: {
      completedMissionIds: [...completed],
      unlockedUnitIds: [...unlocked],
      unlockedTrinketIds: [...unlockedTrinkets],
      medals: { ...prev.medals, [mission.id]: bestMedal },
    },
  };
  try {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(updated));
    localStorage.removeItem(QUICKSAVE_KEY);
  } catch {
    // ignore storage quota errors
  }
  return updated;
}

export function isMissionUnlocked(
  campaign: CampaignData,
  mission: MissionDef,
  progress: CampaignProgress,
): boolean {
  if (progress.completedMissionIds.includes(mission.id)) return true;
  if (mission.neighbors.length === 0) return true;
  // Unlock lowest-difficulty starting missions when no mission has empty neighbors (e.g. Saradomin)
  const hasRoot = campaign.missions.some((m) => m.neighbors.length === 0);
  if (!hasRoot) {
    const minDiff = Math.min(...campaign.missions.map((m) => m.difficulty));
    if (mission.difficulty === minDiff) return true;
  }
  return mission.neighbors.some((nId) => progress.completedMissionIds.includes(nId));
}

/**
 * Resolves the effective unit & equipment unlocks for launching a campaign mission.
 * - Normal progression (mission is organically unlocked): strictly returns earned unlocks.
 * - Skipped ahead (dev/free-play jump to a locked mission): grants a temporary minimum-viable
 *   baseline of all units & equipment from strictly lower-star missions (`m.difficulty < mission.difficulty`)
 *   merged with earned progress, without mutating saved progress.
 */
export function getEffectiveMissionUnlocks(
  campaign: CampaignData,
  mission: MissionDef,
  progress: CampaignProgress,
): { unlockedUnits: number[]; unlockedTrinkets: number[]; isSkipped: boolean } {
  const isSkipped = !isMissionUnlocked(campaign, mission, progress);
  const units = new Set<number>(progress.unlockedUnitIds);
  const trinkets = new Set<number>(progress.unlockedTrinketIds ?? []);

  if (isSkipped) {
    for (const m of campaign.missions) {
      if (m.difficulty >= mission.difficulty) continue;
      for (const uid of m.rewards) units.add(uid);
      if (m.trinket >= 0) trinkets.add(m.trinket);
    }
  }

  return {
    unlockedUnits: [...units],
    unlockedTrinkets: [...trinkets],
    isSkipped,
  };
}

export function saveQuickBattle(state: BattleState): void {
  try {
    localStorage.setItem(QUICKSAVE_KEY, JSON.stringify({ ...state, floating: [] }));
  } catch {
    // ignore
  }
}

export function loadQuickBattle(): BattleState | null {
  try {
    const raw = localStorage.getItem(QUICKSAVE_KEY);
    return raw ? (JSON.parse(raw) as BattleState) : null;
  } catch {
    return null;
  }
}

export function clearQuickBattle(): void {
  try {
    localStorage.removeItem(QUICKSAVE_KEY);
  } catch {
    // ignore
  }
}
