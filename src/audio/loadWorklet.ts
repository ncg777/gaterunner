import type { BaseContext } from 'tone';

// Tone 15.1.22 caches one addAudioWorkletModule promise for the entire context.
// Register each processor independently, sharing in-flight loads of the same module.
export function workletLoader(importModule: () => Promise<{ default: string }>) {
  const loads = new WeakMap<BaseAudioContext, Promise<void>>();
  return ({ rawContext }: Pick<BaseContext, 'rawContext'>): Promise<void> => {
    const existing = loads.get(rawContext);
    if (existing) return existing;

    const ready = importModule().then(({ default: url }) => {
      if (!rawContext.audioWorklet) throw new Error('Audio worklets require HTTPS or localhost.');
      return rawContext.audioWorklet.addModule(url);
    });
    loads.set(rawContext, ready);
    ready.catch(() => loads.delete(rawContext));
    return ready;
  };
}
