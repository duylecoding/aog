export type SfxName =
  | 'click'
  | 'select'
  | 'move'
  | 'attack'
  | 'ranged'
  | 'magic'
  | 'heal'
  | 'curse'
  | 'summon'
  | 'capture'
  | 'power'
  | 'victory'
  | 'defeat'
  | 'turn';

type AudioCtxCtor = typeof AudioContext;

function getAudioContextCtor(): AudioCtxCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as { AudioContext?: AudioCtxCtor; webkitAudioContext?: AudioCtxCtor };
  return w.AudioContext ?? w.webkitAudioContext ?? null;
}

const PENTATONIC_SCALE = [293.66, 349.23, 392.0, 440.0, 523.25, 587.33, 440.0, 392.0];
const BASS_DRONE = [146.83, 146.83, 174.61, 130.81];

class FantasySoundEngine {
  private ctx: AudioContext | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private sfxVol = 0.7;
  private musicVol = 0.45;
  private musicTimer: ReturnType<typeof setInterval> | null = null;
  private step = 0;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const Ctor = getAudioContextCtor();
      if (!Ctor) return null;
      try {
        this.ctx = new Ctor();
        this.sfxGain = this.ctx.createGain();
        this.musicGain = this.ctx.createGain();
        this.sfxGain.gain.value = this.sfxVol;
        this.musicGain.gain.value = this.musicVol;
        this.sfxGain.connect(this.ctx.destination);
        this.musicGain.connect(this.ctx.destination);
      } catch {
        this.ctx = null;
        return null;
      }
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  setVolumes(sfxVol: number, musicVol: number): void {
    this.sfxVol = Math.max(0, Math.min(1, sfxVol));
    this.musicVol = Math.max(0, Math.min(1, musicVol));
    if (this.sfxGain && this.ctx) {
      this.sfxGain.gain.setTargetAtTime(this.sfxVol, this.ctx.currentTime, 0.02);
    }
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.setTargetAtTime(this.musicVol, this.ctx.currentTime, 0.05);
    }
  }

  private tone(
    freq: number,
    endFreq: number,
    dur: number,
    type: OscillatorType,
    gainVal: number,
    delay = 0,
    target: 'sfx' | 'music' = 'sfx',
  ): void {
    const ctx = this.ensureContext();
    const out = target === 'music' ? this.musicGain : this.sfxGain;
    if (!ctx || !out) return;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(30, freq), t);
    if (endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(30, endFreq), t + dur);
    }
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gainVal, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g);
    g.connect(out);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  private noise(dur: number, filterFreq: number, filterType: BiquadFilterType, gainVal: number, delay = 0): void {
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;
    const t = ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = Math.random() * 2 - 1;
    }
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.setValueAtTime(filterFreq, t);
    const g = ctx.createGain();
    g.gain.setValueAtTime(gainVal, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.sfxGain);
    src.start(t);
    src.stop(t + dur + 0.02);
  }

  play(sfx: SfxName): void {
    if (this.sfxVol <= 0) return;
    if (!this.ensureContext()) return;
    switch (sfx) {
      case 'click':
        this.tone(680, 410, 0.045, 'triangle', 0.14);
        break;
      case 'select':
        this.tone(523, 784, 0.09, 'triangle', 0.16);
        break;
      case 'move':
        this.tone(130, 68, 0.09, 'sine', 0.18);
        this.noise(0.06, 900, 'lowpass', 0.08);
        break;
      case 'attack':
        this.noise(0.12, 2400, 'bandpass', 0.28);
        this.tone(920, 320, 0.12, 'sawtooth', 0.16);
        this.tone(140, 55, 0.11, 'sine', 0.24);
        break;
      case 'ranged':
        this.tone(340, 145, 0.11, 'triangle', 0.18);
        this.noise(0.14, 3200, 'highpass', 0.12, 0.03);
        break;
      case 'magic':
        [660, 880, 1175].forEach((f, i) => this.tone(f, f * 1.15, 0.18, 'sine', 0.13, i * 0.04));
        this.noise(0.22, 2600, 'bandpass', 0.07);
        break;
      case 'heal':
        [523, 659, 784, 1046].forEach((f, i) => this.tone(f, f, 0.22, 'sine', 0.12, i * 0.05));
        break;
      case 'curse':
        this.tone(240, 105, 0.28, 'sawtooth', 0.15);
        this.tone(225, 98, 0.28, 'triangle', 0.14, 0.03);
        break;
      case 'summon':
        this.tone(110, 220, 0.32, 'triangle', 0.2);
        this.tone(440, 660, 0.28, 'sine', 0.14, 0.08);
        break;
      case 'capture':
        [392, 587, 784].forEach((f, i) => this.tone(f, f, 0.2, 'triangle', 0.18, i * 0.07));
        break;
      case 'power':
        [220, 330, 440, 660].forEach((f, i) => this.tone(f, f * 1.02, 0.42, 'triangle', 0.14, i * 0.04));
        break;
      case 'victory':
        [523, 659, 784, 1046].forEach((f, i) => this.tone(f, f, 0.32, 'triangle', 0.2, i * 0.11));
        break;
      case 'defeat':
        [440, 392, 349, 262].forEach((f, i) => this.tone(f, f * 0.96, 0.34, 'triangle', 0.18, i * 0.13));
        break;
      case 'turn':
        this.tone(294, 294, 0.14, 'triangle', 0.16);
        this.tone(440, 440, 0.22, 'triangle', 0.16, 0.09);
        break;
    }
  }

  startMusic(): void {
    if (this.musicTimer) return;
    this.ensureContext();
    this.musicTimer = setInterval(() => {
      if (this.musicVol <= 0 || !this.ctx || this.ctx.state !== 'running') return;
      const idx = this.step % PENTATONIC_SCALE.length;
      const note = PENTATONIC_SCALE[(idx + (Math.floor(this.step / 8) % 3)) % PENTATONIC_SCALE.length];
      // Plucked lute/harp melody
      if (this.step % 2 === 0 || this.step % 5 === 0) {
        this.tone(note, note * 0.998, 0.72, 'triangle', 0.09, 0, 'music');
        this.tone(note * 2, note * 2, 0.35, 'sine', 0.03, 0, 'music');
      }
      // Warm medieval bass fifth every 4 beats
      if (this.step % 4 === 0) {
        const bass = BASS_DRONE[Math.floor(this.step / 4) % BASS_DRONE.length];
        this.tone(bass, bass, 1.35, 'sine', 0.08, 0, 'music');
      }
      this.step++;
    }, 420);
  }

  stopMusic(): void {
    if (this.musicTimer) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }
}

export const soundEngine = new FantasySoundEngine();
