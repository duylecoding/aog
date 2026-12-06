import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GOD_ID } from '@/domain/constants';
import { THEMES } from '@/domain/terrain';
import { MedievalMusicPlayer } from './music';
import { selectBattleMusicTrack } from './music-themes';

interface MockOsc {
  type: OscillatorType;
  frequency: { value: number; setValueAtTime: ReturnType<typeof vi.fn>; exponentialRampToValueAtTime: ReturnType<typeof vi.fn> };
  detune: { setValueAtTime: ReturnType<typeof vi.fn> };
  connect: ReturnType<typeof vi.fn>;
  disconnect: ReturnType<typeof vi.fn>;
  start: ReturnType<typeof vi.fn>;
  stop: ReturnType<typeof vi.fn>;
  stoppedImmediate: boolean;
  onended: (() => void) | null;
}

function makeMockAudioContext() {
  const oscs: MockOsc[] = [];
  const makeParam = () => ({
    value: 0,
    setValueAtTime: vi.fn(),
    linearRampToValueAtTime: vi.fn(),
    exponentialRampToValueAtTime: vi.fn(),
  });
  const makeNode = () => ({
    gain: makeParam(),
    frequency: makeParam(),
    Q: makeParam(),
    delayTime: makeParam(),
    type: 'lowpass',
    connect: vi.fn(),
    disconnect: vi.fn(),
    context: null as unknown,
  });
  const ctx = {
    state: 'running' as AudioContextState,
    currentTime: 0,
    createGain: () => { const n = makeNode(); n.context = ctx; return n; },
    createBiquadFilter: () => makeNode(),
    createDelay: () => makeNode(),
    createOscillator: () => {
      const osc: MockOsc = {
        type: 'sine',
        frequency: makeParam(),
        detune: { setValueAtTime: vi.fn() },
        connect: vi.fn(),
        disconnect: vi.fn(),
        start: vi.fn(),
        stop: vi.fn((when?: number) => {
          if (when === undefined) osc.stoppedImmediate = true;
        }),
        stoppedImmediate: false,
        onended: null,
      };
      oscs.push(osc);
      return osc;
    },
  };
  const dest = makeNode();
  dest.context = ctx;
  return {
    ctx: ctx as unknown as AudioContext,
    dest: dest as unknown as GainNode,
    oscs,
  };
}

describe('MedievalMusicPlayer single-track guarantee & biome themes', () => {
  beforeEach(() => { vi.useFakeTimers(); });
  afterEach(() => { vi.useRealTimers(); });

  it('never runs multiple intervals when start() is called repeatedly', () => {
    const { ctx, dest, oscs } = makeMockAudioContext();
    const player = new MedievalMusicPlayer();
    const getCtx = () => ({ ctx, dest, vol: 0.35 });

    player.start(getCtx);
    const countAfterFirstStart = oscs.length;
    expect(countAfterFirstStart).toBeGreaterThan(0);

    // Calling start() again must be a no-op (no second overlapping loop)
    player.start(getCtx);
    player.start(getCtx);
    expect(oscs.length).toBe(countAfterFirstStart);

    player.stop();
  });

  it('immediately stops all active oscillators from the previous track when switching modes', () => {
    const { ctx, dest, oscs } = makeMockAudioContext();
    const player = new MedievalMusicPlayer();
    const getCtx = () => ({ ctx, dest, vol: 0.35 });

    player.setMode('menu', getCtx);
    player.start(getCtx);
    const menuOscs = [...oscs];
    expect(menuOscs.length).toBeGreaterThan(0);
    expect(menuOscs.every((o) => !o.stoppedImmediate)).toBe(true);

    // Switch to Bandos battle theme -> every menu oscillator must be stopped immediately (no two-song overlap!)
    player.setMode('bandos', getCtx);
    expect(menuOscs.every((o) => o.stoppedImmediate)).toBe(true);

    const bandosOscs = oscs.slice(menuOscs.length);
    expect(bandosOscs.length).toBeGreaterThan(0);

    // Switch to Swamp theme -> every Bandos oscillator must be stopped immediately
    player.setMode('swamp', getCtx);
    expect(bandosOscs.every((o) => o.stoppedImmediate)).toBe(true);

    // Calling stop() halts all voices and prevents any future ticks from firing
    player.stop();
    const totalAfterStop = oscs.length;
    vi.advanceTimersByTime(5000);
    expect(oscs.length).toBe(totalAfterStop);
  });

  it('selects distinct music tracks per biome and Bandos campaign', () => {
    expect(selectBattleMusicTrack(THEMES.PLAINS, GOD_ID.SARADOMIN)).toBe('plains');
    expect(selectBattleMusicTrack(THEMES.PLAINS, GOD_ID.BANDOS)).toBe('bandos');
    expect(selectBattleMusicTrack(THEMES.SWAMP, GOD_ID.ZAMORAK)).toBe('swamp');
    expect(selectBattleMusicTrack(THEMES.BURNT, GOD_ID.ZAMORAK)).toBe('burnt');
    expect(selectBattleMusicTrack(THEMES.DESERT, GOD_ID.MENAPHOS)).toBe('desert');
    expect(selectBattleMusicTrack(THEMES.ICE, GOD_ID.BANDOS)).toBe('ice');
  });
});
