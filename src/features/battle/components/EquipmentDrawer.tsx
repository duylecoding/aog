import { useEffect, useMemo, useRef, useState } from 'react';
import { getTrinket, type TrinketCategory, type TrinketDef, type TrinketTargetMode } from '@/domain/trinkets';
import type { BattleState } from '@/domain/types';
import { getTrinketIconUrl } from '@/shared/assets/sprite-manifest';
import styles from './EquipmentDrawer.module.css';

interface EquipmentDrawerProps {
  state: BattleState;
  isOpponentTurn: boolean;
  hasFactionStrip?: boolean;
  onSelectEquipment: (trinketId: number) => void;
  onClose: () => void;
}

const CATEGORY_ICON: Record<TrinketCategory, string> = {
  spell: '✨',
  potion: '🧪',
  item: '🛡',
};

const CATEGORY_LABEL: Record<TrinketCategory, string> = {
  spell: 'Spells',
  potion: 'Potions',
  item: 'Items',
};

const TARGET_LABEL: Record<TrinketTargetMode, string> = {
  self: 'Self',
  ally: 'Ally',
  enemy: 'Enemy',
  tile: 'Map Tile',
};

interface ResolvedEquipment {
  id: number;
  def: TrinketDef;
  used: boolean;
  turnLocked: boolean;
  ready: boolean;
}

export function EquipmentDrawer({
  state,
  isOpponentTurn,
  hasFactionStrip = false,
  onSelectEquipment,
  onClose,
}: EquipmentDrawerProps) {
  const drawerRef = useRef<HTMLDivElement | null>(null);
  const [filter, setFilter] = useState<'all' | TrinketCategory>('all');

  const items = useMemo<ResolvedEquipment[]>(() => {
    const ids = state.availableEquipment ?? [];
    const usedIds = state.usedEquipment ?? [];
    return ids.flatMap((id) => {
      const def = getTrinket(id);
      if (!def) return [];
      const used = usedIds.includes(id);
      const turnLocked = state.turn < def.turnUnlocked;
      return [{ id, def, used, turnLocked, ready: !used && !turnLocked }];
    });
  }, [state.availableEquipment, state.usedEquipment, state.turn]);

  const counts = useMemo(() => {
    const c: Record<TrinketCategory, number> = { spell: 0, potion: 0, item: 0 };
    let ready = 0;
    for (const item of items) {
      c[item.def.category] += 1;
      if (item.ready) ready += 1;
    }
    return { ...c, ready, total: items.length };
  }, [items]);

  const activeFilter = filter !== 'all' && counts[filter] === 0 ? 'all' : filter;
  const visibleItems = useMemo(
    () => (activeFilter === 'all' ? items : items.filter((item) => item.def.category === activeFilter)),
    [items, activeFilter],
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-equipment-toggle="true"]')) return;
      if (drawerRef.current && !drawerRef.current.contains(target)) onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('pointerdown', onPointerDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('pointerdown', onPointerDown);
    };
  }, [onClose]);

  const categories: TrinketCategory[] = (['spell', 'potion', 'item'] as TrinketCategory[]).filter((cat) => counts[cat] > 0);

  return (
    <div
      ref={drawerRef}
      role="dialog"
      aria-label="Tactical Equipment"
      className={`${styles.drawer} ${hasFactionStrip ? styles.drawerBelowFactions : ''}`}
    >
      <div className={styles.header}>
        <div className={styles.titleBlock}>
          <span className={styles.titleIcon} aria-hidden="true">🎒</span>
          <div>
            <h2 className={styles.title}>Tactical Equipment</h2>
            <div className={styles.summary}>{counts.ready} ready / {counts.total} total</div>
          </div>
        </div>
        <button type="button" className={styles.closeBtn} onClick={onClose} aria-label="Close equipment drawer">
          ✕
        </button>
      </div>

      {categories.length > 0 && (
        <div className={styles.tabs} role="tablist" aria-label="Equipment categories">
          <button
            type="button"
            role="tab"
            aria-selected={activeFilter === 'all'}
            className={`${styles.tabBtn} ${activeFilter === 'all' ? styles.tabActive : ''}`}
            onClick={() => setFilter('all')}
          >
            All <span className={styles.tabCount}>{counts.total}</span>
          </button>
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              role="tab"
              aria-selected={activeFilter === cat}
              className={`${styles.tabBtn} ${activeFilter === cat ? styles.tabActive : ''}`}
              onClick={() => setFilter(cat)}
            >
              <span>{CATEGORY_ICON[cat]} {CATEGORY_LABEL[cat]}</span>
              <span className={styles.tabCount}>{counts[cat]}</span>
            </button>
          ))}
        </div>
      )}

      <div className={styles.gridWrap}>
        {visibleItems.length === 0 ? (
          <div className={styles.emptyState}>No tactical equipment available.</div>
        ) : (
          <div className={styles.grid}>
            {visibleItems.map(({ id, def, used, turnLocked, ready }) => {
              const selected = state.selectedEquipmentId === id;
              const disabled = state.status !== 'playing' || isOpponentTurn || !ready;
              const targetLabel = TARGET_LABEL[def.targetMode ?? 'ally'];
              return (
                <button
                  key={id}
                  type="button"
                  disabled={disabled}
                  aria-pressed={selected}
                  className={`${styles.card} ${ready ? styles.cardReady : ''} ${turnLocked && !used ? styles.cardLocked : ''} ${used ? styles.cardUsed : ''} ${selected ? styles.cardSelected : ''}`}
                  onClick={() => {
                    onSelectEquipment(id);
                    onClose();
                  }}
                >
                  <div className={styles.cardHeader}>
                    <span className={styles.cardTitleWrap}>
                      <img src={getTrinketIconUrl(id)} alt="" aria-hidden="true" className={styles.cardIconImg} width={28} height={28} />
                      <span className={`${styles.cardName} ${used ? styles.nameUsed : ''}`}>{def.name}</span>
                    </span>
                    {used ? (
                      <span className={`${styles.statusPill} ${styles.statusUsed}`}>Used</span>
                    ) : turnLocked ? (
                      <span className={`${styles.statusPill} ${styles.statusLocked}`}>Turn {def.turnUnlocked}+</span>
                    ) : (
                      <span className={`${styles.statusPill} ${styles.statusReady}`}>Ready</span>
                    )}
                  </div>
                  <p className={styles.cardDesc}>{def.desc}</p>
                  <div className={styles.cardFooter}>
                    <span className={styles.targetPill}>Target: {targetLabel}</span>
                    <span className={styles.categoryTag}>{CATEGORY_LABEL[def.category]}</span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
