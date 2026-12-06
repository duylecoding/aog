import fs from 'node:fs';
import path from 'node:path';
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { UNIT_ID } from '@/domain/constants';
import { TERRAIN } from '@/domain/terrain';
import type { BattleState, CampaignData } from '@/domain/types';
import { BattleMinimap } from '@/features/battle/components/BattleMinimap';
import { createBattleState } from '@/features/battle/engine';
import { computeTacticalOverlay } from '@/features/battle/renderer/overlays';
import { computeMapGraph } from '@/features/campaign/overworld-helpers';
import { loadProfile, resetAllProgress, saveProfile } from '@/shared/storage/profile';
import { getCampaignProgress, loadProgressStore, loadQuickBattle, recordMissionVictory, saveQuickBattle } from '@/shared/storage/save';

function loadCampaign(id: string): CampaignData {
  return JSON.parse(fs.readFileSync(path.resolve(`public/data/campaign-${id}.json`), 'utf8')) as CampaignData;
}

function makeSandbox(overrides: Partial<BattleState> = {}): BattleState {
  const camp = loadCampaign('bandos');
  const base = createBattleState(camp, camp.missions[0]);
  return {
    ...base,
    w: 10,
    h: 10,
    terrain: new Array<number>(100).fill(TERRAIN.OPEN),
    owners: new Array<number>(100).fill(-1),
    units: [
      { uid: 1, defId: UNIT_ID.PALADIN, owner: 0, x: 2, y: 2, hp: 10, maxHp: 10, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
      { uid: 2, defId: UNIT_ID.PALADIN, owner: 1, x: 5, y: 5, hp: 10, maxHp: 10, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
    ],
    ...overrides,
  };
}

describe('Code Audit Regression & Coverage Suite', () => {
  beforeEach(() => {
    const store = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => { store.set(k, String(v)); },
      removeItem: (k: string) => { store.delete(k); },
      clear: () => { store.clear(); },
    });
  });

  it('Hotseat Player 2 turn computes move & attack overlays for Player 2 selected unit', () => {
    const state = makeSandbox({
      humanPlayers: [0, 1],
      activePlayer: 1,
      selectedUid: 2,
      units: [
        { uid: 1, defId: UNIT_ID.PALADIN, owner: 0, x: 5, y: 6, hp: 10, maxHp: 10, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
        { uid: 2, defId: UNIT_ID.PALADIN, owner: 1, x: 5, y: 5, hp: 10, maxHp: 10, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
      ],
    });
    const ov = computeTacticalOverlay(state, null, undefined, null);
    expect(ov.walkingGrid).not.toBeNull();
    expect(ov.walkingGrid!.costs.size).toBeGreaterThan(5);
    expect(ov.attackableIds.has(1)).toBe(true);
    expect(ov.enemyThreat).toBeNull();
  });

  it('BattleMinimap uses inverse isometric projection when clicked at left/top/right/bottom corners', () => {
    const onFocus = vi.fn();
    const state = makeSandbox();
    const stubCtx = new Proxy(
      { fillStyle: '', strokeStyle: '', lineWidth: 1 },
      {
        get(target, prop) {
          if (prop in target) return target[prop as keyof typeof target];
          return () => {};
        },
        set(target, prop, val) {
          (target as Record<PropertyKey, unknown>)[prop] = val;
          return true;
        },
      },
    );
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(stubCtx as unknown as CanvasRenderingContext2D);

    render(<BattleMinimap state={state} onFocusTile={onFocus} />);
    const canvas = screen.getByLabelText(/Battlefield minimap/i) as HTMLCanvasElement;
    vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue({
      left: 0, top: 0, width: canvas.width, height: canvas.height, right: canvas.width, bottom: canvas.height, x: 0, y: 0, toJSON: () => ({}),
    });

    // Left corner -> near (0, 0)
    fireEvent.pointerDown(canvas, { clientX: 6, clientY: canvas.height / 2 });
    const [lx, ly] = onFocus.mock.calls[0];
    expect(lx).toBeLessThanOrEqual(1);
    expect(ly).toBeLessThanOrEqual(1);

    // Top corner -> near (w-1, 0)
    fireEvent.pointerDown(canvas, { clientX: canvas.width / 2, clientY: 6 });
    const [tx, ty] = onFocus.mock.calls[1];
    expect(tx).toBeGreaterThanOrEqual(8);
    expect(ty).toBeLessThanOrEqual(1);

    // Right corner -> near (w-1, h-1)
    fireEvent.pointerDown(canvas, { clientX: canvas.width - 6, clientY: canvas.height / 2 });
    const [rx, ry] = onFocus.mock.calls[2];
    expect(rx).toBeGreaterThanOrEqual(8);
    expect(ry).toBeGreaterThanOrEqual(8);
  });

  it('save.ts and profile.ts persist quicksaves, award medals, recover from corrupt JSON, and reset cleanly', () => {
    localStorage.setItem('aog_progress_v2', '{corrupt-json');
    localStorage.setItem('aog_profile_v2', '{corrupt-json');
    expect(loadProgressStore()).toEqual({});
    expect(loadProfile().commanderName).toBe('Commander');

    const camp = loadCampaign('bandos');
    const mission = camp.missions[0];
    const battle = createBattleState(camp, mission);
    saveQuickBattle(battle);
    expect(loadQuickBattle()?.missionName).toBe(mission.name);

    const store = recordMissionVictory(camp, mission, { ...battle, turn: 2, damageTaken: 0, status: 'victory' });
    const prog = getCampaignProgress(store, camp.id, camp.godId, camp.missions);
    expect(prog.completedMissionIds).toContain(mission.id);
    expect(prog.medals[mission.id]).toBe('gold');

    // Stale/unearned trinkets injected in localStorage must NOT leak into campaign progress
    const pollutedStore = {
      ...store,
      [camp.id]: { ...store[camp.id], unlockedTrinketIds: [114, 52, mission.trinket] },
    };
    const cleaned = getCampaignProgress(pollutedStore, camp.id, camp.godId, camp.missions);
    expect(cleaned.unlockedTrinketIds).toEqual(mission.trinket >= 0 ? [mission.trinket] : []);

    const custom = { ...loadProfile(), commanderName: 'Graardor' };
    saveProfile(custom);
    expect(loadProfile().commanderName).toBe('Graardor');

    const fresh = resetAllProgress();
    expect(fresh.commanderName).toBe('Commander');
    expect(loadProgressStore()).toEqual({});
    expect(loadQuickBattle()).toBeNull();
  });

  it('computeMapGraph produces valid in-bounds province coordinates for all 4 campaigns', () => {
    for (const id of ['zamorak', 'saradomin', 'guthix', 'bandos']) {
      const camp = loadCampaign(id);
      const { nodes, edges } = computeMapGraph(camp.missions, id);
      expect(nodes.length).toBe(camp.missions.length);
      expect(edges.length).toBeGreaterThan(0);
      for (const n of nodes) {
        expect(n.x).toBeGreaterThan(5);
        expect(n.x).toBeLessThan(98);
        expect(n.y).toBeGreaterThan(5);
        expect(n.y).toBeLessThan(95);
      }
    }
  });
});
