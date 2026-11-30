import { useMemo, useState } from 'react';
import type { AchievementDef, HighscoreEntry } from '@/shared/storage/profile';
import styles from './AchievementsView.module.css';

export type { AchievementDef, HighscoreEntry };

interface AchievementsViewProps {
  achievements: AchievementDef[];
  unlockedIds: string[];
  highscores: HighscoreEntry[];
  totalKills: number;
  totalBattlesWon: number;
  onBack: () => void;
}

type ViewTab = 'achievements' | 'highscores';

export function AchievementsView({
  achievements,
  unlockedIds,
  highscores,
  totalKills,
  totalBattlesWon,
  onBack,
}: AchievementsViewProps) {
  const [tab, setTab] = useState<ViewTab>('achievements');
  const unlockedSet = useMemo(() => new Set(unlockedIds), [unlockedIds]);

  const unlockedCount = achievements.filter((a) => unlockedSet.has(a.id)).length;
  const pct = achievements.length > 0 ? Math.round((unlockedCount / achievements.length) * 100) : 0;

  const goldCount = highscores.filter((h) => h.medal === 'gold').length;
  const silverCount = highscores.filter((h) => h.medal === 'silver').length;
  const bronzeCount = highscores.filter((h) => h.medal === 'bronze').length;

  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <h1 className={styles.heading}>ACHIEVEMENTS &amp; HIGHSCORES</h1>
        <button type="button" className={styles.backBtn} onClick={onBack}>
          ← Back
        </button>
      </header>

      <nav className={styles.tabs} aria-label="Records Sections">
        <button
          type="button"
          className={`${styles.tabBtn} ${tab === 'achievements' ? styles.tabActive : ''}`}
          onClick={() => setTab('achievements')}
        >
          Achievements ({unlockedCount}/{achievements.length})
        </button>
        <button
          type="button"
          className={`${styles.tabBtn} ${tab === 'highscores' ? styles.tabActive : ''}`}
          onClick={() => setTab('highscores')}
        >
          Highscores ({highscores.length})
        </button>
      </nav>

      <main className={styles.content}>
        {tab === 'achievements' ? (
          <>
            <section className={styles.summaryBar}>
              <div className={styles.summaryTop}>
                <span>
                  Campaign Honours Unlocked: <strong>{unlockedCount} / {achievements.length}</strong>
                </span>
                <strong>{pct}% Complete</strong>
              </div>
              <div className={styles.progressTrack}>
                <div className={styles.progressFill} style={{ width: `${pct}%` }} />
              </div>
            </section>

            <section className={styles.achGrid}>
              {achievements.map((ach) => {
                const isUnlocked = unlockedSet.has(ach.id);
                return (
                  <article
                    key={ach.id}
                    className={`${styles.achCard} ${isUnlocked ? styles.achUnlocked : ''}`}
                  >
                    <div className={styles.achIcon} aria-hidden="true">{ach.icon}</div>
                    <div className={styles.achBody}>
                      <span className={styles.achTitle}>{ach.title}</span>
                      <p className={styles.achDesc}>{ach.desc}</p>
                      <span className={styles.achStatus}>
                        {isUnlocked ? 'Unlocked' : 'Locked'}
                      </span>
                    </div>
                  </article>
                );
              })}
            </section>
          </>
        ) : (
          <>
            <section className={styles.lifetimeGrid}>
              <div className={styles.statCard}>
                <span className={styles.statValue}>{totalBattlesWon}</span>
                <span className={styles.statLabel}>Battles Won</span>
              </div>
              <div className={styles.statCard}>
                <span className={styles.statValue}>{totalKills}</span>
                <span className={styles.statLabel}>Enemies Slain</span>
              </div>
              <div className={styles.statCard}>
                <span className={styles.statValue}>{goldCount}</span>
                <span className={styles.statLabel}>Gold Medals</span>
              </div>
              <div className={styles.statCard}>
                <span className={styles.statValue}>{silverCount + bronzeCount}</span>
                <span className={styles.statLabel}>Silver &amp; Bronze</span>
              </div>
            </section>

            <section className={styles.tablePanel}>
              {highscores.length === 0 ? (
                <p className={styles.emptyState}>
                  No cleared missions recorded yet. Win battles in Campaigns or Skirmish to set highscores!
                </p>
              ) : (
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th>Mission</th>
                      <th>Campaign</th>
                      <th>Best Turns</th>
                      <th>Lowest Damage</th>
                      <th>Medal</th>
                    </tr>
                  </thead>
                  <tbody>
                    {highscores.map((entry) => (
                      <tr key={`${entry.campaignId}-${entry.missionId}`}>
                        <td>{entry.missionName}</td>
                        <td>{entry.campaignId.toUpperCase()}</td>
                        <td>{entry.bestTurns}</td>
                        <td>{entry.lowestDamage} HP</td>
                        <td>
                          <span className={`${styles.medalBadge} ${styles[entry.medal]}`}>
                            {entry.medal}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </section>
          </>
        )}
      </main>
    </div>
  );
}
