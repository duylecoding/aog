import { useEffect, useState } from 'react';
import { BIOME_BACKDROPS } from '@/shared/assets/sprite-manifest';
import { getUnitFigureUrl } from '@/shared/assets/sprite-cache';
import type { BattleClashEvent } from '@/domain/types';
import styles from './BattleClashOverlay.module.css';

interface BattleClashOverlayProps {
  clash: BattleClashEvent;
  fast?: boolean;
  onDone: () => void;
}

export function BattleClashOverlay({ clash, fast, onDone }: BattleClashOverlayProps) {
  const [phase, setPhase] = useState<'approach' | 'strike' | 'counter' | 'done'>('approach');

  useEffect(() => {
    const scale = fast ? 0.55 : 1;
    const t1 = window.setTimeout(() => setPhase('strike'), Math.round(180 * scale));
    const t2 = window.setTimeout(() => setPhase(clash.canCounter ? 'counter' : 'done'), Math.round(760 * scale));
    const t3 = window.setTimeout(() => onDone(), Math.round((clash.canCounter ? 1550 : 1200) * scale));
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.clearTimeout(t3);
    };
  }, [clash.id, clash.canCounter, fast, onDone]);

  const bgUrl = BIOME_BACKDROPS[clash.theme as keyof typeof BIOME_BACKDROPS] ?? BIOME_BACKDROPS[0];
  const atkPortrait = getUnitFigureUrl(clash.attackerDefId);
  const defPortrait = getUnitFigureUrl(clash.defenderDefId);

  const showDefAfter = phase === 'strike' || phase === 'counter' || phase === 'done';
  const showAtkAfter = phase === 'counter' || phase === 'done';

  const curAtkHp = showAtkAfter ? clash.attackerHpAfter : clash.attackerHpBefore;
  const curDefHp = showDefAfter ? clash.defenderHpAfter : clash.defenderHpBefore;

  const atkCount = Math.max(1, Math.min(6, Math.ceil((clash.attackerHpBefore / Math.max(1, clash.attackerMaxHp)) * 6)));
  const atkAlive = Math.ceil((curAtkHp / Math.max(1, clash.attackerHpBefore)) * atkCount);
  const defCount = Math.max(1, Math.min(6, Math.ceil((clash.defenderHpBefore / Math.max(1, clash.defenderMaxHp)) * 6)));
  const defAlive = Math.ceil((curDefHp / Math.max(1, clash.defenderHpBefore)) * defCount);

  return (
    <div className={styles.backdrop} onClick={onDone} role="dialog" aria-label="Combat clash">
      <div className={styles.stage} style={{ backgroundImage: `url(${bgUrl})` }}>
        <div className={styles.vignette} />

        <div className={styles.topHud}>
          <div className={styles.sideInfo}>
            <span className={styles.unitName}>{clash.attackerName}</span>
            <div className={styles.hpBarWrap}>
              <div
                className={styles.hpBarFill}
                style={{ width: `${Math.min(100, (curAtkHp / Math.max(1, clash.attackerMaxHp)) * 100)}%` }}
              />
            </div>
            <span className={styles.hpText}>Strength {curAtkHp} / {clash.attackerMaxHp}</span>
          </div>

          <span className={styles.vsBadge}>{clash.isRanged ? 'VOLLEY' : 'CLASH'}</span>

          <div className={`${styles.sideInfo} ${styles.sideRight}`}>
            <span className={styles.unitName}>{clash.defenderName}</span>
            <div className={styles.hpBarWrap}>
              <div
                className={`${styles.hpBarFill} ${styles.hpEnemy}`}
                style={{ width: `${Math.min(100, (curDefHp / Math.max(1, clash.defenderMaxHp)) * 100)}%` }}
              />
            </div>
            <span className={styles.hpText}>Strength {curDefHp} / {clash.defenderMaxHp}</span>
          </div>
        </div>

        <div className={styles.arena}>
          <div className={`${styles.squad} ${phase === 'strike' && !clash.isRanged ? styles.lungeRight : ''}`}>
            {Array.from({ length: atkCount }, (_, i) => (
              <div key={i} className={`${styles.soldier} ${i >= atkAlive ? styles.fallen : ''}`}>
                <img src={atkPortrait} alt="" />
              </div>
            ))}
          </div>

          <div className={styles.callout}>
            {phase === 'approach' && `${clash.attackerName} engages!`}
            {phase === 'strike' && `-${clash.damageToDefender} Strength${clash.defenderHpAfter <= 0 ? ' · KO! (+1 Max Str)' : ''}`}
            {(phase === 'counter' || phase === 'done') &&
              (clash.canCounter
                ? `Counter-attack: -${clash.damageToAttacker} Strength`
                : `${clash.defenderName} defeated!`)}
          </div>

          <div className={`${styles.squad} ${phase === 'counter' && !clash.isRanged ? styles.lungeLeft : ''}`}>
            {Array.from({ length: defCount }, (_, i) => (
              <div key={i} className={`${styles.soldier} ${i >= defAlive ? styles.fallen : ''}`}>
                <img src={defPortrait} alt="" />
              </div>
            ))}
          </div>
        </div>

        <div className={styles.footerHint}>Click anywhere to continue</div>
      </div>
    </div>
  );
}
