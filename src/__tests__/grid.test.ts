import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { TERRAIN } from '@/domain/terrain';
import { getUnitDef, ROLES } from '@/domain/units';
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

    const meleeUnit = state.units.find((u) => u.owner === 0 && getUnitDef(u.defId).role === ROLES.MELEE)!;
    expect(meleeUnit.x).toBeGreaterThan(0);
    expect(meleeUnit.y).toBeGreaterThan(10);

    const selected = selectTile(state, meleeUnit.x, meleeUnit.y);
    expect(selected.selectedUid).toBe(meleeUnit.uid);

    const grid = computeWalkingGrid(selected, meleeUnit);
    expect(grid.costs.size).toBeGreaterThan(8);

    // Every tile in the walking grid must be within speed range of the unit's OWN position, NOT (0,0)!
    for (const key of grid.costs.keys()) {
      const [x, y] = key.split(',').map(Number);
      expect(manhattan(meleeUnit.x, meleeUnit.y, x, y)).toBeLessThanOrEqual(8);
      expect(manhattan(meleeUnit.x, meleeUnit.y, x, y)).toBeGreaterThan(0);
    }
    expect(grid.costs.has(coordKey(0, 0))).toBe(false);
    expect(grid.costs.has(coordKey(meleeUnit.x, meleeUnit.y))).toBe(false);

    // Reconstructed path starts at unit position and ends at destination
    const [destKey] = [...grid.costs.keys()];
    const [dx, dy] = destKey.split(',').map(Number);
    const route = reconstructPath(grid, dx, dy);
    expect(route[0]).toEqual({ x: meleeUnit.x, y: meleeUnit.y });
    expect(route[route.length - 1]).toEqual({ x: dx, y: dy });
  });

  it('blocks impassable rivers for ground melee units while allowing bridges', () => {
    const camp = loadBandos();
    const tribal = camp.missions.find((m) => m.name === 'Tribal Reckoning')!;
    const state = createBattleState(camp, tribal);

    // Find any Bridge tile on Tribal Reckoning that has a walkable neighbor and an adjacent River tile
    let stand: { x: number; y: number } | null = null;
    let bridge: { x: number; y: number } | null = null;
    let river: { x: number; y: number } | null = null;
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    outer: for (let y = 1; y < state.h - 1; y++) {
      for (let x = 1; x < state.w - 1; x++) {
        if (state.terrain[y * state.w + x] !== TERRAIN.BRIDGE) continue;
        const adjRiver = dirs.map(([dx, dy]) => ({ x: x + dx, y: y + dy }))
          .find((p) => state.terrain[p.y * state.w + p.x] === TERRAIN.RIVER);
        const adjLand = dirs.map(([dx, dy]) => ({ x: x + dx, y: y + dy }))
          .find((p) => (state.terrain[p.y * state.w + p.x] === TERRAIN.OPEN || state.terrain[p.y * state.w + p.x] === TERRAIN.TRACK)
            && !state.units.some((u) => u.hp > 0 && u.x === p.x && u.y === p.y));
        if (adjRiver && adjLand) { bridge = { x, y }; river = adjRiver; stand = adjLand; break outer; }
      }
    }
    expect(stand).not.toBeNull();
    expect(bridge).not.toBeNull();
    expect(river).not.toBeNull();

    const meleeUnit = state.units.find((u) => u.owner === 0 && getUnitDef(u.defId).role === ROLES.MELEE)!;
    const positioned = {
      ...state,
      units: state.units.map((u) => (u.uid === meleeUnit.uid ? { ...u, x: stand!.x, y: stand!.y } : u)),
    };
    const updatedUnit = positioned.units.find((u) => u.uid === meleeUnit.uid)!;

    const grid = computeWalkingGrid(positioned, updatedUnit);
    expect(grid.costs.has(coordKey(bridge!.x, bridge!.y))).toBe(true); // bridge walkable
    expect(grid.costs.has(coordKey(river!.x, river!.y))).toBe(false);  // river blocked
  });

  it('blocks ground units from walking through both friendly and enemy units, while Flying units soar over them', () => {
    const camp = loadBandos();
    const state = createBattleState(camp, camp.missions[0]);
    // 1-tile narrow corridor along y = 4 walled off above (y = 3) and below (y = 5)
    const terrain = new Array<number>(state.w * state.h).fill(TERRAIN.WALL);
    for (let x = 2; x <= 8; x++) terrain[4 * state.w + x] = TERRAIN.OPEN;

    const blockedByAlly = {
      ...state,
      terrain,
      units: [
        { uid: 1, defId: 8, owner: 0, x: 3, y: 4, hp: 10, maxHp: 10, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
        { uid: 2, defId: 8, owner: 0, x: 4, y: 4, hp: 10, maxHp: 10, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
        { uid: 3, defId: 9, owner: 0, x: 3, y: 3, hp: 5, maxHp: 5, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
      ],
    };
    const paladinGrid = computeWalkingGrid(blockedByAlly, blockedByAlly.units[0]);
    expect(paladinGrid.costs.has(coordKey(2, 4))).toBe(true);  // open behind
    expect(paladinGrid.costs.has(coordKey(4, 4))).toBe(false); // occupied by ally
    expect(paladinGrid.costs.has(coordKey(5, 4))).toBe(false); // blocked behind ally!

    const owlGrid = computeWalkingGrid(blockedByAlly, blockedByAlly.units[2]);
    expect(owlGrid.costs.has(coordKey(4, 4))).toBe(false); // cannot land on occupied tile
    expect(owlGrid.costs.has(coordKey(5, 4))).toBe(true);  // flyer passes over units!
  });
});
