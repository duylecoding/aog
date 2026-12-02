import { getGodInfo } from '@/domain/gods';
import { DEFAULT_COAT_OF_ARMS, type CoatOfArmsConfig } from '@/domain/heraldry';
import { getTrinket } from '@/domain/trinkets';
import { TUTORIAL_STEPS } from '@/domain/tutorial';
import type { BattleState } from '@/domain/types';
import { CoatOfArmsCanvas } from '@/features/army/CoatOfArmsCanvas';
import { soundEngine } from '@/shared/audio/sound';
import { areAllies } from '../engine';
import { getFactionFlagColor } from '../renderer';
import styles from '../BattleScreen.module.css';
import barStyles from './BattleTopBar.module.css';

interface BattleTopBarProps {
  state: BattleState;
  manaIncome: number;
  readyCount: number;
  isOpponentTurn: boolean;
  isEquipmentOpen?: boolean;
  muted: boolean;
  coatOfArms?: CoatOfArmsConfig;
  commanderName?: string;
  pendingAbilityLabel?: string;
  selectedEquipTargetsCount?: number;
  enemyTurnActive?: boolean;
  turnToast?: { id: number; turn: number; manaGain: number } | null;
  tutorialMode?: boolean;
  tutStep?: number;
  onToggleEquipment?: () => void;
  onCastGodPower?: () => void;
  onCancelEquipment?: () => void;
  onCancelAbility?: () => void;
  onSkipEnemyPlayback?: () => void;
  onTutStep?: (step: number) => void;
  onEndTurn: () => void;
  onUndoMove: () => void;
  onAiTurn: () => void;
  onCycleReadyUnit?: () => void;
  onZoom: (factor: number) => void;
  onResetCamera: () => void;
  onToggleMute: () => void;
  onOpenOptions?: () => void;
  onRestart: () => void;
  onExit: () => void;
}

export function BattleTopBar({
  state, manaIncome, readyCount, isOpponentTurn, isEquipmentOpen = false, muted, coatOfArms, commanderName,
  pendingAbilityLabel, selectedEquipTargetsCount = 0, enemyTurnActive, turnToast,
  tutorialMode, tutStep = 0, onToggleEquipment, onCastGodPower, onCancelEquipment, onCancelAbility, onSkipEnemyPlayback, onTutStep,
  onEndTurn, onUndoMove, onAiTurn, onCycleReadyUnit, onZoom, onResetCamera,
  onToggleMute, onOpenOptions, onRestart, onExit,
}: BattleTopBarProps) {
  const equipmentIds = state.availableEquipment ?? [];
  const usedIds = state.usedEquipment ?? [];
  const readyEquipCount = equipmentIds.reduce((count, id) => {
    const def = getTrinket(id);
    if (!def || usedIds.includes(id) || state.turn < def.turnUnlocked) return count;
    return count + 1;
  }, 0);
  const isAlliedTurn = isOpponentTurn && state.activePlayer !== 0 && areAllies(state, state.activePlayer, 0);
  const activeFactionName = state.factionNames[state.activePlayer] || `Faction ${state.activePlayer + 1}`;
  const selectedEquipDef = state.selectedEquipmentId != null ? getTrinket(state.selectedEquipmentId) : null;
  const equipHighlight = isEquipmentOpen || state.selectedEquipmentId != null;
  const customPrimary =
    coatOfArms?.primaryColor && coatOfArms.primaryColor !== DEFAULT_COAT_OF_ARMS.primaryColor
      ? coatOfArms.primaryColor
      : undefined;

  return (
    <div className={styles.topHudLayer}>
      <div className={barStyles.hudTop}>
      <div className={barStyles.topBarRow}>
        <div className={`${styles.topGroup} ${barStyles.leftGroup}`}>
          <button type="button" className={styles.endTurnBtn} disabled={state.status !== 'playing' || isOpponentTurn} onClick={onEndTurn}>
            {isOpponentTurn ? (isAlliedTurn ? 'ALLIED TURN...' : 'ENEMY TURN...') : `END TURN ${readyCount > 0 ? `(${readyCount} ready)` : ''}`}
          </button>
          <span className={`${styles.pill} ${styles.goldPill}`} title="Base +25★ plus captured Villages (+50★), Portals (+75★), Watchtowers (+100★), and Temples (+100★)">
            ★ {state.gold[state.activePlayer] ?? state.gold[0]} Mana (+{manaIncome}/turn)
          </span>
          {onCycleReadyUnit && readyCount > 0 && !isOpponentTurn && state.status === 'playing' && (
            <button type="button" className={styles.toolBtn} title="Cycle to next ready unit (Tab)" onClick={onCycleReadyUnit}>
              Next Unit
            </button>
          )}
          <button type="button" className={styles.toolBtn} disabled={!state.undoSnapshot || state.status !== 'playing' || isOpponentTurn} onClick={onUndoMove}>
            Undo Move
          </button>
          {onCastGodPower && (() => {
            const god = getGodInfo(state.godId);
            const gpReady = state.godPower >= 100 && state.status === 'playing' && !isOpponentTurn;
            return (
              <button
                type="button"
                disabled={!gpReady}
                title={`${god.powerName} (${state.godPower}/100 Favour): ${god.powerDesc}`}
                className={`${barStyles.equipToggleBtn} ${gpReady ? barStyles.equipToggleActive : ''}`}
                onClick={onCastGodPower}
              >
                <span aria-hidden="true">⚡</span>
                <span>{gpReady ? god.powerName : `${state.godPower}%`}</span>
              </button>
            );
          })()}
          {equipmentIds.length > 0 && onToggleEquipment && (
            <button
              type="button"
              data-equipment-toggle="true"
              aria-expanded={isEquipmentOpen}
              disabled={state.status !== 'playing' || isOpponentTurn}
              className={`${barStyles.equipToggleBtn} ${equipHighlight ? barStyles.equipToggleActive : ''}`}
              onClick={onToggleEquipment}
            >
              <span aria-hidden="true">🎒</span>
              <span>Equipment</span>
              {readyEquipCount > 0 && <span className={barStyles.equipBadge}>{readyEquipCount}</span>}
            </button>
          )}
        </div>
        <div className={`${styles.topGroup} ${barStyles.rightGroup}`}>
          <div className={styles.commanderBanner}>
            <CoatOfArmsCanvas config={coatOfArms ?? DEFAULT_COAT_OF_ARMS} size={32} />
            <div className={styles.commanderMeta}>
              <span className={styles.commanderName}>{commanderName || 'Commander'}</span>
              <span className={styles.turnLabel}>Turn {state.turn} · {isOpponentTurn ? (isAlliedTurn ? 'Allied Turn' : 'Enemy Turn') : (state.humanPlayers && state.humanPlayers.length > 1 ? `${activeFactionName}'s Turn` : 'Your Turn')}</span>
            </div>
          </div>
          <button type="button" className={styles.toolBtn} title="Let local AI play your turn" disabled={state.status !== 'playing' || isOpponentTurn} onClick={onAiTurn}>
            AI Turn
          </button>
          <button type="button" className={styles.toolBtn} onClick={() => onZoom(1.15)}>+</button>
          <button type="button" className={styles.toolBtn} onClick={() => onZoom(0.87)}>−</button>
          <button type="button" className={styles.toolBtn} onClick={onResetCamera}>Center</button>
          <button type="button" className={styles.toolBtn} onClick={onToggleMute} aria-label={muted ? 'Unmute audio' : 'Mute audio'}>
            {muted ? '🔇' : '🔊'}
          </button>
          {onOpenOptions && (
            <button type="button" className={styles.toolBtn} onClick={() => { soundEngine.play('click'); onOpenOptions(); }} aria-label="Options">
              ⚙
            </button>
          )}
          <button type="button" className={styles.toolBtn} onClick={onRestart}>Restart</button>
          <button type="button" className={styles.toolBtn} onClick={onExit}>Exit</button>
        </div>
      </div>

      {state.numPlayers > 2 && (
        <div className={barStyles.factionStrip} role="region" aria-label="Factions">
          {Array.from({ length: state.numPlayers }, (_, i) => {
            const isAlly = i > 0 && areAllies(state, i, 0);
            const living = state.units.filter((u) => u.owner === i && u.hp > 0).length;
            const dotColor = getFactionFlagColor(i, state.godId, isAlly, customPrimary);
            const name = state.factionNames[i] || `Faction ${i + 1}`;
            return (
              <div
                key={i}
                className={`${barStyles.factionChip} ${state.activePlayer === i ? barStyles.factionActive : ''} ${living === 0 ? barStyles.factionEliminated : ''}`}
              >
                <span className={barStyles.factionDot} style={{ backgroundColor: dotColor }} />
                <span>{name}</span>
                {isAlly && <span className={barStyles.allyTag}>ALLY</span>}
                <span className={barStyles.factionCount}>{living}</span>
              </div>
            );
          })}
        </div>
      )}
      </div>
      <div className={styles.bannerStack}>
        {selectedEquipDef && !isOpponentTurn && state.status === 'playing' && (
          <div className={barStyles.targetingBanner} role="status">
            <span>
              Casting <strong>{selectedEquipDef.name}</strong> — click a highlighted target (Esc / right-click to cancel)
              {selectedEquipTargetsCount > 0 ? ` · ${selectedEquipTargetsCount} valid` : ' · No valid targets'}
            </span>
            {onCancelEquipment && <button type="button" className={styles.toolBtn} onClick={onCancelEquipment}>Cancel</button>}
          </div>
        )}
        {pendingAbilityLabel && !isOpponentTurn && state.status === 'playing' && (
          <div className={barStyles.targetingBanner} role="status">
            <span><strong>{pendingAbilityLabel}</strong> — click a highlighted target (Esc / right-click to cancel)</span>
            {onCancelAbility && <button type="button" className={styles.toolBtn} onClick={onCancelAbility}>Cancel</button>}
          </div>
        )}
        {isOpponentTurn && state.status === 'playing' && (
          <div className={isAlliedTurn ? styles.allyTurnBanner : styles.enemyTurnBanner} role="status" aria-live="polite">
            <span>{isAlliedTurn ? `🛡 Allied Turn — ${activeFactionName}` : `⚔ Enemy Turn — ${activeFactionName}`}</span>
            {enemyTurnActive && onSkipEnemyPlayback && <button type="button" className={styles.toolBtn} onClick={onSkipEnemyPlayback}>Skip</button>}
          </div>
        )}
        {!isOpponentTurn && turnToast && state.status === 'playing' && (
          <div key={turnToast.id} className={styles.yourTurnToast} role="status" aria-live="polite">
            <span>⚔ {state.humanPlayers && state.humanPlayers.length > 1 ? `${activeFactionName.toUpperCase()}'S TURN` : 'YOUR TURN'} · Turn {turnToast.turn}</span>
            {turnToast.manaGain > 0 && <span className={styles.yourTurnMana}>+{turnToast.manaGain} ★ Mana</span>}
          </div>
        )}
        {tutorialMode && TUTORIAL_STEPS[tutStep] && onTutStep && (
          <div className={styles.tutorialBanner} role="region" aria-label="Tutorial Guide">
            <div><div className={styles.tutorialTitle}>{TUTORIAL_STEPS[tutStep].title}</div><div className={styles.tutorialTip}>{TUTORIAL_STEPS[tutStep].tip}</div></div>
            <div className={styles.tutorialNav}>
              <button type="button" className={styles.toolBtn} disabled={tutStep === 0} onClick={() => onTutStep(Math.max(0, tutStep - 1))}>◀</button>
              <button type="button" className={styles.toolBtn} disabled={tutStep >= TUTORIAL_STEPS.length - 1} onClick={() => onTutStep(Math.min(TUTORIAL_STEPS.length - 1, tutStep + 1))}>▶</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
