import { useEffect, useMemo, useRef, useState } from 'react';
import { CAMPAIGN_REGION_MAPS, SPRITE_CATALOG } from '@/shared/assets/sprite-manifest';
import { TERRAIN } from '@/domain/terrain';
import { getUnitDef } from '@/domain/units';
import { isMissionUnlocked } from '@/shared/storage/save';
import type { CampaignData, CampaignProgress, MissionDef } from '@/domain/types';
import styles from './OverworldMap.module.css';

interface OverworldMapProps {
  campaign: CampaignData;
  progress: CampaignProgress;
  onStartMission: (mission: MissionDef) => void;
  onBack: () => void;
}
interface NodePos { mission: MissionDef; x: number; y: number; }
interface EdgeDef { key: string; a: NodePos; b: NodePos; }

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
    const { w, h, terrain, units } = mission.map;
    ref.current.width = w; ref.current.height = h;
    for (let i = 0; i < terrain.length; i++) {
      ctx.fillStyle = MINIMAP_COLORS[terrain[i]] ?? '#5d7c34';
      ctx.fillRect(i % w, Math.floor(i / w), 1, 1);
    }
    for (const u of units) { ctx.fillStyle = u.o === 0 ? '#57e389' : '#ff4d4d'; ctx.fillRect(u.x, u.y, 1, 1); }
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

function computeMapGraph(missions: MissionDef[]): { nodes: NodePos[]; edges: EdgeDef[] } {
  if (missions.length === 0) return { nodes: [], edges: [] };
  const ids = new Set(missions.map((m) => m.id));
  const adj = new Map<number, Set<number>>(missions.map((m) => [m.id, new Set()]));
  for (const m of missions) {
    for (const nId of m.neighbors) {
      if (ids.has(nId) && nId !== m.id) { adj.get(m.id)?.add(nId); adj.get(nId)?.add(m.id); }
    }
  }
  const roots = missions.filter((m) => m.neighbors.length === 0);
  const queue = (roots.length > 0 ? roots : [missions[0]]).map((m) => m.id);
  const depth = new Map<number, number>(queue.map((id) => [id, 0]));
  for (let i = 0; i < queue.length; i++) {
    const d = depth.get(queue[i]) ?? 0;
    for (const nxt of adj.get(queue[i]) ?? []) {
      if (!depth.has(nxt)) { depth.set(nxt, d + 1); queue.push(nxt); }
    }
  }
  const maxD = Math.max(1, ...missions.map((m) => depth.get(m.id) ?? m.difficulty));
  const tiers = new Map<number, MissionDef[]>();
  for (const m of missions) {
    const d = depth.get(m.id) ?? m.difficulty;
    tiers.set(d, [...(tiers.get(d) ?? []), m]);
  }
  const pos = new Map<number, { x: number; y: number }>();
  for (const [d, list] of tiers) {
    const baseX = missions.length === 1 ? 50 : 12 + (d / maxD) * 76;
    list.forEach((m, idx) => pos.set(m.id, {
      x: baseX + ((m.id * 7) % 5) - 2,
      y: 16 + ((idx + 0.5) / list.length) * 68 + ((m.id * 11) % 5) - 2,
    }));
  }
  const edgeIds: [number, number][] = [];
  for (const m of missions) for (const nId of adj.get(m.id) ?? []) if (nId > m.id) edgeIds.push([m.id, nId]);
  for (let iter = 0; iter < 65; iter++) {
    for (let i = 0; i < missions.length; i++) {
      const pa = pos.get(missions[i].id)!;
      for (let j = i + 1; j < missions.length; j++) {
        const pb = pos.get(missions[j].id)!;
        const dx = pb.x - pa.x || 0.4, dy = pb.y - pa.y || 0.4, dist = Math.hypot(dx, dy) || 0.1;
        const push = dist < 15 ? (15 - dist) * 0.28 : 16 / (dist * dist);
        pa.x -= (dx / dist) * push; pa.y -= (dy / dist) * push;
        pb.x += (dx / dist) * push; pb.y += (dy / dist) * push;
      }
    }
    for (const [aId, bId] of edgeIds) {
      const pa = pos.get(aId)!, pb = pos.get(bId)!;
      const dx = pb.x - pa.x, dy = pb.y - pa.y, dist = Math.hypot(dx, dy) || 0.1, pull = (dist - 18) * 0.05;
      pa.x += (dx / dist) * pull; pa.y += (dy / dist) * pull;
      pb.x -= (dx / dist) * pull; pb.y -= (dy / dist) * pull;
    }
    for (const p of pos.values()) { p.x = Math.max(9, Math.min(91, p.x)); p.y = Math.max(14, Math.min(84, p.y)); }
  }
  const nodes = missions.map((m) => ({ mission: m, ...pos.get(m.id)! }));
  const nodeMap = new Map(nodes.map((n) => [n.mission.id, n]));
  const edges = edgeIds.map(([aId, bId]) => ({ key: `${aId}-${bId}`, a: nodeMap.get(aId)!, b: nodeMap.get(bId)! }));
  return { nodes, edges };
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

  const { nodes, edges } = useMemo(() => computeMapGraph(orderedMissions), [orderedMissions]);
  const [selectedId, setSelectedId] = useState<number>(() => orderedMissions[0]?.id ?? 0);
  const selected = orderedMissions.find((m) => m.id === selectedId) ?? orderedMissions[0];
  const selectedUnlocked = selected ? unlockAll || isMissionUnlocked(campaign, selected, progress) : false;

  const enemyFactions = useMemo(() => {
    if (!selected) return 'Hostile Forces';
    const names = selected.participants.filter((id) => id >= 0).map((id) => campaign.factions.find((f) => f.id === id)?.name).filter((n): n is string => Boolean(n));
    return names.length > 0 ? [...new Set(names)].join(', ') : 'Hostile Forces';
  }, [campaign.factions, selected]);

  const rewardUnits = (selected?.rewards ?? []).filter((id) => id >= 0).map((id) => getUnitDef(id));
  const regionBg = campaign.id in CAMPAIGN_REGION_MAPS ? CAMPAIGN_REGION_MAPS[campaign.id as keyof typeof CAMPAIGN_REGION_MAPS].url : undefined;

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
              <span className={styles.chip}>Enemy: {enemyFactions}</span>
              <span className={styles.chip}>{selected.w}×{selected.h} Map</span>
              <span className={styles.chip}>Gold Target: ≤{selected.goldTurnTarget} turns</span>
            </div>
            <p className={styles.missionDesc}>{selected.desc || 'Crush all hostile armies on the field.'}</p>
            {rewardUnits.length > 0 && (
              <div className={styles.rewardsBox}>
                <span className={styles.rewardsLabel}>Reward Unit</span>
                <div className={styles.rewardList}>
                  {rewardUnits.map((u) => (
                    <div key={u.id} className={styles.rewardUnit}>
                      <img className={styles.rewardPortrait} src={SPRITE_CATALOG.unitIcons.frameUrl(u.id < SPRITE_CATALOG.unitIcons.frames ? u.id : 0)} alt={u.name} />
                      <span>{u.name}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
            <button type="button" className={styles.startBtn} disabled={!selectedUnlocked} onClick={() => onStartMission(selected)}>
              {selectedUnlocked ? 'START MISSION' : 'Complete Adjacent Mission to Unlock'}
            </button>
          </aside>
        )}

        <main className={styles.mapStage}>
          {viewMode === 'map' ? (
            <div className={styles.parchmentBoard}>
              {regionBg && <img className={styles.regionWatermark} src={regionBg} alt="" aria-hidden="true" />}
              <img className={styles.compassWatermark} src={SPRITE_CATALOG.compassRing.url} alt="" aria-hidden="true" />
              <svg className={styles.pathLayer} viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
                {edges.map(({ key, a, b }) => {
                  const active = unlockAll || progress.completedMissionIds.includes(a.mission.id) || progress.completedMissionIds.includes(b.mission.id);
                  return <line key={key} x1={a.x} y1={a.y} x2={b.x} y2={b.y} className={active ? styles.edgeActive : styles.edgeLocked} />;
                })}
              </svg>
              {nodes.map(({ mission: m, x, y }) => {
                const unlocked = unlockAll || isMissionUnlocked(campaign, m, progress);
                const done = progress.completedMissionIds.includes(m.id);
                const medal = progress.medals[m.id];
                const pinState = done ? styles.pinCleared : unlocked ? styles.pinAvailable : styles.pinLocked;
                return (
                  <button
                    key={m.id} type="button" style={{ left: `${x}%`, top: `${y}%` }}
                    className={`${styles.pinBtn} ${pinState} ${m.id === selected?.id ? styles.pinSelected : ''}`}
                    onClick={() => setSelectedId(m.id)} onDoubleClick={() => { if (unlocked) onStartMission(m); }}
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
                      <span>Diff {m.difficulty} · {m.w}×{m.h}</span>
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
