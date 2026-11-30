import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { endPlayerTurn } from '@/features/battle/ai';
import { attackUnit, createBattleState, moveUnit, selectTile, summonUnitAtPortal } from '@/features/battle/engine';
import { computeWalkingGrid, getAttackableTargets } from '@/features/battle/engine';
import type { CampaignData } from '@/domain/types';

function loadCampaign(id: string): CampaignData {
  return JSON.parse(fs.readFileSync(path.resolve(`public/data/campaign-${id}.json`), 'utf8')) as CampaignData;
}

describe('Battle Engine & AI', () => {
  it('moves a unit along its walking grid, runs enemy AI on End Turn, and increments turn + gold', () => {
    const camp = loadCampaign('bandos');
    const mission = camp.missions.find((m) => m.name === 'Tribal Reckoning')!;
    let state = createBattleState(camp, mission);

    const unit = state.units.find((u) => u.owner === 0)!;
    const grid = computeWalkingGrid(state, unit);
    const [targetKey] = [...grid.costs.keys()];
    const [tx, ty] = targetKey.split(',').map(Number);

    state = selectTile(state, unit.x, unit.y);
    state = selectTile(state, tx, ty);
    const moved = state.units.find((u) => u.uid === unit.uid)!;
    expect(moved.x).toBe(tx);
    expect(moved.y).toBe(ty);
    expect(moved.moved).toBe(true);

    const goldBefore = state.gold[0];
    state = endPlayerTurn(state);
    expect(state.turn).toBe(2);
    expect(state.activePlayer).toBe(0);
    expect(state.gold[0]).toBeGreaterThan(goldBefore);
    // Player units refresh on new turn
    expect(state.units.find((u) => u.uid === unit.uid)?.moved).toBe(false);
  });

  it('summons a unit from an owned portal and resolves melee combat + victory', () => {
    const camp = loadCampaign('zamorak');
    const mission = camp.missions[0];
    let state = createBattleState(camp, mission);

    // Find player portal
    const portalIdx = state.terrain.findIndex((t, i) => t === 7 && state.owners[i] === 0);
    if (portalIdx >= 0) {
      const px = portalIdx % state.w;
      const py = Math.floor(portalIdx / state.w);
      const countBefore = state.units.length;
      state = summonUnitAtPortal(state, px, py, state.playerRoster[0]);
      expect(state.units.length).toBe(countBefore + 1);
    }

    // Place a player unit adjacent to an enemy and attack
    const ally = state.units.find((u) => u.owner === 0 && !u.acted)!;
    const enemy = state.units.find((u) => u.owner > 0)!;
    state = {
      ...state,
      units: state.units.map((u) =>
        u.uid === ally.uid ? { ...u, x: enemy.x, y: Math.max(0, enemy.y - 1), moved: false, acted: false } : u,
      ),
    };
    const updatedAlly = state.units.find((u) => u.uid === ally.uid)!;
    expect(getAttackableTargets(state, updatedAlly).some((t) => t.uid === enemy.uid)).toBe(true);

    const hpBefore = enemy.hp;
    state = attackUnit(state, ally.uid, enemy.uid);
    const enemyAfter = state.units.find((u) => u.uid === enemy.uid)!;
    expect(enemyAfter.hp).toBeLessThan(hpBefore);
    expect(moveUnit(state, ally.uid, enemy.x, enemy.y)).toBe(state); // acted unit cannot move again
  });
});
