// Measurements on a live context, where the graph's output is captured as it plays.

import { createSoundTouchEngine, type SoundTouchEngine } from '../engines/soundtouch.ts';
import { advance, clamp, Timeline } from '../engines/timeline.ts';
import type { EngineId, TempoEngine } from '../engines/types.ts';
import {
  findMarkers,
  fitLine,
  gaps,
  intersection,
  median,
  onsetIndex,
  originalNear,
  unwrap,
  splitCopies,
} from '../lib/analysis.ts';
import { STEPS, STEP_SECONDS } from '../lib/changes.ts';
import { markers, SAMPLE_RATE, sine } from '../lib/signals.ts';
import { capture, createEngine, fileFor, newContext, sleep } from './page.ts';

export type LiveId = EngineId | 'plain';

/** The control: one buffer source, whose playback rate changes pitch with tempo. */
function createPlainEngine(context: AudioContext, output: AudioNode): TempoEngine {
  let buffer: AudioBuffer;
  let source: AudioBufferSourceNode | null = null;
  let rate = 1;
  let playing = false;
  const timeline = new Timeline();
  const position = () => clamp(timeline.inputAt(context.currentTime), buffer.duration);
  function release() {
    source?.stop();
    source?.disconnect();
    source = null;
  }
  function start(from: number) {
    release();
    const when = context.currentTime + 0.02;
    source = context.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = rate;
    source.connect(output);
    source.start(when, from);
    timeline.reset({ at: when, input: from, rate, active: true });
  }
  function hold(seconds: number) {
    release();
    playing = false;
    timeline.reset({ at: context.currentTime, input: seconds, rate, active: false });
  }
  return {
    async load(file) {
      buffer = file.buffer;
    },
    async play() {
      if (playing) return;
      playing = true;
      start(timeline.latest().input);
    },
    pause: () => hold(position()),
    stop: () => hold(0),
    seek(seconds) {
      if (playing) start(seconds);
      else hold(seconds);
    },
    setRate(next) {
      rate = next;
      if (!source) return;
      const when = Math.max(context.currentTime, timeline.latest().at);
      source.playbackRate.setValueAtTime(rate, when);
      const input = advance(timeline.latest(), when);
      timeline.change({ at: when, input, rate, active: true }, context.currentTime);
    },
    position,
    dispose: release,
  };
}

/** A context with a capture, and an engine loaded with `data` playing into it. */
async function session(id: LiveId, data: Parameters<typeof fileFor>[1]) {
  const context = await newContext();
  const recorder = await capture(context);
  const engine =
    id === 'plain'
      ? createPlainEngine(context, recorder.bus)
      : id === 'soundtouch'
        ? createSoundTouchEngine(context, recorder.bus)
        : await createEngine(id, context, recorder.bus);
  await engine.load(fileFor(context, data));
  // The device and the worklets settle before anything is timed.
  await sleep(0.3);
  return {
    context,
    recorder,
    engine,
    async close() {
      const captured = await recorder.stop();
      engine.dispose();
      await context.close();
      return captured;
    },
  };
}

/** Milliseconds from the call to `play()` to the first captured sample above the threshold. */
export async function playLatency(id: LiveId) {
  const runs: number[] = [];
  for (let i = 0; i < 5; i++) {
    const s = await session(id, sine(440, 4));
    const called = s.context.currentTime;
    await s.engine.play();
    await sleep(0.8);
    const { samples, from } = await s.close();
    const first = onsetIndex(samples);
    runs.push(first < 0 ? NaN : (from + first / SAMPLE_RATE - called) * 1000);
  }
  return { median: median(runs), runs };
}

/** Milliseconds from `setRate` to the point where the output's timing bends to the new tempo. */
export async function tempoLatency(id: LiveId, before: number, after: number) {
  const runs: number[] = [];
  const slopes: [number, number][] = [];
  for (let i = 0; i < 5; i++) {
    const s = await session(id, markers(20));
    s.engine.setRate(before);
    await s.engine.play();
    await sleep(3.5);
    const command = s.context.currentTime;
    s.engine.setRate(after);
    await sleep(3);
    const { samples, from } = await s.close();
    const scale = id === 'plain' ? (t: number) => (from + t < command ? before : after) : undefined;
    const points = unwrap(findMarkers(samples, SAMPLE_RATE, scale)).map((p): [number, number] => [
      from + p.time - command,
      p.original,
    ]);
    const old = fitLine(points.filter(([t]) => t >= -2 && t < -0.03));
    const next = fitLine(points.filter(([t]) => t >= 0.4 && t < 2.4));
    runs.push(intersection(old, next) * 1000);
    slopes.push([old.slope, next.slope]);
  }
  return { median: median(runs), runs, slopes };
}

/** After a command, the engine is settling: covered by the latency figure. */
const SETTLING = 0.2;
/** A burst that a command may have cut has no reliable centre. */
const BEFORE = 0.06;

/**
 * Runs the 20-change script and compares the reported position, at the time each marker is heard,
 * with the marker's known original time. `bias` shifts the report, as a control.
 */
export async function positionError(id: LiveId, bias = 0) {
  const s = await session(id, markers(60));
  const { context, engine } = s;
  const reports: [time: number, position: number][] = [];
  const sample = () => reports.push([context.currentTime, engine.position() + bias]);
  const commands: number[] = [context.currentTime];
  const rates: [number, number][] = [[0, 1]];
  await engine.play();
  const poll = setInterval(sample, 10);
  for (const step of STEPS) {
    await sleep(STEP_SECONDS);
    commands.push(context.currentTime);
    if (step.pause) engine.pause();
    if (step.rate !== undefined) {
      engine.setRate(step.rate);
      rates.push([context.currentTime, step.rate]);
    }
    if (step.seek !== undefined) engine.seek(step.seek);
    if (step.play) await engine.play();
  }
  await sleep(STEP_SECONDS);
  clearInterval(poll);
  const { samples, from } = await s.close();

  const scale =
    id === 'plain' ? (t: number) => rates.findLast(([at]) => at <= from + t)?.[1] ?? 1 : undefined;
  const errors: number[] = [];
  const mainErrors: number[] = [];
  let next = 1;
  const found = findMarkers(samples, SAMPLE_RATE, scale);
  const main = new Set(splitCopies(found).main);
  for (const marker of found) {
    const time = from + marker.time;
    if (commands.some((c) => time >= c - BEFORE && time <= c + SETTLING)) continue;
    while (next < reports.length - 1 && reports[next][0] < time) next++;
    const [t0, p0] = reports[next - 1];
    const [t1, p1] = reports[next];
    const position = t1 > t0 ? p0 + ((time - t0) / (t1 - t0)) * (p1 - p0) : p1;
    const error = (position - originalNear(marker.index, position)) * 1000;
    errors.push(error);
    if (main.has(marker)) mainErrors.push(Math.abs(error));
  }
  const magnitudes = errors.map(Math.abs);
  return {
    largest: errors.length ? Math.max(...magnitudes) : NaN,
    median: median(magnitudes),
    over50: magnitudes.filter((e) => e > 50).length,
    markers: errors.length,
    // The same, leaving out the fainter copies of a burst.
    mainLargest: mainErrors.length ? Math.max(...mainErrors) : NaN,
    mainOver50: mainErrors.filter((e) => e > 50).length,
    mainMarkers: mainErrors.length,
  };
}

let running: null | (() => Promise<Dropouts>) = null;

export interface Dropouts {
  underrunEvents: number | null;
  underrunMs: number | null;
  gaps: number;
  longestGapMs: number;
  soundTouchUnderruns: number | null;
  capturedSeconds: number;
}

interface PlaybackStats {
  underrunEvents: number;
  underrunDuration: number;
}

/**
 * Starts `seconds` of tone at `rate`; `finishDropouts` waits for it and reports. `injected` mutes
 * the output for that long half way, as a control for the gap detector.
 */
export async function startDropouts(id: LiveId, rate: number, seconds: number, injected = 0) {
  const s = await session(id, sine(440, (seconds + 1) * rate));
  const stats = () => {
    const live = (s.context as AudioContext & { playbackStats?: PlaybackStats }).playbackStats;
    return live ? { events: live.underrunEvents, duration: live.underrunDuration } : null;
  };
  s.engine.setRate(rate);
  await s.engine.play();
  // Start-up is not playback: SoundTouch reports short blocks while it first fills.
  await sleep(1);
  const soundTouch = () =>
    id === 'soundtouch' ? (s.engine as SoundTouchEngine).underruns() : null;
  const before = { stats: stats(), soundTouch: soundTouch() };
  if (injected) {
    const at = s.context.currentTime + seconds / 2;
    s.recorder.bus.gain.setValueAtTime(0, at);
    s.recorder.bus.gain.setValueAtTime(1, at + injected);
  }
  const done = sleep(seconds - 1);
  running = async () => {
    await done;
    const after = { stats: stats(), soundTouch: soundTouch() };
    // Stop the capture while the tone still plays, so that its end is not counted.
    const { samples } = await s.close();
    const found = gaps(samples, SAMPLE_RATE);
    const delta = (a?: number | null, b?: number | null) => (a == null || b == null ? null : a - b);
    const lost = delta(after.stats?.duration, before.stats?.duration);
    return {
      underrunEvents: delta(after.stats?.events, before.stats?.events),
      underrunMs: lost === null ? null : lost * 1000,
      gaps: found.length,
      longestGapMs: Math.max(0, ...found.map((g) => g.length * 1000)),
      soundTouchUnderruns: delta(after.soundTouch, before.soundTouch),
      capturedSeconds: samples.length / SAMPLE_RATE,
    };
  };
}

export function finishDropouts(): Promise<Dropouts> {
  return running!();
}
