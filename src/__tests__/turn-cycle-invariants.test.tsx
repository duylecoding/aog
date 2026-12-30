import fs from 'node:fs';
import path from 'node:path';
import { useState } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { OVERLAY_COLORS } from '@/domain/constants';
import { TERRAIN } from '@/domain/terrain';
import type { BattleState, CampaignData } from '@/domain/types';
import { getUnitDef } from '@/domain/units';
import { collectEnemyTurnPlayback, TACTICAL_WEIGHTS } from '@/features/battle/ai';
import { BattleScreen } from '@/features/battle/BattleScreen';
import { canSummonUnitByRank, createBattleState, getPlayerManaIncome, isHumanPlayer, moveUnit } from '@/features/battle/engine';
import * as renderer from '@/features/battle/renderer';
import { DEFAULT_OPTIONS } from '@/shared/storage/profile';
import { EMPTY_PROGRESS, getEffectiveMissionUnlocks } from '@/shared/storage/save';

const VIEW_W = 1000;
const VIEW_H = 700;

function loadCampaign(id: string): CampaignData {
  return JSON.parse(fs.readFileSync(path.resolve(`public/data/campaign-${id}.json`), 'utf8')) as CampaignData;
}

function makeMockCtx(fills: string[], strokes: string[]): CanvasRenderingContext2D {
  let fillStyle: string | CanvasGradient | CanvasPattern = '#000';
  let strokeStyle: string | CanvasGradient | CanvasPattern = '#000';
  const noop = () => {};
  const grad = { addColorStop: noop };
  return {
    get fillStyle() { return fillStyle; },
    set fillStyle(v) { fillStyle = v; if (typeof v === 'string') fills.push(v); },
    get strokeStyle() { return strokeStyle; },
    set strokeStyle(v) { strokeStyle = v; if (typeof v === 'string') strokes.push(v); },
    lineWidth: 1, lineCap: 'butt', lineJoin: 'miter', lineDashOffset: 0, font: '12px sans-serif',
    textAlign: 'left', textBaseline: 'alphabetic', globalAlpha: 1, setTransform: noop, save: noop,
    restore: noop, beginPath: noop, closePath: noop, moveTo: noop, lineTo: noop, bezierCurveTo: noop,
    quadraticCurveTo: noop, arc: noop, ellipse: noop, rect: noop, roundRect: noop, fillRect: noop,
    strokeRect: noop, clearRect: noop, fill: noop, stroke: noop, clip: noop, translate: noop,
    scale: noop, rotate: noop, drawImage: noop, createRadialGradient: () => grad,
    createLinearGradient: () => grad, measureText: (t: string) => ({ width: t.length * 7 }),
    setLineDash: noop, fillText: noop, strokeText: noop,
  } as unknown as CanvasRenderingContext2D;
}

function BattleHarness({ initial, onState }: { initial: BattleState; onState: (s: BattleState) => void }) {
  const [st, setSt] = useState(initial);
  return (
    <BattleScreen
      state={st}
      onUpdateState={(next) => { onState(next); setSt(next); }}
      onVictoryContinue={vi.fn()} onRestart={vi.fn()} onExit={vi.fn()}
      options={{ ...DEFAULT_OPTIONS, sfxVolume: 0, musicVolume: 0, animationSpeed: 'fast' }}
    />
  );
}

describe('Turn-cycle & BattleScreen invariants', () => {
  let fills: string[] = [];
  let strokes: string[] = [];
  let rafQueue: FrameRequestCallback[] = [];
  let origRAF: typeof window.requestAnimationFrame;
  let origCAF: typeof window.cancelAnimationFrame;
  let origRO: typeof globalThis.ResizeObserver;
  const flushFrame = (ts = 1000) => { for (const cb of rafQueue.splice(0)) cb(ts); };

  beforeEach(() => {
    vi.useFakeTimers();
    fills = []; strokes = []; rafQueue = [];
    Object.defineProperty(window, 'innerWidth', { value: VIEW_W, configurable: true });
    Object.defineProperty(window, 'innerHeight', { value: VIEW_H, configurable: true });
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => makeMockCtx(fills, strokes));
    vi.spyOn(HTMLCanvasElement.prototype, 'getBoundingClientRect').mockImplementation(() => ({
      x: 0, y: 0, left: 0, top: 0, right: VIEW_W, bottom: VIEW_H, width: VIEW_W, height: VIEW_H, toJSON: () => ({}),
    }));
    HTMLCanvasElement.prototype.setPointerCapture = vi.fn();
    origRO = globalThis.ResizeObserver;
    globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
    origRAF = window.requestAnimationFrame;
    origCAF = window.cancelAnimationFrame;
    window.requestAnimationFrame = ((cb: FrameRequestCallback) => { rafQueue.push(cb); return rafQueue.length; }) as typeof window.requestAnimationFrame;
    window.cancelAnimationFrame = vi.fn();
  });

  afterEach(() => {
    vi.useRealTimers(); vi.restoreAllMocks();
    window.requestAnimationFrame = origRAF; window.cancelAnimationFrame = origCAF;
    globalThis.ResizeObserver = origRO;
  });

  it('BattleScreen shows exact credited Gold toast, clears P0 floats during enemy turn, and pans camera back', () => {
    const camp = loadCampaign('zamorak');
    const base = createBattleState(camp, camp.missions[0]);
    const w = 36;
    const h = 36;
    const terrain = new Array<number>(w * h).fill(TERRAIN.OPEN);
    const owners = new Array<number>(w * h).fill(-1);
    terrain[4 * w + 4] = TERRAIN.VILLAGE; // Unowned Village at (4,4)
    terrain[30 * w + 30] = TERRAIN.VILLAGE; // Far Village near enemy at (30,30)

    const initial: BattleState = {
      ...base, w, h, terrain, owners,
      gold: [100, 100],
      units: [
        { uid: 1, defId: 0, owner: 0, x: 3, y: 4, hp: 5, maxHp: 5, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
        { uid: 2, defId: 0, owner: 1, x: 31, y: 30, hp: 5, maxHp: 5, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
      ],
    };

    const renderSpy = vi.spyOn(renderer, 'renderBattleCanvas');
    let latest = initial;
    render(<BattleHarness initial={initial} onState={(s) => { latest = s; }} />);
    const canvas = screen.getByLabelText('Armies of Gielinor tactical battlefield') as HTMLCanvasElement;

    // Select & move P0 Barbarian onto Village (4,4)
    const cam0 = renderer.createInitialCamera(w, h, VIEW_W, VIEW_H, { x: 3, y: 4 });
    const pStart = renderer.tileToScreen(3, 4, cam0, VIEW_W, VIEW_H);
    const pVill = renderer.tileToScreen(4, 4, cam0, VIEW_W, VIEW_H);
    fireEvent.pointerDown(canvas, { clientX: pStart.sx, clientY: pStart.sy, pointerId: 1 });
    fireEvent.pointerUp(canvas, { clientX: pStart.sx, clientY: pStart.sy, pointerId: 1 });
    flushFrame();
    expect(fills).toContain(OVERLAY_COLORS.WALK_FILL);

    fireEvent.pointerDown(canvas, { clientX: pVill.sx, clientY: pVill.sy, pointerId: 1 });
    fireEvent.pointerUp(canvas, { clientX: pVill.sx, clientY: pVill.sy, pointerId: 1 });
    expect(latest.units.find((u) => u.uid === 1)).toMatchObject({ x: 4, y: 4 });

    // End Turn 1 -> Enemy acts near (30,30), then Player Turn 2 starts (+25 Gold, Village 5/10)
    fireEvent.click(screen.getByRole('button', { name: /END TURN/i }));
    for (let i = 0; i < 10 && latest.turn < 2; i++) act(() => { vi.advanceTimersByTime(200); });
    expect(latest.turn).toBe(2);
    expect(latest.activePlayer).toBe(0);
    expect(screen.getByText(/\+25 ★ Gold/i)).toBeInTheDocument();
    expect(screen.queryByText(/★ Mana/i)).not.toBeInTheDocument();

    // Camera must have returned near P0's Barbarian at (4,4), NOT stuck at (30,30)
    flushFrame(2000);
    const lastCam = renderSpy.mock.calls[renderSpy.mock.calls.length - 1]?.[2];
    expect(lastCam).toBeDefined();
    const p0Screen = renderer.tileToScreen(4, 4, lastCam!, VIEW_W, VIEW_H);
    expect(p0Screen.sx).toBeGreaterThanOrEqual(VIEW_W * 0.25);
    expect(p0Screen.sx).toBeLessThanOrEqual(VIEW_W * 0.75);

    // No ghost selection ring when selectedUid === null at turn start
    strokes = [];
    flushFrame(2100);
    expect(strokes).not.toContain('#ffe56b');

    // End Turn 2 -> Enemy Turn 2 must NOT contain P0's Turn-2 capture float, and Turn 3 toast shows +25 ★ Gold (NOT post-capture +50)
    fireEvent.click(screen.getByRole('button', { name: /END TURN/i }));
    act(() => { vi.advanceTimersByTime(50); });
    if (!isHumanPlayer(latest, latest.activePlayer)) {
      expect(latest.floating.some((f) => f.x === 4 && f.y === 4 && f.kind === 'capture')).toBe(false);
    }
    for (let i = 0; i < 15 && latest.turn < 3; i++) act(() => { vi.advanceTimersByTime(200); });
    expect(latest.turn).toBe(3);
    expect(latest.owners[4 * w + 4]).toBe(0);
    expect(screen.getByText(/\+25 ★ Gold/i)).toBeInTheDocument();
    expect(screen.queryByText(/\+50 ★ Gold/i)).not.toBeInTheDocument();
  });

  it('collectEnemyTurnPlayback on Conquest of Hallowvale keeps skip-unlock playability and emits zero duplicate P0 captures', () => {
    const camp = loadCampaign('zamorak');
    const hallowvale = camp.missions.find((m) => m.name === 'The Conquest of Hallowvale')!;
    const { unlockedUnits, unlockedTrinkets, isSkipped } = getEffectiveMissionUnlocks(camp, hallowvale, EMPTY_PROGRESS);
    expect(isSkipped).toBe(true);
    expect(unlockedUnits.length).toBeGreaterThan(0);

    let state = createBattleState(camp, hallowvale, unlockedUnits, unlockedTrinkets);
    expect(state.status).toBe('playing');
    expect(state.playerRoster.some((id) => getUnitDef(id).level <= 1 && canSummonUnitByRank(state, 0, id))).toBe(true);

    // Move Zamorak Barbarian (15,1) onto Village (15,6)
    const barb = state.units.find((u) => u.owner === 0 && u.x === 15 && u.y === 1)!;
    state = moveUnit(state, barb.uid, 15, 6);

    const turn1Playback = collectEnemyTurnPlayback(state, TACTICAL_WEIGHTS);
    state = turn1Playback[turn1Playback.length - 1];
    expect(state.turn).toBe(2);
    expect(state.activePlayer).toBe(0);
    expect(state.log[0].text).toContain('Zamorak');
    expect(state.log[0].text).toContain('5/10');

    const turn2Playback = collectEnemyTurnPlayback(state, TACTICAL_WEIGHTS);
    const enemySteps = turn2Playback.filter((s) => !isHumanPlayer(s, s.activePlayer));
    expect(enemySteps.length).toBeGreaterThan(0);
    for (const step of enemySteps) {
      expect(step.floating.some((f) => f.x === 15 && f.y === 6 && f.kind === 'capture')).toBe(false);
    }
    const p0Turn2Logs = state.log.filter((l) => l.turn === 2 && l.text.includes('(Zamorak)'));
    const finalTurn2EnemyLogs = enemySteps[enemySteps.length - 1].log.filter((l) => l.turn === 2 && l.text.includes('(Zamorak)'));
    expect(finalTurn2EnemyLogs).toHaveLength(p0Turn2Logs.length);
  });
});
