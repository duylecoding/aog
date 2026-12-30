import { useState } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import bandosRaw from '../../../public/data/campaign-bandos.json';
import { UNIT_ID } from '@/domain/constants';
import { TERRAIN } from '@/domain/terrain';
import type { BattleState, CampaignData } from '@/domain/types';
import { endPlayerTurn } from '@/features/battle/ai';
import { BattleScreen } from '@/features/battle/BattleScreen';
import { createBattleState, selectTile } from '@/features/battle/engine';
import { createInitialCamera, tileToScreen } from '@/features/battle/renderer';
import { DEFAULT_OPTIONS } from '@/shared/storage/profile';

const BANDOS = bandosRaw as unknown as CampaignData;
const VIEW_W = 1000;
const VIEW_H = 700;

function createMockCanvasContext(): CanvasRenderingContext2D {
  const noop = () => {};
  const grad = { addColorStop: noop };
  return new Proxy(
    {
      measureText: (txt: string) => ({ width: txt.length * 7 }),
      createLinearGradient: () => grad,
      createRadialGradient: () => grad,
    } as Record<string, unknown>,
    { get: (target, prop: string) => (prop in target ? target[prop] : noop) },
  ) as unknown as CanvasRenderingContext2D;
}

function makeSandbox(overrides: Partial<BattleState> = {}): BattleState {
  const base = createBattleState(BANDOS, BANDOS.missions[0], [UNIT_ID.PALADIN, UNIT_ID.GOBLIN], [29, 9]);
  return {
    ...base,
    w: 10,
    h: 10,
    terrain: new Array<number>(100).fill(TERRAIN.OPEN),
    owners: new Array<number>(100).fill(-1),
    gold: [300, 300],
    units: [],
    ...overrides,
  };
}

function BattleHarness({ initial, onState }: { initial: BattleState; onState: (s: BattleState) => void }) {
  const [st, setSt] = useState(initial);
  const update = (next: BattleState) => {
    onState(next);
    setSt(next);
  };
  return (
    <BattleScreen
      state={st}
      onUpdateState={update}
      onVictoryContinue={vi.fn()}
      onRestart={vi.fn()}
      onExit={vi.fn()}
      options={{ ...DEFAULT_OPTIONS, sfxVolume: 0, musicVolume: 0, animationSpeed: 'fast' }}
    />
  );
}

describe('BattleScreen Controls (Equipment, Hotseat, Cycling, HUD & Undo)', () => {
  let rafQueue: FrameRequestCallback[] = [];
  let origRAF: typeof window.requestAnimationFrame;
  let origCAF: typeof window.cancelAnimationFrame;
  let origResizeObserver: typeof globalThis.ResizeObserver;

  const getTileClientPos = (state: BattleState, tx: number, ty: number) => {
    const p0 = state.units.filter((u) => u.owner === 0 && u.hp > 0);
    const focus = p0.length > 0
      ? { x: p0.reduce((s, u) => s + u.x, 0) / p0.length, y: p0.reduce((s, u) => s + u.y, 0) / p0.length }
      : undefined;
    const cam = createInitialCamera(state.w, state.h, VIEW_W, VIEW_H, focus);
    const { sx, sy } = tileToScreen(tx, ty, cam, VIEW_W, VIEW_H);
    return { clientX: sx, clientY: sy };
  };

  const clickTile = (canvas: HTMLCanvasElement, state: BattleState, tx: number, ty: number) => {
    const pos = getTileClientPos(state, tx, ty);
    fireEvent.pointerMove(canvas, { ...pos, pointerId: 1 });
    fireEvent.pointerDown(canvas, { ...pos, pointerId: 1 });
    fireEvent.pointerUp(canvas, { ...pos, pointerId: 1 });
  };

  beforeEach(() => {
    vi.useFakeTimers();
    rafQueue = [];
    Object.defineProperty(window, 'innerWidth', { value: VIEW_W, configurable: true });
    Object.defineProperty(window, 'innerHeight', { value: VIEW_H, configurable: true });

    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => createMockCanvasContext());
    vi.spyOn(HTMLCanvasElement.prototype, 'getBoundingClientRect').mockImplementation(() => ({
      x: 0, y: 0, left: 0, top: 0, right: VIEW_W, bottom: VIEW_H, width: VIEW_W, height: VIEW_H, toJSON: () => ({}),
    }));
    HTMLCanvasElement.prototype.setPointerCapture = vi.fn();

    origResizeObserver = globalThis.ResizeObserver;
    globalThis.ResizeObserver = class {
      observe() {}
      unobserve() {}
      disconnect() {}
    };

    origRAF = window.requestAnimationFrame;
    origCAF = window.cancelAnimationFrame;
    window.requestAnimationFrame = ((cb: FrameRequestCallback) => {
      rafQueue.push(cb);
      return rafQueue.length;
    }) as typeof window.requestAnimationFrame;
    window.cancelAnimationFrame = vi.fn();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    window.requestAnimationFrame = origRAF;
    window.cancelAnimationFrame = origCAF;
    globalThis.ResizeObserver = origResizeObserver;
  });

  it('Equipment Drawer opens from top bar, shows categories/descriptions/turn-locks, casts self-target Mana Burst, targets & casts Strength M and Spiritual Shield, and shows UnitCard Druid buff & multi-faction strip', () => {
    const base = createBattleState(BANDOS, BANDOS.missions[0], [8, 52], [9, 15, 25]);
    const initial: BattleState = {
      ...base,
      turn: 1,
      numPlayers: 3,
      teams: [0, 1, 0],
      factionNames: { 0: 'Bandos', 1: 'Saradomin', 2: 'Allied Goblins' },
      terrain: new Array<number>(base.w * base.h).fill(TERRAIN.OPEN),
      owners: new Array<number>(base.w * base.h).fill(-1),
      gold: [100, 100, 100],
      units: [
        { uid: 1, defId: 8, owner: 0, x: 4, y: 4, hp: 10, maxHp: 10, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
        { uid: 2, defId: 52, owner: 1, x: 9, y: 9, hp: 5, maxHp: 5, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
        { uid: 3, defId: 52, owner: 2, x: 2, y: 2, hp: 5, maxHp: 5, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
      ],
    };
    let latest = initial;
    render(<BattleHarness initial={initial} onState={(s) => { latest = s; }} />);
    const canvas = screen.getByLabelText('Armies of Gielinor tactical battlefield') as HTMLCanvasElement;

    // Multi-faction strip shows all 3 factions + ALLY badge for P2
    expect(screen.getByRole('region', { name: 'Factions' })).toBeInTheDocument();
    expect(screen.getByText('ALLY')).toBeInTheDocument();

    // Drawer is closed by default; clicking Equipment toggle opens it
    expect(screen.queryByRole('dialog', { name: /Tactical Equipment/i })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Equipment/i }));
    expect(screen.getByRole('dialog', { name: /Tactical Equipment/i })).toBeInTheDocument();
    expect(screen.getByText('0 ready / 3 total')).toBeInTheDocument();

    // Verify full readable descriptions, Turn 2+ lock pills, and category filtering
    expect(screen.getByText(/Channel \+200★ Mana immediately\./i)).toBeInTheDocument();
    expect(screen.getByText(/Grants \+5 bonus strength/i)).toBeInTheDocument();
    expect(screen.getAllByText('Turn 2+')).toHaveLength(3);
    expect(screen.getByRole('button', { name: /Mana Burst/i })).toBeDisabled();
    expect(screen.getByRole('button', { name: /Strength M/i })).toBeDisabled();

    fireEvent.click(screen.getByRole('tab', { name: /Potions/i }));
    expect(screen.queryByRole('button', { name: /Mana Burst/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Strength M/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('tab', { name: /All/i }));

    // Escape closes the drawer
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: /Tactical Equipment/i })).not.toBeInTheDocument();

    // Advance to Turn 2 -> Equipment toggle shows 3 ready & items unlock!
    fireEvent.click(screen.getByRole('button', { name: /END TURN/i }));
    act(() => { vi.advanceTimersByTime(5000); });
    expect(latest.turn).toBe(2);
    expect(screen.getByRole('button', { name: /Equipment\s*3/i })).toBeInTheDocument();

    // Open drawer and cast self-target Mana Burst -> channels +200 Mana, marks Used, and auto-closes drawer!
    fireEvent.click(screen.getByRole('button', { name: /Equipment/i }));
    const goldBefore = latest.gold[0];
    fireEvent.click(screen.getByRole('button', { name: /Mana Burst/i }));
    expect(latest.gold[0]).toBe(goldBefore + 200);
    expect(latest.usedEquipment).toContain(9);
    expect(screen.queryByRole('dialog', { name: /Tactical Equipment/i })).not.toBeInTheDocument();

    // Re-open drawer -> Mana Burst is Used & disabled; clicking Strength M auto-closes & enters targeting mode
    fireEvent.click(screen.getByRole('button', { name: /Equipment/i }));
    expect(screen.getByRole('button', { name: /Mana Burst/i })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: /Strength M/i }));
    expect(screen.queryByRole('dialog', { name: /Tactical Equipment/i })).not.toBeInTheDocument();
    expect(latest.selectedEquipmentId).toBe(15);
    expect(screen.getByText(/Casting/i)).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(latest.selectedEquipmentId).toBeNull();

    // Re-open drawer, select Strength M, and cast onto Paladin at (4,4) -> +5 Druid buff!
    fireEvent.click(screen.getByRole('button', { name: /Equipment/i }));
    fireEvent.click(screen.getByRole('button', { name: /Strength M/i }));
    clickTile(canvas, initial, 4, 4);
    expect(latest.usedEquipment).toContain(15);
    expect(latest.units.find((u) => u.uid === 1)?.druidBuff).toBe(5);

    // Re-open drawer, select Spiritual Shield, and cast onto Paladin at (4,4) -> Shielded!
    fireEvent.click(screen.getByRole('button', { name: /Equipment/i }));
    fireEvent.click(screen.getByRole('button', { name: /Spiritual Shield/i }));
    clickTile(canvas, initial, 4, 4);
    expect(latest.units.find((u) => u.uid === 1)?.shielded).toBe(true);

    clickTile(canvas, initial, 4, 4);
    expect(screen.getByText(/Strength: 10\/10/i)).toBeInTheDocument();
    expect(screen.getByText(/\(\+5 Druid\)/i)).toBeInTheDocument();
    expect(screen.getByText('Shielded')).toBeInTheDocument();
  });

  it('Hotseat hands off turns between human players and allows P2 to select & move units', () => {
    const state = makeSandbox({
      humanPlayers: [0, 1],
      units: [
        { uid: 1, defId: UNIT_ID.PALADIN, owner: 0, x: 1, y: 1, hp: 10, maxHp: 10, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
        { uid: 2, defId: UNIT_ID.GOBLIN, owner: 1, x: 7, y: 7, hp: 5, maxHp: 5, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
      ],
    });

    const p2Turn = endPlayerTurn(state);
    expect(p2Turn.activePlayer).toBe(1);
    const selectedP2 = selectTile(p2Turn, 7, 7);
    expect(selectedP2.selectedUid).toBe(2);
    const movedP2 = selectTile(selectedP2, 6, 7);
    expect(movedP2.units.find((u) => u.uid === 2)?.x).toBe(6);

    const backToP1 = endPlayerTurn(movedP2);
    expect(backToP1.activePlayer).toBe(0);
    expect(backToP1.turn).toBe(2);
  });

  it('BattleScreen supports Next Unit / Tab cycling, tactical minimap, and God Power casting', () => {
    const initial = makeSandbox({
      godPower: 100,
      units: [
        { uid: 1, defId: UNIT_ID.PALADIN, owner: 0, x: 2, y: 2, hp: 8, maxHp: 10, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
        { uid: 2, defId: UNIT_ID.GOBLIN, owner: 0, x: 4, y: 4, hp: 5, maxHp: 5, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
        { uid: 3, defId: UNIT_ID.GOBLIN, owner: 1, x: 8, y: 8, hp: 5, maxHp: 5, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
      ],
    });
    let latest = initial;
    const { rerender } = render(
      <BattleScreen
        state={latest}
        onUpdateState={(next) => { latest = next; }}
        onVictoryContinue={() => {}}
        onRestart={() => {}}
        onExit={() => {}}
      />,
    );

    expect(screen.getByLabelText(/Battlefield minimap/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Next Unit/i })).toBeNull();

    fireEvent.keyDown(window, { key: 'Tab' });
    expect(latest.selectedUid).toBe(1);

    rerender(
      <BattleScreen
        state={latest}
        onUpdateState={(next) => { latest = next; }}
        onVictoryContinue={() => {}}
        onRestart={() => {}}
        onExit={() => {}}
      />,
    );
    fireEvent.keyDown(window, { key: 'Tab' });
    expect(latest.selectedUid).toBe(2);

    // Non-authentic God Power button (e.g. Warcry of Bandos) is not shown in battle HUD
    expect(screen.queryByRole('button', { name: /Warcry of Bandos/i })).toBeNull();
  });

  it('BattleScreen Undo Move restores a moved unit to its starting tile and re-enables movement', () => {
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null);
    const base = createBattleState(BANDOS, BANDOS.missions[0]);
    const initial: BattleState = {
      ...base,
      terrain: new Array<number>(base.w * base.h).fill(TERRAIN.OPEN),
      owners: new Array<number>(base.w * base.h).fill(-1),
      units: [
        { uid: 1, defId: 8, owner: 0, x: 4, y: 4, hp: 10, maxHp: 10, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
        { uid: 2, defId: 52, owner: 1, x: 10, y: 10, hp: 5, maxHp: 5, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
      ],
    };

    let latest = initial;
    function Wrapper() {
      const [s, setS] = useState(initial);
      return (
        <BattleScreen
          state={s}
          onUpdateState={(n) => { latest = n; setS(n); }}
          onVictoryContinue={vi.fn()}
          onRestart={vi.fn()}
          onExit={vi.fn()}
          options={{ ...DEFAULT_OPTIONS, sfxVolume: 0, musicVolume: 0 }}
        />
      );
    }

    render(<Wrapper />);
    const canvas = screen.getByLabelText('Armies of Gielinor tactical battlefield') as HTMLCanvasElement;
    const cam = createInitialCamera(initial.w, initial.h, VIEW_W, VIEW_H, { x: 4, y: 4 });
    const clickAt = (tx: number, ty: number) => {
      const { sx, sy } = tileToScreen(tx, ty, cam, VIEW_W, VIEW_H);
      fireEvent.pointerDown(canvas, { clientX: sx, clientY: sy, pointerId: 1 });
      fireEvent.pointerUp(canvas, { clientX: sx, clientY: sy, pointerId: 1 });
    };

    expect(screen.getByRole('button', { name: /Undo Move/i })).toBeDisabled();
    clickAt(4, 4);
    clickAt(6, 4);
    expect(latest.units.find((u) => u.uid === 1)).toMatchObject({ x: 6, y: 4, moved: true });

    const undoBtn = screen.getByRole('button', { name: /Undo Move/i });
    expect(undoBtn).toBeEnabled();
    fireEvent.click(undoBtn);
    expect(latest.units.find((u) => u.uid === 1)).toMatchObject({ x: 4, y: 4, moved: false, acted: false });
    expect(screen.getByRole('button', { name: /Undo Move/i })).toBeDisabled();
  });
});
