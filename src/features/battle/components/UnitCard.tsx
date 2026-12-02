import { SPRITE_CATALOG } from '@/shared/assets/sprite-manifest';
import { getTerrainDefenseBonusPct, TERRAIN, TERRAIN_NAMES } from '@/domain/terrain';
import { getTrinket } from '@/domain/trinkets';
import { getUnitDef, ROLE_NAMES } from '@/domain/units';
import type { CombatPreview, UnitInstance } from '@/domain/types';
import styles from './UnitCard.module.css';

interface UnitCardProps {
  unit: UnitInstance;
  terrainType: number;
  combatPreview?: CombatPreview | null;
  isEnemyInspect?: boolean;
}

const ICON_FALLBACK: Record<number, number> = {
  75: 34,
  81: 4,
  82: 22,
  83: 23,
  84: 12,
  85: 25,
  86: 33,
  87: 8,
  88: 21,
};

function getUnitIconUrl(defId: number): string {
  const mapped = ICON_FALLBACK[defId] ?? defId;
  const frame = Math.max(0, Math.min(SPRITE_CATALOG.unitIcons.frames - 1, mapped));
  return SPRITE_CATALOG.unitIcons.frameUrl(frame);
}

export function UnitCard({ unit, terrainType, combatPreview, isEnemyInspect }: UnitCardProps) {
  const def = getUnitDef(unit.defId);
  const trinket = getTrinket(unit.trinket);
  const defBonus = getTerrainDefenseBonusPct(terrainType);
  const displayName = unit.name || def.name;
  const effMaxRange = def.maxRange + (terrainType === TERRAIN.TOWER && def.maxRange >= 2 ? 1 : 0);

  return (
    <div className={styles.card}>
      {isEnemyInspect && (
        <div className={styles.enemyBanner}>
          Enemy Threat Next Turn · Amber = Move · Red = Attack
        </div>
      )}
      <div className={styles.top}>
        <div className={styles.identity}>
          <div className={styles.portraitFrame}>
            <img
              src={getUnitIconUrl(unit.defId)}
              alt={displayName}
              width={40}
              height={40}
              className={styles.portrait}
            />
          </div>
          <div className={styles.nameBlock}>
            <span className={styles.name}>{displayName}</span>
            <span className={styles.hp}>
              Strength: {unit.hp}/{unit.maxHp}
              {(unit.druidBuff ?? 0) > 0 && (
                <span className={styles.druidBonus}> (+{unit.druidBuff} Druid)</span>
              )}
            </span>
          </div>
        </div>
      </div>

      {(unit.blessed || unit.cursed || unit.shielded || (unit.entangledTurns ?? 0) > 0 || unit.poisoned || unit.speedBoost || unit.vampiric) && (
        <div className={styles.statusRow}>
          {unit.blessed && <span className={styles.blessedBadge}>Blessed</span>}
          {unit.cursed && <span className={styles.cursedBadge}>Cursed</span>}
          {unit.shielded && <span className={styles.shieldedBadge}>Shielded</span>}
          {(unit.entangledTurns ?? 0) > 0 && <span className={styles.entangledBadge}>Entangled</span>}
          {unit.poisoned && <span className={styles.poisonedBadge}>Poisoned</span>}
          {unit.speedBoost && <span className={styles.speedBadge}>Speed +2</span>}
          {unit.vampiric && <span className={styles.vampiricBadge}>Vampiric</span>}
        </div>
      )}

      <div className={styles.stats}>
        <span className={styles.statPill}>Lv {def.level}</span>
        <span className={styles.statPill}>{ROLE_NAMES[def.role]}</span>
        <span className={styles.statPill}>Move {def.speed}</span>
        <span className={styles.statPill}>
          Range {def.minRange === effMaxRange ? effMaxRange : `${def.minRange}–${effMaxRange}`}
          {terrainType === TERRAIN.TOWER && def.maxRange >= 2 ? ' (+1 Tower)' : ''}
        </span>
        <span className={defBonus > 0 ? styles.coverPill : styles.statPill}>
          {defBonus > 0 ? `🛡 ` : ''}{TERRAIN_NAMES[terrainType] ?? 'Terrain'} ({defBonus > 0 ? `+${defBonus}% def` : '0% def'})
        </span>
      </div>

      {def.abilityName && (
        <div className={styles.ability}>
          <strong>{def.abilityName}:</strong> {def.abilityDesc}
        </div>
      )}

      {trinket && (
        <div className={styles.trinket}>
          <strong>Relic — {trinket.name}:</strong> {trinket.desc}
        </div>
      )}

      {combatPreview && (
        <div className={styles.preview}>
          {combatPreview.matchupTier && combatPreview.matchupPct !== undefined && (
            <span
              className={
                combatPreview.matchupTier === 'strong'
                  ? styles.matchupStrong
                  : combatPreview.matchupTier === 'weak'
                    ? styles.matchupWeak
                    : styles.matchupNeutral
              }
            >
              {combatPreview.matchupTier === 'strong'
                ? `▲ Strong Matchup (${Math.round(combatPreview.matchupPct * 100)}%)`
                : combatPreview.matchupTier === 'weak'
                  ? `▼ Weak Matchup (${Math.round(combatPreview.matchupPct * 100)}%)`
                  : `● Neutral Matchup (${Math.round(combatPreview.matchupPct * 100)}%)`}
            </span>
          )}
          <span className={styles.deal}>
            Deal {combatPreview.damageToDefender} dmg {combatPreview.defenderDies ? '(KO!)' : ''}
          </span>
          {combatPreview.terrainDefensePct > 0 ? (
            <span className={styles.coverNote}>
              🛡 Target Cover: -{combatPreview.terrainDefensePct}% dmg taken
            </span>
          ) : defBonus > 0 ? (
            <span className={styles.coverIgnored}>
              ⚠ Target Cover ({defBonus}%) ignored!
            </span>
          ) : null}
          {(combatPreview.attackerHeal ?? 0) > 0 && (
            <span className={styles.heal}>
              Life Drain: +{combatPreview.attackerHeal} HP heal
            </span>
          )}
          <span className={styles.take}>
            {combatPreview.canCounter
              ? `Counter: -${combatPreview.damageToAttacker} HP${combatPreview.attackerDies ? ' (Fatal!)' : ''}`
              : 'No counter-attack'}
          </span>
        </div>
      )}
    </div>
  );
}
