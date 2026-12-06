import { MedievalMusicPlayer, type MusicMode } from './music';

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

const SFX_VARIANTS: Record<SfxName, string[]> = {
  click: ['click'],
  select: ['select'],
  move: ['move', 'move2'],
  attack: ['attack', 'attack2', 'attack3'],
  ranged: ['ranged', 'ranged2'],
  magic: ['magic', 'magic2'],
  heal: ['heal'],
  curse: ['curse'],
  summon: ['summon'],
  capture: ['capture'],
  power: ['power'],
  victory: ['victory'],
  defeat: ['defeat'],
  turn: ['turn'],
};

const ALL_CLIP_KEYS = [...new Set(Object.values(SFX_VARIANTS).flat())];

class FantasySoundEngine {
  private ctx: AudioContext | null = null;
  private sfxGain: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private buffers = new Map<string, AudioBuffer>();
  private loading = new Set<string>();
  private preloaded = false;
  private sfxVol = 0.55;
  private musicVol = 0.35;
  private music = new MedievalMusicPlayer();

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
      void this.ctx.resume().then(() => {
        if (this.musicVol > 0) this.music.start(() => ({ ctx: this.ctx, dest: this.musicGain, vol: this.musicVol }));
      }).catch(() => {});
    }
    if (!this.preloaded && typeof fetch === 'function') {
      this.preloaded = true;
      for (const key of ALL_CLIP_KEYS) void this.loadClip(key);
    }
    return this.ctx;
  }

  private async loadClip(key: string): Promise<AudioBuffer | null> {
    const existing = this.buffers.get(key);
    if (existing) return existing;
    if (this.loading.has(key) || !this.ctx || typeof fetch !== 'function') return null;
    this.loading.add(key);
    try {
      const res = await fetch(`./assets/sfx/${key}.wav?v=rs2`);
      if (!res.ok) return null;
      const arr = await res.arrayBuffer();
      if (!this.ctx) return null;
      const decoded = await this.ctx.decodeAudioData(arr);
      this.buffers.set(key, decoded);
      return decoded;
    } catch {
      return null;
    } finally {
      this.loading.delete(key);
    }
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
    if (this.musicVol > 0) {
      if (this.ctx) this.startMusic();
    } else {
      this.stopMusic();
    }
  }

  private playBuffer(buf: AudioBuffer, gainScale = 1, jitter = 0.03): void {
    if (!this.ctx || !this.sfxGain) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    if (jitter > 0) src.playbackRate.value = 1 + (Math.random() * 2 - 1) * jitter;
    const g = this.ctx.createGain();
    g.gain.value = gainScale;
    src.connect(g);
    g.connect(this.sfxGain);
    src.start();
  }

  play(sfx: SfxName): void {
    if (this.sfxVol <= 0) return;
    if (!this.ensureContext()) return;

    const variants = SFX_VARIANTS[sfx];
    const key = variants[Math.floor(Math.random() * variants.length)];
    const gain = sfx === 'click' || sfx === 'select' ? 0.65 : sfx === 'move' ? 0.72 : 0.92;
    const jitter = sfx === 'victory' || sfx === 'capture' || sfx === 'defeat' ? 0 : 0.04;
    const ready = this.buffers.get(key) ?? this.buffers.get(variants[0]);
    if (ready) {
      this.playBuffer(ready, gain, jitter);
      return;
    }

    // Load the real Jagex WAV and play it immediately once decoded
    void this.loadClip(key).then((buf) => {
      if (buf && this.sfxVol > 0) this.playBuffer(buf, gain, jitter);
    });
  }

  setMusicMode(mode: MusicMode): void {
    this.music.setMode(mode, () => ({ ctx: this.ctx, dest: this.musicGain, vol: this.musicVol }));
  }

  isAudioRunning(): boolean {
    return this.ctx?.state === 'running';
  }

  startMusic(): void {
    if (this.musicVol <= 0) return;
    if (!this.ensureContext()) return;
    this.music.start(() => ({ ctx: this.ctx, dest: this.musicGain, vol: this.musicVol }));
  }

  stopMusic(): void {
    this.music.stop();
  }
}

export const soundEngine = new FantasySoundEngine();
