// Heraldry studio screen for customizing the player's Coat of Arms shield, colors, and motto.
import { useState } from 'react';
import { soundEngine } from '@/shared/audio/sound';
import {
  HERALDRY_COLORS,
  type CoatOfArmsConfig,
  type HeraldryEmblem,
  type HeraldryPattern,
  type HeraldrySupporter,
  type ShieldShape,
} from '@/domain/heraldry';
import { CoatOfArmsCanvas } from '@/shared/components/CoatOfArmsCanvas';
import styles from './CoatOfArmsEditor.module.css';

export interface CoatOfArmsEditorProps {
  config: CoatOfArmsConfig;
  onChange: (next: CoatOfArmsConfig) => void;
  onBack: () => void;
}

const SHAPES: { id: ShieldShape; label: string }[] = [
  { id: 'heater', label: 'Heater' },
  { id: 'kite', label: 'Kite' },
  { id: 'round', label: 'Round' },
  { id: 'tower', label: 'Tower' },
];

const PATTERNS: { id: HeraldryPattern; label: string }[] = [
  { id: 'solid', label: 'Solid' },
  { id: 'halves', label: 'Halves' },
  { id: 'quarters', label: 'Quarters' },
  { id: 'chevron', label: 'Chevron' },
  { id: 'cross', label: 'Cross' },
  { id: 'diagonal', label: 'Diagonal' },
];

const EMBLEMS: { id: HeraldryEmblem; label: string }[] = [
  { id: 'sword', label: 'Sword' },
  { id: 'crown', label: 'Crown' },
  { id: 'skull', label: 'Skull' },
  { id: 'dragon', label: 'Dragon' },
  { id: 'star', label: 'Star' },
  { id: 'tree', label: 'Tree' },
  { id: 'hammer', label: 'Hammer' },
  { id: 'shield', label: 'Shield' },
];

const SUPPORTERS: { id: HeraldrySupporter; label: string }[] = [
  { id: 'none', label: 'None' },
  { id: 'swords', label: 'Swords' },
  { id: 'axes', label: 'Axes' },
  { id: 'hammers', label: 'Hammers' },
  { id: 'spears', label: 'Spears' },
  { id: 'staves', label: 'Staves' },
];

const MOTTOS = ['FOR GIELINOR', 'STEEL & FAITH', 'BLOOD FOR BANDOS', 'CHAOS REIGNS', 'BALANCE ENDURES', 'VICTORY OR ASH'];

function pickRandom<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function CoatOfArmsEditor({ config, onChange, onBack }: CoatOfArmsEditorProps) {
  const [draft, setDraft] = useState<CoatOfArmsConfig>({ ...config });

  const update = <K extends keyof CoatOfArmsConfig>(key: K, value: CoatOfArmsConfig[K]) => {
    soundEngine.play('click');
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  const handleRandomize = () => {
    soundEngine.play('select');
    const primary = pickRandom(HERALDRY_COLORS.slice(0, 8)).hex;
    let secondary = pickRandom(HERALDRY_COLORS).hex;
    if (secondary === primary) secondary = '#d4af4c';
    const trim = pickRandom(HERALDRY_COLORS.slice(8)).hex;
    setDraft({
      shieldShape: pickRandom(SHAPES).id,
      pattern: pickRandom(PATTERNS).id,
      primaryColor: primary,
      secondaryColor: secondary,
      trimColor: trim,
      emblem: pickRandom(EMBLEMS).id,
      supporters: pickRandom(SUPPORTERS).id,
      motto: pickRandom(MOTTOS),
    });
  };

  const handleSave = () => {
    soundEngine.play('select');
    onChange(draft);
    onBack();
  };

  return (
    <div className={styles.shell}>
      <div className={styles.studio}>
        <header className={styles.header}>
          <div>
            <h1 className={styles.title}>Royal Heraldry Studio</h1>
            <p className={styles.subtitle}>Forge your Coat of Arms banner to fly across Gielinor.</p>
          </div>
          <div className={styles.headerActions}>
            <button type="button" className={styles.secondaryBtn} onClick={handleRandomize}>
              Randomize
            </button>
            <button
              type="button"
              className={styles.secondaryBtn}
              onClick={() => {
                soundEngine.play('click');
                onBack();
              }}
            >
              Cancel
            </button>
            <button type="button" className={styles.primaryBtn} onClick={handleSave}>
              Save &amp; Back
            </button>
          </div>
        </header>

        <div className={styles.workspace}>
          <div className={styles.previewPanel}>
            <CoatOfArmsCanvas config={draft} size={230} />
            <div className={styles.miniRow}>
              <CoatOfArmsCanvas config={draft} size={56} />
              <span>Menu &amp; Banner Crest Preview</span>
            </div>
          </div>

          <div className={styles.controlsPanel}>
            <div className={styles.group}>
              <span className={styles.groupLabel}>Shield Shape</span>
              <div className={styles.chipGrid}>
                {SHAPES.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    className={`${styles.chip} ${draft.shieldShape === s.id ? styles.chipActive : ''}`}
                    onClick={() => update('shieldShape', s.id)}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>

            <div className={styles.group}>
              <span className={styles.groupLabel}>Field Division Pattern</span>
              <div className={styles.chipGrid}>
                {PATTERNS.map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    className={`${styles.chip} ${draft.pattern === p.id ? styles.chipActive : ''}`}
                    onClick={() => update('pattern', p.id)}
                  >
                    {p.label}
                  </button>
                ))}
              </div>
            </div>

            <div className={styles.colorColumns}>
              {(
                [
                  ['Primary Tincture', 'primaryColor'],
                  ['Secondary Tincture', 'secondaryColor'],
                  ['Metallic Trim', 'trimColor'],
                ] as const
              ).map(([label, key]) => (
                <div key={key} className={styles.group}>
                  <span className={styles.groupLabel}>{label}</span>
                  <div className={styles.swatchGrid}>
                    {HERALDRY_COLORS.map((c) => (
                      <button
                        key={c.hex}
                        type="button"
                        title={c.name}
                        aria-label={`${label}: ${c.name}`}
                        className={`${styles.swatch} ${draft[key] === c.hex ? styles.swatchActive : ''}`}
                        style={{ backgroundColor: c.hex }}
                        onClick={() => update(key, c.hex)}
                      />
                    ))}
                  </div>
                </div>
              ))}
            </div>

            <div className={styles.group}>
              <span className={styles.groupLabel}>Central Emblem</span>
              <div className={styles.chipGrid}>
                {EMBLEMS.map((e) => (
                  <button
                    key={e.id}
                    type="button"
                    className={`${styles.chip} ${draft.emblem === e.id ? styles.chipActive : ''}`}
                    onClick={() => update('emblem', e.id)}
                  >
                    {e.label}
                  </button>
                ))}
              </div>
            </div>

            <div className={styles.group}>
              <span className={styles.groupLabel}>Supporter Arms</span>
              <div className={styles.chipGrid}>
                {SUPPORTERS.map((sup) => (
                  <button
                    key={sup.id}
                    type="button"
                    className={`${styles.chip} ${draft.supporters === sup.id ? styles.chipActive : ''}`}
                    onClick={() => update('supporters', sup.id)}
                  >
                    {sup.label}
                  </button>
                ))}
              </div>
            </div>

            <div className={styles.group}>
              <label htmlFor="coa-motto" className={styles.groupLabel}>
                Banner Motto
              </label>
              <input
                id="coa-motto"
                type="text"
                maxLength={22}
                className={styles.mottoInput}
                value={draft.motto}
                placeholder="FOR GIELINOR"
                onChange={(e) => setDraft((prev) => ({ ...prev, motto: e.target.value }))}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
