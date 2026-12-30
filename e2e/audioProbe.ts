/**
 * Watches the app's audio from outside, so that the app needs no test hooks: every context and
 * source it makes, every value it writes to the seek slider, and the level that reaches the output.
 */
import type { Page } from '@playwright/test';
import { RAMP_FLOOR, RAMP_RISE } from './audioFixtures';

export interface SourceEvent {
  type: 'start' | 'stop' | 'ended';
  /** The order of events and writes, which the audio clock is too coarse to give. */
  seq: number;
  id: number;
  /** The audio clock when the call was made. */
  at: number;
  when: number;
  offset: number;
  duration: number;
}

export interface Write {
  seq: number;
  value: number;
  now: number;
  wall: number;
}

export interface AudioLog {
  contexts: number;
  events: SourceEvent[];
  /** Positions the app put on the slider. */
  writes: Write[];
  /** One for each 128-frame block that reached the output: its time and first sample. */
  blocks: [number, number][];
  maxActive: number;
  now: number;
}

interface Internal extends Omit<AudioLog, 'now' | 'contexts'> {
  contexts: AudioContext[];
  active: number[];
  tapReady: boolean;
  /** Set by a test: decoding of a file of this many bytes waits for release(). */
  holdBytes: number;
  held: boolean;
  release: () => void;
}

/** Call before the first goto. `sampleRate` shrinks the decoded size of very long files. */
export async function watchAudio(page: Page, sampleRate?: number) {
  await page.addInitScript((rate) => {
    const log: Internal = {
      contexts: [],
      events: [],
      writes: [],
      blocks: [],
      active: [],
      maxActive: 0,
      tapReady: false,
      holdBytes: -1,
      held: false,
      release: () => {},
    };
    Object.assign(window, { audioLog: log });
    const worklet = `registerProcessor('tap', class extends AudioWorkletProcessor {
      blocks = [];
      process(inputs) {
        const channel = inputs[0][0];
        this.blocks.push([currentFrame / sampleRate, channel ? channel[0] : 0]);
        if (this.blocks.length >= 8) {
          this.port.postMessage(this.blocks);
          this.blocks = [];
        }
        return true;
      }
    });`;
    const taps = new Map<BaseAudioContext, AudioNode>();
    const connect = AudioNode.prototype.connect as (this: AudioNode, to: AudioNode) => AudioNode;

    window.AudioContext = class extends AudioContext {
      constructor(options?: AudioContextOptions) {
        super(rate ? { ...options, sampleRate: rate } : options);
        log.contexts.push(this);
        const url = URL.createObjectURL(new Blob([worklet], { type: 'text/javascript' }));
        void this.audioWorklet.addModule(url).then(() => {
          const tap = new AudioWorkletNode(this, 'tap');
          tap.port.onmessage = (message) =>
            log.blocks.push(...(message.data as [number, number][]));
          connect.call(tap, this.destination);
          taps.set(this, tap);
          log.tapReady = true;
        });
      }
    };

    // Whatever a source sends to the speakers, it sends to the tap as well.
    AudioNode.prototype.connect = function (this: AudioNode, ...args: unknown[]) {
      const result = (connect as (...a: unknown[]) => unknown).apply(this, args);
      const tap = taps.get(this.context);
      if (this instanceof AudioBufferSourceNode && tap) connect.call(this, tap);
      return result;
    } as typeof AudioNode.prototype.connect;

    let seq = 0;
    const ids = new Map<AudioBufferSourceNode, number>();
    const { start, stop } = AudioBufferSourceNode.prototype;
    const record = (node: AudioBufferSourceNode, type: SourceEvent['type'], when = 0, offset = 0) =>
      log.events.push({
        type,
        seq: (seq += 1),
        id: ids.get(node)!,
        at: node.context.currentTime,
        when,
        offset,
        duration: node.buffer?.duration ?? 0,
      });
    const drop = (id: number) => (log.active = log.active.filter((other) => other !== id));
    AudioBufferSourceNode.prototype.start = function (when = 0, offset = 0, duration?: number) {
      const id = ids.size + 1;
      ids.set(this, id);
      log.active.push(id);
      log.maxActive = Math.max(log.maxActive, log.active.length);
      record(this, 'start', when, offset);
      if (duration === undefined) start.call(this, when, offset);
      else start.call(this, when, offset, duration);
    };
    AudioBufferSourceNode.prototype.stop = function (when?: number) {
      stop.call(this, when);
      drop(ids.get(this)!);
      record(this, 'stop');
    };

    const create = BaseAudioContext.prototype.createBufferSource;
    BaseAudioContext.prototype.createBufferSource = function () {
      const node = create.call(this);
      node.addEventListener('ended', () => {
        const id = ids.get(node);
        // A stopped source also fires it; only an end of its own is logged.
        if (id === undefined || !log.active.includes(id)) return;
        drop(id);
        record(node, 'ended');
      });
      return node;
    };

    const value = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!;
    Object.defineProperty(HTMLInputElement.prototype, 'value', {
      ...value,
      set(this: HTMLInputElement, next: string) {
        value.set!.call(this, next);
        const context = log.contexts[0];
        if (this.type === 'range' && context) {
          log.writes.push({
            seq: (seq += 1),
            value: Number(next),
            now: context.currentTime,
            wall: performance.now(),
          });
        }
      },
    });

    const decode = BaseAudioContext.prototype.decodeAudioData;
    BaseAudioContext.prototype.decodeAudioData = async function (data: ArrayBuffer) {
      if (data.byteLength === log.holdBytes) {
        log.held = true;
        await new Promise<void>((resolve) => (log.release = resolve));
      }
      return decode.call(this, data);
    };
  }, sampleRate);
}

const internal = () => (window as unknown as { audioLog: Internal }).audioLog;

export const audioLog = (page: Page): Promise<AudioLog> =>
  page.evaluate(`(() => {
    const log = window.audioLog;
    return {
      contexts: log.contexts.length,
      events: log.events,
      writes: log.writes,
      blocks: log.blocks,
      maxActive: log.maxActive,
      now: log.contexts[0]?.currentTime ?? 0,
    };
  })()`);

export const counts = (page: Page) =>
  page.evaluate(`(() => {
    const log = window.audioLog;
    return {
      contexts: log.contexts.length,
      starts: log.events.filter((event) => event.type === 'start').length,
      stops: log.events.filter((event) => event.type === 'stop').length,
      active: log.active.length,
      maxActive: log.maxActive,
    };
  })()`) as Promise<{
    contexts: number;
    starts: number;
    stops: number;
    active: number;
    maxActive: number;
  }>;

export const tapReady = (page: Page) =>
  page.waitForFunction(() => (window as unknown as { audioLog: Internal }).audioLog.tapReady);

export const holdDecoding = (page: Page, bytes: number) =>
  page.evaluate((size) => {
    (window as unknown as { audioLog: Internal }).audioLog.holdBytes = size;
  }, bytes);
export const decodingHeld = (page: Page) =>
  page.waitForFunction(() => (window as unknown as { audioLog: Internal }).audioLog.held);
export const releaseDecoding = (page: Page) =>
  page.evaluate(`(${internal.toString()})().release()`);

/** The last source that was started. */
export const lastStart = (log: AudioLog) =>
  log.events.filter((event) => event.type === 'start').at(-1)!;

/** The second of the ramp file that this output level is. */
export const secondAt = (level: number, duration: number) =>
  ((level - RAMP_FLOOR) / RAMP_RISE) * duration;

/** The blocks in which a ramp file was sounding, as [audio clock, second of the file]. */
export function audible(log: AudioLog, duration: number): [number, number][] {
  return log.blocks
    .filter(([, level]) => level > 0.02)
    .map(([time, level]) => [time, secondAt(level, duration)]);
}

/**
 * The position that the calls made on the sources say is sounding at `now`, or null if none is.
 * Only calls made before `seq` count.
 */
function scheduledAt(log: AudioLog, now: number, seq: number): number | null {
  let playing: SourceEvent | null = null;
  for (const event of log.events) {
    if (event.seq > seq) break;
    if (event.type === 'start') playing = event;
    else if (event.id === playing?.id) playing = null;
  }
  return playing && playing.offset + Math.max(0, now - playing.when);
}

/**
 * How far the positions the app reported were from the audio while it was playing: from what the
 * source calls scheduled, and from the samples that reached the output.
 */
export function reportedError(log: AudioLog, duration: number) {
  const sounding = audible(log, duration);
  const result = { scheduled: 0, output: 0, comparedScheduled: 0, comparedOutput: 0 };
  let block = 0;
  for (const [index, { value, now, seq }] of log.writes.entries()) {
    // The same number again is React drawing what it already shows, up to one refresh old, not a
    // new reading of the position.
    if (value === log.writes[index - 1]?.value) continue;
    const scheduled = scheduledAt(log, now, seq);
    if (scheduled === null) continue;
    result.comparedScheduled += 1;
    result.scheduled = Math.max(result.scheduled, Math.abs(value - scheduled));
    while (block < sounding.length && sounding[block][0] < now - 0.003) block += 1;
    const heard = sounding[block];
    // Not in the lead-in of a start, where nothing sounds yet.
    const source = log.events.filter((event) => event.type === 'start' && event.seq < seq).at(-1)!;
    if (!heard || Math.abs(heard[0] - now) > 0.006 || now < source.when + 0.005) continue;
    result.comparedOutput += 1;
    result.output = Math.max(result.output, Math.abs(value - heard[1]));
  }
  return result;
}
