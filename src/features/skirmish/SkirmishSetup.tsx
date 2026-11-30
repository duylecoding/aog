import { useEffect, useState } from 'react';
import { getGodInfo } from '@/domain/gods';
import { getMoveCost } from '@/domain/terrain';
import { getTrinket } from '@/domain/trinkets';
import { getUnitDef } from '@/domain/units';
import type { CustomArmyConfig } from '@/shared/storage/profile';
import type { CampaignData, CampaignIndexEntry, GodId, MissionDef } from '@/domain/types';
import styles from './SkirmishSetup.module.css';

interface SkirmishSetupProps {
  campaigns: CampaignIndexEntry[];
  customArmy: CustomArmyConfig;
  onLoadCampaign: (id: string) => Promise<CampaignData>;
  onStartSkirmish: (campaign: CampaignData, mission: MissionDef, difficulty: 'casual' | 'tactical' | 'master') => void;
  onBack: () => void;
}

function applyCustomArmy(
  camp: CampaignData,
  mission: MissionDef,
  army: CustomArmyConfig,
): { campaign: CampaignData; mission: MissionDef } {
  const uniqueUnits = [...new Set(army.unitIds)];
  const god = getGodInfo(army.godId);
  const customCamp: CampaignData = {
    ...camp,
    godId: army.godId as GodId,
    leader: god.name,
    startingUnits: uniqueUnits.length > 0 ? uniqueUnits : camp.startingUnits,
  };

  let p0Idx = 0;
  const units = mission.map.units.map((u) => {
    if (u.o !== 0) return u;
    const tile = mission.map.terrain[u.y * mission.map.w + u.x] ?? 0;
    let nextDefId = u.c;
    if (army.unitIds.length > 0) {
      const candidate = army.unitIds[p0Idx % army.unitIds.length];
      if (getMoveCost(getUnitDef(candidate), tile) >= 0) {
        nextDefId = candidate;
      }
    }
    const trinket = army.trinketIds[p0Idx] ?? u.tnk;
    p0Idx++;
    return {
      ...u,
      c: nextDefId,
      str: 0,
      max: 0,
      tnk: trinket,
      nm: nextDefId === u.c ? u.nm : undefined,
    };
  });

  return {
    campaign: customCamp,
    mission: { ...mission, map: { ...mission.map, units } },
  };
}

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

  const handleCampaignChange = (id: string) => {
    setSelectedCampId(id);
  };

  const handleLaunch = async () => {
    const camp = loadedCamp && loadedCamp.id === selectedCampId
      ? loadedCamp
      : await onLoadCampaign(selectedCampId);
    const mission = camp.missions.find((m) => m.id === selectedMissionId) ?? camp.missions[0];
    if (!mission) return;
    if (useCustomArmy) {
      const customized = applyCustomArmy(camp, mission, customArmy);
      onStartSkirmish(customized.campaign, customized.mission, difficulty);
    } else {
      onStartSkirmish(camp, mission, difficulty);
    }
  };

  const god = getGodInfo(customArmy.godId);
  const trinketNames = customArmy.trinketIds
    .map((id) => getTrinket(id)?.name)
    .filter((n): n is string => Boolean(n));

  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <h1 className={styles.heading}>SKIRMISH BATTLE</h1>
        <button type="button" className={styles.backBtn} onClick={onBack}>
          ← Main Menu
        </button>
      </header>

      <div className={styles.panel}>
        <p>Jump straight into any of the 77 official &amp; Wrath of Bandos battlefields with all faction units ready.</p>

        <div className={styles.field}>
          <label className={styles.label} htmlFor="skirmish-camp">Campaign Map Pack</label>
          <select
            id="skirmish-camp"
            className={styles.select}
            value={selectedCampId}
            onChange={(e) => void handleCampaignChange(e.target.value)}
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
                  {m.name} ({m.w}×{m.h} · Diff {m.difficulty})
                </option>
              ))}
            </select>
          </div>
        )}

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
