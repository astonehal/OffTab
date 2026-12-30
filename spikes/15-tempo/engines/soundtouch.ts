import { SoundTouchNode } from '@soundtouchjs/audio-worklet';
import processorUrl from '@soundtouchjs/audio-worklet/processor?url';
import { clamp, endWatcher, Timeline } from './timeline.ts';
import type { TempoEngine } from './types.ts';

/** How far ahead of the clock a start is scheduled, as in the #14 player. */
const LEAD = 0.02;

/**
 * Seconds of output the processor holds back. SoundTouch reports no latency, so this is the offset
 * of the marker bursts in offline renders (see the measure run, "fixed delay").
 */
export const SOUNDTOUCH_DELAY: [rate: number, seconds: number][] = [
  [0.5, 0.107],
  [0.75, 0.118],
  [1, 0.133],
  [1.2, 0.131],
];

export function soundTouchDelay(rate: number): number {
  const above = SOUNDTOUCH_DELAY.findIndex(([r]) => r >= rate);
  if (above <= 0) return SOUNDTOUCH_DELAY.at(above)![1];
  const [r0, d0] = SOUNDTOUCH_DELAY[above - 1];
  const [r1, d1] = SOUNDTOUCH_DELAY[above];
  return d0 + ((rate - r0) / (r1 - r0)) * (d1 - d0);
}

const registered = new WeakMap<BaseAudioContext, Promise<void>>();

export function registerSoundTouch(context: BaseAudioContext): Promise<void> {
  let done = registered.get(context);
  if (!done) {
    done = SoundTouchNode.register(context, processorUrl);
    registered.set(context, done);
  }
  return done;
}

/**
 * Source to SoundTouch to `output`. The silent constant source keeps the processor fed after the
 * track's last sample, without which the audio it still holds is never played.
 */
export function soundTouchGraph(
  context: BaseAudioContext,
  output: AudioNode,
  buffer: AudioBuffer,
  rate: number,
) {
  const node = new SoundTouchNode({ context });
  const source = context.createBufferSource();
  const silence = context.createConstantSource();
  silence.offset.value = 0;
  source.buffer = buffer;
  source.playbackRate.value = rate;
  node.playbackRate.value = rate;
  source.connect(node);
  silence.connect(node);
  node.connect(output);
  return {
    node,
    source,
    start(when: number, offset: number) {
      silence.start(when);
      source.start(when, offset);
    },
    setRate(next: number, when: number) {
      source.playbackRate.setValueAtTime(next, when);
      node.playbackRate.setValueAtTime(next, when);
    },
    release() {
      source.stop();
      silence.stop();
      source.disconnect();
      silence.disconnect();
      node.disconnect();
    },
  };
}

export type SoundTouchEngine = TempoEngine & {
  /** Render blocks for which the processor had too little audio, or null before a report. */
  underruns(): number | null;
};

export const createSoundTouchEngine = (
  context: AudioContext,
  output: AudioNode,
): SoundTouchEngine => {
  let buffer: AudioBuffer | null = null;
  // A new graph for every start, so that no audio from before a seek is left inside the processor.
  let graph: ReturnType<typeof soundTouchGraph> | null = null;
  let rate = 1;
  let state: 'stopped' | 'playing' | 'paused' = 'stopped';
  const timeline = new Timeline();

  const duration = () => buffer?.duration ?? 0;
  // What is heard now went into the processor `delay` ago.
  const position = () =>
    state === 'playing'
      ? clamp(timeline.inputAt(context.currentTime - soundTouchDelay(rate)), duration())
      : timeline.latest().input;
  const ended = endWatcher(position, duration, () => {
    engine.stop();
    engine.onEnded?.();
  });

  function release() {
    graph?.release();
    graph = null;
  }

  function start(from: number) {
    release();
    const when = context.currentTime + LEAD;
    graph = soundTouchGraph(context, output, buffer!, rate);
    graph.start(when, from);
    timeline.reset({ at: when, input: from, rate, active: true });
    ended.watch(rate);
  }

  function hold(seconds: number) {
    timeline.reset({ at: context.currentTime, input: seconds, rate, active: false });
  }

  const engine: SoundTouchEngine = {
    async load(file) {
      await registerSoundTouch(context);
      buffer = file.buffer;
      hold(0);
    },
    async play() {
      if (!buffer || state === 'playing') return;
      if (context.state !== 'running') void context.resume();
      const from = timeline.latest().input;
      state = 'playing';
      start(from >= duration() ? 0 : from);
    },
    pause() {
      if (state !== 'playing') return;
      const heard = position();
      state = 'paused';
      ended.cancel();
      release();
      hold(heard);
    },
    stop() {
      state = 'stopped';
      ended.cancel();
      release();
      hold(0);
    },
    seek(seconds) {
      const to = clamp(seconds, duration());
      if (state === 'playing') start(to);
      else hold(to);
    },
    setRate(next) {
      rate = next;
      if (!graph) return;
      const now = context.currentTime;
      const { at } = timeline.latest();
      const when = Math.max(now, at);
      graph.setRate(rate, when);
      timeline.change({ at: when, input: timeline.inputAt(when), rate, active: true }, now);
      ended.watch(rate);
    },
    position,
    underruns: () => graph?.node.metrics?.underrunCount ?? null,
    dispose() {
      engine.stop();
      buffer = null;
    },
  };
  return engine;
};
