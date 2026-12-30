// Radial portal summoning modal with faction filter tabs, circular unit ring, and center inspect hub.
import { useEffect, useMemo, useState } from 'react';
import { getGodInfo } from '@/domain/gods';
import type { BattleState, GodId } from '@/domain/types';
import { getUnitDef } from '@/domain/units';
import { getEffectiveFactionRank, getPortalSpawnTiles } from '@/features/battle/engine';
import { soundEngine } from '@/shared/audio/sound';
import { SummonDetailCard } from './SummonDetailCard';
import { SummonRingWheel } from './SummonRingWheel';
import styles from './PortalSummonModal.module.css';

interface PortalSummonModalProps {
  state: BattleState;
  portal: { x: number; y: number };
  onSummon: (defId: number) => void;
  onClose: () => void;
}

const FACTION_ORDER: GodId[] = [0, 1, 2, 4, 3, 5, -1];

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

  const anySpaceFree = useMemo(
    () => activeRoster.some((id) => getPortalSpawnTiles(state, portal.x, portal.y, id).length > 0),
    [state, portal.x, portal.y, activeRoster],
  );

  const hoveredDef = hoveredId !== null ? visibleUnits.find((u) => u.id === hoveredId) ?? null : null;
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

        <SummonRingWheel
          state={state}
          portal={portal}
          activePlayer={activeP}
          mana={mana}
          visibleUnits={visibleUnits}
          hoveredId={hoveredId}
          onHoverChange={setHoveredId}
          onSummon={onSummon}
          onClose={onClose}
        >
          <SummonDetailCard
            state={state}
            activePlayer={activeP}
            mana={mana}
            activeGodRank={activeGodRank}
            anySpaceFree={anySpaceFree}
            hoveredDef={hoveredDef}
          />
        </SummonRingWheel>
      </div>
    </div>
  );
}
