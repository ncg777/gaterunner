export const dynamics = {
  threshold: ['Threshold (dB)', -60, 0, -24],
  ratio: ['Ratio', 1, 20, 4],
  attack: ['Attack (ms)', 0.1, 200, 5],
  release: ['Release (ms)', 5, 2000, 150],
  mix: ['Mix (%)', 0, 100, 100],
} as const;
export type DynamicsKey = keyof typeof dynamics;
export type Sidechain = { source: string } & Record<DynamicsKey, number>;

export function normalizeSidechain(value?: Partial<Sidechain>): Sidechain {
  const result = { source: typeof value?.source === 'string' ? value.source : '' } as Sidechain;
  for (const key of Object.keys(dynamics) as DynamicsKey[]) {
    const [, min, max, fallback] = dynamics[key];
    const v = value?.[key];
    result[key] = typeof v === 'number' && Number.isFinite(v) ? Math.max(min, Math.min(max, v)) : fallback;
  }
  return result;
}

/** Stereo-linked peak detector. Smooth linear gain, leaving the key signal untouched. */
export class Ducking {
  private gain = 1;
  private threshold = 1;
  private slope = 0;
  private attack = 1;
  private release = 1;
  private mix = 1;
  constructor(private rate: number, settings: Sidechain) { this.set(settings); }
  set(s: Sidechain) {
    this.threshold = 10 ** (s.threshold / 20);
    this.slope = 1 / s.ratio - 1;
    this.attack = -Math.expm1(-1000 / (this.rate * s.attack));
    this.release = -Math.expm1(-1000 / (this.rate * s.release));
    this.mix = s.mix / 100;
  }
  tick(peak: number) {
    const target = peak > this.threshold ? (peak / this.threshold) ** this.slope : 1;
    this.gain += (target - this.gain) * (target < this.gain ? this.attack : this.release);
    return 1 + this.mix * (this.gain - 1);
  }
}
