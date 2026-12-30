// Top HUD bar displaying treasury, turn controls, commander banner, and active targeting prompts.
import { DEFAULT_COAT_OF_ARMS, type CoatOfArmsConfig } from '@/domain/heraldry';
import { getTrinket } from '@/domain/trinkets';
import { TUTORIAL_STEPS } from '@/domain/tutorial';
import type { BattleState } from '@/domain/types';
import { CoatOfArmsCanvas } from '@/shared/components/CoatOfArmsCanvas';
import { soundEngine } from '@/shared/audio/sound';
import { areAllies, getEffectiveFactionRank, getPlayerManaIncome } from '../engine';
import { getFactionFlagColor } from '../renderer';
import styles from '../BattleScreen.module.css';
import barStyles from './BattleTopBar.module.css';

interface BattleTopBarProps {
  state: BattleState;
  manaIncome: number;
  readyCount: number;
  isOpponentTurn: boolean;
  muted: boolean;
  coatOfArms?: CoatOfArmsConfig;
  commanderName?: string;
  pendingAbilityLabel?: string;
  selectedEquipTargetsCount?: number;
  enemyTurnActive?: boolean;
  turnToast?: { id: number; turn: number; manaGain: number } | null;
  tutorialMode?: boolean;
  tutStep?: number;
  onCancelEquipment?: () => void;
  onCancelAbility?: () => void;
  onSkipEnemyPlayback?: () => void;
  onTutStep?: (step: number) => void;
  onEndTurn: () => void;
  onUndoMove: () => void;
  onAiTurn: () => void;
  onZoom: (factor: number) => void;
  onResetCamera: () => void;
  onToggleMute: () => void;
  onOpenOptions?: () => void;
  onRestart: () => void;
  onExit: () => void;
}

export function BattleTopBar({
  state, manaIncome, readyCount, isOpponentTurn, muted, coatOfArms, commanderName,
  pendingAbilityLabel, selectedEquipTargetsCount = 0, enemyTurnActive, turnToast,
  tutorialMode, tutStep = 0, onCancelEquipment, onCancelAbility, onSkipEnemyPlayback, onTutStep,
  onEndTurn, onUndoMove, onAiTurn, onZoom, onResetCamera,
  onToggleMute, onOpenOptions, onRestart, onExit,
}: BattleTopBarProps) {
  const isAlliedTurn = isOpponentTurn && state.activePlayer !== 0 && areAllies(state, state.activePlayer, 0);
  const activeFactionName = state.factionNames[state.activePlayer] || `Faction ${state.activePlayer + 1}`;
  const selectedEquipDef = state.selectedEquipmentId != null ? getTrinket(state.selectedEquipmentId) : null;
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
          <div
            className={styles.treasuryCard}
            aria-label={`Gold ${state.gold[isOpponentTurn ? 0 : state.activePlayer] ?? state.gold[0]}, plus ${manaIncome} per turn`}
            title="Current Gold / Mana treasury — Base +25 plus captured Villages (+25), Portals (+50), Watchtowers (+75), and Temples (+75)"
          >
            <span className={styles.treasuryIcon} aria-hidden="true">★</span>
            <span className={styles.treasuryAmount}>{state.gold[isOpponentTurn ? 0 : state.activePlayer] ?? state.gold[0]}</span>
            <span className={styles.treasuryLabel}>Gold</span>
            <span className={styles.treasuryIncome}>+{manaIncome}/turn</span>
          </div>
          {state.numPlayers === 2 && (() => {
            const enemyGold = state.gold[1] ?? 0;
            const enemyIncome = getPlayerManaIncome(state, 1);
            const enemyRank = getEffectiveFactionRank(state, 1, -1);
            const enemyName = state.factionNames[1] || 'Enemy';
            const enemyColor = getFactionFlagColor(1, state.godId, false, customPrimary, enemyName);
            return (
              <div
                className={barStyles.enemyTreasury}
                aria-label={`${enemyName} Gold ${enemyGold}, plus ${enemyIncome} per turn, Rank ${enemyRank}`}
                title={`${enemyName} obeys the same Gold & Rank-Up rules: ★ ${enemyGold} Gold (+${enemyIncome}/turn), Rank ${enemyRank}/5`}
              >
                <span className={barStyles.factionDot} style={{ backgroundColor: enemyColor }} />
                <span className={barStyles.enemyName}>{enemyName}</span>
                <span className={barStyles.enemyGold}>★ {enemyGold}</span>
                <span className={barStyles.enemyIncome}>+{enemyIncome}/t</span>
                <span className={barStyles.enemyRank}>Rk {enemyRank}</span>
              </div>
            );
          })()}
          <button type="button" className={styles.toolBtn} disabled={!state.undoSnapshot || state.status !== 'playing' || isOpponentTurn} onClick={onUndoMove}>
            Undo Move
          </button>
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
            const name = state.factionNames[i] || `Faction ${i + 1}`;
            const dotColor = getFactionFlagColor(i, state.godId, isAlly, customPrimary, name);
            const fGold = state.gold[i] ?? 0;
            const fIncome = getPlayerManaIncome(state, i);
            const fRank = getEffectiveFactionRank(state, i, -1);
            return (
              <div
                key={i}
                className={`${barStyles.factionChip} ${state.activePlayer === i ? barStyles.factionActive : ''} ${living === 0 ? barStyles.factionEliminated : ''}`}
                title={`${name}: ★ ${fGold} Gold (+${fIncome}/turn) · Rank ${fRank}/5 · ${living} units`}
              >
                <span className={barStyles.factionDot} style={{ backgroundColor: dotColor }} />
                <span>{name}</span>
                {isAlly && <span className={barStyles.allyTag}>ALLY</span>}
                <span className={barStyles.enemyGold}>★ {fGold}</span>
                <span className={barStyles.enemyIncome}>+{fIncome}/t</span>
                <span className={barStyles.enemyRank}>Rk {fRank}</span>
                <span className={barStyles.factionCount}>{living}u</span>
              </div>
            );
          })}
        </div>
      )}
      </div>
      <div className={styles.bannerStack}>
        {selectedEquipDef && !isOpponentTurn && state.status === 'playing' && (() => {
          const isTileAoe = Boolean(selectedEquipDef.targetMode === 'tile' && selectedEquipDef.radius && selectedEquipDef.radius > 0);
          const side = isTileAoe ? selectedEquipDef.radius! * 2 + 1 : 0;
          return (
            <div className={barStyles.targetingBanner} role="status">
              <span>
                Casting <strong>{selectedEquipDef.name}</strong> — {isTileAoe ? 'click anywhere to target' : 'click a highlighted target'} (Esc / right-click to cancel)
                {selectedEquipTargetsCount > 0 ? ` · ${isTileAoe ? `${side}×${side} area` : `${selectedEquipTargetsCount} valid`}` : ' · No valid targets'}
              </span>
              {onCancelEquipment && <button type="button" className={styles.toolBtn} onClick={onCancelEquipment}>Cancel</button>}
            </div>
          );
        })()}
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
            {turnToast.manaGain > 0 && <span className={styles.yourTurnMana}>+{turnToast.manaGain} ★ Gold</span>}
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
