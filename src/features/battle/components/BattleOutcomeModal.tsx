import { getTrinket } from '@/domain/trinkets';
import type { BattleState } from '@/domain/types';
import styles from '../BattleScreen.module.css';
import barStyles from './BattleTopBar.module.css';

interface BattleOutcomeModalProps {
  state: BattleState;
  rewardTrinketId?: number;
  isSkirmish?: boolean;
  onVictoryContinue: (finalState: BattleState) => void;
  onRestart: () => void;
  onExit: () => void;
}

export function BattleOutcomeModal({ state, rewardTrinketId, isSkirmish, onVictoryContinue, onRestart, onExit }: BattleOutcomeModalProps) {
  if (state.status === 'playing') return null;
  const won = state.status === 'victory';
  const skirmish = isSkirmish ?? Boolean(state.skirmishDifficulty);
  const reward = !skirmish && won && rewardTrinketId !== undefined && rewardTrinketId >= 0 ? getTrinket(rewardTrinketId) : null;

  return (
    <div className={styles.modalBackdrop}>
      <div className={styles.modal}>
        <h2 className={styles.modalTitle}>{won ? 'VICTORY!' : 'DEFEAT'}</h2>
        <p>{won ? `${state.missionName} conquered in ${state.turn} turns!` : 'Your forces fell in battle. Regroup and strike again.'}</p>
        {reward && (
          <div className={barStyles.rewardBanner}>
            <strong>✦ {reward.name}</strong>
            <span>{reward.desc}</span>
          </div>
        )}
        <div className={styles.modalStats}>
          <div>Turns: <strong>{state.turn}</strong></div>
          <div>Enemies Slain: <strong>{state.enemiesDefeated}</strong></div>
          <div>Damage Taken: <strong>{state.damageTaken}</strong></div>
        </div>
        <div className={styles.modalActions}>
          {won ? (
            <button type="button" className={styles.endTurnBtn} onClick={() => onVictoryContinue(state)}>
              {skirmish ? 'Back to Skirmish' : 'Continue Campaign →'}
            </button>
          ) : (
            <button type="button" className={styles.endTurnBtn} onClick={onRestart}>
              {skirmish ? 'Retry Skirmish' : 'Retry Mission'}
            </button>
          )}
          <button type="button" className={styles.toolBtn} onClick={onExit}>{skirmish ? 'Skirmish Setup' : 'Campaign Map'}</button>
        </div>
      </div>
    </div>
  );
}
