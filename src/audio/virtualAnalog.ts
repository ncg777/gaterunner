import { mathWave } from './analogWaves.js';
import type { GeneratorEngines, GeneratorModulation } from './generatorSettings.js';

type Patch = GeneratorEngines['virtual-analog'];
const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));
const wrap = (p: number) => p - Math.floor(p);

// Polynomial step correction around a saw reset or either pulse edge.
function blep(p: number, step: number) {
  if (p < step) return -((1 - p / step) ** 2);
  if (p > 1 - step) return (1 + (p - 1) / step) ** 2;
  return 0;
}

function oscillator(wave: Patch['waveA'], p: number, step: number, width: number, shape: number, sine: (p: number) => number) {
  if (step >= 0.5) return 0;
  const fade = Math.min(1, (0.5 - step) * 20);
  if (wave === 'Sine') return fade * sine(p);
  if (wave === 'Triangle') return fade * (1 - 4 * Math.abs(p - 0.5));
  if (wave === 'Saw') return fade * (2 * p - 1 - blep(p, step));
  if (wave !== 'Pulse') {
    const y = mathWave(wave, p, step);
    if (shape === 1) return fade * y;
    const base = sine(wave === 'Fejér' ? p + 0.25 : p);
    return fade * (base + shape * (y - base));
  }
  // Remove the pulse's width-dependent mean before driving the filter.
  return fade * (2 * (Number(p < width) - width) + blep(p, step) - blep(wrap(p - width), step));
}

// Trapezoidal state-variable filter. The second stage is only run for LP24.
class Filter {
  private s1 = 0;
  private s2 = 0;
  reset() { this.s1 = this.s2 = 0; }
  tick(x: number, g: number, k: number, mode: Patch['filter']) {
    const band = (this.s1 + g * (x - this.s2)) / (1 + g * (g + k));
    const low = this.s2 + g * band;
    this.s1 = 2 * band - this.s1;
    this.s2 = 2 * low - this.s2;
    if (mode === 'High-pass') return x - k * band - low;
    if (mode === 'Band-pass') return band;
    return low;
  }
}

const CONTROL = 16;
export class VirtualAnalog {
  private a = 0;
  private b = 0;
  private sub = 0;
  private driftPhase = 0;
  private seed = 1;
  private first = new Filter();
  private second = new Filter();
  private frame = 0;
  private ratioA = 1;
  private ratioB = 1;
  private g = 0;
  private delta = 0;
  private gain = 1;
  private tune = 1;
  private damping = 1;

  constructor(private patch: Patch, private rate: number, private sine: (p: number) => number) {
    this.set(patch);
  }
  set(patch: Patch) {
    if (patch.filter !== this.patch.filter) this.second.reset();
    this.patch = patch;
    this.gain = 10 ** (patch.drive / 20);
    this.tune = 2 ** ((patch.coarse * 100 + patch.fine) / 1200);
    this.damping = 1.414 - 1.27 * patch.resonance;
  }
  reset(hz: number) {
    this.a = this.b = this.sub = this.frame = this.g = this.delta = 0;
    this.first.reset();
    this.second.reset();
    this.seed = (Math.round(hz * 65536) | 1);
    this.driftPhase = wrap(hz * 0.017);
  }
  sample(hz: number, mod: GeneratorModulation) {
    const s = this.patch;
    // Slow drift and filter tuning at control rate, with a continuous cutoff ramp.
    if ((this.frame++ & (CONTROL - 1)) === 0) {
      const drift = s.drift / 1200;
      this.ratioA = drift ? 2 ** (drift * this.sine(this.driftPhase)) : 1;
      this.ratioB = this.tune * (drift ? 2 ** (drift * this.sine(this.driftPhase * 1.37 + 0.31)) : 1);
      this.driftPhase = (this.driftPhase + CONTROL * 0.17 / this.rate) % 100;
      const tracked = s.tracking ? (hz / 440) ** s.tracking : 1;
      const cutoff = s.cutoff * tracked * 2 ** ((mod.analogCutoff ?? 0) / 12);
      const target = Math.tan(Math.PI * clamp(cutoff / this.rate, 10 / this.rate, 0.45));
      if (this.frame === 1) this.g = target;
      this.delta = (target - this.g) / CONTROL;
    }
    this.g += this.delta;
    const da = hz / this.rate * this.ratioA, db = hz / this.rate * this.ratioB;
    const width = clamp(s.width + (mod.pulseWidth ?? 0), 0.04, 0.96);
    const shape = clamp(s.shape + (mod.analogShape ?? 0), 0, 1);
    const mix = clamp(s.mix + (mod.analogMix ?? 0), 0, 1);
    let x = mix < 1 ? (1 - mix) * oscillator(s.waveA, this.a, da, width, shape, this.sine) : 0;
    if (mix > 0) x += mix * oscillator(s.waveB, this.b, db, width, shape, this.sine);
    if (s.sub) x += s.sub * oscillator('Sine', this.sub, da / 2, width, shape, this.sine);
    this.a = wrap(this.a + da);
    this.b = wrap(this.b + db);
    this.sub = wrap(this.sub + da / 2);
    if (s.noise) {
      let n = this.seed;
      n ^= n << 13; n ^= n >>> 17; n ^= n << 5;
      this.seed = n;
      x += s.noise * n / 2147483648;
    }
    x *= this.gain / (1 + s.sub + s.noise);
    if (s.drive) x /= Math.sqrt(1 + x * x);
    let y = this.first.tick(x, this.g, this.damping, s.filter);
    if (s.filter === 'Low-pass 24') y = this.second.tick(y, this.g, 1.414, s.filter);
    return 0.75 * y / Math.sqrt(1 + y * y);
  }
}
