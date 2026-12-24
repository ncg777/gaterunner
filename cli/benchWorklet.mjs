// Run with node --import tsx cli/benchWorklet.mjs. Synthetic inputs, no audio device.
import { GENERATOR_MODULATION, normalizeGeneratorEngines } from '../src/audio/generatorSettings.ts';
let Processor;
Object.assign(globalThis, { currentFrame: 0, sampleRate: 48000,
  AudioWorkletProcessor: class { port = {} },
  registerProcessor: (_, ctor) => { Processor = ctor } });
await import('../src/audio/generator.worklet.ts');
for (const mode of ['virtual-analog', 'pulse', 'fm']) {
  const processor = new Processor({ processorOptions: { mode, settings: normalizeGeneratorEngines({}) } });
  const params = Object.fromEntries(Object.keys(GENERATOR_MODULATION).map(k => [k, Float32Array.of(0)]));
  const input = [[new Float32Array(128).fill(110)], [new Float32Array(128)]];
  const output = [[new Float32Array(128)]];
  globalThis.currentFrame = 0;
  processor.port.onmessage({ data: { type: 'attack', frame: 0 } });
  const times = [];
  for (let run = 0; run < 9; run++) {
    const start = performance.now();
    for (let block = 0; block < 5000; block++) {
      processor.process(input, output, params);
      globalThis.currentFrame += 128;
    }
    if (run >= 2) times.push(performance.now() - start);
  }
  console.log(mode, times.sort((a,b) => a-b)[3].toFixed(2), 'ms / 5000 blocks');
}
