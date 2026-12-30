import { afterEach, expect, test, vi } from 'vitest';
import { createPlayer, type Player } from './player';

afterEach(() => {
  vi.unstubAllGlobals();
});

interface Deferred<T> {
  promise: Promise<T>;
  resolve(value: T): void;
  reject(error: unknown): void;
}

function deferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}

/** Throws where Chromium does (docs/14/design.md, "Checked in Playwright Chromium"). */
class FakeSource {
  buffer: AudioBuffer | null = null;
  onended: (() => void) | null = null;
  started: { when: number; offset: number } | null = null;
  stopped = false;
  connectedTo: unknown = null;

  connect(destination: unknown) {
    this.connectedTo = destination;
  }
  disconnect() {
    this.connectedTo = null;
  }
  start(when = 0, offset = 0) {
    if (this.started) throw new DOMException('start twice', 'InvalidStateError');
    if (offset < 0 || when < 0) throw new RangeError('negative');
    this.started = { when, offset };
  }
  stop() {
    if (!this.started) throw new DOMException('stop before start', 'InvalidStateError');
    this.stopped = true;
  }
}

class FakeContext {
  currentTime = 0;
  state: AudioContextState = 'running';
  destination = {};
  sources: FakeSource[] = [];
  decodes: (Deferred<AudioBuffer> & { data: ArrayBuffer })[] = [];
  resume = vi.fn(async () => {
    this.state = 'running';
  });

  createBufferSource() {
    const source = new FakeSource();
    this.sources.push(source);
    return source;
  }
  decodeAudioData(data: ArrayBuffer) {
    const decode = { ...deferred<AudioBuffer>(), data };
    this.decodes.push(decode);
    return decode.promise;
  }
  /** Sources that can still sound. */
  get active() {
    return this.sources.filter((source) => source.started && !source.stopped && source.connectedTo);
  }
}

const buffer = (duration: number) => ({ duration }) as AudioBuffer;

function setup() {
  const context = new FakeContext();
  const createContext = vi.fn(() => context as unknown as AudioContext);
  const fetches: (Deferred<ArrayBuffer> & { track: string; signal: AbortSignal })[] = [];
  const fetchAudio = vi.fn((track: string, signal: AbortSignal) => {
    const fetch = { ...deferred<ArrayBuffer>(), track, signal };
    fetches.push(fetch);
    return fetch.promise;
  });
  const player = createPlayer({ createContext, fetchAudio });
  return { player, context, createContext, fetchAudio, fetches };
}

type Setup = ReturnType<typeof setup>;

/** Lets every settled promise run its course. */
const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0));

async function ready({ player, context, fetches }: Setup, track = 'a.mp3', duration = 100) {
  player.load(track);
  fetches.at(-1)?.resolve(new ArrayBuffer(8));
  await settle();
  context.decodes.at(-1)?.resolve(buffer(duration));
  await settle();
  expect(player.getSnapshot()).toMatchObject({ track, audio: 'ready', duration });
}

const commands: [string, (player: Player) => void][] = [
  ['play', (player) => player.play()],
  ['pause', (player) => player.pause()],
  ['stop', (player) => player.stop()],
  ['seek', (player) => player.seek(5)],
];

test('issue 14 AC1: a new player is idle and makes no audio context', () => {
  const { player, createContext, fetchAudio } = setup();

  expect(player.getSnapshot()).toEqual({
    track: null,
    audio: 'idle',
    state: 'stopped',
    duration: 0,
  });
  expect(player.getPosition()).toBe(0);
  expect(createContext).not.toHaveBeenCalled();
  expect(fetchAudio).not.toHaveBeenCalled();
});

test('issue 14 AC1: load fetches and decodes, and is ready at 0 without playing', async () => {
  const { player, context, fetches } = setup();
  const data = new ArrayBuffer(8);

  player.load('Blues/a.mp3');

  expect(player.getSnapshot()).toEqual({
    track: 'Blues/a.mp3',
    audio: 'loading',
    state: 'stopped',
    duration: 0,
  });
  expect(fetches.map((fetch) => fetch.track)).toEqual(['Blues/a.mp3']);
  fetches[0].resolve(data);
  await settle();
  expect(context.decodes[0].data).toBe(data);
  expect(player.getSnapshot().audio).toBe('loading');
  context.decodes[0].resolve(buffer(200));
  await settle();
  expect(player.getSnapshot()).toEqual({
    track: 'Blues/a.mp3',
    audio: 'ready',
    state: 'stopped',
    duration: 200,
  });
  expect(player.getPosition()).toBe(0);
  expect(context.sources).toEqual([]);
  expect(context.resume).not.toHaveBeenCalled();
});

test('issue 14 AC1: with no arguments it uses the browser context and the audio route', async () => {
  const context = new FakeContext();
  vi.stubGlobal(
    'AudioContext',
    vi.fn(function () {
      return context;
    }),
  );
  const fetch = vi.fn(async (url: string) => {
    void url;
    return new Response(new Uint8Array([7]));
  });
  vi.stubGlobal('fetch', fetch);
  const player = createPlayer();

  player.load('a.mp3');

  await vi.waitFor(() => expect(context.decodes).toHaveLength(1));
  expect(fetch.mock.calls[0][0]).toBe('/api/audio?track=a.mp3');
  context.decodes[0].resolve(buffer(3));
  await vi.waitFor(() => expect(player.getSnapshot().audio).toBe('ready'));
});

test('issue 14 AC2: play, pause and play again continue from the held position', async () => {
  const s = setup();
  await ready(s);
  const { player, context } = s;

  context.currentTime = 10;
  player.play();

  expect(player.getSnapshot().state).toBe('playing');
  expect(context.active).toHaveLength(1);
  const [first] = context.sources;
  expect(first.buffer).toEqual(buffer(100));
  expect(first.connectedTo).toBe(context.destination);
  expect(first.started!.offset).toBe(0);
  expect(first.started!.when).toBeGreaterThanOrEqual(10);
  expect(first.started!.when).toBeLessThanOrEqual(10.05);

  context.currentTime = 15;
  player.pause();

  expect(player.getSnapshot().state).toBe('paused');
  expect(first.stopped).toBe(true);
  expect(first.connectedTo).toBeNull();
  expect(first.onended).toBeNull();
  expect(Math.abs(player.getPosition() - 5)).toBeLessThan(0.05);

  context.currentTime = 30;
  expect(Math.abs(player.getPosition() - 5)).toBeLessThan(0.05);
  player.play();

  expect(context.sources[1].started!.offset).toBe(player.getPosition());
  expect(context.active).toEqual([context.sources[1]]);
});

test('issue 14 AC2: stop silences the track and returns to 0', async () => {
  const s = setup();
  await ready(s);
  s.player.play();
  s.context.currentTime = 7;

  s.player.stop();

  expect(s.player.getSnapshot().state).toBe('stopped');
  expect(s.player.getPosition()).toBe(0);
  expect(s.context.active).toEqual([]);
  expect(s.context.sources[0]).toMatchObject({ stopped: true, connectedTo: null, onended: null });
});

test('issue 14 AC2: seeking while playing continues from the new position', async () => {
  const s = setup();
  await ready(s);
  s.player.play();
  s.context.currentTime = 3;

  s.player.seek(40);

  expect(s.player.getSnapshot().state).toBe('playing');
  expect(s.context.sources[0]).toMatchObject({ stopped: true, connectedTo: null, onended: null });
  expect(s.context.active).toEqual([s.context.sources[1]]);
  expect(s.context.sources[1].started!.offset).toBe(40);
  s.context.currentTime = 5;
  expect(Math.abs(s.player.getPosition() - 42)).toBeLessThan(0.05);
});

test.each(['paused', 'stopped'] as const)(
  'issue 14 AC2: seeking while %s moves the position and stays silent',
  async (state) => {
    const s = setup();
    await ready(s);
    if (state === 'paused') {
      s.player.play();
      s.player.pause();
    }
    const made = s.context.sources.length;
    const listener = vi.fn();
    s.player.subscribe(listener);

    s.player.seek(40);

    expect(s.player.getSnapshot().state).toBe(state);
    expect(s.player.getPosition()).toBe(40);
    expect(s.context.sources).toHaveLength(made);
    expect(listener).toHaveBeenCalled();
  },
);

test('issue 14 AC2: a seek that is not a number is ignored', async () => {
  const s = setup();
  await ready(s);
  s.player.play();

  s.player.seek(NaN);

  expect(s.context.sources).toHaveLength(1);
  expect(s.context.active).toHaveLength(1);
  // Positive control.
  s.player.seek(5);
  expect(s.context.sources).toHaveLength(2);
});

test('issue 14 AC2: the position stays within 50 ms of the scheduled audio over 20 mixed actions', async () => {
  const s = setup();
  await ready(s);
  const { player, context } = s;
  // A number is a seek.
  const actions: ('play' | 'pause' | number)[] = [
    'play', 'pause', 'play', 40, 'pause', 10, 'play', 'pause', 'play', 60,
    20, 'pause', 'play', 'pause', 0, 'play', 90, 'pause', 50, 'play',
  ]; // prettier-ignore
  expect(actions).toHaveLength(20);
  // What the listener hears, worked out from the calls on the sources alone.
  let heard = 0;
  const scheduled = () => {
    const [source] = context.active;
    if (!source) return heard;
    const { when, offset } = source.started!;
    return offset + Math.max(0, context.currentTime - when);
  };

  for (const action of actions) {
    context.currentTime += 1.5;
    heard = scheduled();
    if (action === 'play') player.play();
    else if (action === 'pause') player.pause();
    else {
      player.seek(action);
      heard = action;
    }
    context.currentTime += 0.7;

    expect(context.active).toHaveLength(player.getSnapshot().state === 'playing' ? 1 : 0);
    expect(Math.abs(player.getPosition() - scheduled())).toBeLessThan(0.05);
  }
  // The last seek was to 50, then play, then 0.7 s of clock.
  expect(Math.abs(player.getPosition() - 50.7)).toBeLessThan(0.05);
});

test('issue 14 AC2: play resumes a suspended context before scheduling, without waiting', async () => {
  const s = setup();
  await ready(s);
  s.context.state = 'suspended';
  // Stays pending, as without a gesture.
  s.context.resume.mockImplementation(() => new Promise<void>(() => {}));
  const schedule = vi.spyOn(s.context, 'createBufferSource');

  s.player.play();

  expect(s.context.resume).toHaveBeenCalledTimes(1);
  expect(s.context.active).toHaveLength(1);
  expect(s.context.resume.mock.invocationCallOrder[0]).toBeLessThan(
    schedule.mock.invocationCallOrder[0],
  );
});

test('issue 14 AC2: play does not resume a running context', async () => {
  const s = setup();
  await ready(s);

  s.player.play();

  expect(s.context.active).toHaveLength(1);
  expect(s.context.resume).not.toHaveBeenCalled();
});

test('issue 14 AC3: listeners hear every command, and the snapshot is stable between', async () => {
  const s = setup();
  await ready(s);
  const listener = vi.fn();
  const unsubscribe = s.player.subscribe(listener);
  let previous = s.player.getSnapshot();
  expect(s.player.getSnapshot()).toBe(previous);

  for (const [, command] of commands) {
    listener.mockClear();
    command(s.player);

    expect(listener).toHaveBeenCalledTimes(1);
    expect(s.player.getSnapshot()).not.toBe(previous);
    previous = s.player.getSnapshot();
    s.context.currentTime += 1;
    expect(s.player.getSnapshot()).toBe(previous);
  }

  unsubscribe();
  listener.mockClear();
  s.player.play();
  expect(s.player.getSnapshot().state).toBe('playing');
  expect(listener).not.toHaveBeenCalled();
});

test.each(commands)('issue 14 AC5: %s does nothing while loading', async (_, command) => {
  const s = setup();
  s.player.load('a.mp3');
  const loading = s.player.getSnapshot();
  expect(loading.audio).toBe('loading');

  command(s.player);

  expect(s.player.getSnapshot()).toBe(loading);
  expect(s.context.sources).toEqual([]);
  expect(s.context.resume).not.toHaveBeenCalled();
});

test('issue 14 AC4: loading the same track again keeps it playing', async () => {
  const s = setup();
  s.player.load('a.mp3');
  s.player.load('a.mp3');
  expect(s.fetchAudio).toHaveBeenCalledTimes(1);
  await ready(s);
  s.player.play();
  s.context.currentTime = 4;
  const playing = s.player.getSnapshot();
  const fetched = s.fetchAudio.mock.calls.length;

  s.player.load('a.mp3');

  expect(s.player.getSnapshot()).toBe(playing);
  expect(s.fetchAudio).toHaveBeenCalledTimes(fetched);
  expect(s.context.sources).toHaveLength(1);
  expect(s.context.active).toHaveLength(1);
});

test('issue 14 AC4: one context and at most one source through repeated actions', async () => {
  const s = setup();
  await ready(s, 'a.mp3');
  for (let round = 0; round < 5; round += 1) {
    s.player.play();
    s.player.play();
    expect(s.context.active).toHaveLength(1);
    s.player.seek(round);
    expect(s.context.active).toHaveLength(1);
    s.player.pause();
    expect(s.context.active).toEqual([]);
    s.player.play();
    s.player.stop();
    expect(s.context.active).toEqual([]);
  }
  await ready(s, 'b.mp3');
  s.player.play();

  expect(s.context.active).toHaveLength(1);
  expect(s.createContext).toHaveBeenCalledTimes(1);
});

test('issue 14 AC6: a failed fetch is a load error, and loading again retries', async () => {
  const s = setup();
  s.player.load('a.mp3');
  expect(s.fetches).toHaveLength(1);

  s.fetches[0].reject(new Error('HTTP 404'));
  await settle();

  expect(s.player.getSnapshot()).toEqual({
    track: 'a.mp3',
    audio: 'load-error',
    state: 'stopped',
    duration: 0,
  });
  await ready(s);
  expect(s.fetchAudio).toHaveBeenCalledTimes(2);
});

test('issue 14 AC6: a context that cannot be made is a load error', async () => {
  const player = createPlayer({
    createContext: () => {
      throw new Error('no audio device');
    },
    fetchAudio: async () => new ArrayBuffer(8),
  });

  player.load('a.mp3');
  await settle();

  expect(player.getSnapshot().audio).toBe('load-error');
});

test('issue 14 AC7: a file that cannot be decoded is a decode error', async () => {
  const s = setup();
  s.player.load('bad.mp3');
  expect(s.fetches).toHaveLength(1);
  s.fetches[0].resolve(new ArrayBuffer(8));
  await settle();

  s.context.decodes[0].reject(new DOMException('bad data', 'EncodingError'));
  await settle();

  expect(s.player.getSnapshot()).toEqual({
    track: 'bad.mp3',
    audio: 'decode-error',
    state: 'stopped',
    duration: 0,
  });
  s.player.play();
  expect(s.context.sources).toEqual([]);
  // The player still works for another track.
  await ready(s, 'good.mp3');
});

test('issue 14 AC9: loading another track stops the old one and loads stopped at 0', async () => {
  const s = setup();
  await ready(s, 'a.mp3');
  s.player.play();
  s.context.currentTime = 20;

  s.player.load('b.mp3');

  expect(s.context.sources[0]).toMatchObject({ stopped: true, connectedTo: null, onended: null });
  expect(s.player.getSnapshot()).toEqual({
    track: 'b.mp3',
    audio: 'loading',
    state: 'stopped',
    duration: 0,
  });
  expect(s.player.getPosition()).toBe(0);
  await ready(s, 'b.mp3', 50);
  expect(s.player.getPosition()).toBe(0);
  expect(s.context.active).toEqual([]);
});

test('issue 14 AC9: a fetch for an earlier track is aborted and its result dropped', async () => {
  const s = setup();
  s.player.load('a.mp3');
  s.player.load('b.mp3');

  expect(s.fetches.map((fetch) => fetch.signal.aborted)).toEqual([true, false]);
  await ready(s, 'b.mp3', 50);
  const loaded = s.player.getSnapshot();
  const decodes = s.context.decodes.length;

  // It arrives all the same.
  s.fetches[0].resolve(new ArrayBuffer(8));
  await settle();

  expect(s.context.decodes).toHaveLength(decodes);
  expect(s.player.getSnapshot()).toBe(loaded);
});

test.each(['resolves', 'rejects'] as const)(
  'issue 14 AC9: an earlier decode that %s late changes nothing',
  async (outcome) => {
    const s = setup();
    s.player.load('a.mp3');
    expect(s.fetches).toHaveLength(1);
    s.fetches[0].resolve(new ArrayBuffer(8));
    await settle();
    await ready(s, 'b.mp3', 50);
    const loaded = s.player.getSnapshot();

    if (outcome === 'resolves') s.context.decodes[0].resolve(buffer(999));
    else s.context.decodes[0].reject(new DOMException('bad data', 'EncodingError'));
    await settle();

    expect(s.player.getSnapshot()).toBe(loaded);
    s.player.play();
    expect(s.context.sources[0].buffer).toEqual(buffer(50));
  },
);

test('issue 14 AC10: unload stops playback and forgets the track', async () => {
  const s = setup();
  await ready(s);
  s.player.play();

  s.player.unload();

  expect(s.context.sources[0]).toMatchObject({ stopped: true, connectedTo: null, onended: null });
  expect(s.player.getSnapshot()).toEqual({
    track: null,
    audio: 'idle',
    state: 'stopped',
    duration: 0,
  });
  expect(s.player.getPosition()).toBe(0);
  s.player.play();
  expect(s.context.sources).toHaveLength(1);
  const idle = s.player.getSnapshot();
  s.player.unload();
  expect(s.player.getSnapshot()).toBe(idle);
});

test('issue 14 AC10: unload aborts the fetch, and the track can be loaded again', async () => {
  const s = setup();
  s.player.load('a.mp3');

  s.player.unload();

  expect(s.fetches).toHaveLength(1);
  expect(s.fetches[0].signal.aborted).toBe(true);
  s.fetches[0].reject(new DOMException('aborted', 'AbortError'));
  await settle();
  expect(s.player.getSnapshot().audio).toBe('idle');
  await ready(s);
});

test('issue 14 AC11: at the end the track stops at 0 and can be played again', async () => {
  const s = setup();
  await ready(s, 'a.mp3', 10);
  s.player.play();
  const listener = vi.fn();
  s.player.subscribe(listener);
  s.context.currentTime = 10.1;

  s.context.sources[0].onended!();

  expect(listener).toHaveBeenCalledTimes(1);
  expect(s.player.getSnapshot().state).toBe('stopped');
  expect(s.player.getPosition()).toBe(0);
  expect(s.context.sources[0]).toMatchObject({ connectedTo: null, onended: null });
  s.player.play();
  expect(s.context.sources[1].started!.offset).toBe(0);
  expect(s.context.active).toEqual([s.context.sources[1]]);
});

test('issue 14 AC11: the late end of a replaced source changes nothing', async () => {
  const s = setup();
  await ready(s);
  s.player.play();
  // Queued before the source was released.
  const stale = s.context.sources[0].onended!;
  s.player.seek(30);
  const playing = s.player.getSnapshot();

  stale();

  expect(s.player.getSnapshot()).toBe(playing);
  expect(s.context.active).toEqual([s.context.sources[1]]);
});

test('issue 14 AC11: seeking to the end while playing stops at 0', async () => {
  const s = setup();
  await ready(s);
  s.player.play();

  s.player.seek(100);

  expect(s.player.getSnapshot().state).toBe('stopped');
  expect(s.player.getPosition()).toBe(0);
  expect(s.context.sources).toHaveLength(1);
  expect(s.context.active).toEqual([]);
});

test('issue 14 AC12: a player made after a reload has the track stopped at 0', async () => {
  const s = setup();
  s.context.state = 'suspended';

  await ready(s);

  expect(s.player.getSnapshot().state).toBe('stopped');
  expect(s.player.getPosition()).toBe(0);
  expect(s.context.sources).toEqual([]);
  expect(s.context.resume).not.toHaveBeenCalled();
});
