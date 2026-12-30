import { expect, test } from 'vitest';
import {
  pauseAt,
  playFrom,
  positionAt,
  seekTo,
  STOPPED,
  type PlayState,
  type Transport,
} from './transport';

const DURATION = 100;
const playing = (offset: number, startedAt: number): Transport => ({
  state: 'playing',
  offset,
  startedAt,
});
const paused = (offset: number): Transport => ({ state: 'paused', offset, startedAt: 0 });

test('issue 14 AC2: play starts from the current position and pause holds it', () => {
  const started = playFrom(paused(30), 5, DURATION);

  expect(started.state).toBe('playing');
  // Nothing has sounded before the scheduled start.
  expect(positionAt(started, 4.98, DURATION)).toBe(30);
  expect(positionAt(started, 12, DURATION)).toBe(37);
  const held = pauseAt(started, 12, DURATION);
  expect(held.state).toBe('paused');
  expect(positionAt(held, 500, DURATION)).toBe(37);
});

test('issue 14 AC2: play while playing and pause while silent change nothing', () => {
  expect(positionAt(playFrom(playing(30, 5), 9, DURATION), 12, DURATION)).toBe(37);
  expect(pauseAt(paused(30), 9, DURATION)).toEqual(paused(30));
  expect(pauseAt(STOPPED, 9, DURATION)).toEqual(STOPPED);
});

test('issue 14 AC2: stopped is silent at 0', () => {
  expect(STOPPED.state).toBe('stopped');
  expect(positionAt(STOPPED, 50, DURATION)).toBe(0);
});

test('issue 14 AC2: seeking while playing continues from the new position', () => {
  const moved = seekTo(playing(30, 5), 70, 10, DURATION);

  expect(moved.state).toBe('playing');
  expect(positionAt(moved, 13, DURATION)).toBe(73);
});

test.each<PlayState>(['paused', 'stopped'])(
  'issue 14 AC2: seeking while %s moves the position and stays silent',
  (state) => {
    const moved = seekTo({ state, offset: 0, startedAt: 0 }, 70, 10, DURATION);

    expect(moved.state).toBe(state);
    expect(positionAt(moved, 13, DURATION)).toBe(70);
  },
);

test.each([
  [-5, 0],
  [250, 100],
])('issue 14 AC2: a seek to %s is held at %s', (seconds, position) => {
  expect(positionAt(seekTo(paused(30), seconds, 10, DURATION), 10, DURATION)).toBe(position);
});

test.each([NaN, Infinity, -Infinity])('issue 14 AC2: a seek to %s is ignored', (seconds) => {
  expect(seekTo(paused(30), seconds, 10, DURATION)).toEqual(paused(30));
  // Positive control: a finite seek moves.
  expect(positionAt(seekTo(paused(30), 40, 10, DURATION), 10, DURATION)).toBe(40);
});

test('issue 14 AC2: the position stays within 50 ms over 20 mixed play, pause and seek actions', () => {
  // [clock time of the action, action, state after, position read 1 s after the action].
  // Each start is scheduled 0.02 s after its action, so 0.98 s of audio has sounded by the read.
  type Action = 'play' | 'pause' | number;
  const steps: [number, Action, PlayState, number][] = [
    [0, 'play', 'playing', 0.98],
    [5, 'pause', 'paused', 4.98],
    [8, 'play', 'playing', 5.96],
    [10, 40, 'playing', 40.98],
    [12, 'pause', 'paused', 41.98],
    [13, 10, 'paused', 10],
    [15, 'play', 'playing', 10.98],
    [20, 'pause', 'paused', 14.98],
    [22, 'play', 'playing', 15.96],
    [25, 60, 'playing', 60.98],
    [27, 20, 'playing', 20.98],
    [30, 'pause', 'paused', 22.98],
    [31, 'play', 'playing', 23.96],
    [34, 'pause', 'paused', 25.96],
    [35, 0, 'paused', 0],
    [36, 'play', 'playing', 0.98],
    [40, 90, 'playing', 90.98],
    [42, 'pause', 'paused', 91.98],
    [43, 50, 'paused', 50],
    [44, 'play', 'playing', 50.98],
  ];
  expect(steps).toHaveLength(20);

  let t = STOPPED;
  for (const [now, action, state, position] of steps) {
    if (action === 'play') t = playFrom(t, now + 0.02, DURATION);
    else if (action === 'pause') t = pauseAt(t, now, DURATION);
    else t = seekTo(t, action, now + 0.02, DURATION);

    expect(t.state).toBe(state);
    expect(Math.abs(positionAt(t, now + 1, DURATION) - position)).toBeLessThan(0.05);
  }
});

test('issue 14 AC11: the position never passes the duration', () => {
  expect(positionAt(playing(95, 0), 4, DURATION)).toBe(99);
  expect(positionAt(playing(95, 0), 60, DURATION)).toBe(DURATION);
});

test('issue 14 AC11: seeking to the end while playing stops at 0', () => {
  expect(seekTo(playing(30, 5), 100, 10, DURATION)).toEqual(STOPPED);
  expect(seekTo(playing(30, 5), 250, 10, DURATION)).toEqual(STOPPED);
});

test('issue 14 AC11: pausing once the end is reached stops at 0', () => {
  expect(pauseAt(playing(95, 0), 6, DURATION)).toEqual(STOPPED);
});

test('issue 14 AC11: play at the end starts again from 0', () => {
  const again = playFrom(paused(100), 5, DURATION);

  expect(again.state).toBe('playing');
  expect(positionAt(again, 8, DURATION)).toBe(3);
});
