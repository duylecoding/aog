import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import bandosRaw from '../../../../public/data/campaign-bandos.json';
import { UNIT_ID } from '@/domain/constants';
import { TERRAIN } from '@/domain/terrain';
import type { BattleState, CampaignData } from '@/domain/types';
import { createBattleState } from '@/features/battle/engine';
import { BattleMinimap } from './BattleMinimap';

const BANDOS = bandosRaw as unknown as CampaignData;

function makeSandbox(overrides: Partial<BattleState> = {}): BattleState {
  const base = createBattleState(BANDOS, BANDOS.missions[0]);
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

describe('BattleMinimap', () => {
  afterEach(() => {
    vi.restoreAllMocks();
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
});
