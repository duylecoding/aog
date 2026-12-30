import { endPlayerTurn, executeAiTurnActions } from '@/features/battle/ai/ai';
import { TACTICAL_WEIGHTS, TRAINED_WEIGHTS } from '@/features/battle/ai/weights';
import { getPlayerManaIncome } from '@/features/battle/engine/capture';
import { createBattleState } from '@/features/battle/engine/state';
import { EMPTY_PROGRESS, getEffectiveMissionUnlocks } from '@/shared/storage/save';
import { getUnitDef } from '@/domain/units';
import { loadAllCampaigns } from './play-match';

/**
 * 0-token AI Struggle Observer CLI:
 * Runs a single mission headlessly and reports turn-by-turn economy, summons, equipment usage,
 * capturer progress, and top killers so we can diagnose AI blind spots and level-design chokepoints
 * without burning LLM/browser tokens.
 *
 * Usage:
 *   node --import ./tools/sim/ts-loader.mjs tools/sim/observe-match.ts --campaign zamorak --mission "Conquest of Hallowvale"
 */
function parseArgs(argv: string[]) {
  let campaign = 'zamorak';
  let mission = 'Conquest of Hallowvale';
  let turns = 25;
  let enemyTier: 'master' | 'tactical' = 'master';
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--campaign' && argv[i + 1]) campaign = argv[++i];
    else if (argv[i] === '--mission' && argv[i + 1]) mission = argv[++i];
    else if (argv[i] === '--turns' && argv[i + 1]) turns = Number(argv[++i]) || 25;
    else if (argv[i] === '--enemy' && argv[i + 1]) enemyTier = argv[++i] === 'tactical' ? 'tactical' : 'master';
  }
  return { campaign, mission, turns, enemyTier };
}

const args = parseArgs(process.argv.slice(2));
const camps = loadAllCampaigns();
const camp = camps.find((c) => c.id.toLowerCase() === args.campaign.toLowerCase());
if (!camp) { console.error(`Unknown campaign "${args.campaign}"`); process.exit(1); }
const m = camp.missions.find((x) => x.name.toLowerCase().includes(args.mission.toLowerCase()));
if (!m) { console.error(`Mission matching "${args.mission}" not found in ${camp.id}`); process.exit(1); }

const eff = getEffectiveMissionUnlocks(camp, m, EMPTY_PROGRESS);
let st = createBattleState(camp, m, eff.unlockedUnits, eff.unlockedTrinkets);
const enemyWeights = args.enemyTier === 'tactical' ? TACTICAL_WEIGHTS : TRAINED_WEIGHTS;

console.log(`\n=== 0-TOKEN AI OBSERVER: ${camp.name} / ${m.name} (${m.difficulty}★, ${m.map.w}×${m.map.h}) ===`);
console.log(`Objective: ${st.objectiveText}`);
console.log(`P0 Roster (${eff.isSkipped ? 'skipped baseline' : 'earned'}): ${st.playerRoster.map((id) => getUnitDef(id).name).join(', ')}`);
console.log(`P0 Equipment (${st.availableEquipment.length}): ${st.availableEquipment.join(', ') || 'none'}\n`);

const summonsByPlayer: Record<number, Record<string, number>> = {};
const kills: Record<string, number> = {};

for (let t = 1; t <= args.turns && st.status === 'playing'; t++) {
  const b0 = st.log.length;
  st = executeAiTurnActions(st, 0, TRAINED_WEIGHTS);
  const p0Logs = st.log.slice(0, Math.max(0, st.log.length - b0)).map((l) => l.text);
  for (const txt of p0Logs) {
    const sm = txt.match(/summoned ([^.]+)\./);
    if (sm) { summonsByPlayer[0] ??= {}; summonsByPlayer[0][sm[1]] = (summonsByPlayer[0][sm[1]] || 0) + 1; }
    const ko = txt.match(/^(.+?) hit (.+?) for \d+ \(KO!/);
    if (ko) kills[`P0 ${ko[1]} -> ${ko[2]}`] = (kills[`P0 ${ko[1]} -> ${ko[2]}`] || 0) + 1;
  }

  let p1Logs: string[] = [];
  if (st.status === 'playing') {
    const b1 = st.log.length;
    st = endPlayerTurn(st, enemyWeights);
    p1Logs = st.log.slice(0, Math.max(0, st.log.length - b1)).map((l) => l.text);
    for (const txt of p1Logs) {
      const sm = txt.match(/summoned ([^.]+)\./);
      if (sm) { summonsByPlayer[1] ??= {}; summonsByPlayer[1][sm[1]] = (summonsByPlayer[1][sm[1]] || 0) + 1; }
      const ko = txt.match(/^(.+?) hit (.+?) for \d+ \(KO!/);
      if (ko) kills[`EN ${ko[1]} -> ${ko[2]}`] = (kills[`EN ${ko[1]} -> ${ko[2]}`] || 0) + 1;
    }
  }

  if (t <= 10 || t % 5 === 0 || st.status !== 'playing') {
    const p0u = st.units.filter((u) => u.hp > 0 && u.owner === 0).length;
    const enu = st.units.filter((u) => u.hp > 0 && u.owner !== 0).length;
    console.log(`T${String(t).padStart(2)} | P0: ${p0u}u (+${getPlayerManaIncome(st, 0)}/t, g=${st.gold[0]}, eq=${st.usedEquipment?.length ?? 0}) | EN: ${enu}u (+${getPlayerManaIncome(st, 1)}/t)`);
    if (p0Logs.length) console.log(`    P0: ${p0Logs.slice(0, 4).join(' ; ')}`);
    const enKey = p1Logs.filter((x) => x.includes('KO!') || x.includes('captured') || x.includes('summoned'));
    if (enKey.length) console.log(`    EN: ${enKey.slice(0, 4).join(' ; ')}`);
  }
}

console.log(`\nOutcome: ${st.status.toUpperCase()} on T${st.turn} | P0 lost=${st.unitsLost}, EN killed=${st.enemiesDefeated}, dmgTaken=${st.damageTaken}`);
console.log('P0 Summons:', summonsByPlayer[0] ?? {});
console.log('EN Summons:', summonsByPlayer[1] ?? {});
const topKills = Object.entries(kills).sort((a, b) => b[1] - a[1]).slice(0, 8);
console.log('Top KOs:', Object.fromEntries(topKills));
