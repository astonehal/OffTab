// signalsmith-stretch ships no types. Only the calls the spike makes are declared.
declare module 'signalsmith-stretch' {
  export interface StretchSchedule {
    output: number;
    input: number;
    rate: number;
    active: boolean;
  }
  export interface StretchNode extends AudioWorkletNode {
    addBuffers(channels: Float32Array[]): Promise<number>;
    dropBuffers(): Promise<unknown>;
    schedule(change: StretchSchedule): Promise<unknown>;
    configure(config: { blockMs: number; preset: string }): Promise<unknown>;
    latency(): Promise<number>;
  }
  export default function SignalsmithStretch(context: BaseAudioContext): Promise<StretchNode>;
}
