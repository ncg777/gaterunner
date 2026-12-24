import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Ducking, normalizeSidechain } from '../audio/sidechain';
import { renderDevelopment } from '../audio/developmentRender';
import { createWaveshaperProcessor } from '../audio/trackDistortion';
import { normalizeWaveshaperSettings } from '../audio/waveshaper';
import { curveValue, normalizeDevelopment, parameterDefinitions, type Automation } from '../domain/development';
import { clonePresetData, normalizePresetData } from '../presets';

test('peak compressor follows ratio and release, with bounded controls and dry bypass', () => {
  const settings = normalizeSidechain({ source: 'key', threshold: -20, ratio: 2, attack: -5, release: 10 });
  assert.equal(settings.attack, 0.1);
  const detector = new Ducking(48000, settings);
  let gain = 1;
  for (let i = 0; i < 480; i++) gain = detector.tick(1);
  assert.ok(Math.abs(gain - 10 ** (-10 / 20)) < 1e-6);
  assert.ok(detector.tick(0) > gain);
  detector.set({ ...settings, mix: 0 });
  assert.equal(detector.tick(1), 1);
});

test('a later key ducks a rendered stem without changing the key or cached preset', async () => {
  const project = normalizePresetData({ bpm: 160, tracks: ['target', 'key'].map(id => ({
    id, name: id, sequenceInput: '1 1', gain: 0, attack: 0.001, release: 0.01,
  })) });
  const copy = clonePresetData(project);
  copy.tracks[0].sidechain = normalizeSidechain({ source: 'key', threshold: -60, ratio: 12 });
  assert.equal(project.tracks[0].sidechain.source, '');
  const render = (p: typeof project) => renderDevelopment(p, { range: { start: 0, end: 0.25, unit: 'seconds' } });
  const plain = await render(project), ducked = await render(copy);
  const energy = (x: Float32Array) => x.reduce((a, b) => a + b*b, 0);
  assert.ok(energy(ducked.stems[0].channels[0]) < energy(plain.stems[0].channels[0]) * 0.8);
  assert.deepEqual(ducked.stems[1].channels, plain.stems[1].channels);
  copy.tracks[0].sidechain.source = 'missing';
  assert.deepEqual((await render(copy)).stems[0].channels, plain.stems[0].channels);
});

test('looping curves animate mix from zero and move named drive coefficients', () => {
  const curve: Automation = { id: 'a', target: 'waveshaper.mix', interpolation: 'linear', loop: true,
    points: [{ beat: 0, value: 0 }, { beat: 1, value: 100 }] };
  assert.equal(curveValue(curve, 2.25, 0), 25);
  const settings = normalizeWaveshaperSettings({ enabled: true, curve: 'saturation', mix: 0, dcBlock: false });
  const defs = parameterDefinitions([], [], 'rhythmic', settings);
  for (const target of ['drive.k','waveshaper.mix','limiterGain','sidechain.attack','chorusDepth','phaserQ']) {
    assert.equal(defs[target].scope, 'bus');
  }
  const development = normalizeDevelopment({ enabled: true, automation: [curve, {
    ...curve, id: 'b', target: 'drive.k', points: [{ beat: 0, value: 1 }, { beat: 1, value: 8 }],
  }] });
  const shape = createWaveshaperProcessor(settings, 1000, development, 60);
  assert.equal(shape(0.25), 0.25);
  let value = 0;
  for (let i = 1; i < 990; i++) value = shape(0.25);
  assert.ok(value > 0.9);
});

test('live detector follows either channel, releases on silence and stops on disposal', async () => {
  const globals = globalThis as any;
  let Processor: any;
  globals.sampleRate = 48000;
  globals.AudioWorkletProcessor = class { port = {} };
  globals.registerProcessor = (_name: string, ctor: unknown) => { Processor = ctor; };
  try {
    await import('../audio/sidechain.worklet');
    const processor = new Processor();
    const settings = normalizeSidechain({ attack: 0.1, release: 5 });
    processor.port.onmessage({ data: settings });
    const reference = new Ducking(48000, settings);
    const quiet = new Float32Array(128), loud = quiet.slice().fill(0.5), out = quiet.slice();
    for (const input of [[quiet, loud], [loud, quiet], []]) {
      assert.equal(processor.process([input], [[out]]), true);
      for (const value of out) assert.equal(value, Math.fround(reference.tick(input.length ? 0.5 : 0)));
    }
    processor.port.onmessage({ data: null });
    assert.equal(processor.process([[]], [[out]]), false);
  } finally {
    for (const key of ['sampleRate', 'AudioWorkletProcessor', 'registerProcessor']) delete globals[key];
  }
});
