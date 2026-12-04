import { useEffect, useMemo, useRef, useState } from 'react';
import { CAMPAIGN_OVERWORLD_MAPS, CAMPAIGN_REGION_MAPS, SPRITE_CATALOG } from '@/shared/assets/sprite-manifest';
import { TERRAIN } from '@/domain/terrain';
import { getUnitDef } from '@/domain/units';
import { isMissionUnlocked } from '@/shared/storage/save';
import type { CampaignData, CampaignProgress, MissionDef } from '@/domain/types';
import {
  computeMapGraph,
  getBattleFormatBadge,
  getEquipmentRewardName,
  getMinimapOwnerColor,
  getUnitPortraitUrl,
} from './overworld-helpers';
import styles from './OverworldMap.module.css';

interface OverworldMapProps {
  campaign: CampaignData;
  progress: CampaignProgress;
  onStartMission: (mission: MissionDef) => void;
  onBack: () => void;
}

const MINIMAP_COLORS: Record<number, string> = {
  [TERRAIN.OPEN]: '#5d7c34', [TERRAIN.TRACK]: '#938a76', [TERRAIN.MOUNTAIN]: '#80858c', [TERRAIN.FOREST]: '#315422',
  [TERRAIN.RIVER]: '#2b78b5', [TERRAIN.SWAMP]: '#45583a', [TERRAIN.SEA]: '#1d568a', [TERRAIN.PORTAL]: '#d46bff',
  [TERRAIN.VILLAGE]: '#e0b84c', [TERRAIN.TOWER]: '#a9b0ba', [TERRAIN.BRIDGE]: '#b08954', [TERRAIN.TEMP_PORTAL]: '#d46bff',
  [TERRAIN.WALL]: '#605d56', [TERRAIN.DESTROYED_WALL]: '#7d7567', [TERRAIN.TEMPLE]: '#f5d96e', [TERRAIN.STANDING_STONE]: '#969696',
};

function MinimapPreview({ mission }: { mission: MissionDef }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const ctx = ref.current?.getContext('2d');
    if (!ref.current || !ctx) return;
    const { w, h, terrain, owners, units } = mission.map;
    ref.current.width = w; ref.current.height = h;
    for (let i = 0; i < terrain.length; i++) {
      ctx.fillStyle = MINIMAP_COLORS[terrain[i]] ?? '#5d7c34';
      ctx.fillRect(i % w, Math.floor(i / w), 1, 1);
    }
    for (const [ox, oy, own] of owners) {
      if (own < 0) continue;
      ctx.fillStyle = getMinimapOwnerColor(own, mission.team);
      ctx.fillRect(ox, oy, 1, 1);
    }
    for (const u of units) {
      ctx.fillStyle = getMinimapOwnerColor(u.o, mission.team);
      ctx.fillRect(u.x, u.y, 1, 1);
    }
  }, [mission]);
  return <canvas ref={ref} className={styles.minimap} aria-label={`${mission.name} minimap`} />;
}

function DifficultySwords({ difficulty }: { difficulty: number }) {
  const count = Math.max(1, Math.min(5, Math.round(difficulty)));
  return (
    <span className={styles.swordRow} aria-label={`Difficulty ${difficulty} of 5`}>
      {Array.from({ length: 5 }, (_, i) => (
        <svg key={i} className={`${styles.swordIcon} ${i < count ? styles.swordActive : styles.swordDim}`} viewBox="0 0 16 16" aria-hidden="true">
          <path d="M13.5 1.5L10 2.5L5.5 7L4 5.5L2.8 6.7L4.8 8.7L2 11.5L4.5 14L7.3 11.2L9.3 13.2L10.5 12L9 10.5L13.5 6L14.5 2.5L13.5 1.5Z" />
        </svg>
      ))}
    </span>
  );
}

function renderMedal(medal: 'gold' | 'silver' | 'bronze' | undefined) {
  if (medal === 'gold') return <span className={styles.medalGold}>★</span>;
  if (medal === 'silver') return <span className={styles.medalSilver}>★</span>;
  if (medal === 'bronze') return <span className={styles.medalBronze}>★</span>;
  return null;
}

export function OverworldMap({ campaign, progress, onStartMission, onBack }: OverworldMapProps) {
  const [unlockAll, setUnlockAll] = useState(false);
  const [viewMode, setViewMode] = useState<'map' | 'list'>('map');
  const orderedMissions = useMemo(() => [...campaign.missions].sort((a, b) => {
    const d = (a.neighbors.length === 0 ? 0 : 1) - (b.neighbors.length === 0 ? 0 : 1);
    return d !== 0 ? d : a.difficulty !== b.difficulty ? a.difficulty - b.difficulty : a.id - b.id;
  }), [campaign]);

  const { nodes, edges } = useMemo(() => computeMapGraph(orderedMissions, campaign.id), [orderedMissions, campaign.id]);
  const [selectedId, setSelectedId] = useState<number>(() => orderedMissions[0]?.id ?? 0);
  const selected = orderedMissions.find((m) => m.id === selectedId) ?? orderedMissions[0];
  const selectedUnlocked = selected ? unlockAll || isMissionUnlocked(campaign, selected, progress) : false;

  const enemyFactions = useMemo(() => {
    if (!selected) return 'Hostile Forces';
    const names = selected.participants.filter((id) => id >= 0).map((id) => campaign.factions.find((f) => f.id === id)?.name).filter((n): n is string => Boolean(n));
    return names.length > 0 ? [...new Set(names)].join(', ') : 'Hostile Forces';
  }, [campaign.factions, selected]);

  const rewardUnits = (selected?.rewards ?? []).filter((id) => id >= 0).map((id) => getUnitDef(id));
  const equipmentReward = selected ? getEquipmentRewardName(selected.trinket) : null;
  const formatBadge = selected ? getBattleFormatBadge(selected) : null;
  const overworldMapUrl = CAMPAIGN_OVERWORLD_MAPS[campaign.id];
  const regionBg = !overworldMapUrl && campaign.id in CAMPAIGN_REGION_MAPS
    ? CAMPAIGN_REGION_MAPS[campaign.id as keyof typeof CAMPAIGN_REGION_MAPS].url
    : undefined;

  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <div className={styles.titleBlock}>
          <h1>{campaign.name}</h1>
          <span>{progress.completedMissionIds.length} of {campaign.missions.length} missions completed</span>
        </div>
        <div className={styles.headerActions}>
          <div className={styles.viewToggle} role="group" aria-label="Map View Mode">
            <button type="button" className={`${styles.toggleBtn} ${viewMode === 'map' ? styles.toggleBtnActive : ''}`} onClick={() => setViewMode('map')}>Parchment Map</button>
            <button type="button" className={`${styles.toggleBtn} ${viewMode === 'list' ? styles.toggleBtnActive : ''}`} onClick={() => setViewMode('list')}>Mission List</button>
          </div>
          <button type="button" className={`${styles.toggleBtn} ${unlockAll ? styles.toggleBtnActive : ''}`} onClick={() => setUnlockAll((v) => !v)}>
            {unlockAll ? 'Free Play: All Unlocked' : 'Unlock All Missions'}
          </button>
          <button type="button" className={styles.backBtn} onClick={onBack}>← Campaigns</button>
        </div>
      </header>

      <div className={styles.body}>
        {selected && (
          <aside className={styles.sidebar}>
            <MinimapPreview mission={selected} />
            <div className={styles.sidebarTitleRow}>
              <h2 className={styles.missionTitle}>{selected.name}</h2>
              <DifficultySwords difficulty={selected.difficulty} />
            </div>
            <div className={styles.metaChips}>
              {formatBadge && <span className={`${styles.chip} ${styles.multiBadge}`}>{formatBadge}</span>}
              <span className={styles.chip}>Factions: {enemyFactions}</span>
              <span className={styles.chip}>{selected.w}×{selected.h} Map</span>
              <span className={styles.chip}>Gold Target: ≤{selected.goldTurnTarget} turns</span>
            </div>
            <p className={styles.missionDesc}>{selected.desc || 'Crush all hostile armies on the field.'}</p>
            {(rewardUnits.length > 0 || equipmentReward) && (
              <div className={styles.rewardsBox}>
                {rewardUnits.length > 0 && (
                  <>
                    <span className={styles.rewardsLabel}>Reward Unit</span>
                    <div className={styles.rewardList}>
                      {rewardUnits.map((u) => (
                        <div key={u.id} className={styles.rewardUnit}>
                          <img className={styles.rewardPortrait} src={getUnitPortraitUrl(u.id)} alt={u.name} />
                          <span>{u.name}</span>
                        </div>
                      ))}
                    </div>
                  </>
                )}
                {equipmentReward && (
                  <div className={styles.equipRewardRow}>
                    <span className={styles.rewardsLabel}>Equipment Reward</span>
                    <span className={styles.equipBadge}>✦ {equipmentReward}</span>
                  </div>
                )}
              </div>
            )}
            <button type="button" className={styles.startBtn} disabled={!selectedUnlocked} onClick={() => onStartMission(selected)}>
              {selectedUnlocked ? 'START MISSION' : 'Complete Adjacent Mission to Unlock'}
            </button>
          </aside>
        )}

        <main className={styles.mapStage}>
          {viewMode === 'map' ? (
            <div className={overworldMapUrl ? styles.officialParchmentBoard : styles.parchmentBoard}>
              {overworldMapUrl && <img className={styles.officialMapImg} src={overworldMapUrl} alt={`${campaign.name} world map`} />}
              {regionBg && <img className={styles.regionWatermark} src={regionBg} alt="" aria-hidden="true" />}
              {!overworldMapUrl && <img className={styles.compassWatermark} src={SPRITE_CATALOG.compassRing.url} alt="" aria-hidden="true" />}
              {!overworldMapUrl && (
                <svg className={styles.pathLayer} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                  {edges.map(({ key, a, b }) => {
                    const active = unlockAll || progress.completedMissionIds.includes(a.mission.id) || progress.completedMissionIds.includes(b.mission.id);
                    return <line key={key} x1={a.x} y1={a.y} x2={b.x} y2={b.y} className={active ? styles.edgeActive : styles.edgeLocked} />;
                  })}
                </svg>
              )}
              {nodes.map(({ mission: m, x, y }) => {
                const unlocked = unlockAll || isMissionUnlocked(campaign, m, progress);
                const done = progress.completedMissionIds.includes(m.id);
                const medal = progress.medals[m.id];
                const pinState = done ? styles.pinCleared : unlocked ? styles.pinAvailable : styles.pinLocked;
                return (
                  <button
                    key={m.id} type="button" style={{ left: `${x}%`, top: `${y}%` }}
                    className={`${styles.pinBtn} ${overworldMapUrl ? styles.officialPinBtn : ''} ${pinState} ${m.id === selected?.id ? styles.pinSelected : ''}`}
                    onClick={() => setSelectedId(m.id)} onDoubleClick={() => { if (unlocked) onStartMission(m); }}
                    title={m.name}
                    aria-label={`${m.name} (${done ? 'Cleared' : unlocked ? 'Available' : 'Locked'})`}
                  >
                    <span className={styles.pinMarker}>{renderMedal(medal) ?? (done ? <span>✓</span> : unlocked ? <span className={styles.pinDot} /> : <span>🔒</span>)}</span>
                    <span className={styles.pinLabel}>{m.name}</span>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className={styles.missionGrid}>
              {orderedMissions.map((m, idx) => {
                const unlocked = unlockAll || isMissionUnlocked(campaign, m, progress);
                const done = progress.completedMissionIds.includes(m.id);
                const medal = progress.medals[m.id];
                return (
                  <button key={m.id} type="button" className={`${styles.missionCard} ${m.id === selected?.id ? styles.selectedCard : ''} ${!unlocked ? styles.lockedCard : ''}`} onClick={() => setSelectedId(m.id)}>
                    <div className={styles.cardHead}>
                      <span>{idx + 1}. {m.name}</span>
                      {renderMedal(medal)}
                      {!unlocked && <span>🔒</span>}
                    </div>
                    <div className={styles.cardSub}>
                      <span>Diff {m.difficulty} · {m.w}×{m.h}{getBattleFormatBadge(m) ? ` · ${getBattleFormatBadge(m)}` : ''}</span>
                      <span>{done ? 'Cleared' : unlocked ? 'Available' : 'Locked'}</span>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
