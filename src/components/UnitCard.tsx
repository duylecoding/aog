import { SPRITE_CATALOG } from '../assets/sprite-manifest';
import { getTerrainDefenseBonusPct, TERRAIN_NAMES } from '../data/terrain';
import { getTrinket } from '../data/trinkets';
import { getUnitDef, ROLE_NAMES } from '../data/units';
import type { CombatPreview, UnitInstance } from '../types/game';
import styles from './UnitCard.module.css';

interface UnitCardProps {
  unit: UnitInstance;
  terrainType: number;
  combatPreview?: CombatPreview | null;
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

export function UnitCard({ unit, terrainType, combatPreview }: UnitCardProps) {
  const def = getUnitDef(unit.defId);
  const trinket = getTrinket(unit.trinket);
  const defBonus = getTerrainDefenseBonusPct(terrainType);
  const displayName = unit.name || def.name;

  return (
    <div className={styles.card}>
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
            <span className={styles.hp}>HP {unit.hp}/{unit.maxHp}</span>
          </div>
        </div>
        {(unit.blessed || unit.cursed) && (
          <span className={unit.blessed ? styles.blessedBadge : styles.cursedBadge}>
            {unit.blessed ? 'Blessed' : 'Cursed'}
          </span>
        )}
      </div>

      <div className={styles.stats}>
        <span className={styles.statPill}>{ROLE_NAMES[def.role]}</span>
        <span className={styles.statPill}>Move {def.speed}</span>
        <span className={styles.statPill}>
          Range {def.minRange === def.maxRange ? def.maxRange : `${def.minRange}–${def.maxRange}`}
        </span>
        <span className={styles.statPill}>
          {TERRAIN_NAMES[terrainType] ?? 'Terrain'} ({defBonus > 0 ? `+${defBonus}% def` : '0% def'})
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
          <span className={styles.deal}>
            Deal {combatPreview.damageToDefender} dmg {combatPreview.defenderDies ? '(KO!)' : ''}
          </span>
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
