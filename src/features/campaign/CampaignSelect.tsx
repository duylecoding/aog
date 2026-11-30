import {
  BIOME_BACKDROPS,
  CAMPAIGN_REGION_MAPS,
  MENU_BG_URL,
  SPRITE_CATALOG,
} from '@/shared/assets/sprite-manifest';
import { getGodInfo } from '@/domain/gods';
import { getCampaignProgress } from '@/shared/storage/save';
import type { BattleState, CampaignIndexEntry, SaveStore } from '@/domain/types';
import styles from './CampaignSelect.module.css';

interface CampaignSelectProps {
  campaigns: CampaignIndexEntry[];
  progress: SaveStore;
  quickBattle: BattleState | null;
  onSelectCampaign: (campaignId: string) => void;
  onResumeBattle: () => void;
  onBack: () => void;
}

const ORB_URLS: Record<number, string> = {
  0: SPRITE_CATALOG.orbSaradomin.url,
  1: SPRITE_CATALOG.orbZamorak.url,
  2: SPRITE_CATALOG.orbGuthix.url,
};

function godCardClass(godId: number): string {
  if (godId === 0) return styles.godCard0;
  if (godId === 1) return styles.godCard1;
  if (godId === 2) return styles.godCard2;
  return styles.godCard4;
}

function BandosSpikedCrest() {
  return (
    <svg className={styles.bandosCrest} viewBox="0 0 48 48" aria-hidden="true">
      <defs>
        <radialGradient id="bandosOrbBg" cx="35%" cy="30%" r="70%">
          <stop offset="0%" stopColor="#6b4416" />
          <stop offset="100%" stopColor="#1b1209" />
        </radialGradient>
        <linearGradient id="bandosGold" x1="0%" y1="0%" x2="0%" y2="100%">
          <stop offset="0%" stopColor="#fae08c" />
          <stop offset="55%" stopColor="#d49b35" />
          <stop offset="100%" stopColor="#8b5916" />
        </linearGradient>
      </defs>
      <circle cx="24" cy="24" r="22" fill="url(#bandosOrbBg)" stroke="#d4af4c" strokeWidth="2" />
      <polygon
        points="24,4 28,15 39,9 33,20 44,24 33,28 39,39 28,33 24,44 20,33 9,39 15,28 4,24 15,20 9,9 20,15"
        fill="url(#bandosGold)"
        stroke="#241506"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
      <circle cx="24" cy="24" r="6" fill="#2d1b0a" stroke="#f5d678" strokeWidth="1.5" />
    </svg>
  );
}

function getRegionPreview(campaignId: string) {
  if (campaignId in CAMPAIGN_REGION_MAPS) {
    return CAMPAIGN_REGION_MAPS[campaignId as keyof typeof CAMPAIGN_REGION_MAPS];
  }
  return {
    url: BIOME_BACKDROPS[3].url,
    maskUrl: '',
    label: "Yu'biusk & Goblin Wastes (Bandos)",
  };
}

export function CampaignSelect({
  campaigns,
  progress,
  quickBattle,
  onSelectCampaign,
  onResumeBattle,
  onBack,
}: CampaignSelectProps) {
  return (
    <div className={styles.shell}>
      <img className={styles.backdropImg} src={MENU_BG_URL} alt="" aria-hidden="true" />
      <div className={styles.vignette} aria-hidden="true" />

      <div className={styles.content}>
        <header className={styles.header}>
          <div className={styles.titleGroup}>
            <h1 className={styles.heading}>CAMPAIGN SELECTION</h1>
            <p className={styles.subheading}>Choose a god&apos;s banner and conquer Gielinor</p>
          </div>
          <button type="button" className={styles.backBtn} onClick={onBack}>
            ← Main Menu
          </button>
        </header>

        {quickBattle && quickBattle.status === 'playing' && (
          <div className={styles.ongoingBar}>
            <div>
              <strong>Ongoing Mission:</strong> {quickBattle.missionName} (Turn {quickBattle.turn})
            </div>
            <button type="button" className={styles.resumeBtn} onClick={onResumeBattle}>
              Resume Battle
            </button>
          </div>
        )}

        <div className={styles.grid}>
          {campaigns.map((c) => {
            const god = getGodInfo(c.godId);
            const prog = getCampaignProgress(progress, c.id);
            const done = prog.completedMissionIds.length;
            const pct = Math.round((done / Math.max(1, c.missionCount)) * 100);
            const orbUrl = ORB_URLS[c.godId];
            const region = getRegionPreview(c.id);

            return (
              <button
                key={c.id}
                type="button"
                className={`${styles.card} ${godCardClass(c.godId)}`}
                onClick={() => onSelectCampaign(c.id)}
              >
                <div className={styles.regionPreview}>
                  <img
                    className={styles.regionImg}
                    src={region.url}
                    alt={region.label}
                  />
                  {region.maskUrl && (
                    <img
                      className={styles.regionMask}
                      src={region.maskUrl}
                      alt=""
                      aria-hidden="true"
                    />
                  )}
                  <div className={styles.regionOverlay} aria-hidden="true" />
                  <span className={styles.regionLabel}>{region.label}</span>
                  {!c.official && <span className={styles.newBadge}>New Expansion</span>}
                </div>

                <div className={styles.cardBody}>
                  <div className={styles.cardTop}>
                    <div className={styles.orbWrap}>
                      {orbUrl ? (
                        <img className={styles.godOrbImg} src={orbUrl} alt={`${god.name} orb`} />
                      ) : (
                        <BandosSpikedCrest />
                      )}
                    </div>
                    <div className={styles.cardHeading}>
                      <h2 className={styles.cardTitle}>{c.name}</h2>
                      <div className={styles.badgeRow}>
                        <span>Leader: {c.leader}</span>
                        <span className={styles.godPowerTag}>{god.powerName}</span>
                      </div>
                    </div>
                  </div>

                  <p className={styles.desc}>{c.desc}</p>

                  <div className={styles.progressWrap}>
                    <div className={styles.progressLabel}>
                      <span>Missions completed: {done} of {c.missionCount}</span>
                      <span>{pct}%</span>
                    </div>
                    <div className={styles.progressBar}>
                      <div className={styles.progressFill} style={{ width: `${pct}%` }} />
                    </div>
                  </div>

                  <span className={styles.playLabel}>Play Campaign →</span>
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
