export type EngineId = 'signalsmith' | 'soundtouch' | 'element';

export interface TempoEngine {
  load(file: { buffer: AudioBuffer; blob: Blob }): Promise<void>;
  play(): Promise<void>;
  pause(): void;
  stop(): void;
  seek(seconds: number): void; // original-track seconds
  setRate(rate: number): void; // 0.5 to 1.2
  position(): number; // original-track seconds
  dispose(): void;
  /** Called when the track's end stops the engine. */
  onEnded?: () => void;
}
export type CreateEngine = (context: AudioContext, output: AudioNode) => TempoEngine;
