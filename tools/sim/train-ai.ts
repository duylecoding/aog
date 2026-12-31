import fs from 'node:fs';
import path from 'node:path';
import {
  MACRO_BENCHMARK_WEIGHTS,
  TACTICAL_WEIGHTS,
  TRAINED_WEIGHTS,
  WEIGHT_KEYS,
  type AiWeights,
} from '@/features/battle/ai/weights';
import type { CampaignData, MissionDef } from '@/domain/types';
import { loadAllCampaigns, playHeadlessMatch } from './play-match';

// Deterministic PRNG (Mulberry32) for reproducible training runs
function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gaussian(rng: () => number): number {
  const u1 = Math.max(1e-9, rng());
  const u2 = rng();
  return Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
}

function mutateWeights(base: AiWeights, sigma: number, rng: () => number): AiWeights {
  const out = { ...base };
  for (const key of WEIGHT_KEYS) {
    if (rng() < 0.55) {
      const scale = Math.max(0.5, Math.abs(base[key]) * 0.35);
      const next = base[key] + gaussian(rng) * sigma * scale;
      out[key] = Number(Math.max(0, next).toFixed(3));
    }
  }
  return out;
}

interface CurriculumItem {
  campaign: CampaignData;
  mission: MissionDef;
}

function buildCurriculum(campaigns: CampaignData[]): CurriculumItem[] {
  const picks: CurriculumItem[] = [];
  for (const c of campaigns) {
    // Pick 2 representative economy/macro missions per campaign (8 maps x 2 opponents x 2 sides = 32 long-horizon matches/eval)
    const sorted = [...c.missions].sort((a, b) => a.difficulty - b.difficulty || a.id - b.id);
    const indices = [
      Math.floor(sorted.length * 0.35),
      Math.floor(sorted.length * 0.8),
    ];
    const seen = new Set<number>();
    for (const idx of indices) {
      const m = sorted[Math.min(sorted.length - 1, Math.max(0, idx))];
      if (m && !seen.has(m.id)) {
        seen.add(m.id);
        picks.push({ campaign: c, mission: m });
      }
    }
  }
  return picks;
}

/**
 * Evaluates a candidate weight vector via symmetric self-play against `opponent`:
 * - Candidate plays Offense (Player 0) against opponent (Enemy)
 * - Candidate plays Defense (Enemy) against opponent (Player 0)
 * Rewarding BOTH strong offense (fast wins, low losses) AND strong defense (denying easy wins)!
 */
function evaluateCandidate(
  candidate: AiWeights,
  opponent: AiWeights,
  curriculum: CurriculumItem[],
): { fitness: number; offWins: number; defStops: number; avgTurns: number } {
  let fitness = 0;
  let offWins = 0;
  let defStops = 0;
  let turnSum = 0;

  for (const { campaign, mission } of curriculum) {
    // 1. Candidate as Player 0 (long 45-turn horizon so tower/temple Mana snowballing plays out!)
    const off = playHeadlessMatch(campaign, mission, candidate, opponent, 45);
    const offEcon = off.playerIncome - off.enemyIncome;
    if (off.outcome === 'victory') {
      offWins++;
      fitness += 130 + Math.max(0, 35 - off.turns) * 2.0 - off.unitsLost * 3.5 + offEcon * 0.08;
    } else if (off.outcome === 'stalemate') {
      fitness += 10 + (off.damageDealt - off.damageTaken) * 0.2 + offEcon * 0.16;
    } else {
      fitness -= 45 - off.enemiesDefeated * 3 - offEcon * 0.06;
    }
    turnSum += off.turns;

    // 2. Candidate as Enemy Defense (42-turn horizon against an aggressive opponent)
    const def = playHeadlessMatch(campaign, mission, opponent, candidate, 42);
    const defEcon = def.enemyIncome - def.playerIncome;
    if (def.outcome === 'defeat') {
      defStops++;
      fitness += 105 + defEcon * 0.08;
    } else if (def.outcome === 'stalemate') {
      defStops++;
      fitness += 45 + def.damageTaken * 0.18 + defEcon * 0.16;
    } else {
      fitness += def.turns * 1.4 + def.unitsLost * 5 + def.damageTaken * 0.15 + defEcon * 0.06;
    }
  }

  return {
    fitness: Number((fitness / curriculum.length).toFixed(2)),
    offWins,
    defStops,
    avgTurns: Number((turnSum / curriculum.length).toFixed(1)),
  };
}

export function trainAiLocally(options?: { generations?: number; population?: number; seed?: number }) {
  const generations = options?.generations ?? 12;
  const population = options?.population ?? 8;
  const rng = createRng(options?.seed ?? 20261128);

  const campaigns = loadAllCampaigns();
  const curriculum = buildCurriculum(campaigns);
  const t0 = Date.now();

  const evalMixed = (cand: AiWeights) => {
    const vsTac = evaluateCandidate(cand, TACTICAL_WEIGHTS, curriculum);
    const vsMacro = evaluateCandidate(cand, MACRO_BENCHMARK_WEIGHTS, curriculum);
    return {
      fitness: Number(((vsTac.fitness + vsMacro.fitness) / 2).toFixed(2)),
      offWins: vsTac.offWins + vsMacro.offWins,
      defStops: vsTac.defStops + vsMacro.defStops,
      avgTurns: Number(((vsTac.avgTurns + vsMacro.avgTurns) / 2).toFixed(1)),
    };
  };

  let champion: AiWeights = { ...TRAINED_WEIGHTS };
  let champEval = evalMixed(champion);
  const totalMatches = curriculum.length * 2;

  console.log(
    `Training AI locally via (1+${population})-ES over ${generations} gens on ${curriculum.length} curriculum maps x 2 opponents (45t macro horizon)...`,
  );
  console.log(
    `Gen 00 [baseline]: fitness=${champEval.fitness} offWins=${champEval.offWins}/${totalMatches} defStops=${champEval.defStops}/${totalMatches} avgTurns=${champEval.avgTurns}`,
  );

  for (let g = 1; g <= generations; g++) {
    const sigma = 0.65 * Math.pow(0.88, g - 1);
    let improved = false;

    for (let k = 0; k < population; k++) {
      const cand = mutateWeights(champion, sigma, rng);
      const vsMixed = evalMixed(cand);
      if (vsMixed.fitness > champEval.fitness) {
        champion = cand;
        champEval = vsMixed;
        improved = true;
      }
    }

    console.log(
      `Gen ${String(g).padStart(2, '0')} ${improved ? '[NEW BEST]' : '[kept]    '}: fitness=${champEval.fitness} offWins=${champEval.offWins}/${totalMatches} defStops=${champEval.defStops}/${totalMatches} avgTurns=${champEval.avgTurns}`,
    );
  }

  const outPath = path.resolve('src/features/battle/ai/weights.json');
  fs.writeFileSync(outPath, `${JSON.stringify(champion, null, 2)}\n`, 'utf8');
  const elapsedSec = ((Date.now() - t0) / 1000).toFixed(2);
  console.log(`Saved trained weights to ${outPath} in ${elapsedSec}s.`);
  return { champion, champEval, elapsedSec };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]).endsWith('train-ai.ts');
if (isMain) {
  const gensArg = Number(process.argv.find((a) => a.startsWith('--gens='))?.split('=')[1] ?? 12);
  const popArg = Number(process.argv.find((a) => a.startsWith('--pop='))?.split('=')[1] ?? 8);
  trainAiLocally({ generations: gensArg, population: popArg });
}
