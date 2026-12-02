import { useEffect, useState } from 'react';
import { PLAYABLE_GOD_IDS } from '@/domain/constants';
import { getGodInfo } from '@/domain/gods';
import { getTrinket } from '@/domain/trinkets';
import type { CampaignData, CampaignIndexEntry, GodId, MissionDef } from '@/domain/types';
import type { CustomArmyConfig } from '@/shared/storage/profile';
import {
  applyCustomArmy,
  buildMultiFactionSkirmish,
  getModeSlotCount,
  getSlotRoleLabel,
  type SkirmishBattleMode,
} from './skirmish-builder';
import styles from './SkirmishSetup.module.css';

interface SkirmishSetupProps {
  campaigns: CampaignIndexEntry[];
  customArmy: CustomArmyConfig;
  onLoadCampaign: (id: string) => Promise<CampaignData>;
  onStartSkirmish: (
    campaign: CampaignData,
    mission: MissionDef,
    difficulty: 'casual' | 'tactical' | 'master',
    extraTrinkets?: number[],
    humanPlayers?: number[],
  ) => void;
  onBack: () => void;
}

const DEFAULT_SLOT_GODS: GodId[] = [0, 1, 2, 4];

export function SkirmishSetup({
  campaigns,
  customArmy,
  onLoadCampaign,
  onStartSkirmish,
  onBack,
}: SkirmishSetupProps) {
  const [selectedCampId, setSelectedCampId] = useState(campaigns[0]?.id ?? 'bandos');
  const [loadedCamp, setLoadedCamp] = useState<CampaignData | null>(null);
  const [selectedMissionId, setSelectedMissionId] = useState<number>(0);
  const [difficulty, setDifficulty] = useState<'casual' | 'tactical' | 'master'>('tactical');
  const [battleMode, setBattleMode] = useState<SkirmishBattleMode>('standard');
  const [slotGods, setSlotGods] = useState<GodId[]>(DEFAULT_SLOT_GODS);
  const [slotHumans, setSlotHumans] = useState<boolean[]>([true, false, false, false]);
  const [useCustomArmy, setUseCustomArmy] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!selectedCampId) return;
    let cancelled = false;
    setLoading(true);
    void onLoadCampaign(selectedCampId)
      .then((data) => {
        if (cancelled) return;
        setLoadedCamp(data);
        setSelectedMissionId(data.missions[0]?.id ?? 0);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => { cancelled = true; };
  }, [selectedCampId, onLoadCampaign]);

  const handleSlotGodChange = (slotIdx: number, nextGod: GodId) => {
    setSlotGods((prev) => prev.map((g, i) => (i === slotIdx ? nextGod : g)));
  };

  const handleToggleSlotHuman = (slotIdx: number) => {
    if (slotIdx === 0) return;
    setSlotHumans((prev) => prev.map((h, i) => (i === slotIdx ? !h : h)));
  };

  const handleLaunch = async () => {
    const camp = loadedCamp && loadedCamp.id === selectedCampId
      ? loadedCamp
      : await onLoadCampaign(selectedCampId);
    const baseMission = camp.missions.find((m) => m.id === selectedMissionId) ?? camp.missions[0];
    if (!baseMission) return;

    const prepared = battleMode === 'standard'
      ? { campaign: camp, mission: baseMission }
      : buildMultiFactionSkirmish(camp, baseMission, battleMode, slotGods);

    const totalSlots = battleMode === 'standard' ? Math.max(2, baseMission.map.numPlayers) : getModeSlotCount(battleMode);
    const humanPlayers = Array.from({ length: totalSlots }, (_, i) => i).filter((i) => i === 0 || slotHumans[i]);
    const extraTrinkets = useCustomArmy
      ? customArmy.trinketIds.filter((id) => getTrinket(id)?.category !== 'item')
      : undefined;

    if (useCustomArmy) {
      const customized = applyCustomArmy(prepared.campaign, prepared.mission, customArmy, battleMode !== 'standard');
      onStartSkirmish(customized.campaign, customized.mission, difficulty, extraTrinkets, humanPlayers);
    } else {
      onStartSkirmish(prepared.campaign, prepared.mission, difficulty, undefined, humanPlayers);
    }
  };

  const god = getGodInfo(customArmy.godId);
  const trinketNames = customArmy.trinketIds
    .map((id) => getTrinket(id)?.name)
    .filter((n): n is string => Boolean(n));
  const activeSlots = battleMode === 'standard' ? 0 : getModeSlotCount(battleMode);

  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <h1 className={styles.heading}>SKIRMISH BATTLE</h1>
        <button type="button" className={styles.backBtn} onClick={onBack}>
          ← Main Menu
        </button>
      </header>

      <div className={styles.panel}>
        <p>Jump straight into any of the 77 official &amp; Wrath of Bandos battlefields—or forge custom 3-Way, 4-Way, and 2v2 wars.</p>

        <div className={styles.field}>
          <label className={styles.label} htmlFor="skirmish-camp">Campaign Map Pack</label>
          <select
            id="skirmish-camp"
            className={styles.select}
            value={selectedCampId}
            onChange={(e) => setSelectedCampId(e.target.value)}
          >
            {campaigns.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name} ({c.missionCount} maps)
              </option>
            ))}
          </select>
        </div>

        {loadedCamp && (
          <div className={styles.field}>
            <label className={styles.label} htmlFor="skirmish-map">Battlefield</label>
            <select
              id="skirmish-map"
              className={styles.select}
              value={selectedMissionId}
              onChange={(e) => setSelectedMissionId(Number(e.target.value))}
            >
              {loadedCamp.missions.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.name} ({m.w}×{m.h} · Diff {m.difficulty}{m.map.numPlayers > 2 ? ` · ${m.map.numPlayers}P` : ''})
                </option>
              ))}
            </select>
          </div>
        )}

        <div className={styles.rowTwo}>
          <div className={styles.field}>
            <label className={styles.label} htmlFor="skirmish-mode">Battle Mode</label>
            <select
              id="skirmish-mode"
              className={styles.select}
              value={battleMode}
              onChange={(e) => setBattleMode(e.target.value as SkirmishBattleMode)}
            >
              <option value="standard">Standard (Map Default)</option>
              <option value="3way">3-Way FFA (Player vs 2 AI)</option>
              <option value="4way">4-Way FFA (Player vs 3 AI)</option>
              <option value="2v2">2v2 Allied War (2 vs 2)</option>
            </select>
          </div>

          <div className={styles.field}>
            <label className={styles.label} htmlFor="skirmish-diff">Opponent AI Strength</label>
            <select
              id="skirmish-diff"
              className={styles.select}
              value={difficulty}
              onChange={(e) => setDifficulty(e.target.value as 'casual' | 'tactical' | 'master')}
            >
              <option value="casual">Casual</option>
              <option value="tactical">Tactical</option>
              <option value="master">Master (Trained)</option>
            </select>
          </div>
        </div>

        {activeSlots === 0 && (
          <div className={styles.field}>
            <label className={styles.label} htmlFor="skirmish-hotseat-p2">
              <input
                id="skirmish-hotseat-p2"
                type="checkbox"
                checked={slotHumans[1]}
                onChange={() => handleToggleSlotHuman(1)}
              />{' '}
              Local Hotseat (Pass &amp; Play — Human controls Player 2)
            </label>
          </div>
        )}

        {activeSlots > 0 && (
          <div className={styles.slotsBox}>
            <span className={styles.label}>Faction Gods &amp; Control ({battleMode === '2v2' ? '2v2 Allied Teams' : `${activeSlots}-Way Free-For-All`})</span>
            <div className={styles.slotsGrid}>
              {Array.from({ length: activeSlots }, (_, slotIdx) => {
                const isCustomP1 = slotIdx === 0 && useCustomArmy;
                const displayGod = isCustomP1 ? (customArmy.godId as GodId) : (slotGods[slotIdx] ?? 0);
                return (
                  <div key={slotIdx} className={styles.slotCard}>
                    <label className={styles.slotLabel} htmlFor={`skirmish-god-${slotIdx}`}>
                      {getSlotRoleLabel(battleMode, slotIdx)}
                    </label>
                    <select
                      id={`skirmish-god-${slotIdx}`}
                      className={styles.select}
                      value={displayGod}
                      disabled={isCustomP1}
                      onChange={(e) => handleSlotGodChange(slotIdx, Number(e.target.value) as GodId)}
                    >
                      {PLAYABLE_GOD_IDS.map((gid) => (
                        <option key={gid} value={gid}>
                          {getGodInfo(gid).name}
                        </option>
                      ))}
                    </select>
                    {slotIdx > 0 && (
                      <label htmlFor={`skirmish-human-${slotIdx}`}>
                        <input
                          id={`skirmish-human-${slotIdx}`}
                          type="checkbox"
                          checked={slotHumans[slotIdx]}
                          onChange={() => handleToggleSlotHuman(slotIdx)}
                        />{' '}
                        Human (Hotseat)
                      </label>
                    )}
                    {isCustomP1 && <small>Using Custom Army God ({god.name})</small>}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div className={styles.field}>
          <label className={styles.label} htmlFor="skirmish-custom-army">
            <input
              id="skirmish-custom-army"
              type="checkbox"
              checked={useCustomArmy}
              onChange={(e) => setUseCustomArmy(e.target.checked)}
            />{' '}
            Use My Custom Army Setup ({god.name} · {customArmy.unitIds.length} units)
          </label>
          {useCustomArmy && (
            <small>
              Allegiance: {god.name} ({god.powerName})
              {trinketNames.length > 0 ? ` · Relics: ${trinketNames.join(', ')}` : ''}
            </small>
          )}
        </div>

        <button type="button" className={styles.launchBtn} disabled={loading} onClick={() => void handleLaunch()}>
          {loading ? 'Loading Maps…' : 'LAUNCH SKIRMISH'}
        </button>
      </div>
    </div>
  );
}
