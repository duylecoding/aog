import type { BattleState } from '@/domain/types';
import styles from '../BattleScreen.module.css';

interface BattleOutcomeModalProps {
  state: BattleState;
  onVictoryContinue: (finalState: BattleState) => void;
  onRestart: () => void;
  onExit: () => void;
}

export function BattleOutcomeModal({ state, onVictoryContinue, onRestart, onExit }: BattleOutcomeModalProps) {
  if (state.status === 'playing') return null;
  const won = state.status === 'victory';
  return (
    <div className={styles.modalBackdrop}>
      <div className={styles.modal}>
        <h2 className={styles.modalTitle}>{won ? 'VICTORY!' : 'DEFEAT'}</h2>
        <p>{won ? `${state.missionName} conquered in ${state.turn} turns!` : 'Your forces fell in battle. Regroup and strike again.'}</p>
        <div className={styles.modalStats}>
          <div>Turns: <strong>{state.turn}</strong></div>
          <div>Enemies Slain: <strong>{state.enemiesDefeated}</strong></div>
          <div>Damage Taken: <strong>{state.damageTaken}</strong></div>
        </div>
        <div className={styles.modalActions}>
          {won ? (
            <button type="button" className={styles.endTurnBtn} onClick={() => onVictoryContinue(state)}>
              Continue Campaign →
            </button>
          ) : (
            <button type="button" className={styles.endTurnBtn} onClick={onRestart}>
              Retry Mission
            </button>
          )}
          <button type="button" className={styles.toolBtn} onClick={onExit}>Campaign Map</button>
        </div>
      </div>
    </div>
  );
}
