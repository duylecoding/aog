import fs from 'node:fs';
import path from 'node:path';
import { readZipEntries } from './binary/zip.js';
import { decompressJS5, splitGroup, parseRefTable } from './binary/js5.js';
import { parseCampaign, parseAOGMap } from './binary/aog-format.js';
import { buildBandosCampaign } from './campaign/bandos-campaign.js';
import { validateMap } from './map-builder/map-validator.js';
import { extractSprites } from './extract-sprites.js';

const DEFAULT_JAR = 'C:\\Users\\duyle\\Downloads\\fo_armiesofgielinor\\plugins\\fo_armiesofgielinor.jar';

function compactMap(map) {
  const terrain = new Array(map.tiles.length);
  const owners = [];
  const mods = [];
  const units = [];

  for (let i = 0; i < map.tiles.length; i++) {
    const t = map.tiles[i];
    const x = i % map.w;
    const y = Math.floor(i / map.w);
    terrain[i] = t.type ?? 0;
    if (t.own !== undefined && t.own >= 0) {
      owners.push([x, y, t.own]);
    }
    if (t.mod) {
      mods.push({ x, y, ...t.mod });
    }
    if (t.unit) {
      units.push({
        ...t.unit,
        x: t.unit.x ?? x,
        y: t.unit.y ?? y,
      });
    }
  }

  return {
    w: map.w,
    h: map.h,
    theme: map.them ?? 0,
    numPlayers: Math.max(2, (map.nump ?? 1) + 1),
    terrain,
    owners,
    mods,
    units,
  };
}

function extractOfficialCampaign(byName, archiveId, groupIndex, slug, order) {
  const hex = archiveId.toString(16).toUpperCase().padStart(2, '0');
  const ref = parseRefTable(decompressJS5(byName.get(`res_FF_00${hex}.dat`)));
  const gid = ref.groupIds[groupIndex];
  const ghex = gid.toString(16).toUpperCase().padStart(4, '0');
  const files = splitGroup(decompressJS5(byName.get(`res_${hex}_${ghex}.dat`)), ref.fileCounts[groupIndex]);
  const fids = ref.fileIds[groupIndex];

  let campaign = null;
  const mapsByFileId = new Map();
  const mapsBySeq = [];

  for (let i = 0; i < files.length; i++) {
    const f = files[i];
    if (f.subarray(0, 3).toString('ascii') === 'AOG') {
      const parsed = parseAOGMap(f);
      mapsByFileId.set(fids[i], parsed);
      mapsBySeq.push(parsed);
    } else {
      campaign = parseCampaign(f);
    }
  }
  if (!campaign) throw new Error(`Campaign descriptor not found in 0x${hex} group ${gid}`);

  const missions = campaign.missions.map((m, idx) => {
    const rawMap = mapsByFileId.get(m.mid) || mapsBySeq[idx];
    if (!rawMap) throw new Error(`Missing map mid=${m.mid} in ${campaign.name}`);
    return {
      id: m.id,
      mid: m.mid,
      name: m.name || `Mission ${m.id + 1}`,
      desc: m.dsc || '',
      difficulty: m.df ?? 1,
      w: rawMap.w,
      h: rawMap.h,
      theme: m.mpt ?? rawMap.them ?? 0,
      neighbors: m.ngb ?? [],
      participants: m.ptc ?? [-1, 0],
      team: m.team ?? [],
      rewards: m.rwd ?? [],
      trinket: m.tr ?? -1,
      flags: m.flg ?? 0,
      goldTurnTarget: m.gt ?? 15,
      goldDamageTarget: m.gd ?? 80,
      map: compactMap(rawMap),
    };
  });

  return {
    id: slug,
    order,
    official: true,
    name: campaign.name,
    godId: campaign.godId,
    leader: campaign.leader,
    desc: campaign.desc,
    startingUnits: campaign.startingUnits || [],
    factions: campaign.factions.filter(Boolean).map((f) => ({
      id: f.id,
      name: f.name,
      units: f.units || [],
    })),
    missions,
  };
}

function buildWrathOfBandos(order) {
  const { campaign, entries } = buildBandosCampaign();
  const missions = entries.map(({ meta, map }) => {
    const check = validateMap(map, meta);
    if (!check.valid) throw new Error(`Bandos map "${meta.name}" invalid: ${check.errors.join('; ')}`);
    return {
      id: meta.id,
      mid: meta.mid,
      name: meta.name,
      desc: meta.dsc || '',
      difficulty: meta.df ?? 1,
      w: map.w,
      h: map.h,
      theme: meta.mpt ?? map.them ?? 0,
      neighbors: meta.ngb ?? [],
      participants: meta.ptc ?? [-1, 0],
      team: meta.team ?? [],
      rewards: meta.rwd ?? [],
      trinket: meta.tr ?? -1,
      flags: meta.flg ?? 0,
      goldTurnTarget: meta.gt ?? 15,
      goldDamageTarget: meta.gd ?? 100,
      map: compactMap(map),
    };
  });

  return {
    id: 'bandos',
    order,
    official: false,
    name: campaign.name,
    godId: campaign.godId,
    leader: campaign.leader,
    desc: campaign.desc,
    startingUnits: campaign.startingUnits || [],
    factions: campaign.factions.filter(Boolean).map((f) => ({
      id: f.id,
      name: f.name,
      units: f.units || [],
    })),
    missions,
  };
}

function extractImages(byName, outAssetsDir) {
  fs.mkdirSync(outAssetsDir, { recursive: true });
  let count = 0;

  // Archive 0x15: official JPEG backgrounds / parchment maps
  const ref15Raw = byName.get('res_FF_0015.dat');
  if (ref15Raw) {
    const ref15 = parseRefTable(decompressJS5(ref15Raw));
    const files15 = splitGroup(decompressJS5(byName.get('res_15_0000.dat')), ref15.fileCounts[0]);
    for (let i = 0; i < files15.length; i++) {
      const f = files15[i];
      if (f[0] === 0xFF && f[1] === 0xD8) {
        fs.writeFileSync(path.join(outAssetsDir, `bg_${ref15.fileIds[0][i]}.jpg`), f);
        count++;
      }
    }
  }

  // Archive 0x18: official GIF banners
  const ref18Raw = byName.get('res_FF_0018.dat');
  if (ref18Raw) {
    const ref18 = parseRefTable(decompressJS5(ref18Raw));
    for (let i = 0; i < ref18.groupIds.length; i++) {
      const gid = ref18.groupIds[i];
      const ghex = gid.toString(16).toUpperCase().padStart(4, '0');
      const raw = byName.get(`res_18_${ghex}.dat`);
      if (!raw) continue;
      const files = splitGroup(decompressJS5(raw), ref18.fileCounts[i]);
      if (files[0] && files[0].subarray(0, 3).toString('ascii') === 'GIF') {
        fs.writeFileSync(path.join(outAssetsDir, `banner_${gid}.gif`), files[0]);
        count++;
      }
    }
  }
  return count;
}

export function extractAll(jarPath = DEFAULT_JAR, outRoot = path.resolve('public')) {
  const dataDir = path.join(outRoot, 'data');
  const assetsDir = path.join(outRoot, 'assets');
  fs.mkdirSync(dataDir, { recursive: true });

  const campaigns = [];
  let imgCount = 0;
  let spriteCount = 0;

  if (fs.existsSync(jarPath)) {
    const entries = readZipEntries(fs.readFileSync(jarPath));
    const byName = new Map(entries.map((e) => [e.name.split('/').pop(), e.data]));
    campaigns.push(extractOfficialCampaign(byName, 0x16, 0, 'zamorak', 0));
    campaigns.push(extractOfficialCampaign(byName, 0x17, 0, 'saradomin', 1));
    campaigns.push(extractOfficialCampaign(byName, 0x17, 1, 'guthix', 2));
    imgCount = extractImages(byName, assetsDir);
    spriteCount = extractSprites(byName, path.join(assetsDir, 'sprites')).totalFrames;
  } else {
    console.warn(`Base JAR not found at ${jarPath}; generating Wrath of Bandos only.`);
  }

  campaigns.push(buildWrathOfBandos(campaigns.length));

  const index = campaigns.map((c) => ({
    id: c.id,
    order: c.order,
    official: c.official,
    name: c.name,
    godId: c.godId,
    leader: c.leader,
    desc: c.desc,
    missionCount: c.missions.length,
    startingUnits: c.startingUnits,
  }));

  fs.writeFileSync(path.join(dataDir, 'campaigns-index.json'), JSON.stringify(index, null, 2));
  for (const c of campaigns) {
    fs.writeFileSync(path.join(dataDir, `campaign-${c.id}.json`), JSON.stringify(c));
  }

  const totalMissions = campaigns.reduce((sum, c) => sum + c.missions.length, 0);
  console.log(`Extracted ${campaigns.length} campaigns (${totalMissions} missions) + ${imgCount} authentic images + ${spriteCount} sprites into ${outRoot}`);
  return { campaigns, totalMissions, imgCount, spriteCount };
}

if (import.meta.url === `file:///${process.argv[1].replace(/\\/g, '/')}`) {
  extractAll(process.argv[2] || process.env.AOG_JAR || DEFAULT_JAR);
}
