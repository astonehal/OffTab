import SignalsmithStretch, { type StretchNode } from 'signalsmith-stretch';
import { advance, clamp, endWatcher, Timeline } from './timeline.ts';
import type { CreateEngine, TempoEngine } from './types.ts';

// A Stretch worklet processor runs for as long as its context does, so nodes are reused.
const spare = new WeakMap<BaseAudioContext, StretchNode[]>();

export type Preset = 'cheaper' | 'default';

export const signalsmithEngine =
  (preset: Preset): CreateEngine =>
  (context, output) => {
    let node: StretchNode | null = null;
    let latency = 0;
    let duration = 0;
    let rate = 1;
    let state: 'stopped' | 'playing' | 'paused' = 'stopped';
    const timeline = new Timeline();

    const position = () =>
      state === 'stopped'
        ? timeline.latest().input
        : clamp(timeline.inputAt(context.currentTime), duration);
    const ended = endWatcher(
      position,
      () => duration,
      () => {
        engine.stop();
        engine.onEnded?.();
      },
    );

    /** Schedules a change `latency` ahead, which the node needs to reach it on time. */
    function schedule(input: number | null, active: boolean) {
      const now = context.currentTime;
      const at = now + latency;
      const change = {
        at,
        input: clamp(input ?? advance(timeline.latest(), at), duration),
        rate,
        active,
      };
      timeline.change(change, now);
      return node!.schedule({ output: at, input: change.input, rate, active });
    }

    function hold(seconds: number) {
      timeline.reset({ at: context.currentTime, input: seconds, rate, active: false });
    }

    const engine: TempoEngine = {
      async load({ buffer }) {
        node = spare.get(context)?.pop() ?? (await SignalsmithStretch(context));
        // Every load says which, the default too: a reused node keeps the preset it had.
        await node.configure({ blockMs: 0, preset });
        await node.dropBuffers();
        const channels = [0, 1].map((c) =>
          buffer.getChannelData(Math.min(c, buffer.numberOfChannels - 1)),
        );
        await node.addBuffers(channels);
        latency = await node.latency();
        duration = buffer.duration;
        node.connect(output);
        hold(0);
      },
      async play() {
        if (!node || state === 'playing') return;
        if (context.state !== 'running') void context.resume();
        const from = timeline.latest().input;
        if (state === 'stopped') hold(from);
        state = 'playing';
        ended.watch(rate);
        await schedule(from >= duration ? 0 : from, true);
      },
      pause() {
        if (state !== 'playing') return;
        state = 'paused';
        ended.cancel();
        void schedule(null, false);
      },
      stop() {
        ended.cancel();
        if (node && state !== 'stopped') void schedule(0, false);
        state = 'stopped';
        hold(0);
      },
      seek(seconds) {
        const to = clamp(seconds, duration);
        if (state !== 'playing') return hold(to);
        void schedule(to, true);
        ended.watch(rate);
      },
      setRate(next) {
        if (state !== 'playing') {
          rate = next;
          return;
        }
        rate = next;
        void schedule(null, true);
        ended.watch(rate);
      },
      position,
      dispose() {
        engine.stop();
        if (!node) return;
        node.disconnect();
        void node.dropBuffers();
        spare.set(context, [...(spare.get(context) ?? []), node]);
        node = null;
      },
    };
    return engine;
  };

/**
 * The default preset, chosen by ear: `cheaper` crackles at slow tempos. It reads about 0.45 Hz
 * sharp, which is over the 10 cent limit on low notes.
 */
export const createSignalsmithEngine = signalsmithEngine('default');
