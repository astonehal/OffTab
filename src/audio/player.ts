import { fetchAudio as fetchFromServer } from '../data/trackLibrary';
import { pauseAt, playFrom, positionAt, seekTo, STOPPED, type PlayState } from '../lib/transport';

export type AudioState = 'idle' | 'loading' | 'ready' | 'load-error' | 'decode-error';

export interface PlayerSnapshot {
  track: string | null; // Track.path
  audio: AudioState;
  state: PlayState;
  duration: number; // 0 unless ready
}

export interface Player {
  subscribe(listener: () => void): () => void;
  getSnapshot(): PlayerSnapshot; // new object after every command, stable between
  getPosition(): number; // seconds, from the audio clock
  load(track: string): void;
  unload(): void;
  play(): void; // call from a user gesture; no-op unless ready
  pause(): void;
  stop(): void;
  seek(seconds: number): void;
  /** While held, an end reached leaves the track playing, silent, until `letGo`. */
  hold(): void;
  /** Ends a hold, seeking to `to`; with null, an end reached meanwhile stops as usual. */
  letGo(to: number | null): void;
}

/** How far ahead of the clock a start is scheduled, so that it is not already past. */
const LEAD_SECONDS = 0.02;

/**
 * One track at a time, through at most one source node. The audio clock is the position. Creating a
 * player is inert: the one audio context is made on the first load and never closed.
 */
export function createPlayer(
  deps: {
    createContext?: () => AudioContext;
    fetchAudio?: (track: string, signal: AbortSignal) => Promise<ArrayBuffer>;
  } = {},
): Player {
  const { createContext = () => new AudioContext(), fetchAudio = fetchFromServer } = deps;
  const listeners = new Set<() => void>();
  let context: AudioContext | null = null;
  let buffer: AudioBuffer | null = null;
  let source: AudioBufferSourceNode | null = null;
  let loading: AbortController | null = null;
  let transport = STOPPED;
  let held = false;
  let snapshot: PlayerSnapshot = { track: null, audio: 'idle', state: 'stopped', duration: 0 };

  function emit(track = snapshot.track, audio = snapshot.audio) {
    snapshot = { track, audio, state: transport.state, duration: buffer?.duration ?? 0 };
    for (const listener of listeners) listener();
  }

  /** The context and the buffer, when a track is ready to be played. */
  const ready = () => (context && buffer ? { context, buffer } : null);

  function release() {
    if (!source) return;
    source.onended = null;
    source.stop();
    source.disconnect();
    source = null;
  }

  /** Starts a source for the transport, which is playing. */
  function startSource(into: AudioContext, sound: AudioBuffer) {
    const node = into.createBufferSource();
    node.buffer = sound;
    node.connect(into.destination);
    node.onended = () => {
      // An end that was already queued when its source was replaced.
      if (node !== source) return;
      release();
      if (held) return;
      transport = STOPPED;
      emit();
    };
    node.start(transport.startedAt, transport.offset);
    source = node;
  }

  /** Drops the track: its source, its request and its buffer. */
  function discard() {
    release();
    loading?.abort();
    loading = null;
    buffer = null;
    transport = STOPPED;
    held = false;
  }

  /** An aborted load changes nothing: a newer load or an unload has taken over. */
  async function fetchAndDecode(track: string, signal: AbortSignal) {
    let data: ArrayBuffer;
    try {
      context ??= createContext();
      data = await fetchAudio(track, signal);
    } catch {
      if (!signal.aborted) emit(track, 'load-error');
      return;
    }
    if (signal.aborted) return;
    let decoded: AudioBuffer;
    try {
      decoded = await context.decodeAudioData(data);
    } catch {
      if (!signal.aborted) emit(track, 'decode-error');
      return;
    }
    // A decode cannot be aborted, so its result is dropped here.
    if (signal.aborted) return;
    buffer = decoded;
    emit(track, 'ready');
  }

  function stop() {
    if (!ready()) return;
    release();
    transport = STOPPED;
    emit();
  }

  function seek(seconds: number) {
    const playable = ready();
    if (!playable || !Number.isFinite(seconds)) return;
    const playing = transport.state === 'playing';
    const when = playable.context.currentTime + LEAD_SECONDS;
    transport = seekTo(transport, seconds, when, playable.buffer.duration);
    if (playing) {
      release();
      if (transport.state === 'playing') startSource(playable.context, playable.buffer);
    }
    emit();
  }

  return {
    subscribe(listener) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    getSnapshot: () => snapshot,
    getPosition() {
      const playable = ready();
      return playable
        ? positionAt(transport, playable.context.currentTime, playable.buffer.duration)
        : 0;
    },
    load(track) {
      const { audio } = snapshot;
      if (track === snapshot.track && (audio === 'loading' || audio === 'ready')) return;
      discard();
      loading = new AbortController();
      emit(track, 'loading');
      void fetchAndDecode(track, loading.signal);
    },
    unload() {
      if (snapshot.track === null) return;
      discard();
      emit(null, 'idle');
    },
    play() {
      const playable = ready();
      if (!playable) return;
      // Within the click, and not awaited: without a gesture it stays pending.
      if (playable.context.state !== 'running') void playable.context.resume();
      if (transport.state !== 'playing') {
        const when = playable.context.currentTime + LEAD_SECONDS;
        transport = playFrom(transport, when, playable.buffer.duration);
        startSource(playable.context, playable.buffer);
      }
      emit();
    },
    pause() {
      const playable = ready();
      if (!playable) return;
      transport = pauseAt(transport, playable.context.currentTime, playable.buffer.duration);
      if (transport.state !== 'playing') release();
      emit();
    },
    stop,
    seek,
    hold() {
      held = true;
    },
    letGo(to) {
      held = false;
      if (to !== null) seek(to);
      // Playing with no source: the end came during the hold.
      else if (transport.state === 'playing' && !source) stop();
    },
  };
}
