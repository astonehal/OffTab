// The in-browser half of the measurements. run.ts calls these through `window.spike`.

import SignalsmithStretch from 'signalsmith-stretch';
import { createElementEngine } from '../engines/element.ts';
import { createSignalsmithEngine } from '../engines/signalsmith.ts';
import {
  createSoundTouchEngine,
  registerSoundTouch,
  soundTouchGraph,
} from '../engines/soundtouch.ts';
import type { EngineId, TempoEngine } from '../engines/types.ts';
import {
  burstSpan,
  clicks,
  copySummary,
  findMarkers,
  median,
  onsetIndex,
  overs,
  pitch,
  rms,
  unwrap,
  splitCopies,
} from '../lib/analysis.ts';
import {
  bassAndChords,
  drumsAndChords,
  encodeWav,
  markers,
  markerTime,
  MARKER_LENGTH,
  MARKER_SPACING,
  normalize,
  SAMPLE_RATE,
  sine,
  type Stereo,
} from '../lib/signals.ts';
import * as live from './live.ts';
import recorderUrl from './recorder.js?url&no-inline';

/** 'signalsmith' is the preset the engine uses; 'signalsmith-cheaper' is measured offline only. */
export type Id = EngineId | 'plain' | 'signalsmith-cheaper';
type Offline = Exclude<Id, 'element'>;

function toBuffer(context: BaseAudioContext, data: Stereo): AudioBuffer {
  const buffer = context.createBuffer(2, data[0].length, SAMPLE_RATE);
  data.forEach((channel, i) => buffer.copyToChannel(channel, i));
  return buffer;
}

/** Wires an engine's nodes straight to an offline context and renders everything it will play. */
async function render(id: Offline, data: Stereo, rate: number) {
  const content = data[0].length / SAMPLE_RATE / rate;
  const node = id === 'signalsmith' || id === 'signalsmith-cheaper';
  // Room after the content for the engine's delay.
  const context = new OfflineAudioContext(2, Math.ceil((content + 0.5) * SAMPLE_RATE), SAMPLE_RATE);
  const buffer = toBuffer(context, data);
  let start = 0;
  if (id === 'plain') {
    const source = context.createBufferSource();
    source.buffer = buffer;
    source.playbackRate.value = rate;
    source.connect(context.destination);
    source.start(0);
  } else if (id === 'soundtouch') {
    await registerSoundTouch(context);
    soundTouchGraph(context, context.destination, buffer, rate).start(0, 0);
  }
  if (node) {
    const stretch = await SignalsmithStretch(context);
    const preset = id === 'signalsmith' ? 'default' : 'cheaper';
    await stretch.configure({ blockMs: 0, preset });
    await stretch.addBuffers(data);
    // As the engine does: the start is scheduled the node's latency ahead.
    start = await stretch.latency();
    await stretch.schedule({ output: start, input: 0, rate, active: true });
    stretch.connect(context.destination);
  }
  const before = performance.now();
  const rendered = await context.startRendering();
  const wall = (performance.now() - before) / 1000;
  return { samples: rendered.getChannelData(0), wall, seconds: rendered.duration, start };
}

/** Wall time of rendering `seconds` of output, as a percentage of it. */
async function cpu(id: Offline, rate: number, seconds: number) {
  const data = drumsAndChords(seconds * rate);
  const result = await render(id, data, rate);
  return { percent: (result.wall / result.seconds) * 100, level: rms(result.samples) };
}

/** A recorder on the context's own clock, and the node to play into. */
export async function capture(context: AudioContext) {
  await context.audioWorklet.addModule(recorderUrl);
  const bus = context.createGain();
  const recorder = new AudioWorkletNode(context, 'spike-recorder');
  const quiet = context.createGain();
  // Audible but faint: the device is really in use, without a loud test tone.
  quiet.gain.value = 0.02;
  bus.connect(recorder).connect(context.destination);
  bus.connect(quiet).connect(context.destination);
  const blocks: { frame: number; data: Float32Array }[] = [];
  let finished: () => void = () => {};
  recorder.port.onmessage = (event) => {
    if (event.data) blocks.push(event.data);
    else finished();
  };
  return {
    bus,
    /** The samples captured so far, the first of them at context time `from`. */
    async stop() {
      await new Promise<void>((resolve) => {
        finished = resolve;
        recorder.port.postMessage('stop');
      });
      recorder.disconnect();
      bus.disconnect();
      quiet.disconnect();
      const first = blocks[0]?.frame ?? 0;
      const last = blocks.at(-1);
      const samples = new Float32Array(last ? last.frame + last.data.length - first : 0);
      for (const block of blocks) samples.set(block.data, block.frame - first);
      return { samples, from: first / context.sampleRate };
    },
  };
}

export const sleep = (seconds: number) =>
  new Promise((resolve) => setTimeout(resolve, seconds * 1000));

export async function createEngine(
  id: EngineId,
  context: AudioContext,
  output: AudioNode,
): Promise<TempoEngine> {
  const create = {
    signalsmith: createSignalsmithEngine,
    soundtouch: createSoundTouchEngine,
    element: createElementEngine,
  };
  return create[id](context, output);
}

export function fileFor(context: BaseAudioContext, data: Stereo) {
  return {
    buffer: toBuffer(context, data),
    blob: new Blob([encodeWav(data)], { type: 'audio/wav' }),
  };
}

export async function newContext() {
  const context = new AudioContext({ sampleRate: SAMPLE_RATE });
  await context.resume();
  return context;
}

/** Plays the whole of `data` at `rate` through a live engine and returns what came out. */
async function playThrough(id: EngineId, data: Stereo, rate: number) {
  const context = await newContext();
  const recorder = await capture(context);
  const engine = await createEngine(id, context, recorder.bus);
  await engine.load(fileFor(context, data));
  engine.setRate(rate);
  const ended = new Promise<void>((resolve) => {
    engine.onEnded = resolve;
  });
  await engine.play();
  await ended;
  await sleep(0.4);
  const { samples } = await recorder.stop();
  engine.dispose();
  await context.close();
  return samples;
}

const samplesOf = async (id: Id, data: Stereo, rate: number) =>
  id === 'element' ? playThrough(id, data, rate) : (await render(id, data, rate)).samples;

const pitchOf = async (id: Id, hz: number, rate: number) =>
  pitch(await samplesOf(id, sine(hz, 4), rate), SAMPLE_RATE, hz);

/**
 * First to last main burst of 30 s of markers against the input spacing divided by `judgedAt`, and
 * how many bursts were found.
 */
async function durationOf(id: Id, rate: number, judgedAt = rate) {
  const seconds = 30;
  const expected = Math.floor((seconds - MARKER_LENGTH) / MARKER_SPACING) + 1;
  const samples = await samplesOf(id, markers(seconds), rate);
  const found = findMarkers(samples, SAMPLE_RATE, id === 'plain' ? () => rate : undefined);
  const span = burstSpan(found);
  const wanted = (markerTime(expected - 1) - markerTime(0)) / judgedAt;
  return { percent: ((span.seconds - wanted) / wanted) * 100, found: span.bursts, expected };
}

/** Fainter copies of the bursts in 20 s of markers: how many, how far off and how strong. */
async function copiesOf(id: Offline, rate: number) {
  const { samples } = await render(id, markers(20), rate);
  const found = findMarkers(samples, SAMPLE_RATE, id === 'plain' ? () => rate : undefined);
  const { main, copies } = splitCopies(found);
  return { bursts: main.length, ...copySummary(copies) };
}

/** How far the output lags the ideal timing, offline: over the main bursts, and the first onset. */
async function delayOf(id: Offline, rate: number) {
  const { samples, start } = await render(id, markers(20), rate);
  const found = findMarkers(samples, SAMPLE_RATE, id === 'plain' ? () => rate : undefined);
  const lags = unwrap(splitCopies(found).main).map((p) => p.time - start - p.original / rate);
  return {
    median: median(lags),
    min: Math.min(...lags),
    max: Math.max(...lags),
    onset: onsetIndex(samples) / SAMPLE_RATE - start,
  };
}

const CLICK_SECONDS = 16;

/**
 * What a render of bass and chords, which has nothing high in it, has above 6 kHz. The first and
 * last half second are left out. `injected` moves one sample by that much, as a control.
 */
async function clicksOf(id: Offline, rate: number, injected = 0) {
  const { samples, start } = await render(id, bassAndChords(CLICK_SECONDS), rate);
  const from = Math.round((start + 0.5) * SAMPLE_RATE);
  const to = Math.round((start + CLICK_SECONDS / rate - 0.5) * SAMPLE_RATE);
  const middle = samples.slice(from, to);
  middle[Math.floor(middle.length / 2)] += injected;
  return { ...clicks(middle, SAMPLE_RATE), level: rms(middle) };
}

/** Peak and samples beyond full scale in a render of drums and chords that just reach `peak`. */
async function oversOf(id: Offline, rate: number, peak = 1) {
  const { samples } = await render(id, normalize(drumsAndChords(CLICK_SECONDS), peak), rate);
  return { ...overs(samples), level: rms(samples) };
}

/** Seconds from a decoded buffer of 5 minutes to an engine ready to play it. */
async function loadOf(id: EngineId) {
  const context = await newContext();
  const file = fileFor(context, drumsAndChords(300));
  const engine = await createEngine(id, context, context.destination);
  const before = performance.now();
  await engine.load(file);
  const seconds = (performance.now() - before) / 1000;
  engine.dispose();
  await context.close();
  return seconds;
}

export const spike = {
  cpu,
  pitchOf,
  durationOf,
  copiesOf,
  delayOf,
  clicksOf,
  oversOf,
  loadOf,
  ...live,
};

declare global {
  interface Window {
    spike: typeof spike;
  }
}
window.spike = spike;
