import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { TERRAIN } from '@/domain/terrain';
import { createBattleState, selectTile } from '@/features/battle/engine';
import { computeWalkingGrid, coordKey, manhattan, reconstructPath } from '@/features/battle/engine';
import type { CampaignData } from '@/domain/types';

function loadBandos(): CampaignData {
  const raw = fs.readFileSync(path.resolve('public/data/campaign-bandos.json'), 'utf8');
  return JSON.parse(raw) as CampaignData;
}

describe('Walking Grid & Pathfinding', () => {
  it('spawns walking grid directly around the clicked unit own coordinates on Tribal Reckoning', () => {
    const camp = loadBandos();
    const tribal = camp.missions.find((m) => m.name === 'Tribal Reckoning')!;
    const state = createBattleState(camp, tribal);

    const hob = state.units.find((u) => u.owner === 0 && u.defId === 57)!;
    expect(hob.x).toBeGreaterThan(0);
    expect(hob.y).toBeGreaterThan(10);

    const selected = selectTile(state, hob.x, hob.y);
    expect(selected.selectedUid).toBe(hob.uid);

    const grid = computeWalkingGrid(selected, hob);
    expect(grid.costs.size).toBeGreaterThan(10);

    // Every tile in the walking grid must be within speed range of the unit's OWN position, NOT (0,0)!
    for (const key of grid.costs.keys()) {
      const [x, y] = key.split(',').map(Number);
      expect(manhattan(hob.x, hob.y, x, y)).toBeLessThanOrEqual(8);
      expect(manhattan(hob.x, hob.y, x, y)).toBeGreaterThan(0);
    }
    expect(grid.costs.has(coordKey(0, 0))).toBe(false);
    expect(grid.costs.has(coordKey(hob.x, hob.y))).toBe(false);

    // Reconstructed path starts at unit position and ends at destination
    const [destKey] = [...grid.costs.keys()];
    const [dx, dy] = destKey.split(',').map(Number);
    const route = reconstructPath(grid, dx, dy);
    expect(route[0]).toEqual({ x: hob.x, y: hob.y });
    expect(route[route.length - 1]).toEqual({ x: dx, y: dy });
  });

  it('blocks impassable rivers for ground melee units while allowing bridges', () => {
    const camp = loadBandos();
    const tribal = camp.missions.find((m) => m.name === 'Tribal Reckoning')!;
    const state = createBattleState(camp, tribal);

    // Place Hobgoblin right beside river at (5, 11) — bridge is at (5, 10), river at (4, 10)
    const hob = state.units.find((u) => u.owner === 0 && u.defId === 57)!;
    const positioned = {
      ...state,
      units: state.units.map((u) => (u.uid === hob.uid ? { ...u, x: 5, y: 11 } : u)),
    };
    const updatedHob = positioned.units.find((u) => u.uid === hob.uid)!;
    expect(positioned.terrain[10 * positioned.w + 5]).toBe(TERRAIN.BRIDGE);
    expect(positioned.terrain[10 * positioned.w + 4]).toBe(TERRAIN.RIVER);

    const grid = computeWalkingGrid(positioned, updatedHob);
    expect(grid.costs.has(coordKey(5, 10))).toBe(true);  // bridge walkable
    expect(grid.costs.has(coordKey(4, 10))).toBe(false); // river blocked
  });
});
