export type MusicMode = 'menu' | 'battle';

// MIDI note number -> Hz
const midiHz = (n: number) => 440 * Math.pow(2, (n - 69) / 12);

// 8-bar medieval D Dorian / D Minor fantasy chord progression (RuneScape / AoG feel)
interface BarDef {
  bass: number;
  chord: number[];
  arp: number[];
  melody: (number | null)[]; // 8 eighth-notes per bar
}

const PROGRESSION: BarDef[] = [
  { bass: 38, chord: [50, 57, 62, 65], arp: [50, 57, 62, 65, 69, 65, 62, 57], melody: [69, null, 72, 74, 72, null, 69, null] }, // Dm
  { bass: 36, chord: [48, 55, 60, 64], arp: [48, 55, 60, 64, 67, 64, 60, 55], melody: [67, null, 69, 67, 64, null, null, null] }, // C
  { bass: 46, chord: [46, 53, 58, 62], arp: [46, 53, 58, 62, 65, 62, 58, 53], melody: [65, null, 69, 70, 69, null, 65, null] }, // Bb
  { bass: 45, chord: [45, 52, 57, 61], arp: [45, 52, 57, 61, 64, 61, 57, 52], melody: [64, null, null, 67, 69, null, 64, null] }, // A7
  { bass: 38, chord: [50, 57, 62, 65], arp: [50, 57, 62, 65, 69, 65, 62, 57], melody: [74, null, 76, 77, 76, 74, 72, null] }, // Dm (soaring)
  { bass: 41, chord: [53, 57, 60, 65], arp: [53, 57, 60, 65, 69, 65, 60, 57], melody: [72, null, 74, 72, 69, null, 65, null] }, // F
  { bass: 43, chord: [43, 50, 55, 58], arp: [43, 50, 55, 58, 62, 58, 55, 50], melody: [67, null, 69, 70, 69, 67, 65, null] }, // Gm
  { bass: 45, chord: [45, 52, 57, 64], arp: [45, 52, 57, 61, 64, 69, 64, 57], melody: [69, null, 67, 64, 62, null, null, null] }, // A -> Dm resolve
];

export class MedievalMusicPlayer {
  private timer: ReturnType<typeof setInterval> | null = null;
  private mode: MusicMode = 'menu';
  private step = 0;
  private bus: GainNode | null = null;

  private ensureBus(ctx: AudioContext, dest: AudioNode): GainNode {
    if (this.bus && this.bus.context === ctx) return this.bus;
    const master = ctx.createGain();
    master.gain.value = 0.85;

    // Warm hall low-pass + subtle castle reverb delay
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
        osc.start(t);
        osc.stop(t + dur + 0.3);
      }
    }
  }

  private playHarp(ctx: AudioContext, out: AudioNode, midi: number, dur: number, gain: number): void {
    const t = ctx.currentTime + 0.02;
    const hz = midiHz(midi);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(2200, t);
    filter.frequency.exponentialRampToValueAtTime(420, t + dur);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.012);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

    const osc = ctx.createOscillator();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(hz, t);
    const over = ctx.createOscillator();
    over.type = 'sine';
    over.frequency.setValueAtTime(hz * 2, t);
    const overG = ctx.createGain();
    overG.gain.value = 0.22;

    osc.connect(filter);
    over.connect(overG);
    overG.connect(filter);
    filter.connect(g);
    g.connect(out);

    osc.start(t); over.start(t);
    osc.stop(t + dur + 0.05); over.stop(t + dur + 0.05);
  }

  private playLead(ctx: AudioContext, out: AudioNode, midi: number, dur: number, gain: number): void {
    const t = ctx.currentTime + 0.02;
    const hz = midiHz(midi);
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = this.mode === 'battle' ? 1450 : 1150;

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.07);
    g.gain.setValueAtTime(gain * 0.85, t + dur * 0.65);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.12);

    const osc = ctx.createOscillator();
    osc.type = this.mode === 'battle' ? 'sawtooth' : 'triangle';
    osc.frequency.setValueAtTime(hz, t);

    const vib = ctx.createOscillator();
    vib.frequency.value = 5.0;
    const vibG = ctx.createGain();
    vibG.gain.value = 2.6;
    vib.connect(vibG);
    vibG.connect(osc.frequency);

    osc.connect(filter);
    filter.connect(g);
    g.connect(out);
    osc.start(t); vib.start(t);
    osc.stop(t + dur + 0.16); vib.stop(t + dur + 0.16);
  }

  private playTimpani(ctx: AudioContext, out: AudioNode, midi: number, gain: number): void {
    const t = ctx.currentTime + 0.02;
    const hz = midiHz(midi);
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(hz * 1.45, t);
    osc.frequency.exponentialRampToValueAtTime(hz, t + 0.09);

    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.42);

    osc.connect(g);
    g.connect(out);
    osc.start(t);
    osc.stop(t + 0.45);
  }

  setMode(mode: MusicMode, getCtx: () => { ctx: AudioContext | null; dest: GainNode | null; vol: number }): void {
    if (this.mode === mode) return;
    this.mode = mode;
    if (this.timer) {
      this.stop();
      this.start(getCtx);
    }
  }

  start(getCtx: () => { ctx: AudioContext | null; dest: GainNode | null; vol: number }): void {
    if (this.timer) return;
    const eighthMs = this.mode === 'battle' ? 285 : 355;
    const tick = () => {
      const { ctx, dest, vol } = getCtx();
      if (!ctx || !dest || vol <= 0 || ctx.state !== 'running') return;
      const out = this.ensureBus(ctx, dest);
      const barIdx = Math.floor(this.step / 8) % PROGRESSION.length;
      const beat = this.step % 8;
      const bar = PROGRESSION[barIdx];
      const barDur = (eighthMs * 8) / 1000;
      const isBattle = this.mode === 'battle';

      // Lush strings swell on every bar downbeat
      if (beat === 0) {
        this.playStrings(ctx, out, [bar.bass, ...bar.chord.slice(0, 3)], barDur, isBattle ? 0.045 : 0.038);
      }
      // Plucked medieval harp arpeggio
      if (isBattle || beat % 2 === 0 || beat === 5) {
        this.playHarp(ctx, out, bar.arp[beat], (eighthMs * 2.4) / 1000, isBattle ? 0.075 : 0.068);
      }
      // Noble flute / brass melody line (breathes every other cycle on menu)
      const mel = bar.melody[beat];
      const phraseCycle = Math.floor(this.step / 64) % 2;
      if (mel !== null && (isBattle || phraseCycle === 0)) {
        this.playLead(ctx, out, isBattle ? mel - 12 : mel, (eighthMs * 2.2) / 1000, isBattle ? 0.052 : 0.048);
      }
      // Subtle heroic war-drum timpani pulse in Battle mode
      if (isBattle && (beat === 0 || beat === 4 || (beat === 6 && barIdx % 2 === 1))) {
        this.playTimpani(ctx, out, bar.bass, beat === 0 ? 0.14 : 0.085);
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
  }
}
