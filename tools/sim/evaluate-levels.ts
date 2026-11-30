import fs from 'node:fs';
import path from 'node:path';
import { NAIVE_WEIGHTS, TACTICAL_WEIGHTS, TRAINED_WEIGHTS } from '@/features/battle/ai/weights';
import { loadAllCampaigns, playHeadlessMatch, type MatchResult } from './play-match';

export interface LevelScorecard {
  campaignId: string;
  missionId: number;
  name: string;
  difficulty: number;
  grade: 'S' | 'A' | 'B' | 'C' | 'FLAG';
  flags: string[];
  master: MatchResult;
  tactical: MatchResult;
  naive: MatchResult;
}

function gradeMission(
  difficulty: number,
  master: MatchResult,
  tactical: MatchResult,
  naive: MatchResult,
): { grade: LevelScorecard['grade']; flags: string[] } {
  const flags: string[] = [];

  if (master.outcome !== 'victory') {
    flags.push(master.outcome === 'stalemate' ? 'STALEMATE_MASTER' : 'UNBEATABLE_BY_MASTER');
    return { grade: 'FLAG', flags };
  }

  if (master.turns <= 1) {
    flags.push('INSTANT_WIN');
  }
  if (master.turns > 32) {
    flags.push('TOO_SLOW');
  }

  const naiveWon = naive.outcome === 'victory';
  const skillGap =
    (!naiveWon ? 30 : 0) +
    (naiveWon ? Math.max(0, naive.turns - master.turns) * 3 : 0) +
    (naiveWon ? Math.max(0, naive.unitsLost - master.unitsLost) * 4 : 0) +
    (master.unitsLost > 0 ? 8 : 0);

  if (naiveWon && difficulty >= 3 && naive.turns <= master.turns + 1 && naive.unitsLost <= 1) {
    flags.push('TOO_EASY_FOR_DIFFICULTY');
  }

  if (flags.includes('INSTANT_WIN') || flags.includes('TOO_SLOW')) {
    return { grade: 'C', flags };
  }
  if (!naiveWon && master.turns >= 3 && master.turns <= 24) {
    return { grade: 'S', flags };
  }
  if (skillGap >= 14 || (tactical.outcome === 'victory' && master.turns >= 3)) {
    return { grade: 'A', flags };
  }
  if (skillGap >= 6) {
    return { grade: 'B', flags };
  }
  return { grade: 'C', flags };
}

export function evaluateCampaignLevels(campaignFilter?: string) {
  const campaigns = loadAllCampaigns().filter((c) => !campaignFilter || c.id === campaignFilter);
  const t0 = Date.now();
  const report: LevelScorecard[] = [];

  for (const camp of campaigns) {
    console.log(`\n=== ${camp.name} (${camp.missions.length} missions) ===`);
    let winsMaster = 0;
    let naiveLosses = 0;
    let flaggedCount = 0;

    for (const mission of camp.missions) {
      const master = playHeadlessMatch(camp, mission, TRAINED_WEIGHTS, TRAINED_WEIGHTS, 38);
      const tactical = playHeadlessMatch(camp, mission, TACTICAL_WEIGHTS, TRAINED_WEIGHTS, 38);
      const naive = playHeadlessMatch(camp, mission, NAIVE_WEIGHTS, TRAINED_WEIGHTS, 38);
      const { grade, flags } = gradeMission(mission.difficulty, master, tactical, naive);

      if (master.outcome === 'victory') winsMaster++;
      if (naive.outcome !== 'victory') naiveLosses++;
      if (grade === 'FLAG') flaggedCount++;

      report.push({
        campaignId: camp.id,
        missionId: mission.id,
        name: mission.name,
        difficulty: mission.difficulty,
        grade,
        flags,
        master,
        tactical,
        naive,
      });

      const mStr = `${master.outcome.slice(0, 3).toUpperCase()}(T${master.turns},L${master.unitsLost})`;
      const nStr = `${naive.outcome.slice(0, 3).toUpperCase()}(T${naive.turns},L${naive.unitsLost})`;
      const flagStr = flags.length > 0 ? ` [${flags.join(', ')}]` : '';
      console.log(
        `  [${grade.padEnd(4)}] d${mission.difficulty} ${mission.name.padEnd(26)} | Master=${mStr.padEnd(14)} Naive=${nStr.padEnd(14)}${flagStr}`,
      );
    }

    console.log(
      `Summary (${camp.name}): Master ${winsMaster}/${camp.missions.length} wins | Naive stopped on ${naiveLosses}/${camp.missions.length} | Flagged: ${flaggedCount}`,
    );
  }

  const outPath = path.resolve('tools/sim/level-report.json');
  fs.writeFileSync(outPath, `${JSON.stringify(report, null, 2)}\n`, 'utf8');
  console.log(`\nEvaluated ${report.length} missions locally in ${((Date.now() - t0) / 1000).toFixed(2)}s (0 LLM tokens). Report: ${outPath}`);
  return report;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]).endsWith('evaluate-levels.ts');
if (isMain) {
  const filter = process.argv.find((a) => a.startsWith('--campaign='))?.split('=')[1];
  evaluateCampaignLevels(filter);
}
