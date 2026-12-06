import fs from 'node:fs';
import path from 'node:path';
import { buildBandosCampaign } from './bandos-campaign.js';
import { TERRAIN } from '../data/terrain.js';
import { UNITS, ROLES } from '../data/units.js';

const { campaign, entries } = buildBandosCampaign();

const AMPHIBIOUS_FLAG = 4096;
const EARTHSHAKER_ABILITY = 12;

const errors = [];
const missionsJson = [];

for (const { meta, map } of entries) {
  const numPlayers = Math.max(2, map.nump || 2, (meta.ptc || []).length);
  const terrain = map.tiles.map((t) => t.type);
  const owners = [];
  const mods = [];
  const units = [];

  for (let i = 0; i < map.tiles.length; i++) {
    const x = i % map.w;
    const y = Math.floor(i / map.w);
    const tile = map.tiles[i];
    if (tile.own >= 0) owners.push([x, y, tile.own]);
    if (tile.mod) {
      mods.push({
        x,
        y,
        name: tile.mod.name || '',
        mf: tile.mod.mf ?? 0,
        ownr: tile.mod.ownr ?? 0,
        tag: tile.mod.tag ?? 0,
        god: tile.mod.god ?? -1,
      });
    }
    if (tile.unit) {
      const u = tile.unit;
      units.push(u);
      const def = UNITS[u.c];
      if (!def) {
        errors.push(`[${meta.name}] Unknown unit id ${u.c} at (${x},${y})`);
        continue;
      }
      // Validate no unit blocks a Portal at mission start
      if (tile.type === TERRAIN.PORTAL) {
        errors.push(`[${meta.name}] Unit ${def.name} placed on Portal at (${x},${y})`);
      }
      // Validate passability for unit role
      const isFlyer = def.role === ROLES.FLYING;
      const isAmphib = (def.flags & AMPHIBIOUS_FLAG) !== 0;
      const isOurg = def.abilityId === EARTHSHAKER_ABILITY;
      if (tile.type === TERRAIN.WALL && !isFlyer) {
        errors.push(`[${meta.name}] Non-flyer ${def.name} on Wall at (${x},${y})`);
      }
      if (tile.type === TERRAIN.MOUNTAIN && !isFlyer && !isOurg) {
        errors.push(`[${meta.name}] Non-flyer ${def.name} on Mountain at (${x},${y})`);
      }
      if ((tile.type === TERRAIN.SEA || tile.type === TERRAIN.RIVER) && !isFlyer && !isAmphib && def.role !== ROLES.TITAN) {
        errors.push(`[${meta.name}] Non-amphibious ${def.name} on Water at (${x},${y})`);
      }
    }
  }

  // Validate trinket reward & objective consistency
  if (typeof meta.tr !== 'number' || meta.tr < 0) {
    errors.push(`[${meta.name}] Missing or invalid trinket reward (${meta.tr})`);
  }
  const obj = meta.objective || { kind: 'capture_portal' };
  if (obj.kind === 'capture_portal') {
    const enemyPortals = owners.filter(([x, y, o]) => o > 0 && terrain[y * map.w + x] === TERRAIN.PORTAL);
    if (enemyPortals.length === 0) {
      errors.push(`[${meta.name}] capture_portal mission has 0 enemy portals`);
    }
  } else if (obj.kind === 'defeat_boss') {
    const bosses = units.filter((u) => u.o > 0 && (u.mf & 1) !== 0);
    if (bosses.length === 0) {
      errors.push(`[${meta.name}] defeat_boss mission has 0 enemy objective bosses`);
    }
  } else if (obj.kind === 'capture_structures') {
    const matching = terrain.filter((t) => t === obj.terrain).length;
    if (matching < obj.count) {
      errors.push(`[${meta.name}] capture_structures needs ${obj.count} of terrain ${obj.terrain}, found ${matching}`);
    }
  }

  missionsJson.push({
    id: meta.id,
    mid: meta.mid,
    name: meta.name,
    desc: meta.dsc,
    difficulty: meta.df,
    w: map.w,
    h: map.h,
    theme: map.them,
    neighbors: meta.ngb || [],
    participants: meta.ptc || [-1, 0],
    team: meta.team || [],
    rewards: meta.rwd || [],
    trinket: meta.tr ?? -1,
    flags: meta.flg ?? 0,
    goldTurnTarget: meta.gt ?? 20,
    goldDamageTarget: meta.gd ?? 300,
    objective: obj,
    map: {
      w: map.w,
      h: map.h,
      theme: map.them,
      numPlayers,
      terrain,
      owners,
      mods,
      units,
    },
  });
}

if (errors.length > 0) {
  console.error('Campaign validation FAILED:\n' + errors.map((e) => '  - ' + e).join('\n'));
  process.exit(1);
}

const output = {
  id: 'bandos',
  order: 3,
  official: false,
  name: campaign.name,
  godId: campaign.godId,
  leader: campaign.leader,
  desc: campaign.desc,
  startingUnits: campaign.startingUnits,
  factions: campaign.factions.map((f) => ({
    id: f.id,
    name: f.name,
    units: f.units,
    coatA: f.coatA,
    coatB: f.coatB,
  })),
  missions: missionsJson,
};

const outPath = path.resolve('public/data/campaign-bandos.json');
fs.writeFileSync(outPath, JSON.stringify(output, null, 2) + '\n', 'utf8');

// Print summary stats
let totVil = 0, totWalls = 0, totRoads = 0, totNeutral = 0, totUnits = 0;
for (const m of missionsJson) {
  const mp = m.map;
  const ownSet = new Set(mp.owners.map(([x, y]) => y * mp.w + x));
  mp.terrain.forEach((t, i) => {
    if (t === TERRAIN.VILLAGE) totVil++;
    if (t === TERRAIN.WALL) totWalls++;
    if (t === TERRAIN.TRACK) totRoads++;
    if ([TERRAIN.PORTAL, TERRAIN.VILLAGE, TERRAIN.TOWER, TERRAIN.TEMPLE].includes(t) && !ownSet.has(i)) {
      totNeutral++;
    }
  });
  totUnits += mp.units.length;
}
const n = missionsJson.length;
console.log(`Exported ${n} validated Bandos missions -> ${outPath}`);
console.log(
  `Averages/map -> Villages: ${(totVil / n).toFixed(1)}, Neutral structs: ${(totNeutral / n).toFixed(1)}, Walls: ${(totWalls / n).toFixed(1)}, Roads: ${(totRoads / n).toFixed(1)}, Units: ${(totUnits / n).toFixed(1)}`,
);
