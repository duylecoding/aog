import fs from 'node:fs';
import path from 'node:path';
import { useState } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BattleScreen } from '@/features/battle/BattleScreen';
import { TERRAIN } from '@/domain/terrain';
import { UNIT_FLAGS } from '@/domain/units';
import { createBattleState } from '@/features/battle/engine';
import { DEFAULT_OPTIONS } from '@/shared/storage/profile';
import { createInitialCamera, tileToScreen } from '@/features/battle/renderer';
import type { BattleState, CampaignData } from '@/domain/types';

const VIEW_W = 1000;
const VIEW_H = 700;

interface CanvasRecorder {
  texts: string[];
  fills: string[];
  strokes: string[];
  dashedCalls: number;
  reset: () => void;
}

function createMockCanvasContext(rec: CanvasRecorder): CanvasRenderingContext2D {
  let fillStyle: string | CanvasGradient | CanvasPattern = '#000';
  let strokeStyle: string | CanvasGradient | CanvasPattern = '#000';
  const noop = () => {};
  const grad = { addColorStop: noop };
  const ctx = {
    get fillStyle() { return fillStyle; },
    set fillStyle(v) { fillStyle = v; if (typeof v === 'string') rec.fills.push(v); },
    get strokeStyle() { return strokeStyle; },
    set strokeStyle(v) { strokeStyle = v; if (typeof v === 'string') rec.strokes.push(v); },
    lineWidth: 1,
    lineCap: 'butt',
    lineJoin: 'miter',
    lineDashOffset: 0,
    font: '12px sans-serif',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    globalAlpha: 1,
    setTransform: noop,
    save: noop,
    restore: noop,
    beginPath: noop,
    closePath: noop,
    moveTo: noop,
    lineTo: noop,
    bezierCurveTo: noop,
    quadraticCurveTo: noop,
    arc: noop,
    ellipse: noop,
    rect: noop,
    roundRect: noop,
    fillRect: noop,
    strokeRect: noop,
    clearRect: noop,
    fill: noop,
    stroke: noop,
    clip: noop,
    translate: noop,
    scale: noop,
    rotate: noop,
    drawImage: noop,
    createRadialGradient: () => grad,
    createLinearGradient: () => grad,
    measureText: (txt: string) => ({ width: txt.length * 7 }),
    setLineDash: (arr: number[]) => { if (arr.length > 0) rec.dashedCalls++; },
    fillText: (txt: string) => { rec.texts.push(String(txt)); },
    strokeText: noop,
  };
  return ctx as unknown as CanvasRenderingContext2D;
}

function loadBandos(): CampaignData {
  return JSON.parse(fs.readFileSync(path.resolve('public/data/campaign-bandos.json'), 'utf8')) as CampaignData;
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

describe('Interactive BattleScreen Critical Journeys (Real UI + Canvas)', () => {
  let recorder: CanvasRecorder;
  let rafQueue: FrameRequestCallback[] = [];
  let origRAF: typeof window.requestAnimationFrame;
  let origCAF: typeof window.cancelAnimationFrame;
  let origResizeObserver: typeof globalThis.ResizeObserver;

  const flushFrame = (ts = 1000) => {
    const cbs = rafQueue.splice(0);
    for (const cb of cbs) cb(ts);
  };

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

  const hoverTile = (canvas: HTMLCanvasElement, state: BattleState, tx: number, ty: number) => {
    const pos = getTileClientPos(state, tx, ty);
    fireEvent.pointerMove(canvas, { ...pos, pointerId: 1 });
  };

  beforeEach(() => {
    vi.useFakeTimers();
    rafQueue = [];
    recorder = {
      texts: [], fills: [], strokes: [], dashedCalls: 0,
      reset() { this.texts = []; this.fills = []; this.strokes = []; this.dashedCalls = 0; },
    };
    Object.defineProperty(window, 'innerWidth', { value: VIEW_W, configurable: true });
    Object.defineProperty(window, 'innerHeight', { value: VIEW_H, configurable: true });

    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(() => createMockCanvasContext(recorder));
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

  it('ranged move-and-shoot: hovering a green tile renders cursor attack range & sightlines, moving keeps unit ready, and clicking fires from afar with combat-triangle + cover preview', () => {
    const camp = loadBandos();
    const base = createBattleState(camp, camp.missions[0]);
    const terrain = new Array<number>(base.w * base.h).fill(TERRAIN.OPEN);
    terrain[4 * base.w + 7] = TERRAIN.TOWER; // +35% cover for enemy Mage!

    const initial: BattleState = {
      ...base,
      terrain,
      owners: new Array<number>(base.w * base.h).fill(-1),
      units: [
        { uid: 1, defId: 16, owner: 0, x: 2, y: 4, hp: 20, maxHp: 20, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
        { uid: 2, defId: 22, owner: 1, x: 7, y: 4, hp: 20, maxHp: 20, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
      ],
    };
    let latest = initial;
    render(<BattleHarness initial={initial} onState={(s) => { latest = s; }} />);
    const canvas = screen.getByLabelText('Armies of Gielinor tactical battlefield') as HTMLCanvasElement;

    // 1. Click Saradomin Ranger at (2,4)
    clickTile(canvas, initial, 2, 4);
    expect(latest.selectedUid).toBe(1);

    // 2. Hover green walkable tile (4,4) -> verify canvas renders cursor attack-range badge & dashed sightlines!
    hoverTile(canvas, initial, 4, 4);
    recorder.reset();
    flushFrame(1500);
    expect(recorder.texts.some((t) => t.includes('Rng 2–3') && t.includes('1 target'))).toBe(true);
    expect(recorder.dashedCalls).toBeGreaterThan(0);

    // 3. Click (4,4) to move into range 3 -> Ranger moves & stays selected and ready to shoot!
    clickTile(canvas, initial, 4, 4);
    expect(latest.units.find((u) => u.uid === 1)).toMatchObject({ x: 4, y: 4, moved: true, acted: false });
    expect(latest.selectedUid).toBe(1);

    // 4. Hover enemy Zamorak Mage on Watchtower (7,4) -> UnitCard DOM displays Strong Matchup (90%), Watchtower Cover (-35%), & No counter-attack!
    hoverTile(canvas, initial, 7, 4);
    expect(screen.getByText(/Strong Matchup \(90%\)/i)).toBeInTheDocument();
    expect(screen.getByText(/Target Cover: -35% dmg taken/i)).toBeInTheDocument();
    expect(screen.getByText(/No counter-attack/i)).toBeInTheDocument();

    // 5. Click enemy Mage at (7,4) -> fires from 3 tiles away with zero counter-attack & no popup!
    clickTile(canvas, initial, 7, 4);
    expect(latest.units.find((u) => u.uid === 2)!.hp).toBeLessThan(20);
    expect(latest.units.find((u) => u.uid === 1)!.hp).toBe(20);
    expect(latest.units.find((u) => u.uid === 1)!.acted).toBe(true);
    expect(screen.queryByText('VOLLEY')).not.toBeInTheDocument();
  });

  it('portal rank-up & immediate walk: locks Rank 2 until Rank 1 summoned, unlocks Rank 2 after Rank Up, and lets freshly summoned unit walk immediately on the canvas', () => {
    const camp = loadBandos();
    const base = createBattleState(camp, camp.missions[0], [0, 8, 16]);
    const terrain = new Array<number>(base.w * base.h).fill(TERRAIN.OPEN);
    const owners = new Array<number>(base.w * base.h).fill(-1);
    terrain[3 * base.w + 3] = TERRAIN.PORTAL;
    owners[3 * base.w + 3] = 0;

    const initial: BattleState = {
      ...base,
      fixedArmy: false,
      terrain,
      owners,
      gold: [350, 100],
      playerRoster: [0, 8, 16],
      units: [
        { uid: 99, defId: 52, owner: 1, x: 9, y: 9, hp: 5, maxHp: 5, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
      ],
      nextUid: 100,
    };
    let latest = initial;
    render(<BattleHarness initial={initial} onState={(s) => { latest = s; }} />);
    const canvas = screen.getByLabelText('Armies of Gielinor tactical battlefield') as HTMLCanvasElement;

    // 1. Click owned Portal at (3,3) -> PortalSummonModal opens!
    clickTile(canvas, initial, 3, 3);
    expect(screen.getByRole('dialog', { name: /Summoning Portal/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Saradomin Ranger/i })).toBeDisabled();
    expect(screen.getByText('🔒 Rank 2')).toBeInTheDocument();

    // 2. Summon Lv 1 Paladin -> spawns ready, auto-selected, and Ranks Up Saradomin to Rank 2!
    fireEvent.click(screen.getByRole('button', { name: /Paladin/i }));
    expect(screen.queryByRole('dialog', { name: /Summoning Portal/i })).not.toBeInTheDocument();
    const paladin = latest.units.find((u) => u.defId === 8)!;
    expect(paladin).toMatchObject({ x: 3, y: 3, moved: false, acted: false });
    expect(latest.selectedUid).toBe(paladin.uid);
    expect(latest.gold[0]).toBe(250);

    // 3. Immediately walk the newly summoned Paladin off the portal onto (4,3)!
    clickTile(canvas, initial, 4, 3);
    expect(latest.units.find((u) => u.uid === paladin.uid)).toMatchObject({ x: 4, y: 3, moved: true });

    // 4. Re-open Portal at (3,3) -> Lv 2 Saradomin Ranger is NOW unlocked & summonable!
    clickTile(canvas, initial, 3, 3);
    const rangerBtn = screen.getByRole('button', { name: /Saradomin Ranger/i });
    expect(rangerBtn).toBeEnabled();
    fireEvent.click(rangerBtn);
    expect(latest.units.some((u) => u.defId === 16 && u.owner === 0)).toBe(true);
    expect(latest.gold[0]).toBe(50);
  });

  it('structure capture increases live HUD Mana/turn and enemy turn locks player controls until YOUR TURN returns', () => {
    const camp = loadBandos();
    const base = createBattleState(camp, camp.missions[0]);
    const terrain = new Array<number>(base.w * base.h).fill(TERRAIN.OPEN);
    const owners = new Array<number>(base.w * base.h).fill(-1);
    terrain[4 * base.w + 4] = TERRAIN.VILLAGE; // 10 HP, +25★/turn
    terrain[4 * base.w + 6] = TERRAIN.TOWER;   // +35% def, +75★/turn, +1 Rng

    const initial: BattleState = {
      ...base,
      terrain,
      owners,
      gold: [250, 100],
      units: [
        { uid: 1, defId: 0, owner: 0, x: 3, y: 4, hp: 5, maxHp: 5, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
        { uid: 2, defId: 52, owner: 1, x: 10, y: 10, hp: 5, maxHp: 5, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
      ],
    };
    let latest = initial;
    render(<BattleHarness initial={initial} onState={(s) => { latest = s; }} />);
    const canvas = screen.getByLabelText('Armies of Gielinor tactical battlefield') as HTMLCanvasElement;

    // Initial HUD shows +25/turn base income; hovering empty Watchtower shows defense + income + range bonus
    expect(screen.getByLabelText(/Gold 250, plus 25 per turn/i)).toBeInTheDocument();
    hoverTile(canvas, initial, 6, 4);
    expect(screen.getByText(/Watchtower · 🛡 \+35% Def · \+75★\/turn · \+1 Rng/i)).toBeInTheDocument();

    // Move Barbarian onto Village -> 0 progress on landing (no Capture button / running in place!)
    clickTile(canvas, initial, 3, 4);
    clickTile(canvas, initial, 4, 4);
    expect(latest.owners[4 * base.w + 4]).toBe(-1);
    expect(latest.captureHp?.[4 * base.w + 4]).toBeUndefined();

    // Click END TURN -> button locks ("ENEMY TURN...") and canvas clicks are blocked during opponent playback!
    fireEvent.click(screen.getByRole('button', { name: /END TURN/i }));
    expect(screen.getByRole('button', { name: /ENEMY TURN/i })).toBeDisabled();
    clickTile(canvas, initial, 4, 4);
    expect(latest.selectedUid).toBeNull();

    // Advance timers through enemy turn playback -> YOUR TURN (Turn 2) ticks 10 -> 5 HP!
    act(() => { vi.advanceTimersByTime(5000); });
    expect(latest.turn).toBe(2);
    expect(latest.activePlayer).toBe(0);
    expect(screen.getByText(/YOUR TURN · Turn 2/i)).toBeInTheDocument();
    expect(latest.owners[4 * base.w + 4]).toBe(-1);
    expect(latest.captureHp?.[4 * base.w + 4]).toBe(5);

    // End Turn 2 without touching Barbarian -> Turn 3 start finishes capture (5 -> 0 HP) & HUD Mana/turn jumps from +25/turn to +50/turn!
    fireEvent.click(screen.getByRole('button', { name: /END TURN/i }));
    act(() => { vi.advanceTimersByTime(5000); });
    expect(latest.turn).toBe(3);
    expect(latest.owners[4 * base.w + 4]).toBe(0);
    expect(screen.getByText(/\+50\/turn/i)).toBeInTheDocument();
  });

  it('shows Move+Attack combat preview on enemy hover and preserves P0 treasury income during Enemy Turn', () => {
    const camp = loadBandos();
    const base = createBattleState(camp, camp.missions[0]);
    const terrain = new Array<number>(base.w * base.h).fill(TERRAIN.OPEN);
    const owners = new Array<number>(base.w * base.h).fill(-1);
    terrain[1 * base.w + 1] = TERRAIN.TEMPLE;
    owners[1 * base.w + 1] = 1; // Enemy owns Temple (+75 -> 100/turn), Player owns 0 structures (25/turn)

    const initial: BattleState = {
      ...base,
      terrain,
      owners,
      gold: [150, 100],
      units: [
        { uid: 1, defId: 8, owner: 0, x: 2, y: 4, hp: 10, maxHp: 10, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
        { uid: 2, defId: 52, owner: 1, x: 5, y: 4, hp: 5, maxHp: 5, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
      ],
    };
    render(<BattleHarness initial={initial} onState={vi.fn()} />);
    const canvas = screen.getByLabelText('Armies of Gielinor tactical battlefield') as HTMLCanvasElement;

    // 1. Select Paladin at (2,4) and hover Goblin 3 tiles away at (5,4) -> Move+Attack combat preview appears before clicking!
    clickTile(canvas, initial, 2, 4);
    hoverTile(canvas, initial, 5, 4);
    expect(screen.getByText(/Deal 5 dmg \(KO!\)/i)).toBeInTheDocument();
    expect(screen.getByText(/No counter-attack/i)).toBeInTheDocument();

    // 2. End Turn -> during Enemy Turn, Player treasury card continues showing P0's +25/turn (NOT enemy's +100/turn)
    fireEvent.click(screen.getByRole('button', { name: /END TURN/i }));
    expect(screen.getByLabelText(/Gold 150, plus 25 per turn/i)).toBeInTheDocument();
  });

  it('clicking an enemy unit previews its next-turn move/attack threat zone and VIP Boss fights back on its turn', () => {
    const camp = loadBandos();
    const base = createBattleState(camp, camp.missions[0]);
    const initial: BattleState = {
      ...base,
      terrain: new Array<number>(base.w * base.h).fill(TERRAIN.OPEN),
      owners: new Array<number>(base.w * base.h).fill(-1),
      units: [
        { uid: 1, defId: 12, owner: 0, x: 5, y: 5, hp: 25, maxHp: 25, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
        { uid: 4, defId: 8, owner: 0, x: 1, y: 1, hp: 10, maxHp: 10, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
        { uid: 2, defId: 62, owner: 1, x: 6, y: 5, hp: 55, maxHp: 55, moved: true, acted: true, trinket: -1, flags: UNIT_FLAGS.OBJECTIVE, blessed: false, cursed: false },
        { uid: 3, defId: 52, owner: 1, x: 11, y: 11, hp: 5, maxHp: 5, moved: false, acted: false, trinket: -1, flags: 0, blessed: false, cursed: false },
      ],
    };
    let latest = initial;
    render(<BattleHarness initial={initial} onState={(s) => { latest = s; }} />);
    const canvas = screen.getByLabelText('Armies of Gielinor tactical battlefield') as HTMLCanvasElement;

    // 1. Click enemy Boss Ourg at (6,5) -> UnitCard shows Enemy Threat Next Turn & canvas paints amber + crimson threat diamonds!
    clickTile(canvas, initial, 6, 5);
    expect(latest.selectedUid).toBe(2);
    expect(screen.getByText(/Enemy Threat Next Turn/i)).toBeInTheDocument();
    recorder.reset();
    flushFrame(1500);
    expect(recorder.fills).toContain('rgba(255, 168, 48, 0.30)');
    expect(recorder.fills).toContain('rgba(235, 58, 68, 0.24)');

    // 2. End turn -> VIP Boss Ourg fights back fiercely against the adjacent White Knight!
    fireEvent.click(screen.getByRole('button', { name: /END TURN/i }));
    act(() => { vi.advanceTimersByTime(5000); });
    expect(latest.activePlayer).toBe(0);
    expect(latest.units.find((u) => u.uid === 1)!.hp).toBeLessThan(25);
  });

  it('Equipment Drawer opens from top bar, shows categories/descriptions/turn-locks, casts self-target Mana Burst, targets & casts Strength M and Spiritual Shield, and shows UnitCard Druid buff & multi-faction strip', () => {
    const camp = loadBandos();
    const base = createBattleState(camp, camp.missions[0], [8, 52], [9, 15, 25]);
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
});
