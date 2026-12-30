// Center Arcane Hub for PortalSummonModal showing hovered unit stats or idle treasury and rank info.
import { getGodInfo } from '@/domain/gods';
import type { BattleState, UnitDef } from '@/domain/types';
import { canUnitCapture, ROLE_NAMES } from '@/domain/units';
import { canSummonUnitByRank, getEffectiveFactionRank, willSummonRankUp } from '@/features/battle/engine';
import styles from './SummonDetailCard.module.css';

interface SummonDetailCardProps {
  state: BattleState;
  activePlayer: number;
  mana: number;
  activeGodRank: number;
  anySpaceFree: boolean;
  hoveredDef: UnitDef | null;
}

export function SummonDetailCard({
  state, activePlayer, mana, activeGodRank, anySpaceFree, hoveredDef,
}: SummonDetailCardProps) {
  if (!hoveredDef) {
    return (
      <div className={styles.centerHub}>
        <div className={styles.hubIdle}>
          <div className={styles.portalOrb} aria-hidden="true" />
          <div className={styles.hubTitle}>Summon</div>
          <div className={styles.hubGold}>★ {mana} Gold</div>
          <div className={styles.hubRank}>Rank {activeGodRank}/5</div>
          {!anySpaceFree ? (
            <div className={styles.hubWarn}>Move unit off portal first</div>
          ) : (
            <div className={styles.hubHint}>Hover to inspect · Click to summon</div>
          )}
        </div>
      </div>
    );
  }

  const canAfford = mana >= hoveredDef.cost;
  const rankUnlocked = canSummonUnitByRank(state, activePlayer, hoveredDef.id);
  const ranksUp = willSummonRankUp(state, activePlayer, hoveredDef.id);
  const curRank = getEffectiveFactionRank(state, activePlayer, hoveredDef.god);
  const canCapture = canUnitCapture(hoveredDef);
  const rngLabel = hoveredDef.minRange === hoveredDef.maxRange ? `${hoveredDef.maxRange}` : `${hoveredDef.minRange}–${hoveredDef.maxRange}`;
  const godInfo = getGodInfo(hoveredDef.god);

  return (
    <div className={styles.centerHub}>
      <div className={styles.hubDetail}>
        <div className={styles.hubFaction} style={{ color: godInfo.accentHex }}>
          {godInfo.name} · Lv {hoveredDef.level}
        </div>
        <div className={styles.hubName}>{hoveredDef.name}</div>
        <div className={`${styles.hubCost} ${!canAfford ? styles.costShort : ''}`}>
          ★ {hoveredDef.cost} Gold
        </div>
        <div className={styles.hubStats}>
          <span>{ROLE_NAMES[hoveredDef.role]}</span>
          <span>Str {hoveredDef.maxStr}</span>
          <span>Mov {hoveredDef.speed}</span>
          <span>Rng {rngLabel}</span>
        </div>
        <div className={styles.hubBadges}>
          {canCapture && <span className={styles.capChip}>Captures</span>}
          {!rankUnlocked && <span className={styles.lockChip}>🔒 Rank {hoveredDef.level}</span>}
          {rankUnlocked && ranksUp && <span className={styles.rankUpChip}>▲ Ranks Up Lv {curRank + 1}</span>}
        </div>
        {hoveredDef.abilityName && <div className={styles.hubAbility}>{hoveredDef.abilityName}</div>}
      </div>
    </div>
  );
}
