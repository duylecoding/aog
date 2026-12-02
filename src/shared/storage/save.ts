import { getCampaignStarterTrinkets } from '@/domain/trinkets';
import type { BattleState, CampaignData, CampaignProgress, MissionDef, SaveStore } from '@/domain/types';

const PROGRESS_KEY = 'aog_progress_v2';
const QUICKSAVE_KEY = 'aog_quicksave_v2';

const CAMPAIGN_GOD_BY_ID: Record<string, number> = {
  saradomin: 0,
  zamorak: 1,
  guthix: 2,
  bandos: 4,
};

export function loadProgressStore(): SaveStore {
  try {
    const raw = localStorage.getItem(PROGRESS_KEY);
    return raw ? (JSON.parse(raw) as SaveStore) : {};
  } catch {
    return {};
  }
}

export function getCampaignProgress(
  store: SaveStore,
  campaignId: string,
  godId?: number,
  missions?: MissionDef[],
): CampaignProgress {
  const starters = getCampaignStarterTrinkets(godId ?? CAMPAIGN_GOD_BY_ID[campaignId] ?? -1);
  const existing = store[campaignId];
  if (!existing) {
    return {
      completedMissionIds: [],
      unlockedUnitIds: [],
      unlockedTrinketIds: starters,
      medals: {},
    };
  }
  let unlockedTrinketIds: number[];
  if (Array.isArray(existing.unlockedTrinketIds) && existing.unlockedTrinketIds.length > 0) {
    unlockedTrinketIds = existing.unlockedTrinketIds;
  } else {
    const set = new Set<number>(starters);
    if (missions && existing.completedMissionIds.length > 0) {
      const completed = new Set(existing.completedMissionIds);
      for (const m of missions) {
        if (completed.has(m.id) && m.trinket >= 0) set.add(m.trinket);
      }
    }
    unlockedTrinketIds = [...set];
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
  const unlockedTrinkets = new Set([...(prev.unlockedTrinketIds ?? getCampaignStarterTrinkets(campaign.godId))]);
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
  // Also unlock the lowest-difficulty starting mission if nothing has empty neighbors
  const hasRoot = campaign.missions.some((m) => m.neighbors.length === 0);
  if (!hasRoot && campaign.missions[0]?.id === mission.id) return true;
  return mission.neighbors.some((nId) => progress.completedMissionIds.includes(nId));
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
