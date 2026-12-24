import * as Tone from 'tone';
import type { PresetTrackData } from '../presets.js';

interface Bus {
  mixGain: Tone.Gain;
  duckGain: Tone.Gain;
  detector?: AudioWorkletNode;
  keyBus?: Tone.Gain;
}
const modules = new WeakMap<Tone.BaseContext, Promise<void>>();

export function disposeDetector(bus: Bus) {
  if (!bus.detector) return;
  // Removing or rerouting the key may already have removed this edge.
  try { bus.keyBus?.disconnect(bus.detector); }
  catch (error) {
    if (!(error instanceof DOMException && error.name === 'InvalidAccessError')) throw error;
  }
  bus.detector.disconnect();
  bus.detector.port.postMessage(null);
  bus.detector.port.close();
  bus.detector = bus.keyBus = undefined;
  bus.duckGain.gain.value = 1;
}

export async function syncDetectors(tracks: PresetTrackData[], buses: Record<string, Bus>, current: () => boolean) {
  const context = Tone.getContext();
  if (tracks.some(t => t.sidechain.source && buses[t.id])) {
    let ready = modules.get(context);
    if (!ready) {
      ready = import('./sidechain.worklet?worker&url').then(({ default: url }) => context.addAudioWorkletModule(url));
      modules.set(context, ready);
      ready.catch(() => modules.delete(context));
    }
    await ready;
    if (!current()) return;
  }
  for (const track of tracks) {
    const bus = buses[track.id];
    if (!bus) continue;
    const key = Object.hasOwn(buses, track.sidechain.source) ? buses[track.sidechain.source]?.mixGain : undefined;
    if (bus.keyBus !== key || key === bus.mixGain) disposeDetector(bus);
    if (!key || key === bus.mixGain) continue;
    if (!bus.detector) {
      bus.detector = context.createAudioWorkletNode('gaterunner-sidechain', {
        numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1],
      });
      bus.keyBus = key;
      Tone.connect(bus.detector, bus.duckGain.gain);
      bus.duckGain.gain.value = 0;
    }
    // Routing edits can disconnect every outgoing edge. Web Audio deduplicates repeated connects.
    key.connect(bus.detector);
    bus.detector.port.postMessage({ ...track.sidechain });
  }
}
