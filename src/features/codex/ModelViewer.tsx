// Codex unit model showcase with animated pedestal preview and terrain movement table.
import { useEffect, useMemo, useRef, useState } from 'react';
import { getGodInfo } from '@/domain/gods';
import { getMoveCost, TERRAIN_NAMES } from '@/domain/terrain';
import { getUnitDef, ROLE_NAMES, UNITS } from '@/domain/units';
import { drawUnitSprite, traceDiamond } from '@/features/battle/renderer';
import type { UnitInstance } from '@/domain/types';
import styles from './ModelViewer.module.css';

interface ModelViewerProps {
  onBack: () => void;
}

const ALL_UNITS = Object.values(UNITS);
const TERRAIN_KEYS = Object.keys(TERRAIN_NAMES).map(Number);

export function ModelViewer({ onBack }: ModelViewerProps) {
  const [selectedId, setSelectedId] = useState<number>(ALL_UNITS[0]?.id ?? 0);
  const [godFilter, setGodFilter] = useState('all');
  const [roleFilter, setRoleFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [attackFlash, setAttackFlash] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const selectedRef = useRef(selectedId);
  const flashRef = useRef(attackFlash);
  selectedRef.current = selectedId;
  flashRef.current = attackFlash;

  const filteredUnits = useMemo(() => {
    const q = search.trim().toLowerCase();
    return ALL_UNITS.filter((u) => {
      if (godFilter !== 'all' && u.god !== Number(godFilter)) return false;
      if (roleFilter !== 'all' && u.role !== Number(roleFilter)) return false;
      if (q && !u.name.toLowerCase().includes(q)) return false;
      return true;
    }).sort((a, b) => a.god - b.god || a.cost - b.cost || a.name.localeCompare(b.name));
  }, [godFilter, roleFilter, search]);

  const unit = getUnitDef(selectedId);
  const god = getGodInfo(unit.god);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let rafId = 0;
    const draw = (ms: number) => {
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(300, Math.round(rect.width));
      const h = Math.max(200, Math.round(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
        canvas.width = Math.round(w * dpr);
        canvas.height = Math.round(h * dpr);
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      const t = ms / 1000;
      const curDef = getUnitDef(selectedRef.current);
      const curGod = getGodInfo(curDef.god);
      const cx = w / 2;
      const cy = h * 0.62;
      const hw = 92;
      const hh = 44;

      // Pedestal shadow & stone bevel
      traceDiamond(ctx, cx, cy + 12, hw, hh);
      ctx.fillStyle = '#15171e';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = 'rgba(212, 175, 76, 0.35)';
      ctx.stroke();

      traceDiamond(ctx, cx, cy, hw, hh);
      ctx.fillStyle = '#242834';
      ctx.fill();
      ctx.lineWidth = 2.5;
      ctx.strokeStyle = curGod.accentHex;
      ctx.stroke();

      const mockUnit: UnitInstance = {
        uid: 1,
        defId: curDef.id,
        owner: 0,
        x: 0,
        y: 0,
        hp: curDef.maxStr,
        maxHp: curDef.maxStr,
        moved: false,
        acted: false,
        trinket: -1,
        flags: curDef.flags,
        blessed: false,
        cursed: false,
      };

      const lunge = flashRef.current ? Math.max(0, Math.sin(t * 9)) * 12 : 0;
      drawUnitSprite(ctx, mockUnit, curDef.god >= 0 ? curDef.god : 0, cx + lunge, cy - 6, 78, 38, true, flashRef.current, false, t);

      if (flashRef.current) {
        const pulse = (t * 2.2) % 1;
        ctx.save();
        ctx.strokeStyle = `rgba(255, 110, 80, ${1 - pulse})`;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(cx + lunge, cy - 28, 22 + pulse * 54, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, []);

  const statRows = [
    { label: 'Health (HP)', value: unit.maxStr, max: 60 },
    { label: 'Movement', value: unit.speed, max: 10 },
    { label: 'Vision', value: unit.vision, max: 8 },
    { label: 'Max Range', value: unit.maxRange, max: 7 },
  ];

  return (
    <div className={styles.shell}>
      <header className={styles.header}>
        <h1 className={styles.heading}>UNIT MODEL VIEWER</h1>
        <button type="button" className={styles.backBtn} onClick={onBack}>
          ← Back
        </button>
      </header>

      <div className={styles.layout}>
        <aside className={styles.sidebar}>
          <div className={styles.filterStack}>
            <input
              type="search"
              className={styles.input}
              placeholder={`Search ${ALL_UNITS.length} RuneScape units...`}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
            <div className={styles.filterRow}>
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
            </div>
          </div>

          <div className={styles.unitList}>
            {filteredUnits.map((u) => (
              <button
                key={u.id}
                type="button"
                className={`${styles.listBtn} ${u.id === unit.id ? styles.listActive : ''}`}
                onClick={() => setSelectedId(u.id)}
              >
                <span>{u.name}</span>
                <span className={styles.listMeta}>{ROLE_NAMES[u.role]} · {u.cost}g</span>
              </button>
            ))}
          </div>
        </aside>

        <section className={styles.showcase}>
          <div className={styles.stageWrap}>
            <canvas
              ref={canvasRef}
              className={styles.canvas}
              onClick={() => setAttackFlash((v) => !v)}
              aria-label={`Model showcase for ${unit.name}`}
            />
            <div className={styles.stageControls}>
              <button
                type="button"
                className={`${styles.fxBtn} ${attackFlash ? styles.fxActive : ''}`}
                onClick={() => setAttackFlash((v) => !v)}
              >
                {attackFlash ? 'Attack Flash: ON' : 'Preview Attack Flash'}
              </button>
            </div>
          </div>

          <div className={styles.titleRow}>
            <h2 className={styles.unitTitle}>{unit.name}</h2>
            <div className={styles.badges}>
              <span className={styles.badge}>{god.name}</span>
              <span className={styles.badge}>{ROLE_NAMES[unit.role]}</span>
              <span className={styles.badge}>Tier {unit.level}</span>
              <span className={styles.badge}>{unit.cost} Gold</span>
            </div>
          </div>

          <div className={styles.statsGrid}>
            {statRows.map((s) => (
              <div key={s.label} className={styles.statBox}>
                <div className={styles.statLabelRow}>
                  <span>{s.label}</span>
                  <strong>{s.value}</strong>
                </div>
                <div className={styles.barTrack}>
                  <div
                    className={styles.barFill}
                    style={{ width: `${Math.min(100, Math.round((s.value / s.max) * 100))}%` }}
                  />
                </div>
              </div>
            ))}
          </div>

          <div className={styles.abilityBox}>
            <strong>{unit.abilityName ?? 'Combatant'}:</strong>{' '}
            {unit.abilityDesc ?? `Attacks from range ${unit.minRange}–${unit.maxRange} with no special passive.`}
          </div>

          <div className={styles.moveGrid}>
            {TERRAIN_KEYS.map((t) => {
              const cost = getMoveCost(unit, t);
              return (
                <div key={t} className={styles.movePill}>
                  <span>{TERRAIN_NAMES[t]}</span>
                  <span className={cost >= 0 ? styles.moveOk : styles.moveNo}>
                    {cost >= 0 ? `Cost ${cost}` : 'Blocked'}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
