import { compileControl, type TrackDevelopment } from '../domain/development.js';
import { driveParameters, movingCurve, resolveWaveshaperCurve, type WaveshaperSettings } from './waveshaper.js';

export const TANH_CURVE = Float32Array.from(
  { length: 1024 },
  (_, index) => Math.tanh(index / 1023 * 2 - 1),
);

export function lookupTransferCurve(curve: Float32Array, input: number): number {
  if (curve.length < 2) return Number.isFinite(input) ? input : 0;
  if (Number.isNaN(input)) return 0;
  const position = (Math.max(-1, Math.min(1, input)) + 1) * 0.5 * (curve.length - 1);
  const lower = Math.floor(position);
  const upper = Math.min(curve.length - 1, lower + 1);
  const value = curve[lower] + (curve[upper] - curve[lower]) * (position - lower);
  return Number.isFinite(value) ? value : 0;
}

export function getWaveshaperHighpassCoefficients(sampleRate: number) {
  const safeSampleRate = Number.isFinite(sampleRate) && sampleRate > 20 ? sampleRate : 44100;
  const frequency = 10;
  const q = Math.SQRT1_2;
  const omega = 2 * Math.PI * frequency / safeSampleRate;
  const cosine = Math.cos(omega);
  const alpha = Math.sin(omega) / (2 * q);
  const denominator = 1 + alpha;
  const b0 = (1 + cosine) / (2 * denominator);
  return {
    frequency,
    q,
    qDb: 20 * Math.log10(q),
    b0,
    b1: -2 * b0,
    b2: b0,
    a1: -2 * cosine / denominator,
    a2: (1 - alpha) / denominator,
  };
}

export function getWaveshaperLevels(settings: WaveshaperSettings) {
  const driveDb = Number.isFinite(settings.inputDriveDb)
    ? Math.max(-24, Math.min(36, settings.inputDriveDb)) : 0;
  const mix = Number.isFinite(settings.mix) ? Math.max(0, Math.min(100, settings.mix)) / 100 : 0;
  return { drive: Math.pow(10, driveDb / 20), mix };
}

export function createWaveshaperProcessor(
  settings: WaveshaperSettings,
  sampleRate: number,
  development?: TrackDevelopment,
  bpm = 120,
): (input: number) => number {
  const { drive, mix } = getWaveshaperLevels(settings);
  if (!settings.enabled || (!development && mix === 0)) return input => input;
  const { curve, error } = resolveWaveshaperCurve(settings);
  if (!curve || error) return input => input;
  const active = (key: string) => development?.enabled && (development.automation.some(c => c.target === key)
    || development.snapshots.some(s => s.values[key] !== undefined));
  const control = (key: string, base: number) => active(key)
    ? compileControl(development, key, base, 0, undefined, undefined, bpm * 0.005 / 60) : undefined;
  const driveAt = control('waveshaper.inputDriveDb', settings.inputDriveDb);
  const mixAt = control('waveshaper.mix', settings.mix);
  const params = driveParameters(settings);
  const values = Object.fromEntries(params.map(p => [p.name, p.value]));
  const routes = params.flatMap(p => {
    const at = control('drive.' + p.name, p.value);
    return at ? [{ name: p.name, at, integer: p.step === 1 }] : [];
  });
  const evaluate = routes.length ? movingCurve(settings, values) : undefined;
  let frame = 0;
  const coefficients = getWaveshaperHighpassCoefficients(sampleRate);
  const dcBlock = settings.dcBlock;
  let state1 = 0;
  let state2 = 0;
  return input => {
    if (!Number.isFinite(input)) {
      state1 = 0;
      state2 = 0;
      return 0;
    }
    const beat = frame++ * bpm / (60 * sampleRate);
    const level = driveAt ? 10 ** (Number(driveAt(beat)) / 20) : drive;
    const blend = mixAt ? Number(mixAt(beat)) / 100 : mix;
    let wet: number;
    if (evaluate) {
      for (const route of routes) {
        const value = Number(route.at(beat));
        values[route.name] = route.integer ? Math.round(value) : value;
      }
      try {
        wet = Math.max(-1, Math.min(1, evaluate(Math.max(-1, Math.min(1, input * level)))));
      } catch {
        // A moving custom parameter can cross a singularity.
        return input;
      }
    } else wet = lookupTransferCurve(curve, input * level);
    if (dcBlock) {
      const filtered = coefficients.b0 * wet + state1;
      state1 = coefficients.b1 * wet - coefficients.a1 * filtered + state2;
      state2 = coefficients.b2 * wet - coefficients.a2 * filtered;
      wet = filtered;
    }
    const output = input * (1 - blend) + wet * blend;
    if (Number.isFinite(output) && Number.isFinite(state1) && Number.isFinite(state2)) return output;
    state1 = 0;
    state2 = 0;
    return 0;
  };
}