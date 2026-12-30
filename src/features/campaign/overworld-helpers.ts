// Overworld mission graph layout, minimap owner coloring, and reward label helpers.
import { getTrinket } from '@/domain/trinkets';
import type { MissionDef } from '@/domain/types';
import { SPRITE_CATALOG } from '@/shared/assets/sprite-manifest';

export interface NodePos { mission: MissionDef; x: number; y: number; }
export interface EdgeDef { key: string; a: NodePos; b: NodePos; }

const FACTION_COLORS = ['#4ca2ff', '#e04f4f', '#52c46c', '#e6b84c', '#b774f2'] as const;
const ALLIED_NPC_COLOR = '#4fd4e8';

const UNIT_ICON_FALLBACK: Record<number, number> = {
  75: 34,
  81: 4,
  82: 22,
  83: 23,
  84: 12,
  85: 25,
  86: 33,
  87: 8,
  88: 21,
};

export function getUnitPortraitUrl(defId: number): string {
  const mapped = UNIT_ICON_FALLBACK[defId] ?? defId;
  const frame = Math.max(0, Math.min(SPRITE_CATALOG.unitIcons.frames - 1, mapped));
  return SPRITE_CATALOG.unitIcons.frameUrl(frame);
}

export function getEquipmentRewardName(trinketId: number): string | null {
  return getTrinket(trinketId)?.name ?? null;
}

export function getMinimapOwnerColor(owner: number, team?: number[]): string {
  const p0Team = team?.[0] ?? 0;
  const oTeam = team?.[owner] ?? owner;
  if (owner > 0 && oTeam === p0Team) return ALLIED_NPC_COLOR;
  return FACTION_COLORS[owner % FACTION_COLORS.length];
}

export function getBattleFormatBadge(mission: MissionDef): string | null {
  const numPlayers = Math.max(
    mission.map.numPlayers,
    mission.participants.length,
    ...mission.map.units.map((u) => u.o + 1),
  );
  if (numPlayers <= 2) return null;
  const teams = Array.from({ length: numPlayers }, (_, i) => mission.team?.[i] ?? i);
  const p0Team = teams[0];
  const allyCount = teams.filter((t) => t === p0Team).length;
  const enemyTeams = new Set(teams.filter((t) => t !== p0Team));
  if (allyCount > 1) {
    return enemyTeams.size === 1
      ? `${allyCount}v${numPlayers - allyCount} Allied`
      : `${numPlayers}-Way Allied`;
  }
  return `${numPlayers}-Way`;
}

/** Exact percentage centroids from Jagex's 640x480 territory hit-masks (g71_f2, g71_f12, g71_f15). */
const OFFICIAL_OVERWORLD_COORDS: Record<string, Record<number, [number, number]>> = {
  zamorak: {
    0: [49.4, 12.5], 1: [80.8, 26.9], 2: [65.9, 19.2], 3: [53.0, 34.0], 4: [43.3, 27.7],
    5: [73.0, 27.3], 6: [87.2, 28.3], 7: [59.1, 27.5], 8: [37.3, 43.8], 9: [60.9, 45.0],
    10: [49.7, 47.3], 11: [53.8, 60.0], 12: [69.4, 74.4], 13: [78.3, 74.4], 14: [37.7, 68.8],
    15: [58.4, 71.0], 16: [59.8, 84.8],
  },
  saradomin: {
    0: [78.9, 17.5], 1: [80.2, 30.6], 2: [65.0, 46.5], 3: [54.5, 36.3], 4: [44.4, 38.5],
    5: [82.2, 45.4], 6: [90.8, 46.5], 7: [74.2, 48.8], 8: [64.4, 33.5], 9: [54.8, 50.8],
    10: [44.5, 49.0], 11: [36.3, 55.0], 12: [65.0, 59.4], 13: [53.1, 59.4], 14: [79.2, 67.1],
    15: [70.9, 63.5], 16: [49.2, 72.3], 17: [56.7, 71.7], 18: [71.4, 72.3], 19: [74.2, 82.5],
    20: [65.6, 85.8],
  },
  guthix: {
    0: [39.8, 55.2], 1: [36.7, 44.2], 2: [39.5, 83.1], 3: [73.6, 17.5], 4: [41.1, 68.5],
    5: [38.3, 32.3], 6: [58.4, 83.1], 7: [82.8, 84.6], 8: [86.4, 21.0], 9: [54.8, 67.3],
    10: [45.8, 43.5], 11: [54.1, 53.8], 12: [84.8, 34.8], 13: [68.9, 68.3], 14: [63.0, 40.4],
    15: [80.5, 67.3], 16: [92.5, 50.6], 17: [68.6, 50.4], 18: [62.8, 25.8], 19: [91.9, 69.0],
    20: [73.4, 32.9], 21: [80.6, 53.5],
  },
  bandos: {
    0: [61.0, 21.5], 1: [51.5, 38.5], 2: [44.5, 46.0], 3: [68.5, 43.0],
    4: [77.0, 53.0], 5: [33.5, 53.5], 6: [37.0, 23.5], 7: [62.0, 36.0],
    8: [77.0, 31.5], 9: [57.0, 51.0], 10: [66.5, 57.5], 11: [58.0, 71.0],
    12: [45.0, 74.5], 13: [36.0, 71.0], 14: [47.5, 60.0], 15: [75.0, 70.5],
    16: [86.0, 81.5],
  },
};

export function computeMapGraph(missions: MissionDef[], campaignId?: string): { nodes: NodePos[]; edges: EdgeDef[] } {
  if (missions.length === 0) return { nodes: [], edges: [] };
  const ids = new Set(missions.map((m) => m.id));
  const adj = new Map<number, Set<number>>(missions.map((m) => [m.id, new Set()]));
  for (const m of missions) {
    for (const nId of m.neighbors) {
      if (ids.has(nId) && nId !== m.id) { adj.get(m.id)?.add(nId); adj.get(nId)?.add(m.id); }
    }
  }
  const edgeIds: [number, number][] = [];
  for (const m of missions) for (const nId of adj.get(m.id) ?? []) if (nId > m.id) edgeIds.push([m.id, nId]);

  const officialCoords = campaignId ? OFFICIAL_OVERWORLD_COORDS[campaignId] : undefined;
  if (officialCoords && missions.every((m) => officialCoords[m.id] !== undefined)) {
    const nodes = missions.map((m) => ({ mission: m, x: officialCoords[m.id][0], y: officialCoords[m.id][1] }));
    const nodeMap = new Map(nodes.map((n) => [n.mission.id, n]));
    const edges = edgeIds.map(([aId, bId]) => ({ key: `${aId}-${bId}`, a: nodeMap.get(aId)!, b: nodeMap.get(bId)! }));
    return { nodes, edges };
  }
  const roots = missions.filter((m) => m.neighbors.length === 0);
  const queue = (roots.length > 0 ? roots : [missions[0]]).map((m) => m.id);
  const depth = new Map<number, number>(queue.map((id) => [id, 0]));
  for (let i = 0; i < queue.length; i++) {
    const d = depth.get(queue[i]) ?? 0;
    for (const nxt of adj.get(queue[i]) ?? []) {
      if (!depth.has(nxt)) { depth.set(nxt, d + 1); queue.push(nxt); }
    }
  }
  const maxD = Math.max(1, ...missions.map((m) => depth.get(m.id) ?? m.difficulty));
  const tiers = new Map<number, MissionDef[]>();
  for (const m of missions) {
    const d = depth.get(m.id) ?? m.difficulty;
    tiers.set(d, [...(tiers.get(d) ?? []), m]);
  }
  const pos = new Map<number, { x: number; y: number }>();
  for (const [d, list] of tiers) {
    const baseX = missions.length === 1 ? 50 : 12 + (d / maxD) * 76;
    list.forEach((m, idx) => pos.set(m.id, {
      x: baseX + ((m.id * 7) % 5) - 2,
      y: 16 + ((idx + 0.5) / list.length) * 68 + ((m.id * 11) % 5) - 2,
    }));
  }
  for (let iter = 0; iter < 65; iter++) {
    for (let i = 0; i < missions.length; i++) {
      const pa = pos.get(missions[i].id)!;
      for (let j = i + 1; j < missions.length; j++) {
        const pb = pos.get(missions[j].id)!;
        const dx = pb.x - pa.x || 0.4, dy = pb.y - pa.y || 0.4, dist = Math.hypot(dx, dy) || 0.1;
        const push = dist < 15 ? (15 - dist) * 0.28 : 16 / (dist * dist);
        pa.x -= (dx / dist) * push; pa.y -= (dy / dist) * push;
        pb.x += (dx / dist) * push; pb.y += (dy / dist) * push;
      }
    }
    for (const [aId, bId] of edgeIds) {
      const pa = pos.get(aId)!, pb = pos.get(bId)!;
      const dx = pb.x - pa.x, dy = pb.y - pa.y, dist = Math.hypot(dx, dy) || 0.1, pull = (dist - 18) * 0.05;
      pa.x += (dx / dist) * pull; pa.y += (dy / dist) * pull;
      pb.x -= (dx / dist) * pull; pb.y -= (dy / dist) * pull;
    }
    for (const p of pos.values()) { p.x = Math.max(9, Math.min(91, p.x)); p.y = Math.max(14, Math.min(84, p.y)); }
  }
  const nodes = missions.map((m) => ({ mission: m, ...pos.get(m.id)! }));
  const nodeMap = new Map(nodes.map((n) => [n.mission.id, n]));
  const edges = edgeIds.map(([aId, bId]) => ({ key: `${aId}-${bId}`, a: nodeMap.get(aId)!, b: nodeMap.get(bId)! }));
  return { nodes, edges };
}
