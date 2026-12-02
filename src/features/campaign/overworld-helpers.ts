import { getTrinket } from '@/domain/trinkets';
import type { MissionDef } from '@/domain/types';
import { SPRITE_CATALOG } from '@/shared/assets/sprite-manifest';

export interface NodePos { mission: MissionDef; x: number; y: number; }
export interface EdgeDef { key: string; a: NodePos; b: NodePos; }

export const FACTION_COLORS = ['#4ca2ff', '#e04f4f', '#52c46c', '#e6b84c', '#b774f2'] as const;
export const ALLIED_NPC_COLOR = '#4fd4e8';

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

export function computeMapGraph(missions: MissionDef[]): { nodes: NodePos[]; edges: EdgeDef[] } {
  if (missions.length === 0) return { nodes: [], edges: [] };
  const ids = new Set(missions.map((m) => m.id));
  const adj = new Map<number, Set<number>>(missions.map((m) => [m.id, new Set()]));
  for (const m of missions) {
    for (const nId of m.neighbors) {
      if (ids.has(nId) && nId !== m.id) { adj.get(m.id)?.add(nId); adj.get(nId)?.add(m.id); }
    }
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
  const edgeIds: [number, number][] = [];
  for (const m of missions) for (const nId of adj.get(m.id) ?? []) if (nId > m.id) edgeIds.push([m.id, nId]);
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
