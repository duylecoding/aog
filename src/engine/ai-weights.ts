import trainedRaw from './ai-weights.json';

export interface AiWeights {
  damageWeight: number;
  killBonus: number;
  counterPenalty: number;
  selfDeathPenalty: number;
  objectiveBonus: number;
  portalCaptureBonus: number;
  villageCaptureBonus: number;
  terrainDefenseBonus: number;
  advanceWeight: number;
  threatPenalty: number;
  focusFireBonus: number;
  healWeight: number;
  curseWeight: number;
  rangedKiteBonus: number;
}

export const WEIGHT_KEYS = [
  'damageWeight',
  'killBonus',
  'counterPenalty',
  'selfDeathPenalty',
  'objectiveBonus',
  'portalCaptureBonus',
  'villageCaptureBonus',
  'terrainDefenseBonus',
  'advanceWeight',
  'threatPenalty',
  'focusFireBonus',
  'healWeight',
  'curseWeight',
  'rangedKiteBonus',
] as const;

/** Mindless rush bot: ignores terrain cover, counters, focus fire, and structures. */
export const NAIVE_WEIGHTS: AiWeights = {
  damageWeight: 1.5,
  killBonus: 5,
  counterPenalty: 0,
  selfDeathPenalty: 0,
  objectiveBonus: 5,
  portalCaptureBonus: 5,
  villageCaptureBonus: 0,
  terrainDefenseBonus: 0,
  advanceWeight: 6.0,
  threatPenalty: 0,
  focusFireBonus: 0,
  healWeight: 0,
  curseWeight: 0,
  rangedKiteBonus: 0,
};

/** Hand-tuned solid baseline for benchmarking training improvements. */
export const TACTICAL_WEIGHTS: AiWeights = {
  damageWeight: 2.8,
  killBonus: 40,
  counterPenalty: 1.4,
  selfDeathPenalty: 28,
  objectiveBonus: 30,
  portalCaptureBonus: 95,
  villageCaptureBonus: 35,
  terrainDefenseBonus: 0.35,
  advanceWeight: 3.0,
  threatPenalty: 0.35,
  focusFireBonus: 10,
  healWeight: 22,
  curseWeight: 18,
  rangedKiteBonus: 8,
};

/** Trained weights loaded from src/engine/ai-weights.json (updated by `npm run train`). */
export const TRAINED_WEIGHTS: AiWeights = trainedRaw as AiWeights;
