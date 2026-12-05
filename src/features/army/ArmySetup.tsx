import { useMemo, useState } from 'react';
import { getGodInfo } from '@/domain/gods';
import { TRINKETS } from '@/domain/trinkets';
import { getUnitDef, ROLE_NAMES, UNITS } from '@/domain/units';
import { getTrinketIconUrl } from '@/shared/assets/sprite-manifest';
import type { CustomArmyConfig } from '@/shared/storage/profile';
import type { GodId, UnitRole } from '@/domain/types';
import styles from './ArmySetup.module.css';

export type { CustomArmyConfig };

interface ArmySetupProps {
  army: CustomArmyConfig;
  onSave: (army: CustomArmyConfig) => void;
  onBack: () => void;
}

const SELECTABLE_GODS: GodId[] = [0, 1, 2, 4, 3, 5];
const ALL_UNITS = Object.values(UNITS);
const ALL_TRINKETS = Object.values(TRINKETS)
  .filter((t) => t.id >= 0)
  .sort((a, b) => a.category.localeCompare(b.category) || a.turnUnlocked - b.turnUnlocked || a.name.localeCompare(b.name));
const GOD_ORB_CLASS: Record<number, string> = {
  0: styles.god0, 1: styles.god1, 2: styles.god2, 3: styles.god3, 4: styles.god4, 5: styles.god5,
};

export function ArmySetup({ army, onSave, onBack }: ArmySetupProps) {
  const maxBudget = Math.max(2000, army.budget || 0);
  const [godId, setGodId] = useState<number>(army.godId);
  const [unitIds, setUnitIds] = useState<number[]>(army.unitIds);
  const [trinketIds, setTrinketIds] = useState<number[]>(army.trinketIds.slice(0, 4));
  const [roleFilter, setRoleFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [savedNotice, setSavedNotice] = useState(false);

  const spent = useMemo(() => unitIds.reduce((sum, id) => sum + getUnitDef(id).cost, 0), [unitIds]);

  const availableUnits = useMemo(() => {
    const q = search.trim().toLowerCase();
    return ALL_UNITS.filter((u) => {
      if (u.god !== godId && u.god !== -1) return false;
      if (roleFilter !== 'all' && u.role !== Number(roleFilter)) return false;
      return !q || u.name.toLowerCase().includes(q);
    }).sort((a, b) => a.cost - b.cost || a.name.localeCompare(b.name));
  }, [godId, roleFilter, search]);

  const roleCounts = useMemo(() => {
    const counts = new Map<UnitRole, number>();
    for (const id of unitIds) {
      const role = getUnitDef(id).role;
      counts.set(role, (counts.get(role) ?? 0) + 1);
    }
    return [...counts.entries()];
  }, [unitIds]);

  const handleSelectGod = (nextGod: number) => {
    setGodId(nextGod);
    setUnitIds((prev) => prev.filter((id) => getUnitDef(id).god === -1 || getUnitDef(id).god === nextGod));
    setSavedNotice(false);
  };

  const handleAddUnit = (id: number) => {
    if (spent + getUnitDef(id).cost > maxBudget) return;
    setUnitIds((prev) => [...prev, id]);
    setSavedNotice(false);
  };

  const handleToggleTrinket = (id: number) => {
    setTrinketIds((prev) =>
      prev.includes(id) ? prev.filter((t) => t !== id) : prev.length < 4 ? [...prev, id] : prev,
    );
    setSavedNotice(false);
  };

  const pct = Math.min(100, Math.round((spent / maxBudget) * 100));

  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <h1 className={styles.heading}>CUSTOM ARMY SETUP</h1>
        <div className={styles.headerActions}>
          {savedNotice && <span className={styles.savedToast}>Army Saved!</span>}
          <button
            type="button"
            className={styles.saveBtn}
            onClick={() => { onSave({ godId, unitIds, trinketIds, budget: maxBudget }); setSavedNotice(true); }}
          >
            Save Army
          </button>
          <button type="button" className={styles.backBtn} onClick={onBack}>← Back</button>
        </div>
      </header>

      <section className={styles.godBar} aria-label="God Allegiance">
        {SELECTABLE_GODS.map((gid) => {
          const info = getGodInfo(gid);
          return (
            <button
              key={gid}
              type="button"
              className={`${styles.godBtn} ${gid === godId ? styles.godActive : ''}`}
              onClick={() => handleSelectGod(gid)}
            >
              <span className={`${styles.godOrb} ${GOD_ORB_CLASS[gid] ?? styles.godNeutral}`}>{info.badgeText}</span>
              <span className={styles.godMeta}>
                <strong>{info.name}</strong>
                <span>{info.powerName}</span>
              </span>
            </button>
          );
        })}
      </section>

      <div className={styles.workspace}>
        <section className={styles.panel}>
          <div className={styles.panelHead}>
            <h2 className={styles.panelTitle}>Available Units ({availableUnits.length})</h2>
            <div className={styles.filters}>
              <input
                type="search"
                className={styles.input}
                placeholder="Search unit..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <select
                className={styles.select}
                value={roleFilter}
                onChange={(e) => setRoleFilter(e.target.value)}
                aria-label="Filter by role"
              >
                <option value="all">All Roles</option>
                {Object.entries(ROLE_NAMES).map(([roleId, label]) => (
                  <option key={roleId} value={roleId}>{label}</option>
                ))}
              </select>
            </div>
          </div>

          <div className={styles.catalogGrid}>
            {availableUnits.map((u) => (
              <button
                key={u.id}
                type="button"
                className={styles.unitBtn}
                disabled={spent + u.cost > maxBudget}
                onClick={() => handleAddUnit(u.id)}
              >
                <div className={styles.unitTop}>
                  <span>{u.name}</span>
                  <span className={styles.costTag}>★ {u.cost}</span>
                </div>
                <div className={styles.unitStats}>
                  {ROLE_NAMES[u.role]} · HP {u.maxStr} · Mv {u.speed} · Rng {u.minRange}-{u.maxRange}
                </div>
              </button>
            ))}
          </div>
        </section>

        <section className={styles.panel}>
          <div className={styles.panelHead}>
            <h2 className={styles.panelTitle}>Skirmish Roster ({unitIds.length})</h2>
            <span className={styles.costTag}>{spent} / {maxBudget} pts</span>
          </div>

          <div className={styles.budgetTrack}>
            <div className={`${styles.budgetFill} ${pct >= 95 ? styles.budgetFull : ''}`} style={{ width: `${pct}%` }} />
          </div>

          <div className={styles.roleRow}>
            {roleCounts.length === 0 ? (
              <span className={styles.rolePill}>Click units on the left to draft your army</span>
            ) : (
              roleCounts.map(([role, count]) => (
                <span key={role} className={styles.rolePill}>{ROLE_NAMES[role]}: {count}</span>
              ))
            )}
          </div>

          <div className={styles.rosterList}>
            {unitIds.map((id, idx) => {
              const u = getUnitDef(id);
              return (
                <div key={`${id}-${idx}`} className={styles.rosterItem}>
                  <span>{u.name} ({ROLE_NAMES[u.role]} · ★ {u.cost})</span>
                  <button
                    type="button"
                    className={styles.removeBtn}
                    onClick={() => { setUnitIds((prev) => prev.filter((_, i) => i !== idx)); setSavedNotice(false); }}
                  >
                    Remove
                  </button>
                </div>
              );
            })}
          </div>

          <div className={styles.panelHead}>
            <h2 className={styles.panelTitle}>Equipment Deck ({trinketIds.length}/4)</h2>
            <span className={styles.rolePill}>Spells, Potions &amp; Items ({ALL_TRINKETS.length})</span>
          </div>
          <div className={styles.trinketGrid}>
            {ALL_TRINKETS.map((t) => (
              <button
                key={t.id}
                type="button"
                className={`${styles.trinketBtn} ${trinketIds.includes(t.id) ? styles.trinketActive : ''}`}
                onClick={() => handleToggleTrinket(t.id)}
              >
                <div className={styles.trinketHead}>
                  <img
                    className={styles.trinketIcon}
                    src={getTrinketIconUrl(t.id)}
                    alt=""
                    width={24}
                    height={24}
                    loading="lazy"
                    aria-hidden="true"
                  />
                  <strong>{t.name} · T{t.turnUnlocked}+</strong>
                </div>
                <span>{t.desc}</span>
              </button>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
