import { playMedievalSfx } from './medieval-sfx';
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

// Auditioned Jagex Archive 0x07 (crisp steel/bow/UI) & Archive 0x08 (studio Vorbis horns/choir/magic/fanfares)
const SFX_CLIP_MAP: Record<SfxName, readonly string[]> = {
  click: ['click'],
  select: ['select'],
  move: ['move'],
  attack: ['attack', 'attack2', 'attack3'],
  ranged: ['ranged'],
  magic: ['magic'],
  heal: ['heal'],
  curse: ['curse'],
  summon: ['summon'],
  capture: ['capture'],
  power: ['power'],
  victory: ['victory'],
  defeat: ['defeat'],
  turn: ['turn'],
};

const SFX_VOLUME_SCALE: Partial<Record<SfxName, number>> = {
  click: 0.65,
  select: 0.72,
  move: 0.78,
  turn: 0.78,
  attack: 0.9,
  ranged: 0.88,
  magic: 0.85,
  curse: 0.82,
  summon: 0.82,
  capture: 0.88,
  victory: 0.92,
  defeat: 0.88,
  heal: 0.85,
  power: 0.85,
};

const ALL_CLIP_KEYS = [...new Set([...Object.values(SFX_CLIP_MAP).flat(), 'ranged2'])];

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
      const res = await fetch(`./assets/sfx/${key}.wav?v=aog4`);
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

  private playBuffer(buf: AudioBuffer, gainScale = 1, jitter = 0.03, delaySec = 0): void {
    if (!this.ctx || !this.sfxGain) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buf;
    if (jitter > 0) src.playbackRate.value = 1 + (Math.random() * 2 - 1) * jitter;
    const g = this.ctx.createGain();
    g.gain.value = gainScale;
    src.connect(g);
    g.connect(this.sfxGain);
    src.start(this.ctx.currentTime + delaySec);
  }

  play(sfx: SfxName): void {
    if (this.sfxVol <= 0) return;
    const ctx = this.ensureContext();
    if (!ctx || !this.sfxGain) return;

    const keys = SFX_CLIP_MAP[sfx];
    const clipKey = keys[Math.floor(Math.random() * keys.length)];
    const gainScale = SFX_VOLUME_SCALE[sfx] ?? 0.85;
    const jitter = sfx === 'attack' || sfx === 'ranged' || sfx === 'move' ? 0.05 : 0;

    const ready = this.buffers.get(clipKey);
    if (ready) {
      this.playBuffer(ready, gainScale, jitter);
      if (sfx === 'ranged') {
        const hitBuf = this.buffers.get('ranged2');
        if (hitBuf) this.playBuffer(hitBuf, gainScale * 0.9, 0.05, 0.13);
      }
      return;
    }

    void this.loadClip(clipKey).then((buf) => {
      if (buf && this.sfxVol > 0) {
        this.playBuffer(buf, gainScale, jitter);
        if (sfx === 'ranged') {
          const hitBuf = this.buffers.get('ranged2');
          if (hitBuf) this.playBuffer(hitBuf, gainScale * 0.9, 0.05, 0.13);
        }
      }
    });

    // Subtle immediate fallback only while the WAV is still fetching on very first click
    if (sfx === 'click' || sfx === 'select') playMedievalSfx(ctx, this.sfxGain, sfx);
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
