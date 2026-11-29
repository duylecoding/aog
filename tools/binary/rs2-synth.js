// Pure-Node implementation of Jagex's RS2 SoundEffect (Archive 0x07) 22,050 Hz synthesizer.

const SAMPLE_RATE = 22050;
const NOISE = new Int32Array(32768);
const SINE = new Int32Array(32768);

// Precompute Jagex's exact deterministic noise & sine wavetables (amplitude 16384 = 1<<14)
{
  let seed = 0x5643421;
  for (let i = 0; i < 32768; i++) {
    seed = (Math.imul(seed, 1103515245) + 12345) | 0;
    NOISE[i] = ((seed >> 16) & 0x7fff) - 16384;
    SINE[i] = Math.trunc(Math.sin((i * Math.PI * 2) / 32768) * 16384);
  }
}

function readUSmart(buf, pos) {
  const b = buf[pos.p];
  if (b < 128) { pos.p += 1; return b; }
  const v = buf.readUInt16BE(pos.p);
  pos.p += 2;
  return v - 32768;
}

function readSSmart(buf, pos) {
  const b = buf[pos.p];
  if (b < 128) { pos.p += 1; return b - 64; }
  const v = buf.readUInt16BE(pos.p);
  pos.p += 2;
  return v - 49152;
}

class Envelope {
  constructor() {
    this.form = 0;
    this.start = 0;
    this.end = 0;
    this.numSegments = 2;
    this.durations = [0, 65535];
    this.peaks = [0, 65535];
    this.reset();
  }

  decode(buf, pos) {
    this.form = buf[pos.p++];
    this.start = buf.readInt32BE(pos.p); pos.p += 4;
    this.end = buf.readInt32BE(pos.p); pos.p += 4;
    this.decodeSegments(buf, pos);
  }

  decodeSegments(buf, pos) {
    this.numSegments = buf[pos.p++];
    this.durations = new Array(this.numSegments);
    this.peaks = new Array(this.numSegments);
    for (let i = 0; i < this.numSegments; i++) {
      this.durations[i] = buf.readUInt16BE(pos.p); pos.p += 2;
      this.peaks[i] = buf.readUInt16BE(pos.p); pos.p += 2;
    }
  }

  reset() {
    this.threshold = 0;
    this.phaseIdx = 0;
    this.stepVal = 0;
    this.amplitude = 0;
    this.ticks = 0;
  }

  step(period) {
    if (this.ticks >= this.threshold) {
      this.amplitude = this.peaks[this.phaseIdx++] * 32768;
      if (this.phaseIdx >= this.numSegments) this.phaseIdx = this.numSegments - 1;
      this.threshold = Math.trunc((this.durations[this.phaseIdx] / 65536) * period);
      if (this.threshold > this.ticks) {
        this.stepVal = Math.trunc((this.peaks[this.phaseIdx] * 32768 - this.amplitude) / (this.threshold - this.ticks));
      } else {
        this.stepVal = 0;
      }
    }
    this.amplitude += this.stepVal;
    this.ticks++;
    return Math.trunc((this.amplitude - this.stepVal) / 32768);
  }
}

class AudioFilter {
  constructor() {
    this.pairs = [0, 0];
    this.unity = [0, 0];
    this.phase = [
      [[0, 0, 0, 0], [0, 0, 0, 0]],
      [[0, 0, 0, 0], [0, 0, 0, 0]],
    ];
    this.mag = [
      [[0, 0, 0, 0], [0, 0, 0, 0]],
      [[0, 0, 0, 0], [0, 0, 0, 0]],
    ];
    this.coeff = [new Float64Array(8), new Float64Array(8)];
    this.invUnity = 1;
  }

  decode(buf, pos, env) {
    const c = buf[pos.p++];
    this.pairs[0] = c >> 4;
    this.pairs[1] = c & 15;
    if (c === 0) {
      this.unity[0] = this.unity[1] = 0;
      return;
    }
    this.unity[0] = buf.readUInt16BE(pos.p); pos.p += 2;
    this.unity[1] = buf.readUInt16BE(pos.p); pos.p += 2;
    const migrated = buf[pos.p++];
    for (let dir = 0; dir < 2; dir++) {
      for (let i = 0; i < this.pairs[dir]; i++) {
        this.phase[dir][0][i] = buf.readUInt16BE(pos.p); pos.p += 2;
        this.mag[dir][0][i] = buf.readUInt16BE(pos.p); pos.p += 2;
      }
    }
    for (let dir = 0; dir < 2; dir++) {
      for (let i = 0; i < this.pairs[dir]; i++) {
        if ((migrated & (1 << (dir * 4 + i))) !== 0) {
          this.phase[dir][1][i] = buf.readUInt16BE(pos.p); pos.p += 2;
          this.mag[dir][1][i] = buf.readUInt16BE(pos.p); pos.p += 2;
        } else {
          this.phase[dir][1][i] = this.phase[dir][0][i];
          this.mag[dir][1][i] = this.mag[dir][0][i];
        }
      }
    }
    if (migrated !== 0 || this.unity[1] !== this.unity[0]) {
      env.decodeSegments(buf, pos);
    }
  }

  adaptMag(dir, i, t) {
    let f = this.mag[dir][0][i] + t * (this.mag[dir][1][i] - this.mag[dir][0][i]);
    f *= 0.0015258789;
    return 1 - Math.pow(10, -f / 20);
  }

  adaptPhase(dir, i, t) {
    let f = this.phase[dir][0][i] + t * (this.phase[dir][1][i] - this.phase[dir][0][i]);
    f *= 0.00012207031;
    const hz = 32.703197 * Math.pow(2, f);
    return (hz * Math.PI * 2) / SAMPLE_RATE;
  }

  compute(dir, t) {
    if (dir === 0) {
      let u = this.unity[0] + (this.unity[1] - this.unity[0]) * t;
      u *= 0.0030517578;
      this.invUnity = Math.pow(0.1, u / 20);
    }
    const n = this.pairs[dir];
    if (n === 0) return 0;
    const c = this.coeff[dir];
    c.fill(0);
    let m0 = this.adaptMag(dir, 0, t);
    let p0 = this.adaptPhase(dir, 0, t);
    c[0] = -2 * m0 * Math.cos(p0);
    c[1] = m0 * m0;
    for (let i = 1; i < n; i++) {
      const m = this.adaptMag(dir, i, t);
      const ph = this.adaptPhase(dir, i, t);
      const a = -2 * m * Math.cos(ph);
      const b = m * m;
      c[i * 2 + 1] = c[i * 2 - 1] * b;
      c[i * 2] = c[i * 2 - 1] * a + c[i * 2 - 2] * b;
      for (let j = i * 2 - 1; j >= 2; j--) {
        c[j] += c[j - 1] * a + c[j - 2] * b;
      }
      c[1] += c[0] * a + b;
      c[0] += a;
    }
    if (dir === 0) {
      for (let i = 0; i < n * 2; i++) c[i] *= this.invUnity;
    }
    return n * 2;
  }
}

function evalWave(phase, amp, form) {
  if (form === 1) return ((phase & 32767) < 16384) ? amp : -amp;
  if (form === 2) return Math.trunc((SINE[phase & 32767] * amp) / 16384);
  if (form === 3) return Math.trunc(((phase & 32767) * amp) / 16384) - amp;
  if (form === 4) return Math.trunc((NOISE[Math.trunc(phase / 2607) & 32767] * amp) / 16384);
  return 0;
}

class Instrument {
  constructor() {
    this.pitch = new Envelope();
    this.volume = new Envelope();
    this.pitchMod = null;
    this.pitchModAmp = null;
    this.volMod = null;
    this.volModAmp = null;
    this.gatingRelease = null;
    this.gatingAttack = null;
    this.oscVol = [0, 0, 0, 0, 0];
    this.oscPitch = [0, 0, 0, 0, 0];
    this.oscDelay = [0, 0, 0, 0, 0];
    this.delayTime = 0;
    this.delayDecay = 100;
    this.filter = new AudioFilter();
    this.filterEnv = new Envelope();
    this.duration = 500;
    this.offset = 0;
  }

  decode(buf, pos) {
    this.pitch.decode(buf, pos);
    this.volume.decode(buf, pos);
    if (buf[pos.p] !== 0) {
      this.pitchMod = new Envelope(); this.pitchMod.decode(buf, pos);
      this.pitchModAmp = new Envelope(); this.pitchModAmp.decode(buf, pos);
    } else pos.p++;
    if (buf[pos.p] !== 0) {
      this.volMod = new Envelope(); this.volMod.decode(buf, pos);
      this.volModAmp = new Envelope(); this.volModAmp.decode(buf, pos);
    } else pos.p++;
    if (buf[pos.p] !== 0) {
      this.gatingRelease = new Envelope(); this.gatingRelease.decode(buf, pos);
      this.gatingAttack = new Envelope(); this.gatingAttack.decode(buf, pos);
    } else pos.p++;
    for (let i = 0; i < 10; i++) {
      const v = readUSmart(buf, pos);
      if (v === 0) break;
      const p = readSSmart(buf, pos);
      const d = readUSmart(buf, pos);
      if (i < 5) { this.oscVol[i] = v; this.oscPitch[i] = p; this.oscDelay[i] = d; }
    }
    this.delayTime = readUSmart(buf, pos);
    this.delayDecay = readUSmart(buf, pos);
    this.duration = buf.readUInt16BE(pos.p); pos.p += 2;
    this.offset = buf.readUInt16BE(pos.p); pos.p += 2;
    this.filter.decode(buf, pos, this.filterEnv);
  }

  synthesize(steps, durMs) {
    const out = new Float64Array(steps);
    if (durMs < 10) return out;
    const samplesPerMs = steps / durMs;
    this.pitch.reset();
    this.volume.reset();
    let pitchModStep = 0, pitchModBase = 0, pitchModPhase = 0;
    if (this.pitchMod) {
      this.pitchMod.reset(); this.pitchModAmp.reset();
      pitchModStep = Math.trunc(((this.pitchMod.end - this.pitchMod.start) * 32.768) / samplesPerMs);
      pitchModBase = Math.trunc((this.pitchMod.start * 32.768) / samplesPerMs);
    }
    let volModStep = 0, volModBase = 0, volModPhase = 0;
    if (this.volMod) {
      this.volMod.reset(); this.volModAmp.reset();
      volModStep = Math.trunc(((this.volMod.end - this.volMod.start) * 32.768) / samplesPerMs);
      volModBase = Math.trunc((this.volMod.start * 32.768) / samplesPerMs);
    }
    const phases = new Float64Array(5);
    const delays = new Int32Array(5);
    const volSteps = new Float64Array(5);
    const pitchSteps = new Float64Array(5);
    const pitchBases = new Float64Array(5);
    for (let i = 0; i < 5; i++) {
      if (this.oscVol[i] === 0) continue;
      const ratio = Math.pow(1.0057929410678534, this.oscPitch[i]);
      delays[i] = Math.trunc(this.oscDelay[i] * samplesPerMs);
      volSteps[i] = (this.oscVol[i] * 16384) / 100;
      pitchSteps[i] = Math.trunc(((this.pitch.end - this.pitch.start) * 32.768 * ratio) / samplesPerMs);
      pitchBases[i] = Math.trunc((this.pitch.start * 32.768 * ratio) / samplesPerMs);
    }

    let gatingOn = true, gatingOffTime = 0, gatingOnTime = 0;
    if (this.gatingRelease) { this.gatingRelease.reset(); this.gatingAttack.reset(); }

    for (let i = 0; i < steps; i++) {
      let pChange = this.pitch.step(steps);
      let vChange = this.volume.step(steps);
      if (this.pitchMod) {
        const mp = this.pitchMod.step(steps);
        const ma = this.pitchModAmp.step(steps);
        pChange += Math.trunc(evalWave(pitchModPhase, ma, this.pitchMod.form) / 2);
        pitchModPhase += Math.trunc((mp * pitchModStep) / 65536) + pitchModBase;
      }
      if (this.volMod) {
        const mv = this.volMod.step(steps);
        const ma = this.volModAmp.step(steps);
        vChange = Math.trunc((vChange * (Math.trunc(evalWave(volModPhase, ma, this.volMod.form) / 2) + 32768)) / 32768);
        volModPhase += Math.trunc((mv * volModStep) / 65536) + volModBase;
      }
      for (let h = 0; h < 5; h++) {
        if (this.oscVol[h] === 0) continue;
        const t = i + delays[h];
        if (t < steps) {
          out[t] += evalWave(Math.trunc(phases[h]), Math.trunc((vChange * volSteps[h]) / 32768), this.pitch.form);
          phases[h] += Math.trunc((pChange * pitchSteps[h]) / 65536) + pitchBases[h];
        }
      }
      if (this.gatingRelease) {
        const rel = this.gatingRelease.step(steps);
        const atk = this.gatingAttack.step(steps);
        if (gatingOn) {
          if (++gatingOnTime > Math.trunc(((this.gatingRelease.end - this.gatingRelease.start) * rel / 65536 + this.gatingRelease.start) * samplesPerMs)) {
            gatingOn = false; gatingOffTime = 0;
          }
        } else {
          out[i] = 0;
          if (++gatingOffTime > Math.trunc(((this.gatingAttack.end - this.gatingAttack.start) * atk / 65536 + this.gatingAttack.start) * samplesPerMs)) {
            gatingOn = true; gatingOnTime = 0;
          }
        }
      }
    }

    // Echo delay
    if (this.delayTime > 0 && this.delayDecay > 0) {
      const d = Math.trunc(this.delayTime * samplesPerMs);
      for (let i = d; i < steps; i++) {
        out[i] += (out[i - d] * this.delayDecay) / 100;
      }
    }

    // IIR / FIR filter
    if (this.filter.pairs[0] > 0 || this.filter.pairs[1] > 0) {
      this.filterEnv.reset();
      let t = this.filterEnv.step(steps + 1);
      let ff = this.filter.compute(0, t / 65536);
      let fb = this.filter.compute(1, t / 65536);
      if (steps >= ff + fb) {
        const copy = Float64Array.from(out);
        for (let i = 0; i < steps; i++) {
          if (i > 0) {
            t = this.filterEnv.step(steps + 1);
            if ((i & 63) === 0) {
              ff = this.filter.compute(0, t / 65536);
              fb = this.filter.compute(1, t / 65536);
            }
          }
          let s = copy[i] * this.filter.invUnity;
          for (let j = 0; j < ff && i - 1 - j >= 0; j++) s += copy[i - 1 - j] * this.filter.coeff[0][j];
          for (let j = 0; j < fb && i - 1 - j >= 0; j++) s -= out[i - 1 - j] * this.filter.coeff[1][j];
          out[i] = Math.max(-65536, Math.min(65536, s));
        }
      }
    }

    return out;
  }
}

/** Decodes an Archive 0x07 RS2 SoundEffect buffer into a standard 22,050 Hz 16-bit PCM WAV buffer */
export function synthesizeRS2SoundToWav(buf) {
  const pos = { p: 0 };
  const instruments = [];
  for (let i = 0; i < 10; i++) {
    if (pos.p >= buf.length) break;
    if (buf[pos.p] === 0) { pos.p++; continue; }
    const inst = new Instrument();
    inst.decode(buf, pos);
    instruments.push(inst);
  }
  const loopStart = pos.p + 2 <= buf.length ? buf.readUInt16BE(pos.p) : 0; pos.p += 2;
  const loopEnd = pos.p + 2 <= buf.length ? buf.readUInt16BE(pos.p) : 0; pos.p += 2;

  let endMs = 0;
  for (const inst of instruments) {
    endMs = Math.max(endMs, inst.duration + inst.offset);
  }
  const totalSamples = Math.max(256, Math.trunc((endMs * SAMPLE_RATE) / 1000));
  const mix = new Float64Array(totalSamples);

  for (const inst of instruments) {
    const durSamples = Math.trunc((inst.duration * SAMPLE_RATE) / 1000);
    const offSamples = Math.trunc((inst.offset * SAMPLE_RATE) / 1000);
    const wave = inst.synthesize(durSamples, inst.duration);
    for (let i = 0; i < durSamples && i + offSamples < totalSamples; i++) {
      mix[i + offSamples] += wave[i];
    }
  }

  // Soft-normalize peak to -1.5 dB so every RS2 SFX sounds punchy and balanced (no ear-splitting clipping or tiny whispers!)
  let peak = 1;
  for (let i = 0; i < totalSamples; i++) {
    const a = Math.abs(mix[i]);
    if (a > peak) peak = a;
  }
  const scale = peak > 24000 ? 24000 / peak : peak < 8000 ? Math.min(8, 18000 / peak) : 1;

  // Build 44-byte RIFF PCM WAV header + 16-bit samples
  const dataLen = totalSamples * 2;
  const wav = Buffer.alloc(44 + dataLen);
  wav.write('RIFF', 0, 4, 'ascii');
  wav.writeUInt32LE(36 + dataLen, 4);
  wav.write('WAVE', 8, 4, 'ascii');
  wav.write('fmt ', 12, 4, 'ascii');
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20); // PCM
  wav.writeUInt16LE(1, 22); // mono
  wav.writeUInt32LE(SAMPLE_RATE, 24);
  wav.writeUInt32LE(SAMPLE_RATE * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write('data', 36, 4, 'ascii');
  wav.writeUInt32LE(dataLen, 40);

  for (let i = 0; i < totalSamples; i++) {
    const v = Math.max(-32767, Math.min(32767, Math.round(mix[i] * scale)));
    wav.writeInt16LE(v, 44 + i * 2);
  }
  return { wav, bytesConsumed: pos.p, totalBytes: buf.length, durationSec: totalSamples / SAMPLE_RATE, instruments: instruments.length, loopStart, loopEnd };
}
