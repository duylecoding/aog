// Radial ring wheel rendering unit medallions around the central summoning detail card.
import { useMemo, type ReactNode } from 'react';
import { getGodInfo } from '@/domain/gods';
import type { BattleState, UnitDef } from '@/domain/types';
import { canSummonUnitByRank, getEffectiveFactionRank, getPortalSpawnTiles, willSummonRankUp } from '@/features/battle/engine';
import { getUnitFigureUrl } from '@/shared/assets/sprite-cache';
import { soundEngine } from '@/shared/audio/sound';
import styles from './SummonRingWheel.module.css';

interface SummonRingWheelProps {
  state: BattleState;
  portal: { x: number; y: number };
  activePlayer: number;
  mana: number;
  visibleUnits: UnitDef[];
  hoveredId: number | null;
  onHoverChange: (id: number | null) => void;
  onSummon: (defId: number) => void;
  onClose: () => void;
  children: ReactNode;
}

interface RingSlot {
  def: UnitDef;
  leftPct: number;
  topPct: number;
  compact: boolean;
}

function layoutRadialSlots(units: UnitDef[]): RingSlot[] {
  const n = units.length;
  if (n === 0) return [];
  if (n <= 12) {
    const r = n <= 6 ? 37 : 40.5;
    return units.map((def, i) => {
      const angle = -Math.PI / 2 + (2 * Math.PI * i) / n;
      return { def, leftPct: 50 + r * Math.cos(angle), topPct: 50 + r * Math.sin(angle), compact: n > 9 };
    });
  }
  const innerCount = Math.min(8, Math.floor(n * 0.38));
  const outerCount = n - innerCount;
  const slots: RingSlot[] = [];
  for (let i = 0; i < innerCount; i++) {
    const angle = -Math.PI / 2 + (2 * Math.PI * i) / innerCount;
    slots.push({ def: units[i], leftPct: 50 + 29.5 * Math.cos(angle), topPct: 50 + 29.5 * Math.sin(angle), compact: true });
  }
  for (let i = 0; i < outerCount; i++) {
    const angle = -Math.PI / 2 + (2 * Math.PI * i) / outerCount + Math.PI / outerCount;
    slots.push({ def: units[innerCount + i], leftPct: 50 + 43.5 * Math.cos(angle), topPct: 50 + 43.5 * Math.sin(angle), compact: true });
  }
  return slots;
}

export function SummonRingWheel({
  state, portal, activePlayer, mana, visibleUnits, hoveredId, onHoverChange, onSummon, onClose, children,
}: SummonRingWheelProps) {
  const slots = useMemo(() => layoutRadialSlots(visibleUnits), [visibleUnits]);

  return (
    <div className={styles.ringStage}>
      <div className={styles.outerHalo} aria-hidden="true" />
      <div className={styles.innerHalo} aria-hidden="true" />

      <button
        type="button"
        className={styles.closeOrb}
        aria-label="Close portal"
        onClick={() => { soundEngine.play('click'); onClose(); }}
      >
        ✕
      </button>

      {slots.map(({ def, leftPct, topPct, compact }) => {
        const canAfford = mana >= def.cost;
        const rankUnlocked = canSummonUnitByRank(state, activePlayer, def.id);
        const ranksUp = willSummonRankUp(state, activePlayer, def.id);
        const curRank = getEffectiveFactionRank(state, activePlayer, def.god);
        const hasTile = getPortalSpawnTiles(state, portal.x, portal.y, def.id).length > 0;
        const godInfo = getGodInfo(def.god);
        const disabled = !rankUnlocked || !canAfford || !hasTile;

        const tooltip = !rankUnlocked
          ? `${def.name} — 🔒 Rank ${def.level}`
          : !hasTile
            ? `${def.name} — Portal occupied`
            : !canAfford
              ? `${def.name} — Needs ${def.cost} Gold`
              : `${def.name} (${def.cost} Gold)${ranksUp ? ` · ▲ Ranks Up to Lv ${curRank + 1}` : ''}`;

        return (
          <button
            key={def.id}
            type="button"
            className={`${styles.medallion} ${compact ? styles.medallionCompact : ''} ${!rankUnlocked ? styles.medallionLocked : ''} ${hoveredId === def.id ? styles.medallionHover : ''}`}
            style={{
              left: `${leftPct}%`,
              top: `${topPct}%`,
              borderColor: !disabled ? godInfo.accentHex : undefined,
            }}
            disabled={disabled}
            aria-label={tooltip}
            title={tooltip}
            onMouseEnter={() => onHoverChange(def.id)}
            onFocus={() => onHoverChange(def.id)}
            onMouseLeave={() => { if (hoveredId === def.id) onHoverChange(null); }}
            onClick={() => onSummon(def.id)}
          >
            <img src={getUnitFigureUrl(def.id)} alt="" className={styles.medallionImg} />
            <span className={`${styles.costTag} ${!canAfford ? styles.costShort : ''}`}>{def.cost}</span>
            {!rankUnlocked && <span className={styles.lockTag}>🔒 Rank {def.level}</span>}
            {rankUnlocked && ranksUp && (
              <span className={styles.rankUpTag} title={`Ranks up ${godInfo.name} to Lv ${curRank + 1}`}>▲</span>
            )}
          </button>
        );
      })}

      {children}
    </div>
  );
}
