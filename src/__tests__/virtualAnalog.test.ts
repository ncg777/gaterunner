import assert from 'node:assert/strict';
import test from 'node:test';
import { ANALOG_FILTERS, ANALOG_WAVES, normalizeGeneratorEngines } from '../audio/generatorSettings.js';
import { GeneratorDSP } from '../audio/generatorDSP.js';
import { mathWave } from '../audio/analogWaves.js';

const mode = 'virtual-analog';
const settings = (patch: object) => normalizeGeneratorEngines({ [mode]: patch });

test('analog patch bounds and discrete choices survive malformed imports', () => {
  const p = settings({ filter: 'unknown', waveA: [], waveB: 'Primes', mix: 2, coarse: -50, cutoff: NaN })[mode];
  assert.equal(p.filter, 'Low-pass 12');
  assert.equal(p.waveA, 'Saw');
  assert.equal(p.waveB, 'Primes');
  assert.equal(p.mix, 1);
  assert.equal(p.coarse, -24);
  assert.equal(p.cutoff, 3200);
});

test('math tables reproduce sine to the ninth and discard high partials above Nyquist', () => {
  for (let i = 0; i < 1024; i++) {
    const p = i / 1024;
    const sine = Math.sin(2 * Math.PI * p);
    assert.ok(Math.abs(mathWave('Sine⁹', p, 0.001) - sine ** 9) < 1e-6);
    assert.ok(Math.abs(mathWave('Primes', p, 0.26) - 0.55 * sine) < 1e-6);
    for (const boundary of [1 / 64, 1 / 32, 1 / 16, 1 / 8, 1 / 4]) {
      const a = mathWave('Thue–Morse', p, boundary - 1e-9);
      assert.ok(Math.abs(a - mathWave('Thue–Morse', p, boundary)) < 1e-6);
    }
  }
});

test('all analog wave/filter combinations stay bounded under extreme sweeps', () => {
  for (const waveA of ANALOG_WAVES) for (const filter of ANALOG_FILTERS) {
    const dsp = new GeneratorDSP(mode, settings({ waveA, filter, resonance: 1, drive: 24, coarse: 24, mix: 0.2 }), 44100);
    dsp.attack(55);
    let peak = 0;
    for (let i = 0; i < 4096; i++) {
      const y = dsp.sample(55 * 2 ** (i / 450), i / 44100, 1, { analogCutoff: i % 64 < 32 ? 96 : -96 });
      peak = Math.max(peak, Math.abs(y));
    }
    assert.ok(peak > 0.001 && peak <= 0.75, waveA + ' / ' + filter);
  }
});

test('analog modulation, phase continuity and repeatable reattacks', () => {
  const dsp = new GeneratorDSP(mode, settings({ waveA: 'Thue–Morse', waveB: 'Pulse', noise: 0.1 }), 48000);
  function play(mod = {}, legato = false) {
    dsp.attack(220, legato);
    return Float32Array.from({ length: 2048 }, (_, i) => dsp.sample(220, i / 48000, 1, mod));
  }
  const dry = play();
  assert.notDeepEqual(play({}, true), dry);
  assert.deepEqual(play(), dry);
  for (const mod of [{ analogMix: 0.5 }, { analogCutoff: -36 }, { analogShape: -1 }, { pulseWidth: 0.2 }]) {
    assert.notDeepEqual(play(mod), dry);
  }
  dsp.set(settings({ waveA: 'Sine', mix: 0, sub: 0, drift: 0 }));
  dsp.attack(24500);
  assert.equal(dsp.sample(24500, 0, 1), 0);
});
