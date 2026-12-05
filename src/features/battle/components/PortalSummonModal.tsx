import { useMemo, useState } from 'react';
import { soundEngine } from '@/shared/audio/sound';
import { getGodInfo } from '@/domain/gods';
import { canUnitCapture, getUnitDef, ROLE_NAMES, ROLES } from '@/domain/units';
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

const TYPE_FILTERS: { id: string; label: string; icon: string; roles: number[] }[] = [
  { id: 'all', label: 'All Types', icon: '', roles: [] },
  { id: 'melee', label: 'Melee', icon: '⚔', roles: [ROLES.MELEE] },
  { id: 'ranged', label: 'Ranged', icon: '🏹', roles: [ROLES.RANGED] },
  { id: 'mage', label: 'Mage', icon: '✦', roles: [ROLES.MAGE] },
  { id: 'skirmish', label: 'Skirmish & Capture', icon: '⚡', roles: [ROLES.SKIRMISH] },
  { id: 'flying', label: 'Flying', icon: '▲', roles: [ROLES.FLYING] },
  { id: 'support', label: 'Support', icon: '✚', roles: [ROLES.SUPPORT] },
  { id: 'titan', label: 'Titans & Siege', icon: '★', roles: [ROLES.TITAN, ROLES.STATIC] },
];

export function PortalSummonModal({ state, portal, onSummon, onClose }: PortalSummonModalProps) {
  const [factionTab, setFactionTab] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const activeP = state.activePlayer;
  const mana = state.gold[activeP] ?? 0;
  const activeRoster = activeP === 0 ? state.playerRoster : (state.enemyRosters[activeP] ?? state.playerRoster);

  const rosterDefs = useMemo(
    () => activeRoster.map((id) => getUnitDef(id)),
    [activeRoster],
  );

  // Order active campaign's own god first, followed by other gods, then Neutral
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

  const availableTypes = useMemo(() => {
    const baseUnits = factionTab === 'all'
      ? rosterDefs
      : factionGroups.find((g) => g.id === factionTab)?.units ?? [];
    return TYPE_FILTERS.filter((f) => f.id === 'all' || baseUnits.some((u) => f.roles.includes(u.role)));
  }, [rosterDefs, factionGroups, factionTab]);

  const activeTypeObj = TYPE_FILTERS.find((f) => f.id === typeFilter) ?? TYPE_FILTERS[0];

  const visibleFactions = useMemo(() => {
    const byFaction = factionTab === 'all' ? factionGroups : factionGroups.filter((g) => g.id === factionTab);
    return byFaction
      .map((grp) => ({
        ...grp,
        units: activeTypeObj.roles.length === 0
          ? grp.units
          : grp.units.filter((u) => activeTypeObj.roles.includes(u.role)),
      }))
      .filter((grp) => grp.units.length > 0);
  }, [factionGroups, factionTab, activeTypeObj]);

  const anySpaceFree = useMemo(
    () => activeRoster.some((id) => getPortalSpawnTiles(state, portal.x, portal.y, id).length > 0),
    [state, portal.x, portal.y, activeRoster],
  );

  const renderUnitCard = (def: UnitDef) => {
    const canAfford = mana >= def.cost;
    const rankUnlocked = canSummonUnitByRank(state, activeP, def.id);
    const ranksUp = willSummonRankUp(state, activeP, def.id);
    const curRank = getEffectiveFactionRank(state, activeP, def.god);
    const hasTile = getPortalSpawnTiles(state, portal.x, portal.y, def.id).length > 0;
    const canCapture = canUnitCapture(def);
    const rngLabel = def.minRange === def.maxRange ? `${def.maxRange}` : `${def.minRange}–${def.maxRange}`;
    const godName = getGodInfo(def.god).name;

    const disabledReason = !rankUnlocked
      ? def.god < 0
        ? `Requires Rank ${def.level} with any God (current max Rank ${curRank})`
        : `Requires ${godName} Rank ${def.level} — summon a Lv ${curRank} ${godName} unit to rank up`
      : !hasTile
        ? 'Portal tile is occupied — move unit off first'
        : !canAfford
          ? `Requires ${def.cost} Mana`
          : `Summon ${def.name} (${def.cost} Mana)${ranksUp ? ` · Ranks up ${godName} to Lv ${curRank + 1}!` : ''}`;

    return (
      <button
        key={def.id}
        type="button"
        className={`${styles.card} ${!rankUnlocked ? styles.cardLocked : ''}`}
        disabled={!rankUnlocked || !canAfford || !hasTile}
        title={disabledReason}
        onClick={() => onSummon(def.id)}
      >
        <div className={styles.figWrap}>
          <img src={getUnitFigureUrl(def.id)} alt="" className={styles.figImg} />
        </div>
        <div className={styles.cardInfo}>
          <div className={styles.cardTop}>
            <span className={styles.unitName}>{def.name}</span>
            <span className={`${styles.cost} ${!canAfford ? styles.costShort : ''}`}>★ {def.cost}</span>
          </div>
          <div className={styles.statRow}>
            <span className={`${styles.chip} ${styles.lvChip}`}>Lv {def.level}</span>
            <span className={styles.chip}>{ROLE_NAMES[def.role]}</span>
            <span className={styles.chip}>Str {def.maxStr}</span>
            <span className={styles.chip}>Mov {def.speed}</span>
            <span className={styles.chip}>Rng {rngLabel}</span>
            {canCapture && <span className={`${styles.chip} ${styles.capChip}`}>Captures</span>}
            {!rankUnlocked && <span className={`${styles.chip} ${styles.lockChip}`}>🔒 Rank {def.level}</span>}
            {rankUnlocked && ranksUp && <span className={`${styles.chip} ${styles.rankUpChip}`}>▲ Ranks Up</span>}
          </div>
          {def.abilityName && <div className={styles.abilityNote}>{def.abilityName}</div>}
        </div>
      </button>
    );
  };

  return (
    <div className={styles.backdrop} onClick={onClose} role="dialog" aria-modal="true" aria-label="Summoning Portal">
      <div className={styles.modal} onClick={(e) => e.stopPropagation()}>
        <header className={styles.header}>
          <div className={styles.titleGroup}>
            <div className={styles.portalOrb} aria-hidden="true" />
            <div>
              <h2 className={styles.title}>Summoning Portal</h2>
              <div className={styles.subtitle}>Summon your highest unlocked Level to Rank Up that faction · Units act immediately</div>
            </div>
          </div>
          <div className={styles.headerRight}>
            <span className={styles.manaPill}>★ {mana} Mana</span>
            <button type="button" className={styles.closeBtn} aria-label="Close portal" onClick={() => { soundEngine.play('click'); onClose(); }}>✕</button>
          </div>
        </header>

        <nav className={styles.tabs} aria-label="Faction filter">
          <button
            type="button"
            className={`${styles.tabBtn} ${factionTab === 'all' ? styles.tabActive : ''}`}
            onClick={() => { soundEngine.play('click'); setFactionTab('all'); }}
          >
            All Factions <span className={styles.tabCount}>{rosterDefs.length}</span>
          </button>
          {factionGroups.map((g) => (
            <button
              key={g.id}
              type="button"
              className={`${styles.tabBtn} ${factionTab === g.id ? styles.tabActive : ''}`}
              onClick={() => { soundEngine.play('click'); setFactionTab(g.id); setTypeFilter('all'); }}
            >
              <span className={styles.godDot} style={{ background: g.color, color: g.color }} />
              <span>{g.name}</span>
              <span className={styles.tabRank}>Lv {g.rank}</span>
              <span className={styles.tabCount}>{g.units.length}</span>
            </button>
          ))}
        </nav>

        <nav className={styles.typeBar} aria-label="Unit type filter">
          {availableTypes.map((f) => (
            <button
              key={f.id}
              type="button"
              className={`${styles.typePill} ${typeFilter === f.id ? styles.typePillActive : ''}`}
              onClick={() => { soundEngine.play('click'); setTypeFilter(f.id); }}
            >
              {f.icon ? `${f.icon} ` : ''}{f.label}
            </button>
          ))}
        </nav>

        <div className={styles.body}>
          {!anySpaceFree && (
            <div className={styles.blockedWarn}>
              All tiles around this Portal are occupied — move an adjacent unit away to summon here.
            </div>
          )}
          {visibleFactions.map((grp) => (
            <section key={grp.id}>
              <h3 className={styles.sectionHeader} style={{ color: grp.color }}>
                <span className={styles.godDot} style={{ background: grp.color, color: grp.color }} />
                <span>{grp.name}</span>
                <span className={styles.rankBadge}>Rank {grp.rank}/5</span>
                <span className={styles.rankHint}>
                  {grp.godId < 0
                    ? `Matches highest God Rank (Lv ${grp.rank})`
                    : grp.rank < 5
                      ? `Summon Lv ${grp.rank} → Unlock Lv ${grp.rank + 1}`
                      : 'Max Rank Unlocked'}
                </span>
                <span className={styles.sectionLine} />
              </h3>
              <div className={styles.grid}>
                {grp.units.map(renderUnitCard)}
              </div>
            </section>
          ))}
        </div>
      </div>
    </div>
  );
}
