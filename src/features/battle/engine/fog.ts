import { TERRAIN } from '@/domain/terrain';
import type { BattleState } from '@/domain/types';
import { getUnitDef } from '@/domain/units';
import { areAllies } from './grid';

/**
 * Computes per-tile visibility (1 = visible, 0 = shrouded in fog) for `viewerTeam`.
 * Watchtowers grant +2 bonus vision; owned structures also reveal nearby tiles.
 */
export function computeVisibility(state: BattleState, viewerTeam = state.teams?.[0] ?? 0): Uint8Array {
  const vis = new Uint8Array(state.w * state.h);
  const reveal = (cx: number, cy: number, radius: number) => {
    const minY = Math.max(0, cy - radius);
    const maxY = Math.min(state.h - 1, cy + radius);
    const minX = Math.max(0, cx - radius);
    const maxX = Math.min(state.w - 1, cx + radius);
    for (let y = minY; y <= maxY; y++) {
      const dy = Math.abs(y - cy);
      for (let x = minX; x <= maxX; x++) {
        if (Math.abs(x - cx) + dy <= radius) vis[y * state.w + x] = 1;
      }
    }
  };

  for (const u of state.units) {
    if (u.hp <= 0 || !areAllies(state, u.owner, viewerTeam)) continue;
    const def = getUnitDef(u.defId);
    const onTower = state.terrain[u.y * state.w + u.x] === TERRAIN.TOWER;
    reveal(u.x, u.y, Math.max(2, def.vision + (onTower ? 2 : 0)));
  }

  for (let i = 0; i < state.terrain.length; i++) {
    if (state.owners[i] < 0 || !areAllies(state, state.owners[i], viewerTeam)) continue;
    const t = state.terrain[i];
    const r = t === TERRAIN.TOWER ? 5 : t === TERRAIN.PORTAL || t === TERRAIN.TEMPLE ? 4 : 3;
    reveal(i % state.w, Math.floor(i / state.w), r);
  }
  return vis;
}
