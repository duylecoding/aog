import { GODS, UNIT } from '../data/units.js';
import { BANDOS_FACTIONS } from './factions.js';
import { buildAct1Missions } from './act1-missions.js';
import { buildAct2Missions } from './act2-missions.js';
import { buildAct3Missions } from './act3-missions.js';

/**
 * Builds the complete 17-mission "Wrath of Bandos" campaign descriptor + maps.
 */
export function buildBandosCampaign() {
  const entries = [
    ...buildAct1Missions(),
    ...buildAct2Missions(),
    ...buildAct3Missions(),
  ];

  // Sort maps by mid (0..16) for clean JS5 subfile indexing
  const mapsByMid = new Map();
  for (const e of entries) {
    if (mapsByMid.has(e.meta.mid)) throw new Error(`Duplicate mission mid ${e.meta.mid}`);
    mapsByMid.set(e.meta.mid, e.map);
  }

  const campaign = {
    name: 'Wrath of Bandos',
    godId: GODS.BANDOS,
    leader: 'General Graardor',
    desc: 'The Big High War God calls his legions! Unite the tribes, conquer RuneScape\'s fiercest monsters, and claim the Seat of War.',
    startingUnits: [UNIT.GOBLIN, UNIT.HOBGOBLIN, UNIT.GOBLIN_PRIEST, UNIT.BARBARIAN],
    factions: BANDOS_FACTIONS,
    items: [],
    missions: entries.map(e => e.meta),
  };

  return { campaign, entries, mapsByMid };
}
