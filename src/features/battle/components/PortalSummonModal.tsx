import { useEffect, useMemo, useState } from 'react';
import { soundEngine } from '@/shared/audio/sound';
import { getGodInfo } from '@/domain/gods';
import { canUnitCapture, getUnitDef, ROLE_NAMES } from '@/domain/units';
import { getPortalSpawnTiles } from '@/features/battle/engine';
import { canSummonUnitByRank, getEffectiveFactionRank, willSummonRankUp } from '@/features/battle/engine';
import { getUnitFigureUrl } from '@/shared/assets/sprite-cache';
import type { BattleState, GodId, UnitDef } from '@/domain/types';
import styles from './PortalSummonModal.module.css';

interface PortalSummonModalProps {
  state: BattleState;
  portal: { x: number; y: number };
  onSummon: (defId: number) => void;
  onClose: () => void;
}

const FACTION_ORDER: GodId[] = [0, 1, 2, 4, 3, 5, -1];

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
      return {
        def,
        leftPct: 50 + r * Math.cos(angle),
        topPct: 50 + r * Math.sin(angle),
        compact: n > 9,
      };
    });
  }
  // Dual concentric rings for large multi-faction rosters (>12 units) — still zero scrolling!
  const innerCount = Math.min(8, Math.floor(n * 0.38));
  const outerCount = n - innerCount;
  const slots: RingSlot[] = [];
  for (let i = 0; i < innerCount; i++) {
    const angle = -Math.PI / 2 + (2 * Math.PI * i) / innerCount;
    slots.push({
      def: units[i],
      leftPct: 50 + 29.5 * Math.cos(angle),
      topPct: 50 + 29.5 * Math.sin(angle),
      compact: true,
    });
  }
  for (let i = 0; i < outerCount; i++) {
    const angle = -Math.PI / 2 + (2 * Math.PI * i) / outerCount + Math.PI / outerCount;
    slots.push({
      def: units[innerCount + i],
      leftPct: 50 + 43.5 * Math.cos(angle),
      topPct: 50 + 43.5 * Math.sin(angle),
      compact: true,
    });
  }
  return slots;
}

export function PortalSummonModal({ state, portal, onSummon, onClose }: PortalSummonModalProps) {
  const [factionTab, setFactionTab] = useState<string>('all');
  const [hoveredId, setHoveredId] = useState<number | null>(null);
  const activeP = state.activePlayer;
  const mana = state.gold[activeP] ?? 0;
  const activeRoster = activeP === 0 ? state.playerRoster : (state.enemyRosters[activeP] ?? state.playerRoster);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        soundEngine.play('click');
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const rosterDefs = useMemo(
    () => activeRoster.map((id) => getUnitDef(id)),
    [activeRoster],
  );

  const factionGroups = useMemo(() => {
    const order = [state.godId, ...FACTION_ORDER.filter((g) => g !== state.godId)];
    return order
      .map((godId) => {
        const info = getGodInfo(godId);
        const rank = getEffectiveFactionRank(state, activeP, godId);
        const units = rosterDefs
          .filter((d) => d.god === godId)
          .sort((a, b) => a.level - b.level || a.cost - b.cost || a.name.localeCompare(b.name));
        return { id: String(godId), godId, name: info.name, color: info.accentHex, rank, units };
      })
      .filter((g) => g.units.length > 0);
  }, [rosterDefs, state, activeP]);

  const visibleUnits = useMemo(() => {
    if (factionTab === 'all') {
      return factionGroups.flatMap((g) => g.units);
    }
    return factionGroups.find((g) => g.id === factionTab)?.units ?? [];
  }, [factionGroups, factionTab]);

  const slots = useMemo(() => layoutRadialSlots(visibleUnits), [visibleUnits]);

  const anySpaceFree = useMemo(
    () => activeRoster.some((id) => getPortalSpawnTiles(state, portal.x, portal.y, id).length > 0),
    [state, portal.x, portal.y, activeRoster],
  );

  const hoveredDef = hoveredId !== null ? visibleUnits.find((u) => u.id === hoveredId) ?? null : null;
  const hoveredMeta = useMemo(() => {
    if (!hoveredDef) return null;
    const canAfford = mana >= hoveredDef.cost;
    const rankUnlocked = canSummonUnitByRank(state, activeP, hoveredDef.id);
    const ranksUp = willSummonRankUp(state, activeP, hoveredDef.id);
    const curRank = getEffectiveFactionRank(state, activeP, hoveredDef.god);
    const canCapture = canUnitCapture(hoveredDef);
    const rngLabel = hoveredDef.minRange === hoveredDef.maxRange ? `${hoveredDef.maxRange}` : `${hoveredDef.minRange}–${hoveredDef.maxRange}`;
    const godInfo = getGodInfo(hoveredDef.god);
    return { canAfford, rankUnlocked, ranksUp, curRank, canCapture, rngLabel, godInfo };
  }, [hoveredDef, mana, state, activeP]);

  const activeGodRank = getEffectiveFactionRank(state, activeP, state.godId);

  return (
    <div
      className={styles.backdrop}
      onClick={() => { soundEngine.play('click'); onClose(); }}
      onContextMenu={(e) => { e.preventDefault(); soundEngine.play('click'); onClose(); }}
      role="dialog"
      aria-modal="true"
      aria-label="Summoning Portal"
    >
      <div className={styles.shell} onClick={(e) => e.stopPropagation()}>
        {factionGroups.length > 1 && (
          <nav className={styles.factionBar} aria-label="Faction filter">
            <button
              type="button"
              className={`${styles.factionPill} ${factionTab === 'all' ? styles.factionActive : ''}`}
              onClick={() => { soundEngine.play('click'); setFactionTab('all'); setHoveredId(null); }}
            >
              All <span className={styles.pillCount}>{rosterDefs.length}</span>
            </button>
            {factionGroups.map((g) => (
              <button
                key={g.id}
                type="button"
                className={`${styles.factionPill} ${factionTab === g.id ? styles.factionActive : ''}`}
                onClick={() => { soundEngine.play('click'); setFactionTab(g.id); setHoveredId(null); }}
              >
                <span className={styles.godDot} style={{ background: g.color, color: g.color }} />
                <span>{g.name}</span>
                <span className={styles.pillRank}>Lv {g.rank}</span>
              </button>
            ))}
          </nav>
        )}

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

          {/* Radial Unit Medallions */}
          {slots.map(({ def, leftPct, topPct, compact }) => {
            const canAfford = mana >= def.cost;
            const rankUnlocked = canSummonUnitByRank(state, activeP, def.id);
            const ranksUp = willSummonRankUp(state, activeP, def.id);
            const curRank = getEffectiveFactionRank(state, activeP, def.god);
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
                onMouseEnter={() => setHoveredId(def.id)}
                onFocus={() => setHoveredId(def.id)}
                onMouseLeave={() => setHoveredId((prev) => (prev === def.id ? null : prev))}
                onClick={() => onSummon(def.id)}
              >
                <img src={getUnitFigureUrl(def.id)} alt="" className={styles.medallionImg} />
                <span className={`${styles.costTag} ${!canAfford ? styles.costShort : ''}`}>
                  {def.cost}
                </span>
                {!rankUnlocked && (
                  <span className={styles.lockTag}>🔒 Rank {def.level}</span>
                )}
                {rankUnlocked && ranksUp && (
                  <span className={styles.rankUpTag} title={`Ranks up ${godInfo.name} to Lv ${curRank + 1}`}>▲</span>
                )}
              </button>
            );
          })}

          {/* Center Arcane Hub — live unit stats on hover, treasury & rank at rest */}
          <div className={styles.centerHub}>
            {hoveredDef && hoveredMeta ? (
              <div className={styles.hubDetail}>
                <div className={styles.hubFaction} style={{ color: hoveredMeta.godInfo.accentHex }}>
                  {hoveredMeta.godInfo.name} · Lv {hoveredDef.level}
                </div>
                <div className={styles.hubName}>{hoveredDef.name}</div>
                <div className={`${styles.hubCost} ${!hoveredMeta.canAfford ? styles.costShort : ''}`}>
                  ★ {hoveredDef.cost} Gold
                </div>
                <div className={styles.hubStats}>
                  <span>{ROLE_NAMES[hoveredDef.role]}</span>
                  <span>Str {hoveredDef.maxStr}</span>
                  <span>Mov {hoveredDef.speed}</span>
                  <span>Rng {hoveredMeta.rngLabel}</span>
                </div>
                <div className={styles.hubBadges}>
                  {hoveredMeta.canCapture && <span className={styles.capChip}>Captures</span>}
                  {!hoveredMeta.rankUnlocked && (
                    <span className={styles.lockChip}>🔒 Rank {hoveredDef.level}</span>
                  )}
                  {hoveredMeta.rankUnlocked && hoveredMeta.ranksUp && (
                    <span className={styles.rankUpChip}>▲ Ranks Up Lv {hoveredMeta.curRank + 1}</span>
                  )}
                </div>
                {hoveredDef.abilityName && (
                  <div className={styles.hubAbility}>{hoveredDef.abilityName}</div>
                )}
              </div>
            ) : (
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
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
