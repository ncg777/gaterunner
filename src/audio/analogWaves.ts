// Partial weights for four periodic functions. Index zero is the fundamental.
// sin(x)^9 = (126 sin x - 84 sin 3x + 36 sin 5x - 9 sin 7x + sin 9x) / 256.
const spectra = {
  'Sine⁹': [126, 0, -84, 0, 36, 0, -9, 0, 1].map(x => x / 256),
  // Fejér kernel of order 16 with its DC component removed.
  'Fejér': Array.from({ length: 15 }, (_, i) => (15 - i) / 120),
  'Primes': Array.from({ length: 16 }, (_, i) =>
    [1, 2, 3, 5, 7, 11, 13].includes(i + 1) ? 0.55 / Math.sqrt(i + 1) : 0),
  // Walsh sign pattern (-1)^popcount(i) on a descending spectrum.
  'Thue–Morse': Array.from({ length: 16 }, (_, i) =>
    (i.toString(2).split('1').length % 2 ? 1 : -1) * 0.6 / Math.sqrt(i + 1)),
};
export type MathWave = keyof typeof spectra;
const SIZE = 1024;

// Five octave bands shared by all voices. Build incrementally, once per module.
function build(weights: number[], cosine = false) {
  const sum = new Float64Array(SIZE);
  const bands: Float32Array[] = [];
  for (let h = 1; h <= 16; h++) {
    const w = weights[h - 1];
    if (w) for (let i = 0; i < SIZE; i++) {
      const angle = 2 * Math.PI * h * i / SIZE;
      sum[i] += w * (cosine ? Math.cos(angle) : Math.sin(angle));
    }
    if ((h & (h - 1)) === 0) {
      const table = new Float32Array(SIZE + 1);
      table.set(sum);
      table[SIZE] = table[0];
      bands.push(table);
    }
  }
  return bands;
}
const tables = {
  'Sine⁹': build(spectra['Sine⁹']),
  'Fejér': build(spectra['Fejér'], true),
  'Primes': build(spectra.Primes),
  'Thue–Morse': build(spectra['Thue–Morse']),
};

function read(table: Float32Array, p: number) {
  const i = p | 0;
  return table[i] + (table[i + 1] - table[i]) * (p - i);
}

export function mathWave(wave: MathWave, phase: number, step: number) {
  const bands = tables[wave], p = phase * SIZE;
  // Fade out each upper band before its highest harmonic reaches Nyquist.
  if (step >= 0.25) return read(bands[0], p);
  const band = step < 1 / 32 ? 4 : step < 1 / 16 ? 3 : step < 1 / 8 ? 2 : 1;
  const upper = read(bands[band], p);
  const blend = step * (4 << band) - 1;
  return blend <= 0 ? upper : upper + blend * (read(bands[band - 1], p) - upper);
}
