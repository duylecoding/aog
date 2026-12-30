import { useCallback, useEffect, useRef, useState } from 'react';
import { soundEngine } from '@/shared/audio/sound';
import { selectBattleMusicTrack } from '@/shared/audio/music-themes';
import { AchievementsView } from '@/features/codex/AchievementsView';
import { ArmySetup } from '@/features/army/ArmySetup';
import { BattleScreen } from '@/features/battle/BattleScreen';
import { CampaignSelect } from '@/features/campaign/CampaignSelect';
import { CoatOfArmsEditor } from '@/features/army/CoatOfArmsEditor';
import { InstructionsCodex } from '@/features/codex/InstructionsCodex';
import { MainMenu } from '@/features/menu/MainMenu';
import { ModelViewer } from '@/features/codex/ModelViewer';
import { OptionsModal } from '@/features/options/OptionsModal';
import { OverworldMap } from '@/features/campaign/OverworldMap';
import { SkirmishSetup } from '@/features/skirmish/SkirmishSetup';
import { TERRAIN } from '@/domain/terrain';
import { TUTORIAL_CAMPAIGN, TUTORIAL_MISSION } from '@/domain/tutorial';
import { createBattleState } from '@/features/battle/engine';
import { ACHIEVEMENTS, loadProfile, recordBattleHighscore, resetAllProgress, saveProfile, unlockAchievement, type PlayerProfile } from '@/shared/storage/profile';
import { clearQuickBattle, getCampaignProgress, getEffectiveMissionUnlocks, loadProgressStore, loadQuickBattle, recordMissionVictory, saveQuickBattle } from '@/shared/storage/save';
import type { BattleState, CampaignData, CampaignIndexEntry, MissionDef, SaveStore } from '@/domain/types';

type Screen = 'menu' | 'campaigns' | 'overworld' | 'skirmish' | 'battle' | 'heraldry' | 'army' | 'instructions' | 'achievements' | 'models';
const BARROWS_IDS = new Set([82, 83, 84, 85, 86, 87, 88]);
const DRAGON_IDS = new Set([4, 74, 81]);
const CAMPAIGN_CHAMPS: Record<string, string> = { bandos: 'bandos_champ', zamorak: 'zamorak_champ', saradomin: 'saradomin_champ', guthix: 'guthix_champ' };

function applyBattleAchievements(profile: PlayerProfile, battle: BattleState, mission: MissionDef | null): PlayerProfile {
  let next = profile;
  if (battle.log.some((l) => l.text.startsWith('God Power unleashed:')) || (battle.usedEquipment?.length ?? 0) > 0) {
    next = unlockAchievement(next, 'god_power_user');
  }
  const startPortals = mission ? mission.map.owners.filter(([x, y, o]) => o === 0 && mission.map.terrain[y * mission.map.w + x] === TERRAIN.PORTAL).length : 0;
  const curPortals = battle.terrain.filter((t, i) => t === TERRAIN.PORTAL && battle.owners[i] === 0).length;
  if (mission && curPortals > startPortals) next = unlockAchievement(next, 'portal_master');
  if (battle.units.some((u) => u.owner !== 0 && u.hp <= 0 && BARROWS_IDS.has(u.defId))) next = unlockAchievement(next, 'barrows_slayer');
  if (battle.units.some((u) => u.owner !== 0 && u.hp <= 0 && DRAGON_IDS.has(u.defId))) next = unlockAchievement(next, 'dragon_slayer');
  return next;
}

export function App() {
  const [screen, setScreen] = useState<Screen>('menu');
  const [campaigns, setCampaigns] = useState<CampaignIndexEntry[]>([]);
  const [activeCampaign, setActiveCampaign] = useState<CampaignData | null>(null);
  const [activeMission, setActiveMission] = useState<MissionDef | null>(null);
  const [battle, setBattle] = useState<BattleState | null>(null);
  const [progress, setProgress] = useState<SaveStore>(() => loadProgressStore());
  const [quickBattle, setQuickBattle] = useState<BattleState | null>(() => loadQuickBattle());
  const [profile, setProfile] = useState<PlayerProfile>(() => loadProfile());
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [battleResetVersion, setBattleResetVersion] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const cacheRef = useRef<Map<string, CampaignData>>(new Map());

  useEffect(() => { soundEngine.setVolumes(profile.options.sfxVolume, profile.options.musicVolume); }, [profile.options.sfxVolume, profile.options.musicVolume]);
  useEffect(() => {
    soundEngine.setMusicMode(
      screen === 'battle' && battle ? selectBattleMusicTrack(battle.theme, battle.godId) : 'menu',
    );
  }, [screen, battle?.theme, battle?.godId]);
  useEffect(() => {
    if (profile.options.musicVolume <= 0) return;
    soundEngine.startMusic();
    const unlock = () => {
      if (profile.options.musicVolume <= 0) return;
      soundEngine.startMusic();
      if (soundEngine.isAudioRunning()) {
        window.removeEventListener('pointerdown', unlock);
        window.removeEventListener('click', unlock);
        window.removeEventListener('keydown', unlock);
      }
    };
    window.addEventListener('pointerdown', unlock);
    window.addEventListener('click', unlock);
    window.addEventListener('keydown', unlock);
    return () => {
      window.removeEventListener('pointerdown', unlock);
      window.removeEventListener('click', unlock);
      window.removeEventListener('keydown', unlock);
    };
  }, [profile.options.musicVolume]);
  useEffect(() => {
    fetch('./data/campaigns-index.json')
      .then((res) => { if (!res.ok) throw new Error(`HTTP ${res.status}`); return res.json() as Promise<CampaignIndexEntry[]>; })
      .then(setCampaigns).catch((err: unknown) => setError(`Failed to load campaigns: ${String(err)}`));
  }, []);

  const loadCampaign = useCallback(async (id: string): Promise<CampaignData> => {
    const cached = cacheRef.current.get(id);
    if (cached) return cached;
    const res = await fetch(`./data/campaign-${id}.json`);
    if (!res.ok) throw new Error(`Failed to load campaign ${id}`);
    const data = (await res.json()) as CampaignData;
    cacheRef.current.set(id, data);
    return data;
  }, []);

  const handleSelectCampaign = async (id: string) => {
    try { setActiveCampaign(await loadCampaign(id)); setScreen('overworld'); } catch (err) { setError(String(err)); }
  };

  const startMission = (
    camp: CampaignData,
    mission: MissionDef,
    skirmishDifficulty?: 'casual' | 'tactical' | 'master',
    extraTrinkets?: number[],
    humanPlayers?: number[],
  ) => {
    const isSkirmish = skirmishDifficulty !== undefined;
    const prog = isSkirmish ? null : getCampaignProgress(progress, camp.id, camp.godId, camp.missions);
    const effective = prog ? getEffectiveMissionUnlocks(camp, mission, prog) : null;
    const unlockedUnits = effective ? effective.unlockedUnits : [];
    const baseTrinkets = effective ? effective.unlockedTrinkets : [];
    const unlockedTrinkets = extraTrinkets && extraTrinkets.length > 0
      ? [...new Set([...baseTrinkets, ...extraTrinkets])]
      : baseTrinkets;
    const created = createBattleState(camp, mission, unlockedUnits, unlockedTrinkets);
    const nextBattle: BattleState = {
      ...created,
      fogEnabled: Boolean(created.fogEnabled),
      skirmishDifficulty,
      ...(humanPlayers && humanPlayers.length > 1 ? { humanPlayers } : {}),
    };
    setActiveCampaign(camp); setActiveMission(mission); setBattle(nextBattle);
    setBattleResetVersion((v) => v + 1);
    saveQuickBattle(nextBattle); setQuickBattle(nextBattle); setScreen('battle');
  };

  const handleUpdateBattle = useCallback((next: BattleState) => {
    setBattle(next);
    setProfile((p) => applyBattleAchievements(p, next, activeMission));
    if (next.status === 'playing') { saveQuickBattle(next); setQuickBattle(next); }
    else { clearQuickBattle(); setQuickBattle(null); }
  }, [activeMission]);

  const handleVictoryContinue = (finalState: BattleState) => {
    const isTutorial = activeCampaign?.id === TUTORIAL_CAMPAIGN.id;
    const isSkirmish = Boolean(finalState.skirmishDifficulty);
    let updatedStore = progress;
    if (!isTutorial && !isSkirmish && activeCampaign && activeMission) {
      updatedStore = recordMissionVictory(activeCampaign, activeMission, finalState);
      setProgress(updatedStore);
    }
    setProfile((prev) => {
      let next = applyBattleAchievements(prev, finalState, activeMission);
      next = { ...next, totalKills: next.totalKills + finalState.enemiesDefeated, totalBattlesWon: next.totalBattlesWon + 1 };
      next = unlockAchievement(next, 'first_victory');
      if (finalState.damageTaken === 0) next = unlockAchievement(next, 'flawless_win');
      if (!isSkirmish && activeCampaign && activeMission) {
        const medal = finalState.turn <= activeMission.goldTurnTarget && finalState.damageTaken <= activeMission.goldDamageTarget ? 'gold' : finalState.turn <= activeMission.goldTurnTarget + 5 ? 'silver' : 'bronze';
        if (medal === 'gold') next = unlockAchievement(next, 'gold_strategist');
        next = recordBattleHighscore(next, { campaignId: activeCampaign.id, missionId: activeMission.id, missionName: activeMission.name, bestTurns: finalState.turn, lowestDamage: finalState.damageTaken, medal });
        const champAch = CAMPAIGN_CHAMPS[activeCampaign.id];
        if (champAch && getCampaignProgress(updatedStore, activeCampaign.id).completedMissionIds.length >= activeCampaign.missions.length) next = unlockAchievement(next, champAch);
        if (Object.values(CAMPAIGN_CHAMPS).every((id) => next.unlockedAchievements.includes(id))) next = unlockAchievement(next, 'all_campaigns');
      }
      saveProfile(next);
      return next;
    });
    setBattle(null);
    setScreen(isSkirmish ? 'skirmish' : activeCampaign && !isTutorial ? 'overworld' : 'menu');
  };

  const handleResumeBattle = async () => {
    if (!quickBattle) return;
    if (quickBattle.campaignId === TUTORIAL_CAMPAIGN.id) { setActiveCampaign(TUTORIAL_CAMPAIGN); setActiveMission(TUTORIAL_MISSION); }
    else {
      try { const camp = await loadCampaign(quickBattle.campaignId); setActiveCampaign(camp); setActiveMission(camp.missions.find((m) => m.id === quickBattle.missionId) ?? null); }
      catch { /* resume even without campaign metadata */ }
    }
    setBattleResetVersion((v) => v + 1);
    setBattle(quickBattle); setScreen('battle');
  };

  if (error) return <main className="error-state"><h2>Error Loading Armies of Gielinor</h2><p>{error}</p></main>;

  let view: React.ReactNode;
  if (screen === 'battle' && battle) {
    view = (
      <BattleScreen
        state={battle} onUpdateState={handleUpdateBattle} onVictoryContinue={handleVictoryContinue}
        onRestart={() => { if (activeCampaign && activeMission) startMission(activeCampaign, activeMission, battle.skirmishDifficulty); }}
        onExit={() => setScreen(battle.skirmishDifficulty ? 'skirmish' : activeCampaign && activeCampaign.id !== TUTORIAL_CAMPAIGN.id ? 'overworld' : 'menu')}
        coatOfArms={profile.coatOfArms} commanderName={profile.commanderName} options={profile.options}
        tutorialMode={activeCampaign?.id === TUTORIAL_CAMPAIGN.id}
        rewardTrinketId={battle.skirmishDifficulty ? undefined : activeMission?.trinket}
        resetVersion={battleResetVersion}
        onOpenOptions={() => setOptionsOpen(true)}
      />
    );
  } else if (screen === 'overworld' && activeCampaign) {
    view = <OverworldMap campaign={activeCampaign} progress={getCampaignProgress(progress, activeCampaign.id, activeCampaign.godId, activeCampaign.missions)} onStartMission={(m) => startMission(activeCampaign, m)} onBack={() => setScreen('campaigns')} />;
  } else if (screen === 'campaigns') {
    view = <CampaignSelect campaigns={campaigns} progress={progress} quickBattle={quickBattle} onSelectCampaign={(id) => void handleSelectCampaign(id)} onResumeBattle={() => void handleResumeBattle()} onBack={() => setScreen('menu')} />;
  } else if (screen === 'skirmish') {
    view = <SkirmishSetup campaigns={campaigns} customArmy={profile.customArmy} onLoadCampaign={loadCampaign} onStartSkirmish={(camp, mission, diff, extraTrinkets, humanPlayers) => startMission(camp, mission, diff, extraTrinkets, humanPlayers)} onBack={() => setScreen('menu')} />;
  } else if (screen === 'heraldry') {
    view = <CoatOfArmsEditor config={profile.coatOfArms} onChange={(coatOfArms) => setProfile((p) => { const n = unlockAchievement({ ...p, coatOfArms }, 'heraldry_artist'); saveProfile(n); return n; })} onBack={() => setScreen('menu')} />;
  } else if (screen === 'army') {
    view = <ArmySetup army={profile.customArmy} onSave={(customArmy) => setProfile((p) => { const n = unlockAchievement({ ...p, customArmy }, 'custom_commander'); saveProfile(n); return n; })} onBack={() => setScreen('menu')} />;
  } else if (screen === 'instructions') {
    view = <InstructionsCodex onBack={() => setScreen('menu')} />;
  } else if (screen === 'achievements') {
    view = <AchievementsView achievements={ACHIEVEMENTS} unlockedIds={profile.unlockedAchievements} highscores={profile.highscores} totalKills={profile.totalKills} totalBattlesWon={profile.totalBattlesWon} onBack={() => setScreen('menu')} />;
  } else if (screen === 'models') {
    view = <ModelViewer onBack={() => setScreen('menu')} />;
  } else {
    view = (
      <MainMenu
        campaigns={campaigns} progress={progress} quickBattle={quickBattle}
        commanderName={profile.commanderName} coatOfArms={profile.coatOfArms}
        achievementCount={{ unlocked: profile.unlockedAchievements.length, total: ACHIEVEMENTS.length }}
        onPlayCampaigns={() => { soundEngine.play('click'); setScreen('campaigns'); }}
        onResumeBattle={() => { soundEngine.play('select'); void handleResumeBattle(); }}
        onOpenSkirmish={() => { soundEngine.play('click'); setScreen('skirmish'); }}
        onStartTutorial={() => { soundEngine.play('select'); startMission(TUTORIAL_CAMPAIGN, TUTORIAL_MISSION); }}
        onOpenCoatOfArms={() => { soundEngine.play('click'); setScreen('heraldry'); }}
        onOpenArmySetup={() => { soundEngine.play('click'); setScreen('army'); }}
        onOpenOptions={() => { soundEngine.play('click'); setOptionsOpen(true); }}
        onOpenInstructions={() => { soundEngine.play('click'); setProfile((p) => unlockAchievement(p, 'scholar')); setScreen('instructions'); }}
        onOpenAchievements={() => { soundEngine.play('click'); setScreen('achievements'); }}
        onOpenModelViewer={() => { soundEngine.play('click'); setProfile((p) => unlockAchievement(p, 'scholar')); setScreen('models'); }}
      />
    );
  }

  return (
    <>
      {view}
      {optionsOpen && (
        <OptionsModal
          options={profile.options} commanderName={profile.commanderName}
          onUpdateOptions={(nextOpts) => {
            setProfile((p) => { const n = { ...p, options: nextOpts }; saveProfile(n); return n; });
          }}
          onUpdateCommanderName={(commanderName) => setProfile((p) => { const n = { ...p, commanderName }; saveProfile(n); return n; })}
          onResetProgress={() => {
            const fresh = resetAllProgress();
            setProfile(fresh); setProgress(loadProgressStore()); setQuickBattle(null); setBattle(null);
            soundEngine.setVolumes(fresh.options.sfxVolume, fresh.options.musicVolume);
          }}
          onClose={() => setOptionsOpen(false)}
        />
      )}
    </>
  );
}
