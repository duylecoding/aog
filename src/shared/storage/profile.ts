import { DEFAULT_COAT_OF_ARMS, type CoatOfArmsConfig } from '@/domain/heraldry';

export interface GameOptions {
  sfxVolume: number;
  musicVolume: number;
  aiDifficulty: 'casual' | 'tactical' | 'master';
  fogOfWar: boolean;
  showGridCoords: boolean;
  showBattlePopup: boolean;
  animationSpeed: 'normal' | 'fast';
}

export interface CustomArmyConfig {
  godId: number;
  unitIds: number[];
  trinketIds: number[];
  budget: number;
}

export interface AchievementDef {
  id: string;
  title: string;
  desc: string;
  icon: string;
}

export interface HighscoreEntry {
  campaignId: string;
  missionId: number;
  missionName: string;
  bestTurns: number;
  lowestDamage: number;
  medal: 'gold' | 'silver' | 'bronze';
}

export interface PlayerProfile {
  commanderName: string;
  coatOfArms: CoatOfArmsConfig;
  options: GameOptions;
  customArmy: CustomArmyConfig;
  unlockedAchievements: string[];
  highscores: HighscoreEntry[];
  totalKills: number;
  totalBattlesWon: number;
}

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'first_victory', title: 'First Blood on Gielinor', desc: 'Win your first battle in any campaign or skirmish.', icon: '⚔️' },
  { id: 'gold_strategist', title: 'Gilded Tactician', desc: 'Earn a Gold Medal by beating both turn and damage targets.', icon: '🥇' },
  { id: 'barrows_slayer', title: 'Barrows Vanquisher', desc: 'Slay a Barrows Brother or undead champion in battle.', icon: '💀' },
  { id: 'dragon_slayer', title: 'Dragon Slayer', desc: 'Defeat a mighty dragon unit on the battlefield.', icon: '🐉' },
  { id: 'bandos_champ', title: 'Champion of Bandos', desc: 'Complete the Wrath of Bandos expansion campaign.', icon: '🪓' },
  { id: 'zamorak_champ', title: 'Herald of Chaos', desc: 'Complete the Zamorak Returns campaign.', icon: '🔥' },
  { id: 'saradomin_champ', title: 'Sword of Order', desc: 'Complete the Saradomin Strikes campaign.', icon: '🛡️' },
  { id: 'guthix_champ', title: 'Keeper of Balance', desc: 'Complete the Guthix Awakens campaign.', icon: '🌿' },
  { id: 'flawless_win', title: 'Untouchable Warlord', desc: 'Win a mission with zero damage taken by your army.', icon: '✨' },
  { id: 'portal_master', title: 'Portal Seizer', desc: 'Capture an enemy summoning portal during battle.', icon: '🌀' },
  { id: 'god_power_user', title: 'Divine Intervention', desc: 'Unleash a God Power to turn the tide of war.', icon: '⚡' },
  { id: 'heraldry_artist', title: 'Royal Herald', desc: 'Forge and save a custom Coat of Arms crest.', icon: '⚜️' },
  { id: 'custom_commander', title: 'Warband Architect', desc: 'Assemble and deploy a custom army loadout.', icon: '📜' },
  { id: 'scholar', title: 'Lorekeeper of Gielinor', desc: 'Inspect units and study the Tome of Battle.', icon: '📖' },
  { id: 'all_campaigns', title: 'Master of Gielinor', desc: 'Conquer all four campaigns across Gielinor.', icon: '👑' },
];

export const DEFAULT_OPTIONS: GameOptions = {
  sfxVolume: 0.55,
  musicVolume: 0.35,
  aiDifficulty: 'tactical',
  fogOfWar: false,
  showGridCoords: false,
  showBattlePopup: false,
  animationSpeed: 'normal',
};

export const DEFAULT_CUSTOM_ARMY: CustomArmyConfig = {
  godId: 0,
  unitIds: [8, 9, 10],
  trinketIds: [],
  budget: 1000,
};

export const DEFAULT_PROFILE: PlayerProfile = {
  commanderName: 'Commander',
  coatOfArms: { ...DEFAULT_COAT_OF_ARMS },
  options: { ...DEFAULT_OPTIONS },
  customArmy: { ...DEFAULT_CUSTOM_ARMY },
  unlockedAchievements: [],
  highscores: [],
  totalKills: 0,
  totalBattlesWon: 0,
};

const PROFILE_KEY = 'aog_profile_v2';
const MUSIC_MIGRATION_KEY = 'aog_music_v3_enabled';
const PROGRESS_KEY = 'aog_progress_v2';
const QUICKSAVE_KEY = 'aog_quicksave_v2';
const MEDAL_RANK: Record<'bronze' | 'silver' | 'gold', number> = { bronze: 1, silver: 2, gold: 3 };

export function loadProfile(): PlayerProfile {
  try {
    if (typeof localStorage === 'undefined') return { ...DEFAULT_PROFILE };
    const raw = localStorage.getItem(PROFILE_KEY);
    if (!raw) return { ...DEFAULT_PROFILE };
    const parsed = JSON.parse(raw) as Partial<PlayerProfile>;
    const options = { ...DEFAULT_OPTIONS, ...(parsed.options ?? {}) };
    if (options.musicVolume === 0 && !localStorage.getItem(MUSIC_MIGRATION_KEY)) {
      options.musicVolume = DEFAULT_OPTIONS.musicVolume;
      localStorage.setItem(MUSIC_MIGRATION_KEY, '1');
    }
    return {
      commanderName: typeof parsed.commanderName === 'string' && parsed.commanderName.trim() ? parsed.commanderName : DEFAULT_PROFILE.commanderName,
      coatOfArms: { ...DEFAULT_COAT_OF_ARMS, ...(parsed.coatOfArms ?? {}) },
      options,
      customArmy: { ...DEFAULT_CUSTOM_ARMY, ...(parsed.customArmy ?? {}) },
      unlockedAchievements: Array.isArray(parsed.unlockedAchievements) ? parsed.unlockedAchievements : [],
      highscores: Array.isArray(parsed.highscores) ? parsed.highscores : [],
      totalKills: typeof parsed.totalKills === 'number' ? parsed.totalKills : 0,
      totalBattlesWon: typeof parsed.totalBattlesWon === 'number' ? parsed.totalBattlesWon : 0,
    };
  } catch {
    return { ...DEFAULT_PROFILE };
  }
}

export function saveProfile(profile: PlayerProfile): void {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
    }
  } catch {
    // ignore storage quota errors
  }
}

export function resetAllProgress(): PlayerProfile {
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(PROFILE_KEY);
      localStorage.removeItem(PROGRESS_KEY);
      localStorage.removeItem(QUICKSAVE_KEY);
    }
  } catch {
    // ignore
  }
  const fresh: PlayerProfile = {
    ...DEFAULT_PROFILE,
    coatOfArms: { ...DEFAULT_COAT_OF_ARMS },
    options: { ...DEFAULT_OPTIONS },
    customArmy: { ...DEFAULT_CUSTOM_ARMY, unitIds: [...DEFAULT_CUSTOM_ARMY.unitIds], trinketIds: [] },
    unlockedAchievements: [],
    highscores: [],
  };
  saveProfile(fresh);
  return fresh;
}

export function unlockAchievement(profile: PlayerProfile, id: string): PlayerProfile {
  if (profile.unlockedAchievements.includes(id)) return profile;
  if (!ACHIEVEMENTS.some((a) => a.id === id)) return profile;
  const updated: PlayerProfile = {
    ...profile,
    unlockedAchievements: [...profile.unlockedAchievements, id],
  };
  saveProfile(updated);
  return updated;
}

export function recordBattleHighscore(profile: PlayerProfile, entry: HighscoreEntry): PlayerProfile {
  const idx = profile.highscores.findIndex(
    (h) => h.campaignId === entry.campaignId && h.missionId === entry.missionId,
  );
  const nextScores = [...profile.highscores];
  if (idx >= 0) {
    const prev = nextScores[idx];
    const bestMedal = MEDAL_RANK[prev.medal] > MEDAL_RANK[entry.medal] ? prev.medal : entry.medal;
    nextScores[idx] = {
      ...entry,
      bestTurns: Math.min(prev.bestTurns, entry.bestTurns),
      lowestDamage: Math.min(prev.lowestDamage, entry.lowestDamage),
      medal: bestMedal,
    };
  } else {
    nextScores.push(entry);
  }
  const updated: PlayerProfile = { ...profile, highscores: nextScores };
  saveProfile(updated);
  return updated;
}
