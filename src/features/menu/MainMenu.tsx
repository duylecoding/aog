// Main menu screen with warlord crest, navigation buttons, and campaign progress summary.
import { MENU_BG_URL, SPRITE_CATALOG } from '@/shared/assets/sprite-manifest';
import { DEFAULT_COAT_OF_ARMS, type CoatOfArmsConfig } from '@/domain/heraldry';
import { UNITS } from '@/domain/units';
import { getCampaignProgress } from '@/shared/storage/save';
import type { BattleState, CampaignIndexEntry, SaveStore } from '@/domain/types';
import { CoatOfArmsCanvas } from '@/shared/components/CoatOfArmsCanvas';
import styles from './MainMenu.module.css';

export interface MainMenuProps {
  campaigns: CampaignIndexEntry[];
  progress: SaveStore;
  quickBattle: BattleState | null;
  commanderName?: string;
  coatOfArms?: CoatOfArmsConfig;
  achievementCount?: { unlocked: number; total: number };
  onPlayCampaigns: () => void;
  onResumeBattle: () => void;
  onOpenSkirmish: () => void;
  onStartTutorial?: () => void;
  onOpenCoatOfArms?: () => void;
  onOpenArmySetup?: () => void;
  onOpenOptions?: () => void;
  onOpenInstructions?: () => void;
  onOpenAchievements?: () => void;
  onOpenModelViewer?: () => void;
}

export function MainMenu({
  campaigns,
  progress,
  quickBattle,
  commanderName = 'Commander',
  coatOfArms = DEFAULT_COAT_OF_ARMS,
  achievementCount = { unlocked: 0, total: 0 },
  onPlayCampaigns,
  onResumeBattle,
  onOpenSkirmish,
  onStartTutorial,
  onOpenCoatOfArms,
  onOpenArmySetup,
  onOpenOptions,
  onOpenInstructions,
  onOpenAchievements,
  onOpenModelViewer,
}: MainMenuProps) {
  const totalMissions = campaigns.reduce((sum, c) => sum + c.missionCount, 0);
  const completedTotal = campaigns.reduce(
    (sum, c) => sum + getCampaignProgress(progress, c.id).completedMissionIds.length,
    0,
  );
  const canResume = Boolean(quickBattle && quickBattle.status === 'playing');

  return (
    <div className={styles.shell}>
      <img className={styles.backdropImg} src={MENU_BG_URL} alt="" aria-hidden="true" />
      <div className={styles.vignette} aria-hidden="true" />

      <div className={styles.commanderCorner}>
        <div className={styles.crestFrame}>
          <CoatOfArmsCanvas config={coatOfArms} size={56} />
        </div>
        <div className={styles.commanderMeta}>
          <span className={styles.commanderLabel}>Warlord Crest</span>
          <strong className={styles.commanderName}>{commanderName}</strong>
          {coatOfArms.motto && <span className={styles.commanderMotto}>{coatOfArms.motto}</span>}
        </div>
      </div>

      <div className={styles.centerStage}>
        <div className={styles.logoWrap}>
          <img
            className={styles.mainLogo}
            src={SPRITE_CATALOG.mainLogo.url}
            width={SPRITE_CATALOG.mainLogo.width}
            height={SPRITE_CATALOG.mainLogo.height}
            alt="Armies of Gielinor"
          />
        </div>

        <section className={styles.menuFrame} aria-label="Main Menu">
          <div className={styles.frameInner}>
            <p className={styles.tagline}>
              Command the legions of Saradomin, Zamorak, Guthix &amp; Bandos
            </p>

            <div className={styles.primaryActions}>
              <button type="button" className={styles.primaryBtn} onClick={onPlayCampaigns}>
                Single-Player Campaigns
              </button>
              {canResume && quickBattle && (
                <button type="button" className={styles.resumeBtn} onClick={onResumeBattle}>
                  Resume Mission: {quickBattle.missionName} (Turn {quickBattle.turn})
                </button>
              )}
            </div>

            <div className={styles.divider} aria-hidden="true" />

            <div className={styles.menuGrid}>
              <button type="button" className={styles.menuBtn} onClick={onOpenSkirmish}>
                Skirmish Battle
              </button>
              <button type="button" className={styles.menuBtn} onClick={onStartTutorial}>
                Tutorial
              </button>
              <button type="button" className={styles.menuBtn} onClick={onOpenArmySetup}>
                Army Setup
              </button>
              <button type="button" className={styles.menuBtn} onClick={onOpenCoatOfArms}>
                Coat of Arms
              </button>
              <button type="button" className={styles.menuBtn} onClick={onOpenInstructions}>
                Instructions
              </button>
              <button type="button" className={styles.menuBtn} onClick={onOpenAchievements}>
                Achievements &amp; Highscores
              </button>
              <button type="button" className={styles.menuBtn} onClick={onOpenModelViewer}>
                Model Viewer
              </button>
              <button type="button" className={styles.menuBtn} onClick={onOpenOptions}>
                Options
              </button>
            </div>

            <footer className={styles.statsFooter}>
              <div className={styles.statCell}>
                <strong>{campaigns.length}</strong>
                <span>Campaigns</span>
              </div>
              <div className={styles.statCell}>
                <strong>{completedTotal} / {totalMissions}</strong>
                <span>Missions Cleared</span>
              </div>
              <div className={styles.statCell}>
                <strong>{achievementCount.unlocked} / {achievementCount.total}</strong>
                <span>Achievements</span>
              </div>
              <div className={styles.statCell}>
                <strong>{Object.keys(UNITS).length}</strong>
                <span>Units</span>
              </div>
            </footer>
          </div>
        </section>
      </div>
    </div>
  );
}
