export type PlayState = 'stopped' | 'playing' | 'paused';

export interface Transport {
  state: PlayState;
  /** Seconds into the track: the position when silent, the starting point when playing. */
  offset: number;
  /** The audio clock time at which `offset` sounds. Used only while playing. */
  startedAt: number;
}

export const STOPPED: Transport = { state: 'stopped', offset: 0, startedAt: 0 };

export function positionAt(t: Transport, now: number, duration: number): number {
  const elapsed = t.state === 'playing' ? Math.max(0, now - t.startedAt) : 0;
  return Math.min(t.offset + elapsed, duration);
}

/** An offset at or past the end restarts at 0. */
export function playFrom(t: Transport, when: number, duration: number): Transport {
  if (t.state === 'playing') return t;
  return { state: 'playing', offset: t.offset >= duration ? 0 : t.offset, startedAt: when };
}

/** A pause that comes once the end is reached stops instead, as the end of the track does. */
export function pauseAt(t: Transport, now: number, duration: number): Transport {
  if (t.state !== 'playing') return t;
  const offset = positionAt(t, now, duration);
  return offset >= duration ? STOPPED : { state: 'paused', offset, startedAt: 0 };
}

/** Clamps; ignores non-finite. Keeps the state; while playing restarts at `when`, or STOPPED at the end. */
export function seekTo(t: Transport, seconds: number, when: number, duration: number): Transport {
  if (!Number.isFinite(seconds)) return t;
  const offset = Math.min(Math.max(seconds, 0), duration);
  if (t.state !== 'playing') return { ...t, offset };
  return offset >= duration ? STOPPED : { state: 'playing', offset, startedAt: when };
}
