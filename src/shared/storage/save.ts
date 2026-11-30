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

export function getCampaignProgress(store: SaveStore, campaignId: string): CampaignProgress {
  return (
    store[campaignId] ?? {
      completedMissionIds: [],
      unlockedUnitIds: [],
      medals: {},
    }
  );
}

export function recordMissionVictory(
  campaign: CampaignData,
  mission: MissionDef,
  battle: BattleState,
): SaveStore {
  const store = loadProgressStore();
  const prev = getCampaignProgress(store, campaign.id);
  const completed = new Set(prev.completedMissionIds);
  completed.add(mission.id);

  const unlocked = new Set([...prev.unlockedUnitIds, ...mission.rewards]);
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
