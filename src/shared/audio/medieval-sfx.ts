// Procedural Web Audio API synthesizer for medieval UI and combat sound effects.
import type { SfxName } from './sfx-types';

function makeNoiseBuffer(ctx: AudioContext, durationSec: number): AudioBuffer {
  const len = Math.max(1, Math.floor(ctx.sampleRate * durationSec));
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
  return buf;
}

function playTone(
  ctx: AudioContext, dest: AudioNode, type: OscillatorType,
  f0: number, f1: number, startOffset: number, dur: number, peakGain: number,
  filterFreq?: number,
): void {
  const t = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) osc.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);

  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(peakGain, t + Math.min(0.012, dur * 0.25));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

  if (filterFreq) {
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.setValueAtTime(filterFreq, t);
    osc.connect(f);
    f.connect(g);
  } else {
    osc.connect(g);
  }
  g.connect(dest);
  osc.start(t);
  osc.stop(t + dur + 0.03);
}

function playFilteredNoise(
  ctx: AudioContext, dest: AudioNode, filterType: BiquadFilterType,
  f0: number, f1: number, q: number, startOffset: number, dur: number, peakGain: number,
): void {
  const t = ctx.currentTime + startOffset;
  const src = ctx.createBufferSource();
  src.buffer = makeNoiseBuffer(ctx, dur + 0.04);

  const filter = ctx.createBiquadFilter();
  filter.type = filterType;
  filter.Q.value = q;
  filter.frequency.setValueAtTime(f0, t);
  if (f1 !== f0) filter.frequency.exponentialRampToValueAtTime(Math.max(80, f1), t + dur);

  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(peakGain, t + Math.min(0.015, dur * 0.2));
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);

  src.connect(filter);
  filter.connect(g);
  g.connect(dest);
  src.start(t);
  src.stop(t + dur + 0.03);
}

/** Synthesizes crisp, authentic medieval combat & UI sound effects without harsh buzz/static. */
export function playMedievalSfx(ctx: AudioContext, dest: AudioNode, sfx: SfxName): void {
  const jitter = 0.96 + Math.random() * 0.08;

  switch (sfx) {
    case 'click':
      // Crisp wooden parchment tap
      playTone(ctx, dest, 'triangle', 520 * jitter, 260, 0, 0.055, 0.22);
      playFilteredNoise(ctx, dest, 'bandpass', 1800, 900, 2.2, 0, 0.035, 0.08);
      return;

    case 'select':
      // Subtle medieval steel/brass chime
      playTone(ctx, dest, 'triangle', 587 * jitter, 659 * jitter, 0, 0.09, 0.18);
      playTone(ctx, dest, 'sine', 1174 * jitter, 1318 * jitter, 0.015, 0.1, 0.09);
      return;

    case 'move':
      // Grounded armored boot step + soft leather/mail rustle
      playTone(ctx, dest, 'sine', 125 * jitter, 52, 0, 0.09, 0.28);
      playFilteredNoise(ctx, dest, 'bandpass', 950, 420, 1.5, 0.01, 0.075, 0.09);
      return;

    case 'attack':
      // Crisp medieval steel blade clash + shield thud
      playFilteredNoise(ctx, dest, 'highpass', 3200, 1600, 1.2, 0, 0.08, 0.16);
      playTone(ctx, dest, 'triangle', 1280 * jitter, 1140 * jitter, 0.01, 0.19, 0.16);
      playTone(ctx, dest, 'sine', 1940 * jitter, 1780 * jitter, 0.012, 0.22, 0.12);
      playTone(ctx, dest, 'sine', 2890 * jitter, 2520 * jitter, 0.015, 0.16, 0.07);
      playTone(ctx, dest, 'sine', 155 * jitter, 58, 0.02, 0.14, 0.34);
      return;

    case 'ranged':
      // Bowstring twang + crisp arrow whoosh + wooden impact thock
      playTone(ctx, dest, 'triangle', 260 * jitter, 155, 0, 0.085, 0.24);
      playFilteredNoise(ctx, dest, 'bandpass', 2600, 1100, 2.8, 0.02, 0.14, 0.16);
      playTone(ctx, dest, 'sine', 195 * jitter, 85, 0.14, 0.07, 0.22);
      return;

    case 'magic':
      // Shimmering medieval arcane chime triad + crystalline air
      playFilteredNoise(ctx, dest, 'bandpass', 2200, 4200, 2.0, 0, 0.22, 0.1);
      playTone(ctx, dest, 'sine', 587 * jitter, 880 * jitter, 0, 0.24, 0.16);
      playTone(ctx, dest, 'triangle', 880 * jitter, 1174 * jitter, 0.04, 0.26, 0.13);
      playTone(ctx, dest, 'sine', 1318 * jitter, 1760 * jitter, 0.08, 0.28, 0.09);
      return;

    case 'curse':
      // Ominous low minor-second bell toll
      playTone(ctx, dest, 'triangle', 220, 196, 0, 0.36, 0.2, 750);
      playTone(ctx, dest, 'sine', 233, 207, 0.03, 0.38, 0.16);
      playFilteredNoise(ctx, dest, 'bandpass', 620, 240, 2.4, 0, 0.28, 0.12);
      return;

    case 'summon':
      // Deep war-horn fifth + resonant portal shimmer
      playTone(ctx, dest, 'sawtooth', 147, 147, 0, 0.34, 0.14, 620);
      playTone(ctx, dest, 'sawtooth', 220, 220, 0.06, 0.34, 0.12, 760);
      playTone(ctx, dest, 'sine', 587, 880, 0.08, 0.3, 0.11);
      return;

    case 'turn':
      // Crisp parchment page turn + gentle medieval horn cue
      playFilteredNoise(ctx, dest, 'bandpass', 1800, 950, 1.4, 0, 0.12, 0.12);
      playTone(ctx, dest, 'triangle', 293.7, 440, 0.04, 0.22, 0.16, 1200);
      playTone(ctx, dest, 'sine', 587.3, 587.3, 0.1, 0.24, 0.1);
      return;

    case 'victory': {
      // Noble medieval brass fanfare (D4 -> F#4 -> A4 -> D5)
      const notes = [293.7, 370.0, 440.0, 587.3];
      notes.forEach((hz, i) => {
        playTone(ctx, dest, 'sawtooth', hz, hz, i * 0.12, i === 3 ? 0.65 : 0.22, 0.16, 1450);
        playTone(ctx, dest, 'triangle', hz * 2, hz * 2, i * 0.12, i === 3 ? 0.65 : 0.22, 0.08);
      });
      return;
    }

    case 'defeat': {
      // Somber low brass descent (D3 -> C3 -> Bb2 -> A2)
      const notes = [146.8, 130.8, 116.5, 110.0];
      notes.forEach((hz, i) => {
        playTone(ctx, dest, 'sawtooth', hz, hz * 0.99, i * 0.18, i === 3 ? 0.7 : 0.28, 0.16, 640);
      });
      return;
    }

    case 'heal':
    case 'power':
    case 'capture':
      // Fallback chime if Vorbis WAV hasn't finished decoding yet
      playTone(ctx, dest, 'triangle', 440, 587.3, 0, 0.26, 0.16);
      playTone(ctx, dest, 'sine', 659.3, 880, 0.08, 0.3, 0.12);
      return;
  }
}
