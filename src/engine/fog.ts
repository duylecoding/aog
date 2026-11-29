import { TERRAIN } from '../data/terrain';
import { getUnitDef } from '../data/units';
import type { BattleState } from '../types/game';

function revealCircle(
  vis: Uint8Array,
  w: number,
  h: number,
  cx: number,
  cy: number,
  radius: number,
): void {
  const minX = Math.max(0, cx - radius);
  const maxX = Math.min(w - 1, cx + radius);
  const minY = Math.max(0, cy - radius);
  const maxY = Math.min(h - 1, cy + radius);

  for (let y = minY; y <= maxY; y++) {
    const dy = Math.abs(y - cy);
    for (let x = minX; x <= maxX; x++) {
      if (Math.abs(x - cx) + dy <= radius) {
        vis[y * w + x] = 1;
      }
    }
  }
}

/**
 * Computes Fog of War visibility for `viewerTeam` (defaults to Player 0's team).
 * Returns a Uint8Array of length w * h where 1 = visible and 0 = shrouded.
 */
export function computeVisibility(state: BattleState, viewerTeam?: number): Uint8Array {
  const targetTeam = viewerTeam ?? (state.teams?.[0] ?? 0);
  const vis = new Uint8Array(state.w * state.h);

  for (const unit of state.units) {
    if (unit.hp <= 0) continue;
    if ((state.teams?.[unit.owner] ?? unit.owner) !== targetTeam) continue;
    const def = getUnitDef(unit.defId);
    const tile = state.terrain[unit.y * state.w + unit.x];
    const elevationBonus = tile === TERRAIN.TOWER || tile === TERRAIN.MOUNTAIN ? 2 : 0;
    revealCircle(vis, state.w, state.h, unit.x, unit.y, def.vision + elevationBonus);
  }

  for (let i = 0; i < state.owners.length; i++) {
    const owner = state.owners[i];
    if (owner < 0) continue;
    if ((state.teams?.[owner] ?? owner) !== targetTeam) continue;
    const x = i % state.w;
    const y = Math.floor(i / state.w);
    revealCircle(vis, state.w, state.h, x, y, 3);
  }

  return vis;
}

export function isTileVisible(vis: Uint8Array, w: number, x: number, y: number): boolean {
  return vis[y * w + x] === 1;
}
