import { GeneratorDSP, type GeneratorSample } from './generatorDSP.js';
import { GENERATOR_MODULATION, GENERATOR_MODE_MODULATION, type GeneratorEngines, type GeneratorMode, type GeneratorModulation } from './generatorSettings.js';

// AudioWorklet globals are absent from TypeScript's DOM library.
declare const sampleRate: number;
declare const currentFrame: number;
declare class AudioWorkletProcessor {
  readonly port: MessagePort;
  constructor(options?: AudioWorkletNodeOptions);
}
declare function registerProcessor(name: string, processor: typeof AudioWorkletProcessor): void;
type Event = { type: 'attack' | 'release' | 'reset' | 'settings' | 'cancel'; frame: number; stop?: number;
  mono?: boolean; settings?: GeneratorEngines };
// All voices in a context share one copy of each imported PCM asset.
const assets = new Map<string, GeneratorSample>();
class GeneratorProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return Object.entries(GENERATOR_MODULATION).map(([name, bounds]) => ({ name, defaultValue: 0,
      minValue: bounds.min, maxValue: bounds.max, automationRate: 'a-rate' }));
  }
  private mode?: GeneratorMode;
  private dsp?: GeneratorDSP;
  private events: Event[] = [];
  private active = false;
  private continuous = false;
  private disposed = false;
  private start = 0;
  private releaseFrame = Infinity;
  private end = Infinity;
  private varying: (keyof GeneratorModulation)[] = [];
  private values: GeneratorModulation = {};
  private modulationKeys: readonly (keyof GeneratorModulation)[] = [];
  constructor(options?: AudioWorkletNodeOptions) {
    super(options);
    const initial = options?.processorOptions as { mode?: GeneratorMode; settings?: GeneratorEngines } | undefined;
    this.mode = initial?.mode;
    if (this.mode) this.modulationKeys = GENERATOR_MODE_MODULATION[this.mode];
    if (this.mode && initial?.settings) this.dsp = this.create(initial.settings);
    this.port.onmessage = ({ data }) => {
      if (data.type === 'asset') {
        assets.set(data.asset.hash, data.asset);
        this.port.postMessage({ hash: data.asset.hash });
      } else if (data.type === 'dispose') {
        this.disposed = true; this.active = false; this.events = []; this.dsp = undefined;
      } else if (data.type === 'cancel') {
        this.events = this.events.filter(e => e.frame < data.frame || e.type === 'settings');
        this.events.push(data as Event); this.events.sort((a, b) => a.frame - b.frame);
      } else {
        this.events.push(data as Event); this.events.sort((a, b) => a.frame - b.frame);
      }
    };
  }
  private create(settings: GeneratorEngines) {
    return new GeneratorDSP(this.mode!, settings, sampleRate, assets.get(settings.granular.asset));
  }
  process(inputs: Float32Array[][], outputs: Float32Array[][], parameters: Record<string, Float32Array>) {
    if (this.disposed) return false;
    if (!this.mode || !this.dsp) return true;
    const output = outputs[0]?.[0];
    if (!output) return true;
    if (currentFrame >= this.end) this.active = false;
    // Retained voice pools have many silent sources. Keep their scheduled state,
    // but avoid pitch calculation and per-sample work for entirely silent quanta.
    if (!this.active && !this.continuous && (!this.events.length || this.events[0].frame >= currentFrame + output.length)) {
      output.fill(0); return true;
    }
    const frequencies = inputs[0]?.[0], detunes = inputs[1]?.[0];
    // Web Audio delivers one value for constant AudioParams. Resolve those
    // once per quantum and visit only genuinely varying routes per sample.
    const varying = this.varying;
    varying.length = 0;
    for (const key of this.modulationKeys) {
      const p = parameters[key];
      if (p.length === 1) this.values[key] = p[0];
      else varying.push(key);
    }
    let lastDetune = NaN, pitchScale = 2;
    for (let i = 0; i < output.length; i++) {
      const frame = currentFrame + i;
      if (!this.active && !this.continuous && (!this.events.length || this.events[0].frame > frame)) {
        output[i] = 0; continue;
      }
      const detune = detunes?.[i] ?? 0;
      if (detune !== lastDetune) {
        lastDetune = detune;
        pitchScale = detune === 0 ? 2 : 2 * 2 ** (detune / 1200);
      }
      const frequency = (frequencies?.[i] ?? 0) * pitchScale;
      while (this.events.length && this.events[0].frame <= frame) {
        const event = this.events.shift()!;
        if (event.type === 'attack') {
          this.dsp.attack(frequency, this.continuous && !!event.mono);
          this.continuous = !!event.mono;
          this.start = event.frame; this.releaseFrame = Infinity; this.end = event.stop ?? Infinity;
          this.active = true;
        } else if (event.type === 'release') {
          this.releaseFrame = event.frame;
          if (event.stop !== undefined) this.end = event.stop;
        } else if (event.type === 'cancel') {
          this.releaseFrame = Infinity; this.end = Infinity;
        } else if (event.type === 'reset') { this.active = false; this.continuous = false; }
        else if (event.settings) {
          if (this.mode === 'granular') {
            // Asset changes start a fresh cloud; other edits preserve sounding grains.
            const asset = assets.get(event.settings.granular.asset);
            if (asset && this.dsp.sampleHash !== asset.hash) {
              this.dsp = this.create(event.settings); this.dsp.attack(frequency);
            } else this.dsp.set(event.settings);
          } else this.dsp.set(event.settings);
        }
      }
      if (frame >= this.end) this.active = false;
      if (!this.active && !this.continuous) { output[i] = 0; continue; }
      for (let j = 0; j < varying.length; j++) {
        const key = varying[j];
        this.values[key] = parameters[key][i];
      }
      // Mono oscillators keep phase/string state across gaps. Granular stops launching
      // grains at release and resumes after a legato cancellation or another attack.
      const value = this.dsp.sample(frequency, (frame - this.start) / sampleRate,
        (this.releaseFrame - this.start) / sampleRate, this.values);
      output[i] = this.active ? value : 0;
    }
    return true;
  }
}
registerProcessor('gaterunner-generators', GeneratorProcessor);
