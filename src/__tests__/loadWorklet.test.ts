import assert from 'node:assert/strict';
import { test } from 'node:test';
import { workletLoader } from '../audio/loadWorklet';

function context(addModule: (url: string) => Promise<void>) {
  return { rawContext: { audioWorklet: { addModule } } as AudioContext };
}

test('generator, sidechain and pulse register once each per audio context, in either order', async () => {
  const generator = workletLoader(async () => ({ default: 'generator.js' }));
  const sidechain = workletLoader(async () => ({ default: 'sidechain.js' }));
  const pulse = workletLoader(async () => ({ default: 'pulse.js' }));
  for (const first of [generator, sidechain, pulse]) {
    const urls: string[] = [];
    const audio = context(async url => { urls.push(url); });
    await first(audio);
    await Promise.all([generator(audio), sidechain(audio), sidechain(audio), pulse(audio)]);
    assert.deepEqual(urls.sort(), ['generator.js', 'pulse.js', 'sidechain.js']);
  }
});

test('a failed registration can be retried without reloading other processors', async () => {
  const urls: string[] = [];
  const audio = context(async url => {
    urls.push(url);
    if (urls.length === 2) throw new Error('load failed');
  });
  const generator = workletLoader(async () => ({ default: 'generator.js' }));
  const sidechain = workletLoader(async () => ({ default: 'sidechain.js' }));
  await generator(audio);
  await assert.rejects(sidechain(audio), /load failed/);
  await generator(audio);
  await sidechain(audio);
  assert.deepEqual(urls, ['generator.js', 'sidechain.js', 'sidechain.js']);
});
