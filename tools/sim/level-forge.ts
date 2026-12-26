import fs from 'node:fs';
import path from 'node:path';
import { CAPTURABLE_TERRAINS, getMoveCost, TERRAIN } from '@/domain/terrain';
import type { BattleState, CampaignData, MissionDef, RawUnit } from '@/domain/types';
import { canUnitCapture, getUnitDef, UNIT_FLAGS } from '@/domain/units';
import { endPlayerTurn, executeAiTurnActions } from '@/features/battle/ai/ai';
import { NAIVE_WEIGHTS, TRAINED_WEIGHTS, type AiWeights } from '@/features/battle/ai/weights';
import { getPlayerManaIncome } from '@/features/battle/engine/capture';
import { createBattleState } from '@/features/battle/engine/state';
import { getExpectedUnlocks, loadAllCampaigns } from './play-match';

/**
 * Specialized "blindfolded" AI profiles for Skill-Ablation ("Outplay") testing:
 * - NO_ECONOMY: ignores capturing villages/towers/portals, only fights.
 * - NO_MATCHUP: ignores terrain defense & threat prediction, brute-forces forward.
 * - NAIVE_RUSH: completely blind rush baseline.
 */
export const NO_ECONOMY_WEIGHTS: AiWeights = {
  ...TRAINED_WEIGHTS,
  villageCaptureBonus: 0,
  portalCaptureBonus: 0,
};

export const NO_MATCHUP_WEIGHTS: AiWeights = {
  ...TRAINED_WEIGHTS,
  terrainDefenseBonus: 0,
  threatPenalty: 0,
  rangedKiteBonus: 0,
  counterPenalty: 0.4,
};

export interface RichMatchTrace {
  outcome: 'victory' | 'defeat' | 'stalemate';
  turns: number;
  structureFlips: number;
  playerCaptures: number;
  enemyCaptures: number;
  leadChanges: number;
  startedBehind: boolean;
  capturerKills: number;
  playerHpRemaining: number;
  enemyHpRemaining: number;
  unitsLost: number;
  enemiesDefeated: number;
}

export interface OutplayFingerprint {
  missionId: number;
  name: string;
  difficulty: number;
  smart: RichMatchTrace;
  noEconomy: RichMatchTrace;
  noMatchup: RichMatchTrace;
  naive: RichMatchTrace;
  /** True when Smart AI wins and No-Economy AI fails or takes 4+ extra turns */
  requiresEconomy: boolean;
  /** True when Smart AI wins and No-Matchup AI fails or takes 4+ extra turns */
  requiresMatchup: boolean;
  /** True when Smart AI wins and Naive Rush fails */
  beatsNaiveCheck: boolean;
  /** Overall 0..100 Strategic Edge & Fun Score */
  outplayScore: number;
  verdict: 'GREAT' | 'GOOD' | 'STAT_CHECK' | 'OVERTUNED' | 'TRIVIAL';
}

function teamPower(state: BattleState, team0: number): { p0: number; enemy: number } {
  let p0 = getPlayerManaIncome(state, 0) * 1.5;
  let enemy = 0;
  for (let p = 1; p < state.numPlayers; p++) {
    const isAlly = (state.teams[p] ?? p) === team0;
    const inc = getPlayerManaIncome(state, p) * 1.5;
    if (isAlly) p0 += inc; else enemy += inc;
  }
  for (const u of state.units) {
    if (u.hp <= 0) continue;
    const def = getUnitDef(u.defId);
    const val = def.cost * (u.hp / Math.max(1, u.maxHp));
    if ((state.teams[u.owner] ?? u.owner) === team0) p0 += val;
    else enemy += val;
  }
  return { p0, enemy };
}

export function simulateRichMatch(
  campaign: CampaignData,
  mission: MissionDef,
  playerWeights: AiWeights,
  enemyWeights: AiWeights = TRAINED_WEIGHTS,
  maxTurns = 38,
): RichMatchTrace {
  const unlocks = getExpectedUnlocks(campaign, mission);
  let state = createBattleState(campaign, mission, unlocks);
  const team0 = state.teams[0] ?? 0;

  let prevOwners = [...state.owners];
  let structureFlips = 0;
  let playerCaptures = 0;
  let enemyCaptures = 0;
  let capturerKills = 0;
  let leadChanges = 0;

  const initPow = teamPower(state, team0);
  const startedBehind = initPow.p0 < initPow.enemy;
  let prevLead = initPow.p0 >= initPow.enemy ? 1 : -1;

  const countOwnershipChanges = (cur: BattleState) => {
    for (let i = 0; i < cur.owners.length; i++) {
      if (cur.owners[i] !== prevOwners[i] && CAPTURABLE_TERRAINS.has(cur.terrain[i])) {
        structureFlips++;
        if (cur.owners[i] === 0) playerCaptures++;
        else if (cur.owners[i] > 0) enemyCaptures++;
      }
    }
    prevOwners = [...cur.owners];
  };

  for (let step = 0; step < maxTurns && state.status === 'playing'; step++) {
    const capturersBefore = state.units.filter((u) => u.hp > 0 && canUnitCapture(u.defId)).length;
    state = executeAiTurnActions(state, 0, playerWeights);
    countOwnershipChanges(state);
    if (state.status !== 'playing') break;

    state = endPlayerTurn(state, enemyWeights);
    countOwnershipChanges(state);

    const capturersAfter = state.units.filter((u) => u.hp > 0 && canUnitCapture(u.defId)).length;
    if (capturersAfter < capturersBefore) capturerKills += capturersBefore - capturersAfter;

    const pow = teamPower(state, team0);
    const curLead = pow.p0 >= pow.enemy ? 1 : -1;
    if (curLead !== prevLead) {
      leadChanges++;
      prevLead = curLead;
    }
  }

  const playerHpRemaining = state.units.filter((u) => u.owner === 0 && u.hp > 0).reduce((s, u) => s + u.hp, 0);
  const enemyHpRemaining = state.units
    .filter((u) => (state.teams[u.owner] ?? u.owner) !== team0 && u.hp > 0)
    .reduce((s, u) => s + u.hp, 0);

  return {
    outcome: state.status === 'playing' ? 'stalemate' : state.status,
    turns: state.turn,
    structureFlips,
    playerCaptures,
    enemyCaptures,
    leadChanges,
    startedBehind,
    capturerKills,
    playerHpRemaining,
    enemyHpRemaining,
    unitsLost: state.unitsLost,
    enemiesDefeated: state.enemiesDefeated,
  };
}

export function evaluateOutplayFingerprint(campaign: CampaignData, mission: MissionDef): OutplayFingerprint {
  const smart = simulateRichMatch(campaign, mission, TRAINED_WEIGHTS, TRAINED_WEIGHTS);
  const noEconomy = simulateRichMatch(campaign, mission, NO_ECONOMY_WEIGHTS, TRAINED_WEIGHTS);
  const noMatchup = simulateRichMatch(campaign, mission, NO_MATCHUP_WEIGHTS, TRAINED_WEIGHTS);
  const naive = simulateRichMatch(campaign, mission, NAIVE_WEIGHTS, TRAINED_WEIGHTS);

  const smartWon = smart.outcome === 'victory';
  const requiresEconomy =
    smartWon && (noEconomy.outcome !== 'victory' || noEconomy.turns >= smart.turns + 4 || noEconomy.unitsLost >= smart.unitsLost + 3);
  const requiresMatchup =
    smartWon && (noMatchup.outcome !== 'victory' || noMatchup.turns >= smart.turns + 4 || noMatchup.unitsLost >= smart.unitsLost + 3);
  const beatsNaiveCheck = smartWon && (naive.outcome !== 'victory' || naive.turns >= smart.turns + 5);

  let score = 0;
  if (smartWon) score += 30;
  else if (smart.outcome === 'stalemate' && smart.playerHpRemaining > smart.enemyHpRemaining) score += 18;
  if (requiresEconomy) score += 20;
  if (requiresMatchup) score += 15;
  if (beatsNaiveCheck) score += 15;
  score += Math.min(10, smart.structureFlips * 2);
  score += Math.min(10, smart.leadChanges * 5);

  let verdict: OutplayFingerprint['verdict'] = 'GOOD';
  if (!smartWon && smart.playerHpRemaining < smart.enemyHpRemaining * 0.7) {
    verdict = 'OVERTUNED';
  } else if (smartWon && smart.turns <= 6 && naive.outcome === 'victory') {
    verdict = 'TRIVIAL';
  } else if (smartWon && !requiresEconomy && !requiresMatchup && !beatsNaiveCheck) {
    verdict = 'STAT_CHECK';
  } else if (score >= 75) {
    verdict = 'GREAT';
  }

  return {
    missionId: mission.id,
    name: mission.name,
    difficulty: mission.difficulty,
    smart,
    noEconomy,
    noMatchup,
    naive,
    requiresEconomy,
    requiresMatchup,
    beatsNaiveCheck,
    outplayScore: Math.min(100, score),
    verdict,
  };
}

function cloneMission(m: MissionDef): MissionDef {
  return JSON.parse(JSON.stringify(m)) as MissionDef;
}

/** Finds an open, passable, unoccupied non-portal tile closest to `(ax, ay)`. */
function findFreeSpawnNear(m: MissionDef, defId: number, ax: number, ay: number): { x: number; y: number } | null {
  const { w, h, terrain, units } = m.map;
  const def = getUnitDef(defId);
  const occupied = new Set(units.map((u) => u.y * w + u.x));
  let best: { x: number; y: number; dist: number } | null = null;
  for (let r = 1; r <= 6; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        const x = ax + dx;
        const y = ay + dy;
        if (x < 1 || y < 1 || x >= w - 1 || y >= h - 1) continue;
        const idx = y * w + x;
        if (occupied.has(idx)) continue;
        const t = terrain[idx];
        if (t === TERRAIN.PORTAL || t === TERRAIN.TEMP_PORTAL || t === TERRAIN.WALL) continue;
        if (getMoveCost(def, t) < 0) continue;
        const dist = Math.abs(dx) + Math.abs(dy);
        if (!best || dist < best.dist) best = { x, y, dist };
      }
    }
    if (best) return { x: best.x, y: best.y };
  }
  return null;
}

function findAnchor(m: MissionDef, owner: number): { x: number; y: number } {
  const p = m.map.owners.find(([x, y, o]) => o === owner && m.map.terrain[y * m.map.w + x] === TERRAIN.PORTAL);
  if (p) return { x: p[0], y: p[1] };
  const u = m.map.units.find((x) => x.o === owner);
  return u ? { x: u.x, y: u.y } : { x: Math.floor(m.map.w / 2), y: Math.floor(m.map.h / 2) };
}

function getBandosReinforcementId(difficulty: number, m: MissionDef): number {
  const hasAir = m.map.units.some((u) => u.o > 0 && getUnitDef(u.c).role === 4);
  if (hasAir && difficulty <= 3) return 57; // Hobgoblin (Anti-Air)
  if (difficulty <= 1) return 54; // Ogre
  if (difficulty === 2) return 55; // Jogre
  if (difficulty === 3) return 60; // Ork
  if (difficulty === 4) return 59; // Cyclops
  return 60; // Ork
}

interface EvolutionStepResult {
  mission: MissionDef;
  before: OutplayFingerprint;
  after: OutplayFingerprint;
  changes: string[];
}

/**
 * Evolves a single mission via targeted strategic mutations (Barbarian tower-race pairs,
 * neutral midfield structures, and force balance) while preserving 100% of its theme,
 * terrain, story, landmarks, and objective bosses.
 */
export function evolveMission(campaign: CampaignData, original: MissionDef): EvolutionStepResult {
  const before = evaluateOutplayFingerprint(campaign, original);
  if (before.verdict === 'GREAT' && before.outplayScore >= 80) {
    return { mission: original, before, after: before, changes: ['Already GREAT — unchanged'] };
  }

  let bestMission = cloneMission(original);
  let bestFp = before;
  const changes: string[] = [];

  const applyAndTest = (label: string, mutator: (cand: MissionDef) => boolean) => {
    const cand = cloneMission(bestMission);
    if (!mutator(cand)) return false;
    const fp = evaluateOutplayFingerprint(campaign, cand);
    const improved =
      fp.outplayScore > bestFp.outplayScore ||
      (fp.outplayScore === bestFp.outplayScore && fp.smart.outcome === 'victory' && bestFp.smart.outcome !== 'victory') ||
      (fp.outplayScore === bestFp.outplayScore && fp.smart.structureFlips > bestFp.smart.structureFlips + 1);
    if (improved) {
      bestMission = cand;
      bestFp = fp;
      changes.push(label);
      return true;
    }
    return false;
  };

  // Phase 1: Inject Barbarian land-rush competition if structure flips are low (< 4)
  if (bestFp.smart.structureFlips < 4) {
    applyAndTest('Added Barbarian land-rush pair (P0 & P1) to contest midfield towers', (cand) => {
      const p0Anchor = findAnchor(cand, 0);
      const p1Anchor = findAnchor(cand, 1);
      const s0 = findFreeSpawnNear(cand, 0, p0Anchor.x, p0Anchor.y);
      const s1 = findFreeSpawnNear(cand, 0, p1Anchor.x, p1Anchor.y);
      if (!s0) return false;
      cand.map.units.push({ c: 0, o: 0, str: 0, max: 0, x: s0.x, y: s0.y, mf: 0, tag: 0, obj: 0, tnk: -1 });
      if (s1) cand.map.units.push({ c: 0, o: 1, str: 0, max: 0, x: s1.x, y: s1.y, mf: 0, tag: 0, obj: 0, tnk: -1 });
      return true;
    });
  }

  // Phase 2: Iterative strategic balancing (up to 6 targeted steps)
  for (let iter = 0; iter < 6; iter++) {
    if (bestFp.verdict === 'GREAT' && bestFp.smart.outcome === 'victory' && bestFp.outplayScore >= 75) break;

    if (bestFp.smart.outcome !== 'victory') {
      // Try 1: Convert a non-portal enemy owned village/tower to neutral (creates contested economy!)
      const didNeutral = applyAndTest('Converted an enemy structure to neutral for contested economy', (cand) => {
        const idx = cand.map.owners.findIndex(
          ([x, y, o]) => o > 0 && cand.map.terrain[y * cand.map.w + x] !== TERRAIN.PORTAL && cand.map.terrain[y * cand.map.w + x] !== TERRAIN.TEMPLE,
        );
        if (idx < 0) return false;
        cand.map.owners.splice(idx, 1);
        return true;
      });
      if (didNeutral && bestFp.smart.outcome === 'victory') continue;

      // Try 2: Trim 1 non-boss enemy filler unit (keeps bosses & signature units intact)
      const didTrim = applyAndTest('Trimmed 1 non-boss enemy filler unit', (cand) => {
        const nonBossIdx = [...cand.map.units]
          .map((u, i) => ({ u, i }))
          .filter(({ u }) => u.o > 0 && (u.mf & UNIT_FLAGS.OBJECTIVE) === 0 && !u.nm)
          .sort((a, b) => getUnitDef(b.u.c).cost - getUnitDef(a.u.c).cost)[0]?.i;
        if (nonBossIdx === undefined) return false;
        cand.map.units.splice(nonBossIdx, 1);
        return true;
      });
      if (didTrim && bestFp.smart.outcome === 'victory') continue;

      // Try 3: Add 1 thematic Bandos reinforcement unit (or Barbarian if flips still low)
      const reinforceId = bestFp.smart.structureFlips < 3 ? 0 : getBandosReinforcementId(candDifficulty(bestMission), bestMission);
      const rName = getUnitDef(reinforceId).name;
      applyAndTest(`Reinforced Bandos vanguard with +1 ${rName}`, (cand) => {
        const p0Anchor = findAnchor(cand, 0);
        const spot = findFreeSpawnNear(cand, reinforceId, p0Anchor.x, p0Anchor.y);
        if (!spot) return false;
        const raw: RawUnit = { c: reinforceId, o: 0, str: 0, max: 0, x: spot.x, y: spot.y, mf: 0, tag: 0, obj: 0, tnk: -1 };
        cand.map.units.push(raw);
        return true;
      });
    } else if (bestFp.verdict === 'TRIVIAL' || bestFp.verdict === 'STAT_CHECK') {
      // Too easy or brute-forceable: add an enemy defender to force real tactics
      applyAndTest('Added 1 enemy defender to prevent brute-force rush', (cand) => {
        const p1Anchor = findAnchor(cand, 1);
        const facId = cand.participants[1];
        const fac = campaign.factions.find((f) => f.id === facId);
        const defId = fac?.units?.[Math.min(1, (fac.units.length || 1) - 1)] ?? 8;
        const spot = findFreeSpawnNear(cand, defId, p1Anchor.x, p1Anchor.y);
        if (!spot) return false;
        cand.map.units.push({ c: defId, o: 1, str: 0, max: 0, x: spot.x, y: spot.y, mf: 0, tag: 0, obj: 0, tnk: -1 });
        return true;
      });
    } else {
      break;
    }
  }

  return { mission: bestMission, before, after: bestFp, changes };
}

function candDifficulty(m: MissionDef): number {
  return m.difficulty;
}

// CLI entrypoint:
//   Audit:  `node --import ./tools/sim/ts-loader.mjs tools/sim/level-forge.ts [campaignId]`
//   Evolve: `node --import ./tools/sim/ts-loader.mjs tools/sim/level-forge.ts [campaignId] --evolve`
const isMain = process.argv[1] && path.resolve(process.argv[1]).endsWith('level-forge.ts');
if (isMain) {
  const targetCamp = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : 'bandos';
  const doEvolve = process.argv.includes('--evolve');
  const camp = loadAllCampaigns().find((c) => c.id === targetCamp);
  if (!camp) {
    console.error(`Unknown campaign "${targetCamp}"`);
    process.exit(1);
  }

  if (doEvolve) {
    console.log(`\n=== LEVEL FORGE EVOLUTION: ${camp.name.toUpperCase()} (${camp.missions.length} missions) ===`);
    const evolvedMissions: MissionDef[] = [];
    const summary: {
      id: number; name: string; difficulty: number;
      beforeScore: number; afterScore: number;
      beforeVerdict: string; afterVerdict: string;
      beforeSmart: string; afterSmart: string;
      beforeFlips: number; afterFlips: number;
      eco: boolean; mch: boolean; nv: boolean;
      changes: string[];
    }[] = [];

    for (const m of camp.missions) {
      const res = evolveMission(camp, m);
      evolvedMissions.push(res.mission);
      const row = {
        id: m.id,
        name: m.name,
        difficulty: m.difficulty,
        beforeScore: res.before.outplayScore,
        afterScore: res.after.outplayScore,
        beforeVerdict: res.before.verdict,
        afterVerdict: res.after.verdict,
        beforeSmart: `${res.before.smart.outcome.slice(0, 4)}(T${res.before.smart.turns})`,
        afterSmart: `${res.after.smart.outcome.slice(0, 4)}(T${res.after.smart.turns})`,
        beforeFlips: res.before.smart.structureFlips,
        afterFlips: res.after.smart.structureFlips,
        eco: res.after.requiresEconomy,
        mch: res.after.requiresMatchup,
        nv: res.after.beatsNaiveCheck,
        changes: res.changes,
      };
      summary.push(row);
      console.log(
        `${String(m.id).padEnd(3)} ${m.difficulty}★ ${m.name.slice(0, 24).padEnd(25)} ` +
        `${row.beforeSmart.padEnd(9)}->${row.afterSmart.padEnd(9)} ` +
        `Score:${String(row.beforeScore).padStart(3)}->${String(row.afterScore).padStart(3)} ` +
        `Flips:${String(row.beforeFlips).padStart(2)}->${String(row.afterFlips).padStart(2)} ` +
        `[${row.eco ? 'Eco' : '---'} ${row.mch ? 'Mch' : '---'} ${row.nv ? 'Nv' : '--'}] ` +
        `${row.beforeVerdict}->${row.afterVerdict} | ${row.changes.join('; ')}`,
      );
    }

    const updatedCamp = { ...camp, missions: evolvedMissions };
    const campPath = path.resolve(`public/data/campaign-${targetCamp}.json`);
    fs.writeFileSync(campPath, JSON.stringify(updatedCamp, null, 2) + '\n', 'utf8');
    const reportPath = path.resolve('tools/sim/level-forge-evolve-report.json');
    fs.writeFileSync(reportPath, JSON.stringify(summary, null, 2) + '\n', 'utf8');
    console.log(`\nSaved evolved campaign -> ${campPath}`);
    console.log(`Saved before/after report -> ${reportPath}`);
  } else {
    console.log(`\n=== LEVEL FORGE OUTPLAY AUDIT: ${camp.name.toUpperCase()} (${camp.missions.length} missions) ===`);
    console.log('ID  ★  Mission                    Smart      Eco? Mch? Nv? Flips Leads Score Verdict');
    const results: OutplayFingerprint[] = [];
    for (const m of camp.missions) {
      const fp = evaluateOutplayFingerprint(camp, m);
      results.push(fp);
      console.log(
        String(fp.missionId).padEnd(3),
        `${fp.difficulty}★`.padEnd(3),
        fp.name.slice(0, 25).padEnd(26),
        `${fp.smart.outcome.slice(0, 4)}(T${fp.smart.turns})`.padEnd(10),
        (fp.requiresEconomy ? ' ✓  ' : ' ·  '),
        (fp.requiresMatchup ? ' ✓  ' : ' ·  '),
        (fp.beatsNaiveCheck ? ' ✓ ' : ' · '),
        String(fp.smart.structureFlips).padStart(5),
        String(fp.smart.leadChanges).padStart(5),
        String(fp.outplayScore).padStart(5),
        ' ', fp.verdict,
      );
    }
    const outPath = path.resolve('tools/sim/level-forge-report.json');
    fs.writeFileSync(outPath, JSON.stringify(results, null, 2) + '\n', 'utf8');
    console.log(`\nSaved full report -> ${outPath}`);
  }
}
