import { resolveMusicTheme, type MusicMode, type MusicThemeScore } from './music-themes';

export type { MusicMode };

const midiHz = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

export class MedievalMusicPlayer {
  private timer: ReturnType<typeof setInterval> | null = null;
  private mode: MusicMode = 'menu';
  private step = 0;
  private bus: GainNode | null = null;
  private activeOscs = new Set<OscillatorNode>();

  private trackOsc(osc: OscillatorNode): void {
    this.activeOscs.add(osc);
    osc.onended = () => { this.activeOscs.delete(osc); };
  }

  private stopAllVoices(): void {
    for (const osc of this.activeOscs) {
      try { osc.stop(); } catch { /* already stopped */ }
      try { osc.disconnect(); } catch { /* already disconnected */ }
    }
    this.activeOscs.clear();
  }

  private ensureBus(ctx: AudioContext, dest: AudioNode): GainNode {
    if (this.bus && this.bus.context === ctx) return this.bus;
    const master = ctx.createGain();
    master.gain.value = 0.85;

    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2600;
    lp.Q.value = 0.7;

    const delay = ctx.createDelay(1.0);
    delay.delayTime.value = 0.28;
    const fb = ctx.createGain();
    fb.gain.value = 0.22;
    const wetLp = ctx.createBiquadFilter();
    wetLp.type = 'lowpass';
    wetLp.frequency.value = 1350;
    const wetGain = ctx.createGain();
    wetGain.gain.value = 0.28;

    master.connect(lp);
    lp.connect(dest);
    lp.connect(delay);
    delay.connect(wetLp);
    wetLp.connect(fb);
    fb.connect(delay);
    wetLp.connect(wetGain);
    wetGain.connect(dest);

    this.bus = master;
    return master;
  }

  private playStrings(ctx: AudioContext, out: AudioNode, notes: number[], dur: number, gain: number): void {
    const t = ctx.currentTime + 0.02;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(680, t);
    filter.frequency.linearRampToValueAtTime(980, t + dur * 0.45);
    filter.frequency.linearRampToValueAtTime(620, t + dur);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + Math.min(0.65, dur * 0.3));
    g.gain.setValueAtTime(gain * 0.88, t + dur * 0.72);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.25);

    filter.connect(g);
    g.connect(out);

    for (const midi of notes) {
      const hz = midiHz(midi);
      for (const detune of [-4, 4]) {
        const osc = ctx.createOscillator();
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(hz, t);
        osc.detune.setValueAtTime(detune, t);
        osc.connect(filter);
        this.trackOsc(osc);
        osc.start(t);
        osc.stop(t + dur + 0.3);
      }
    }
  }

  private playArp(
    ctx: AudioContext, out: AudioNode, midi: number, dur: number, gain: number, arpMode: MusicThemeScore['arpMode'],
  ): void {
    const t = ctx.currentTime + 0.02;
    const hz = midiHz(midi);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(arpMode === 'bell' ? 3600 : arpMode === 'oud' ? 2800 : 2200, t);
    filter.frequency.exponentialRampToValueAtTime(arpMode === 'bell' ? 900 : 420, t + dur);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    const osc = ctx.createOscillator();
    osc.type = arpMode === 'bell' ? 'sine' : arpMode === 'oud' ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(hz, t);
    const over = ctx.createOscillator();
    over.type = 'sine';
    over.frequency.setValueAtTime(hz * (arpMode === 'bell' ? 3 : 2), t);
    const overG = ctx.createGain();
    overG.gain.value = arpMode === 'bell' ? 0.3 : 0.2;

    osc.connect(filter);
    over.connect(overG);
    overG.connect(filter);
    filter.connect(g);
    g.connect(out);

    this.trackOsc(osc);
    this.trackOsc(over);
    osc.start(t);
    over.start(t);
    osc.stop(t + dur + 0.05);
    over.stop(t + dur + 0.05);
  }

  private playLead(
    ctx: AudioContext, out: AudioNode, midi: number, dur: number, gain: number, score: MusicThemeScore,
  ): void {
    const t = ctx.currentTime + 0.02;
    const hz = midiHz(midi);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = score.leadCutoff;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.06);
    g.gain.setValueAtTime(gain * 0.85, t + dur * 0.65);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.12);

    const osc = ctx.createOscillator();
    osc.type = score.leadWave;
    osc.frequency.setValueAtTime(hz, t);

    const vib = ctx.createOscillator();
    vib.frequency.value = score.id === 'desert' ? 6.2 : 4.8;
    const vibG = ctx.createGain();
    vibG.gain.value = score.id === 'desert' ? 3.8 : 2.4;
    vib.connect(vibG);
    vibG.connect(osc.frequency);

    osc.connect(filter);
    filter.connect(g);
    g.connect(out);
    this.trackOsc(osc);
    this.trackOsc(vib);
    osc.start(t);
    vib.start(t);
    osc.stop(t + dur + 0.16);
    vib.stop(t + dur + 0.16);
  }

  private playTimpani(ctx: AudioContext, out: AudioNode, midi: number, gain: number): void {
    const t = ctx.currentTime + 0.02;
    const hz = midiHz(midi);
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(hz * 1.48, t);
    osc.frequency.exponentialRampToValueAtTime(hz, t + 0.09);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);

    osc.connect(g);
    g.connect(out);
    this.trackOsc(osc);
    osc.start(t);
    osc.stop(t + 0.45);
  }

  setMode(mode: MusicMode, getCtx: () => { ctx: AudioContext | null; dest: GainNode | null; vol: number }): void {
    if (this.mode === mode) return;
    this.mode = mode;
    this.step = 0;
    if (this.timer) {
      this.stop();
      this.start(getCtx);
    }
  }

  start(getCtx: () => { ctx: AudioContext | null; dest: GainNode | null; vol: number }): void {
    if (this.timer) return;
    const score = resolveMusicTheme(this.mode);
    const eighthMs = score.eighthMs;
    const tick = () => {
      const { ctx, dest, vol } = getCtx();
      if (!ctx || !dest || vol <= 0 || ctx.state !== 'running') return;
      const out = this.ensureBus(ctx, dest);
      const barIdx = Math.floor(this.step / 8) % score.bars.length;
      const beat = this.step % 8;
      const bar = score.bars[barIdx];
      const barDur = (eighthMs * 8) / 1000;

      if (beat === 0) {
        this.playStrings(ctx, out, [bar.bass, ...bar.chord.slice(0, 3)], barDur, score.stringGain);
      }
      if (score.id !== 'menu' || beat % 2 === 0 || beat === 5) {
        this.playArp(ctx, out, bar.arp[beat], (eighthMs * 2.3) / 1000, score.arpGain, score.arpMode);
      }
      const mel = bar.melody[beat];
      const phraseCycle = Math.floor(this.step / 64) % 2;
      if (mel !== null && (!score.breatheMelody || phraseCycle === 0)) {
        this.playLead(ctx, out, mel + score.leadOctaveShift, (eighthMs * 2.2) / 1000, 0.05, score);
      }
      if (score.drumGain > 0 && score.drumBeats.includes(beat)) {
        const accent = beat === 0 ? score.drumGain : score.drumGain * 0.62;
        this.playTimpani(ctx, out, bar.bass, accent);
      }
      this.step++;
    };
    tick();
    this.timer = setInterval(tick, eighthMs);
  }

  stop(): void {
    if (this.timer) {
      clearInterval(this.timer);
      this.timer = null;
    }
    this.stopAllVoices();
  }
}
