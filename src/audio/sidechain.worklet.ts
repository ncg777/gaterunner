import { Ducking, type Sidechain } from './sidechain.js';

declare const sampleRate: number;
declare class AudioWorkletProcessor { readonly port: MessagePort }
declare function registerProcessor(name: string, processor: typeof AudioWorkletProcessor): void;

class SidechainProcessor extends AudioWorkletProcessor {
  private detector?: Ducking;
  private disposed = false;
  constructor() {
    super();
    this.port.onmessage = ({ data }: MessageEvent<Sidechain | null>) => {
      if (!data) this.disposed = true;
      else if (this.detector) this.detector.set(data);
      else this.detector = new Ducking(sampleRate, data);
    };
  }
  process(inputs: Float32Array[][], outputs: Float32Array[][]) {
    if (this.disposed) return false;
    const [left, right] = inputs[0], gain = outputs[0][0];
    for (let i = 0; i < gain.length; i++) {
      gain[i] = this.detector?.tick(Math.max(Math.abs(left?.[i] ?? 0), Math.abs(right?.[i] ?? 0))) ?? 1;
    }
    return true;
  }
}
registerProcessor('gaterunner-sidechain', SidechainProcessor);
