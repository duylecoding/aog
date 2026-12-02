import { useEffect, useState } from 'react';
import { soundEngine } from '@/shared/audio/sound';
import type { GameOptions } from '@/shared/storage/profile';
import styles from './OptionsModal.module.css';

export interface OptionsModalProps {
  options: GameOptions;
  commanderName: string;
  onUpdateOptions: (next: GameOptions) => void;
  onUpdateCommanderName: (name: string) => void;
  onResetProgress: () => void;
  onClose: () => void;
}

const SPEEDS: { id: GameOptions['animationSpeed']; label: string }[] = [
  { id: 'normal', label: 'Normal' },
  { id: 'fast', label: 'Fast' },
];

const DIFFICULTIES: { id: GameOptions['aiDifficulty']; label: string }[] = [
  { id: 'casual', label: 'Casual' },
  { id: 'tactical', label: 'Tactical' },
  { id: 'master', label: 'Master' },
];

export function OptionsModal({
  options,
  commanderName,
  onUpdateOptions,
  onUpdateCommanderName,
  onResetProgress,
  onClose,
}: OptionsModalProps) {
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const setOption = <K extends keyof GameOptions>(key: K, value: GameOptions[K]) => {
    const next = { ...options, [key]: value };
    soundEngine.setVolumes(next.sfxVolume, next.musicVolume);
    if (key === 'musicVolume' && typeof value === 'number' && value > 0) soundEngine.startMusic();
    onUpdateOptions(next);
  };

  return (
    <div className={styles.backdrop} onClick={onClose} role="dialog" aria-modal="true" aria-labelledby="options-title">
      <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
        <header className={styles.header}>
          <h2 id="options-title" className={styles.title}>Campaign &amp; Audio Options</h2>
          <button type="button" className={styles.closeBtn} aria-label="Close options" onClick={() => { soundEngine.play('click'); onClose(); }}>
            ✕
          </button>
        </header>

        <section className={styles.section}>
          <h3 className={styles.sectionTitle}>Commander</h3>
          <div className={styles.row}>
            <label htmlFor="commander-name" className={styles.label}>
              Commander Name
              <span className={styles.hint}>Shown on highscores and banners</span>
            </label>
            <input id="commander-name" type="text" maxLength={20} className={styles.textInput} value={commanderName} onChange={(e) => onUpdateCommanderName(e.target.value)} />
          </div>
        </section>

        <section className={styles.section}>
          <h3 className={styles.sectionTitle}>Audio</h3>
          {(
            [
              ['music-vol', 'Music Volume', 'musicVolume', false],
              ['sfx-vol', 'SFX Volume', 'sfxVolume', true],
            ] as const
          ).map(([id, label, key, playSample]) => (
            <div key={id} className={styles.row}>
              <label htmlFor={id} className={styles.label}>{label}</label>
              <div className={styles.sliderWrap}>
                <input
                  id={id}
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(options[key] * 100)}
                  className={styles.slider}
                  onChange={(e) => {
                    setOption(key, Number(e.target.value) / 100);
                    if (playSample) soundEngine.play('click');
                  }}
                />
                <span className={styles.pct}>{Math.round(options[key] * 100)}%</span>
              </div>
            </div>
          ))}
        </section>

        <section className={styles.section}>
          <h3 className={styles.sectionTitle}>Battlefield</h3>
          {(
            [
              ['fogOfWar', 'Fog of War', 'Conceal distant enemy movements'],
              ['showGridCoords', 'Grid Coordinates', 'Display tile row & column labels'],
              ['showBattlePopup', 'Battle Clash Popup', 'Show side-view clash overlay on attacks'],
            ] as const
          ).map(([key, label, hint]) => (
            <div key={key} className={styles.row}>
              <span className={styles.label}>
                {label}
                <span className={styles.hint}>{hint}</span>
              </span>
              <button
                type="button"
                aria-label={label}
                aria-pressed={options[key]}
                className={`${styles.toggleBtn} ${options[key] ? styles.toggleOn : ''}`}
                onClick={() => { soundEngine.play('click'); setOption(key, !options[key]); }}
              >
                {options[key] ? 'ON' : 'OFF'}
              </button>
            </div>
          ))}

          <div className={styles.row}>
            <span className={styles.label}>
              Campaign AI Difficulty
              <span className={styles.hint}>Controls enemy tactical strength in campaigns</span>
            </span>
            <div className={styles.segmented}>
              {DIFFICULTIES.map((d) => (
                <button key={d.id} type="button" className={`${styles.segBtn} ${options.aiDifficulty === d.id ? styles.segActive : ''}`} onClick={() => { soundEngine.play('click'); setOption('aiDifficulty', d.id); }}>
                  {d.label}
                </button>
              ))}
            </div>
          </div>

          <div className={styles.row}>
            <span className={styles.label}>Animation Speed</span>
            <div className={styles.segmented}>
              {SPEEDS.map((s) => (
                <button key={s.id} type="button" className={`${styles.segBtn} ${options.animationSpeed === s.id ? styles.segActive : ''}`} onClick={() => { soundEngine.play('click'); setOption('animationSpeed', s.id); }}>
                  {s.label}
                </button>
              ))}
            </div>
          </div>
        </section>

        <section className={`${styles.section} ${styles.dangerZone}`}>
          <h3 className={styles.sectionTitle}>Save Data</h3>
          <div className={styles.dangerActions}>
            <span className={styles.label}>
              Reset Save Progress
              <span className={styles.hint}>Clears campaign medals, achievements &amp; highscores</span>
            </span>
            {!confirmReset ? (
              <button type="button" className={styles.dangerBtn} onClick={() => { soundEngine.play('click'); setConfirmReset(true); }}>
                Reset Progress
              </button>
            ) : (
              <div className={styles.confirmGroup}>
                <button type="button" className={styles.cancelBtn} onClick={() => setConfirmReset(false)}>Cancel</button>
                <button type="button" className={styles.dangerBtn} onClick={() => { soundEngine.play('curse'); onResetProgress(); setConfirmReset(false); }}>
                  Confirm Reset
                </button>
              </div>
            )}
          </div>
        </section>

        <footer className={styles.footer}>
          <button type="button" className={styles.doneBtn} onClick={() => { soundEngine.play('select'); onClose(); }}>
            Done
          </button>
        </footer>
      </div>
    </div>
  );
}
