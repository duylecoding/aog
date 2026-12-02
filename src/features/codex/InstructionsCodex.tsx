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
    title: 'Movement & Green Walk Tiles',
    body: 'Each unit has a movement budget of Speed × 3. Click an allied unit to highlight reachable green walk tiles. Units pass through allies, while enemies block paths and rough terrain costs extra movement.',
  },
  {
    title: 'Structures & +50/+75/+100★ Mana',
    body: 'Every turn grants +25★ base Mana plus structure income: Villages (+50★, +25% def, 10 HP), Portals (+75★, +25% def, 15 HP), Watchtowers (+100★, +35% def, +1 range, 10 HP), and Temples (+100★, +35% def, 20 HP). Capturers chip structure HP each turn or via Capture.',
  },
  {
    title: 'Portal Summoning & Faction Rank-Up',
    body: 'Click an owned Portal to spend ★ Mana and summon units that can walk immediately. Summoning a God unit at your current Faction Rank (1–5) triggers a Faction Rank-Up, unlocking higher-tier Lv 2–5 units; Neutral units match your highest God Rank.',
  },
  {
    title: 'Tactical Equipment (Spells, Potions & Items)',
    body: 'The top equipment bar holds single-use Spells (✨), Potions (🧪), and Items (🛡) with Turn Unlocks (T1–T6). Self-cast trinkets trigger immediately; targeted trinkets highlight valid tiles or units (right-click or Esc to cancel).',
  },
  {
    title: 'Support & Druid +5 Power',
    body: 'Healers restore +7 HP, cure poison, and Bless allies (+20% atk). Curse priests inflict Curse (-20% atk & strip terrain defense). Druids grant adjacent allies +5 Power (decays -1/turn away from a Druid).',
  },
  {
    title: 'Multi-Faction Wars & Victory',
    body: 'Campaign and Skirmish support 2-player duels, 3-Way / 4-Way / 5-Way free-for-alls, and 2v1 / 2v2 Allied battles. Defeat all named Objective bosses, hold target structures, or eliminate all enemy units and Portals to win.',
  },
  {
    title: 'Controls',
    body: 'Left-click selects units, moves, attacks, opens Portals, or casts targeted abilities/equipment. Drag or use WASD / Arrow keys to pan, Mouse Wheel to zoom, and Escape or right-click to cancel targeting.',
  },
];

const TRIANGLE_CARDS = [
  { title: '90% / 50% / 25% Combat Triangle', body: 'Authentic Armies of Gielinor class matchups deal 90% strength on Strong advantage, 50% on Neutral, and 25% on Weak disadvantage.' },
  { title: 'Melee > Ranged & Skirmisher (90%)', body: 'Melee troops crush Ranged, Skirmisher, Support, and Static units (90%), but struggle against Mages, Titans, and Flying units (25%).' },
  { title: 'Ranged > Mage & Flying (90%)', body: 'Ranged archers and cannons counter Mages, Flying units, and Support (90%), while taking heavy disadvantage against Melee and Titans (25%).' },
  { title: 'Mage > Melee, Titan & Flying (90%)', body: 'Mages pierce heavy armor and airborne foes (Melee, Titans, Flying at 90%), but suffer severe disadvantage against Ranged (25%).' },
  { title: 'Flying Immunity & Anti-Air (90%)', body: 'Flying units counter Skirmishers, Support, and Static (90%) and are immune to standard ground Melee—only Ranged, Mages, Flying, and Anti-Air units (Hobgoblin, Deployed Cannon at 90%) can hit them.' },
  { title: 'Counter-Attacks (72%) & Passives', body: 'Surviving defenders counter-attack at 72% power at distance 1 if they can hit the attacker role. Dragonfire ignores terrain defense, Kalphite Chitin reduces damage by 15%, and Ent Root Mend heals +4 HP/turn.' },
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
                  <th>Mana / Turn</th>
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
                      <td className={styles.goldCell}>{inc > 0 ? `+${inc}★` : '—'}</td>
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
                    <span className={styles.goldCell}>{u.cost}★</span>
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
