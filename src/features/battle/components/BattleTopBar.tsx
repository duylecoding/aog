import { getGodInfo } from '@/domain/gods';
import { DEFAULT_COAT_OF_ARMS, type CoatOfArmsConfig } from '@/domain/heraldry';
import type { BattleState } from '@/domain/types';
import { CoatOfArmsCanvas } from '@/features/army/CoatOfArmsCanvas';
import { soundEngine } from '@/shared/audio/sound';
import styles from '../BattleScreen.module.css';

interface BattleTopBarProps {
  state: BattleState;
  manaIncome: number;
  readyCount: number;
  isOpponentTurn: boolean;
  muted: boolean;
  coatOfArms?: CoatOfArmsConfig;
  commanderName?: string;
  onEndTurn: () => void;
  onCastGodPower: () => void;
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
  onEndTurn, onCastGodPower, onUndoMove, onAiTurn, onZoom, onResetCamera,
  onToggleMute, onOpenOptions, onRestart, onExit,
}: BattleTopBarProps) {
  const god = getGodInfo(state.godId);
  return (
    <div className={styles.topBar}>
      <div className={styles.topGroup}>
        <button type="button" className={styles.endTurnBtn} disabled={state.status !== 'playing' || isOpponentTurn} onClick={onEndTurn}>
          {isOpponentTurn ? 'ENEMY TURN...' : `END TURN ${readyCount > 0 ? `(${readyCount} ready)` : ''}`}
        </button>
        <span className={`${styles.pill} ${styles.goldPill}`} title="Base +25★ plus captured Villages (+50★), Portals (+75★), Watchtowers (+100★), and Temples (+100★)">
          ★ {state.gold[0]} Mana (+{manaIncome}/turn)
        </span>
        <button
          type="button"
          className={`${styles.powerBtn} ${state.godPower >= 100 && !isOpponentTurn ? styles.powerReady : ''}`}
          disabled={state.godPower < 100 || state.status !== 'playing' || isOpponentTurn}
          title={`${god.powerName}: ${god.powerDesc}`}
          onClick={onCastGodPower}
        >
          {god.powerName} ({state.godPower}%)
        </button>
        <button type="button" className={styles.toolBtn} disabled={!state.undoSnapshot || state.status !== 'playing' || isOpponentTurn} onClick={onUndoMove}>
          Undo Move
        </button>
      </div>
      <div className={styles.topGroup}>
        <div className={styles.commanderBanner}>
          <CoatOfArmsCanvas config={coatOfArms ?? DEFAULT_COAT_OF_ARMS} size={32} />
          <div className={styles.commanderMeta}>
            <span className={styles.commanderName}>{commanderName || 'Commander'}</span>
            <span className={styles.turnLabel}>Turn {state.turn} · {isOpponentTurn ? 'Enemy Turn' : 'Your Turn'}</span>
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
  );
}
