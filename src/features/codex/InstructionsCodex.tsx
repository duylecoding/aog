import { useMemo, useState } from 'react';
import { getGodInfo } from '@/domain/gods';
import { getTerrainDefenseBonusPct, getTerrainIncome, MOVE_COSTS, TERRAIN_NAMES } from '@/domain/terrain';
import { ROLE_NAMES, UNITS } from '@/domain/units';
import styles from './InstructionsCodex.module.css';

interface InstructionsCodexProps {
  onBack: () => void;
}

type CodexTab = 'howto' | 'triangle' | 'terrain' | 'units';

const HOW_TO_PLAY = [
  {
    title: 'Movement & Walking Grid',
    body: 'Each unit has a movement budget of Speed × 3. Click an allied unit to display reachable blue tiles. Units can pass through allies, while enemies block paths and rough terrain costs extra movement.',
  },
  {
    title: 'Capturing Structures',
    body: 'Ending movement on a Village (+25g/turn, +3 HP heal), Portal (+50g/turn, summoning), Watchtower (+15g/turn, +30% def), or Temple (+25g/turn, +30% def, +3 HP heal) captures it and grants +12% God Power.',
  },
  {
    title: 'Portal Summoning',
    body: 'Every turn grants +25 base Gold plus structure income. Click any owned Portal to spend Gold and summon reinforcements onto an adjacent open tile.',
  },
  {
    title: 'Support & God Powers',
    body: 'Healers restore +7 HP and Bless allies (+25% attack). Curse priests strip enemy terrain defense (-15% defense). Combat and captures fill God Power to 100% to unleash your faction blessing.',
  },
  {
    title: 'Victory Conditions',
    body: 'Defeat all named Objective commanders, or eliminate every enemy unit and capture their Summoning Portals to claim victory.',
  },
  {
    title: 'Controls',
    body: 'Left-click selects units, moves, attacks, or opens Portals. Drag canvas or use WASD / Arrow keys to pan, Mouse Wheel to zoom, and Escape to clear selection.',
  },
];

const TRIANGLE_CARDS = [
  { title: 'Skirmisher → Ranged & Mage (+25%)', body: 'Fast flankers like Wolves, Unicorns, and Hellhounds deal +25% bonus damage against Ranged archers and Mages.' },
  { title: 'Ranged → Flying (+30%)', body: 'Archers, Rangers, and Cannons shred airborne Aviansies, Dragons, Owls, and Vyrewatch with +30% bonus damage.' },
  { title: 'Mage → Heavy & Titan (+25%)', body: 'Mages bypass heavy armor, dealing +25% bonus damage against Titans and large creatures (Size ≥ 1).' },
  { title: 'Melee → Skirmisher (+15%)', body: 'Disciplined Melee infantry punish Skirmishers in close quarters (+15% damage) and hold choke points.' },
  { title: 'Counter-Attacks (72%)', body: 'Defenders that survive a strike counter-attack at 72% power if the attacker stands within their min–max attack range.' },
  { title: 'Support & Boss Passives', body: 'Dragonfire ignores terrain defense, Kalphite Chitin reduces incoming damage by 15%, and Ent Root Mend heals +4 HP every turn.' },
];

const ALL_UNITS = Object.values(UNITS);
const TERRAIN_IDS = Object.keys(TERRAIN_NAMES).map(Number);

const fmtCost = (c: number) => (c < 0 ? '—' : String(c));

export function InstructionsCodex({ onBack }: InstructionsCodexProps) {
  const [tab, setTab] = useState<CodexTab>('howto');
  const [godFilter, setGodFilter] = useState<string>('all');
  const [roleFilter, setRoleFilter] = useState<string>('all');
  const [search, setSearch] = useState('');

  const filteredUnits = useMemo(() => {
    const q = search.trim().toLowerCase();
    return ALL_UNITS.filter((u) => {
      if (godFilter !== 'all' && u.god !== Number(godFilter)) return false;
      if (roleFilter !== 'all' && u.role !== Number(roleFilter)) return false;
      if (q && !u.name.toLowerCase().includes(q) && !(u.abilityName ?? '').toLowerCase().includes(q)) {
        return false;
      }
      return true;
    }).sort((a, b) => a.god - b.god || a.cost - b.cost || a.name.localeCompare(b.name));
  }, [godFilter, roleFilter, search]);

  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <h1 className={styles.heading}>INSTRUCTIONS &amp; COMPENDIUM</h1>
        <button type="button" className={styles.backBtn} onClick={onBack}>
          ← Back
        </button>
      </header>

      <nav className={styles.tabs} aria-label="Codex Sections">
        {(
          [
            ['howto', 'How to Play'],
            ['triangle', 'Combat Triangle & Roles'],
            ['terrain', 'Terrain Guide'],
            ['units', 'Unit Encyclopedia'],
          ] as [CodexTab, string][]
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            className={`${styles.tabBtn} ${tab === id ? styles.tabActive : ''}`}
            onClick={() => setTab(id)}
          >
            {label}
          </button>
        ))}
      </nav>

      <main className={styles.content}>
        {tab === 'howto' && (
          <div className={styles.cardGrid}>
            {HOW_TO_PLAY.map((item) => (
              <article key={item.title} className={styles.guideCard}>
                <h3>{item.title}</h3>
                <p>{item.body}</p>
              </article>
            ))}
          </div>
        )}

        {tab === 'triangle' && (
          <div className={styles.cardGrid}>
            {TRIANGLE_CARDS.map((item) => (
              <article key={item.title} className={styles.guideCard}>
                <h3>{item.title}</h3>
                <p>{item.body}</p>
              </article>
            ))}
          </div>
        )}

        {tab === 'terrain' && (
          <div className={styles.tableWrap}>
            <table className={styles.table}>
              <thead>
                <tr>
                  <th>Terrain</th>
                  <th>Def Bonus</th>
                  <th>Gold / Turn</th>
                  <th>Skirmisher</th>
                  <th>Foot / Melee</th>
                  <th>Flying</th>
                  <th>Titan</th>
                </tr>
              </thead>
              <tbody>
                {TERRAIN_IDS.map((t) => {
                  const defPct = getTerrainDefenseBonusPct(t);
                  const inc = getTerrainIncome(t);
                  return (
                    <tr key={t}>
                      <td>{TERRAIN_NAMES[t]}</td>
                      <td className={styles.defCell}>{defPct > 0 ? `+${defPct}%` : '0%'}</td>
                      <td className={styles.goldCell}>{inc > 0 ? `+${inc}g` : '—'}</td>
                      <td>{fmtCost(MOVE_COSTS[0][t])}</td>
                      <td>{fmtCost(MOVE_COSTS[1][t])}</td>
                      <td>{fmtCost(MOVE_COSTS[4][t])}</td>
                      <td>{fmtCost(MOVE_COSTS[7][t])}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {tab === 'units' && (
          <>
            <div className={styles.filterBar}>
              <input
                type="search"
                className={styles.input}
                placeholder="Search unit or ability..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
              <select className={styles.select} value={godFilter} onChange={(e) => setGodFilter(e.target.value)} aria-label="Filter by god">
                <option value="all">All Factions</option>
                {[-1, 0, 1, 2, 3, 4, 5].map((g) => (
                  <option key={g} value={g}>{getGodInfo(g).name}</option>
                ))}
              </select>
              <select className={styles.select} value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)} aria-label="Filter by role">
                <option value="all">All Roles</option>
                {Object.entries(ROLE_NAMES).map(([id, label]) => (
                  <option key={id} value={id}>{label}</option>
                ))}
              </select>
              <span className={styles.countLabel}>Showing {filteredUnits.length} of {ALL_UNITS.length} units</span>
            </div>

            <div className={styles.unitGrid}>
              {filteredUnits.map((u) => (
                <article key={u.id} className={styles.unitCard}>
                  <div className={styles.unitHead}>
                    <span className={styles.unitName}>{u.name}</span>
                    <span className={styles.goldCell}>{u.cost}g</span>
                  </div>
                  <div className={styles.unitMeta}>
                    {getGodInfo(u.god).name} · {ROLE_NAMES[u.role]} · HP {u.maxStr} · Move {u.speed} · Rng {u.minRange}-{u.maxRange}
                  </div>
                  {u.abilityName && (
                    <div className={styles.unitAbility}>
                      <strong>{u.abilityName}:</strong> {u.abilityDesc}
                    </div>
                  )}
                </article>
              ))}
            </div>
          </>
        )}
      </main>
    </div>
  );
}
