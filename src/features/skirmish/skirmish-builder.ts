// Skirmish battle map builder for custom armies and multi-faction game modes.
import { PLAYABLE_GOD_IDS, UNIT_ID } from '@/domain/constants';
import { getGodInfo } from '@/domain/gods';
import { getMoveCost, TERRAIN } from '@/domain/terrain';
import { getTrinket } from '@/domain/trinkets';
import type { CampaignData, FactionDef, GodId, MapUnitSeed, MissionDef } from '@/domain/types';
import { canUnitCapture, getUnitDef } from '@/domain/units';
import type { CustomArmyConfig } from '@/shared/storage/profile';

export type SkirmishBattleMode = 'standard' | '3way' | '4way' | '2v2';

interface GodRosterSpec { squad: [number, number, number, number]; fullRoster: number[]; }

const GOD_ROSTERS: Record<number, GodRosterSpec> = {
  0: { squad: [0, 8, 16, 10], fullRoster: [0, 3, 8, 9, 10, 12, 16, 11, 13, 15, 14, 17, 18] },
  1: { squad: [0, 19, 25, 21], fullRoster: [0, 3, 19, 20, 21, 23, 25, 22, 26, 24, 28, 29] },
  2: { squad: [0, 31, 36, 32], fullRoster: [0, 3, 31, 32, 30, 33, 36, 34, 38, 35, 37, 40] },
  3: { squad: [0, 42, 48, 47], fullRoster: [0, 3, 42, 41, 46, 47, 48, 43, 44, 49, 50, 51] },
  4: { squad: [0, 52, 57, 53], fullRoster: [0, 3, 52, 53, 54, 55, 57, 58, 59, 60, 61, 62] },
  5: { squad: [0, 68, 67, 64], fullRoster: [0, 3, 64, 68, 70, 66, 67, 69, 65, 71, 72, 63, 73] },
};

export function getModeSlotCount(mode: SkirmishBattleMode): number {
  return mode === '3way' ? 3 : (mode === '4way' || mode === '2v2') ? 4 : 2;
}

export function getSlotRoleLabel(mode: SkirmishBattleMode, slot: number): string {
  if (slot === 0) return 'Player 1 (You)';
  if (mode === '2v2' && slot === 1) return 'Player 2 (Allied AI)';
  if (mode === '2v2') return `Player ${slot + 1} (Enemy Team)`;
  return `Player ${slot + 1} (Rival AI)`;
}

function getCornerAnchors(mode: SkirmishBattleMode, w: number, h: number): [number, number][] {
  const inset = Math.min(3, Math.max(1, Math.floor(Math.min(w, h) / 6)));
  const bl: [number, number] = [inset, h - 1 - inset];
  const br: [number, number] = [w - 1 - inset, h - 1 - inset];
  const tl: [number, number] = [inset, inset];
  const tr: [number, number] = [w - 1 - inset, inset];
  if (mode === '2v2') return [bl, br, tl, tr];
  if (mode === '4way') return [bl, tr, tl, br];
  return [bl, tr, tl];
}

const IMPASSABLE_LAND = new Set<number>([
  TERRAIN.MOUNTAIN, TERRAIN.RIVER, TERRAIN.SEA, TERRAIN.WALL, TERRAIN.STANDING_STONE,
]);

/** Finds the largest 4-connected component of land-walkable tiles on the map. */
function findLargestWalkableComponent(terrain: number[], w: number, h: number): Set<number> {
  const visited = new Uint8Array(w * h);
  let best: number[] = [];
  for (let i = 0; i < w * h; i++) {
    if (visited[i] || IMPASSABLE_LAND.has(terrain[i])) continue;
    const comp: number[] = [];
    const queue = [i];
    visited[i] = 1;
    for (let qi = 0; qi < queue.length; qi++) {
      const cur = queue[qi];
      comp.push(cur);
      const cx = cur % w;
      const cy = Math.floor(cur / w);
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cx + dx;
        const ny = cy + dy;
        const ni = ny * w + nx;
        if (nx >= 0 && ny >= 0 && nx < w && ny < h && !visited[ni] && !IMPASSABLE_LAND.has(terrain[ni])) {
          visited[ni] = 1;
          queue.push(ni);
        }
      }
    }
    if (comp.length > best.length) best = comp;
  }
  return new Set(best);
}

function snapAnchorsToWalkable(
  rawAnchors: [number, number][], terrain: number[], w: number, h: number, walkable: Set<number>,
): [number, number][] {
  const used = new Set<number>();
  return rawAnchors.map(([ax, ay]) => {
    let bestIdx = -1;
    let bestDist = Infinity;
    for (const idx of walkable) {
      if (used.has(idx)) continue;
      const x = idx % w;
      const y = Math.floor(idx / w);
      const d = (x - ax) * (x - ax) + (y - ay) * (y - ay);
      if (d < bestDist) { bestDist = d; bestIdx = idx; }
    }
    if (bestIdx < 0) {
      for (let i = 0; i < w * h; i++) {
        if (!used.has(i)) { bestIdx = i; terrain[i] = TERRAIN.OPEN; break; }
      }
    }
    used.add(bestIdx);
    return [bestIdx % w, Math.floor(bestIdx / w)];
  });
}

function findRingTile(
  w: number, h: number, ax: number, ay: number, maxR: number,
  accept: (x: number, y: number, idx: number) => boolean,
): [number, number] | null {
  for (let r = 1; r <= maxR; r++) {
    for (let dy = -r; dy <= r; dy++) {
      for (let dx = -r; dx <= r; dx++) {
        if (Math.abs(dx) + Math.abs(dy) !== r) continue;
        const x = ax + dx;
        const y = ay + dy;
        if (x >= 0 && y >= 0 && x < w && y < h && accept(x, y, y * w + x)) return [x, y];
      }
    }
  }
  return null;
}

function findSpawnTile(
  terrain: number[], w: number, h: number, anchorX: number, anchorY: number,
  defId: number, occupied: Set<string>, walkable: Set<number>,
): [number, number] {
  const def = getUnitDef(defId);
  const isNotPortal = (idx: number) => terrain[idx] !== TERRAIN.PORTAL && terrain[idx] !== TERRAIN.TEMP_PORTAL;
  const hit =
    findRingTile(w, h, anchorX, anchorY, Math.max(w, h), (x, y, idx) =>
      walkable.has(idx) && isNotPortal(idx) && !occupied.has(`${x},${y}`) && getMoveCost(def, terrain[idx]) >= 0) ??
    findRingTile(w, h, anchorX, anchorY, w + h, (x, y, idx) =>
      walkable.has(idx) && isNotPortal(idx) && !occupied.has(`${x},${y}`)) ??
    findRingTile(w, h, anchorX, anchorY, w + h, (x, y, idx) => isNotPortal(idx) && !occupied.has(`${x},${y}`));
  if (hit) {
    const idx = hit[1] * w + hit[0];
    if (getMoveCost(def, terrain[idx]) < 0) terrain[idx] = TERRAIN.OPEN;
    occupied.add(`${hit[0]},${hit[1]}`);
    return hit;
  }
  return [anchorX, anchorY];
}
function spawnCustomBatch(
  terrain: number[], w: number, h: number, portal: [number, number, number],
  spawnIds: number[], startIdx: number, rawLen: number, trinketIds: number[], occupied: Set<string>,
): MapUnitSeed[] {
  const walkable = findLargestWalkableComponent(terrain, w, h);
  const out: MapUnitSeed[] = [];
  for (let i = startIdx; i < spawnIds.length; i++) {
    const [ux, uy] = findSpawnTile(terrain, w, h, portal[0], portal[1], spawnIds[i], occupied, walkable);
    const tnk = i < rawLen ? (trinketIds[i] ?? -1) : -1;
    out.push({ c: spawnIds[i], o: 0, str: 0, max: 0, x: ux, y: uy, mf: 0, tag: 0, obj: 0, tnk });
  }
  return out;
}
export function applyCustomArmy(
  camp: CampaignData, mission: MissionDef, army: CustomArmyConfig, multiFaction = mission.map.numPlayers > 2,
): { campaign: CampaignData; mission: MissionDef } {
  const rawIds = army.unitIds;
  const needsCapturer = mission.objective?.kind === 'capture_portal' && rawIds.length > 0 && !rawIds.some(canUnitCapture);
  const spawnIds = needsCapturer ? [...rawIds, UNIT_ID.BARBARIAN] : [...rawIds];
  const uniqueUnits = [...new Set(spawnIds)];
  const god = getGodInfo(army.godId);
  const customCamp: CampaignData = {
    ...camp,
    godId: army.godId as GodId,
    leader: god.name,
    startingUnits: uniqueUnits.length > 0 ? uniqueUnits : camp.startingUnits,
  };
  if (spawnIds.length === 0) return { campaign: customCamp, mission };

  const { w, h } = mission.map;
  const terrain = [...mission.map.terrain];
  const p0Portal = mission.map.owners.find(([x, y, own]) => own === 0 && terrain[y * w + x] === TERRAIN.PORTAL);
  const occupied = new Set<string>();
  for (const [ox, oy] of mission.map.owners) {
    if (terrain[oy * w + ox] === TERRAIN.PORTAL) occupied.add(`${ox},${oy}`);
  }

  const itemTrinkets = army.trinketIds.filter((id) => getTrinket(id)?.category === 'item');
  if (multiFaction && p0Portal) {
    const otherUnits = mission.map.units.filter((u) => u.o !== 0);
    for (const u of otherUnits) occupied.add(`${u.x},${u.y}`);
    const p0Units = spawnCustomBatch(terrain, w, h, p0Portal, spawnIds, 0, rawIds.length, itemTrinkets, occupied);
    return { campaign: customCamp, mission: { ...mission, map: { ...mission.map, terrain, units: [...p0Units, ...otherUnits] } } };
  }

  let p0Idx = 0;
  const units = mission.map.units.map((u) => {
    if (u.o !== 0) { occupied.add(`${u.x},${u.y}`); return u; }
    const tile = terrain[u.y * w + u.x] ?? 0;
    const candidate = spawnIds[p0Idx % spawnIds.length];
    const nextDefId = getMoveCost(getUnitDef(candidate), tile) >= 0 ? candidate : u.c;
    const tnk = p0Idx < itemTrinkets.length ? (itemTrinkets[p0Idx] ?? u.tnk) : u.tnk;
    p0Idx++;
    occupied.add(`${u.x},${u.y}`);
    return { ...u, c: nextDefId, str: 0, max: 0, tnk, nm: nextDefId === u.c ? u.nm : undefined };
  });
  if (p0Portal && p0Idx < spawnIds.length) {
    units.push(...spawnCustomBatch(terrain, w, h, p0Portal, spawnIds, p0Idx, rawIds.length, itemTrinkets, occupied));
  }
  return { campaign: customCamp, mission: { ...mission, map: { ...mission.map, terrain, units } } };
}

export function buildMultiFactionSkirmish(
  baseCamp: CampaignData, baseMission: MissionDef, mode: Exclude<SkirmishBattleMode, 'standard'>, slotGods: GodId[],
): { campaign: CampaignData; mission: MissionDef } {
  const slotCount = getModeSlotCount(mode);
  const { w, h } = baseMission.map;
  const terrain = [...baseMission.map.terrain];
  for (let i = 0; i < terrain.length; i++) {
    if (terrain[i] === TERRAIN.PORTAL) terrain[i] = TERRAIN.OPEN;
  }
  const walkable = findLargestWalkableComponent(terrain, w, h);
  const anchors = snapAnchorsToWalkable(getCornerAnchors(mode, w, h), terrain, w, h, walkable);
  const occupied = new Set<string>();
  const owners: [number, number, number][] = [];
  const units: MapUnitSeed[] = [];
  const factions: FactionDef[] = [...baseCamp.factions];
  const participants: number[] = [-1];

  for (let p = 0; p < slotCount; p++) {
    const [px, py] = anchors[p];
    terrain[py * w + px] = TERRAIN.PORTAL; owners.push([px, py, p]); occupied.add(`${px},${py}`);
  }
  for (let p = 0; p < slotCount; p++) {
    const gid = slotGods[p] ?? PLAYABLE_GOD_IDS[p % PLAYABLE_GOD_IDS.length];
    const [px, py] = anchors[p];
    const spec = GOD_ROSTERS[gid] ?? GOD_ROSTERS[0];
    for (const defId of spec.squad) {
      const [ux, uy] = findSpawnTile(terrain, w, h, px, py, defId, occupied, walkable);
      units.push({ c: defId, o: p, str: 0, max: 0, x: ux, y: uy, mf: 0, tag: 0, obj: 0, tnk: -1 });
    }
    if (p > 0) {
      const facId = 9000 + p;
      const god = getGodInfo(gid);
      factions.push({ id: facId, name: mode === '2v2' && p === 1 ? `${god.name} (Ally)` : god.name, units: spec.fullRoster });
      participants.push(facId);
    }
  }

  const p0GodId = slotGods[0] ?? 0;
  const p0God = getGodInfo(p0GodId);
  const p0Spec = GOD_ROSTERS[p0GodId] ?? GOD_ROSTERS[0];
  const team = mode === '2v2' ? [0, 0, 1, 1] : Array.from({ length: slotCount }, (_, i) => i);
  const campaign: CampaignData = { ...baseCamp, godId: p0GodId, leader: p0God.name, startingUnits: p0Spec.fullRoster, factions };
  const mission: MissionDef = {
    ...baseMission, flags: 0, participants, team, objective: { kind: 'capture_portal' },
    map: { ...baseMission.map, numPlayers: slotCount, terrain, owners, units },
  };
  return { campaign, mission };
}
