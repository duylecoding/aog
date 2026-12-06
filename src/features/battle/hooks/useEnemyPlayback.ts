import { useCallback, useEffect, useRef, useState, type MutableRefObject } from 'react';
import type { BattleState } from '@/domain/types';
import type { GameOptions } from '@/shared/storage/profile';
import { collectEnemyTurnPlayback, executeAiTurnActions, type AiWeights } from '../ai';
import { cameraTargetForTile, tileToScreen, type Camera } from '../renderer';

interface UseEnemyPlaybackArgs {
  stateRef: MutableRefObject<BattleState>;
  optionsRef: MutableRefObject<GameOptions | undefined>;
  camRef: MutableRefObject<Camera>;
  viewport: { w: number; h: number };
  campaignId: string;
  missionId: number;
  resetVersion?: number;
  applyNext: (next: BattleState) => void;
}

export function useEnemyPlayback({
  stateRef, optionsRef, camRef, viewport, campaignId, missionId, resetVersion, applyNext,
}: UseEnemyPlaybackArgs) {
  const [enemyTurnActive, setEnemyTurnActive] = useState(false);
  const playbackRef = useRef<{ queue: BattleState[]; timer: ReturnType<typeof setTimeout> | null }>({ queue: [], timer: null });
  const sessionRef = useRef(0);

  const stopPlayback = useCallback(() => {
    sessionRef.current += 1;
    if (playbackRef.current.timer) {
      clearTimeout(playbackRef.current.timer);
      playbackRef.current.timer = null;
    }
    playbackRef.current.queue = [];
    setEnemyTurnActive(false);
  }, []);

  useEffect(() => stopPlayback, [stopPlayback, campaignId, missionId, resetVersion]);

  const runPlaybackSteps = useCallback((steps: BattleState[]) => {
    stopPlayback();
    const mySession = sessionRef.current;
    if (steps.length === 0) return;
    if (steps.length === 1) { applyNext(steps[0]); return; }
    playbackRef.current.queue = steps;
    setEnemyTurnActive(true);

    const advance = () => {
      if (mySession !== sessionRef.current) return;
      const nextRaw = playbackRef.current.queue.shift();
      if (!nextRaw) { setEnemyTurnActive(false); return; }
      const now = Date.now();
      const prevIds = new Set(stateRef.current.floating.map((f) => f.id));
      const refreshed: BattleState = {
        ...nextRaw,
        lastAction: nextRaw.lastAction ? { ...nextRaw.lastAction, ts: now } : null,
        activeWalk: nextRaw.activeWalk ? { ...nextRaw.activeWalk, startedAt: now } : null,
        floating: nextRaw.floating.map((f) => (prevIds.has(f.id) ? f : { ...f, createdAt: now })),
      };
      if (refreshed.lastAction) {
        const { sx, sy } = tileToScreen(refreshed.lastAction.toX, refreshed.lastAction.toY, camRef.current, viewport.w, viewport.h);
        if (sx < viewport.w * 0.16 || sx > viewport.w * 0.84 || sy < viewport.h * 0.18 || sy > viewport.h * 0.82) {
          const target = cameraTargetForTile(refreshed.lastAction.toX, refreshed.lastAction.toY);
          camRef.current.x = target.x;
          camRef.current.y = target.y;
        }
      }
      applyNext(refreshed);
      if (playbackRef.current.queue.length === 0) { setEnemyTurnActive(false); return; }
      const fast = optionsRef.current?.animationSpeed === 'fast';
      const stepMs = fast ? 45 : 115;
      const delay = refreshed.activeWalk && refreshed.activeWalk.path.length >= 2
        ? Math.min(fast ? 260 : 720, (refreshed.activeWalk.path.length - 1) * stepMs + (fast ? 75 : 220))
        : refreshed.lastAction?.type === 'attack' || refreshed.lastAction?.type === 'summon'
          ? (fast ? 220 : 620)
          : (fast ? 140 : 420);
      playbackRef.current.timer = setTimeout(advance, delay);
    };
    advance();
  }, [applyNext, stopPlayback, viewport.w, viewport.h, stateRef, optionsRef, camRef]);

  const startEnemyPlayback = useCallback((baseState: BattleState, weights: AiWeights) => {
    runPlaybackSteps(collectEnemyTurnPlayback(baseState, weights));
  }, [runPlaybackSteps]);

  const startAiTurnPlayback = useCallback((
    baseState: BattleState, playerIdx: number, playerWeights: AiWeights, enemyWeights: AiWeights,
  ) => {
    const steps: BattleState[] = [];
    const afterPlayer = executeAiTurnActions(baseState, playerIdx, playerWeights, (s) => steps.push(s));
    const cleaned = { ...afterPlayer, selectedUid: null, selectedPortal: null, selectedEquipmentId: null };
    if (cleaned.status === 'playing') {
      steps.push(...collectEnemyTurnPlayback(cleaned, enemyWeights));
    } else if (steps.length === 0) {
      steps.push(cleaned);
    }
    runPlaybackSteps(steps);
  }, [runPlaybackSteps]);

  const skipEnemyPlayback = useCallback(() => {
    const finalStep = playbackRef.current.queue[playbackRef.current.queue.length - 1];
    stopPlayback();
    if (finalStep) applyNext(finalStep);
  }, [applyNext, stopPlayback]);

  return { enemyTurnActive, startEnemyPlayback, startAiTurnPlayback, skipEnemyPlayback, stopPlayback };
}
