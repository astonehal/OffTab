import { act, fireEvent, render, screen } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { createPlayer, type Player } from '../audio/player';
import { FakeContext } from './fakeAudio';
import { PlayerControls } from './PlayerControls';

let context: FakeContext;
let fetchAudio: ReturnType<typeof vi.fn<(track: string) => Promise<ArrayBuffer>>>;
let player: Player;
let listeners: number;
let consoleError: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  vi.useFakeTimers();
  consoleError = vi.spyOn(console, 'error');
  context = new FakeContext();
  fetchAudio = vi.fn(async () => new ArrayBuffer(8));
  const real = createPlayer({
    createContext: () => context as unknown as AudioContext,
    fetchAudio,
  });
  listeners = 0;
  player = {
    ...real,
    subscribe(listener) {
      listeners += 1;
      const unsubscribe = real.subscribe(listener);
      return () => {
        listeners -= 1;
        unsubscribe();
      };
    },
  };
});

afterEach(() => {
  expect(consoleError).not.toHaveBeenCalled();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

/** Lets the fetch and the decode finish. */
const settle = () => act(async () => void (await vi.advanceTimersByTimeAsync(0)));

/** Inside a section with a heading, as the view panel is. */
function Controls() {
  return (
    <section>
      <h2 tabIndex={-1}>Practice</h2>
      <PlayerControls player={player} track="a/song.mp3" fileName="song.mp3" />
    </section>
  );
}

async function show(load = true) {
  if (load) player.load('a/song.mp3');
  const view = render(<Controls />, { wrapper: StrictMode });
  await settle();
  return view;
}

const button = (name: string) => screen.getByRole<HTMLButtonElement>('button', { name });
const slider = () => screen.getByRole<HTMLInputElement>('slider', { name: 'Seek' });
const readout = (text: string) => screen.queryByText(text);
const press = (name: string) => fireEvent.click(button(name));
const seek = (seconds: number) =>
  fireEvent.change(slider(), { target: { value: String(seconds) } });

/** Moves the audio clock and the page's timers together. */
function pass(seconds: number) {
  context.currentTime += seconds;
  act(() => void vi.advanceTimersByTime(seconds * 1000));
}

test('issue 14 AC1: a loaded track shows 0:00 and its duration, and is silent', async () => {
  await show();

  expect(readout('0:00 / 3:20')).not.toBeNull();
  expect(slider().value).toBe('0');
  expect(button('Play').disabled).toBe(false);
  expect(context.sources).toHaveLength(0);
});

test('issue 14 AC2: Play starts from the position, Pause holds it and Stop returns to 0:00', async () => {
  await show();
  seek(30);

  press('Play');
  expect(context.active.map((source) => source.offset)).toEqual([30]);
  pass(10);
  press('Pause');
  expect(context.active).toHaveLength(0);
  pass(5);
  // 10 s of clock, less the 20 ms the start was scheduled ahead: 39.98 s.
  expect(readout('0:39 / 3:20')).not.toBeNull();
  press('Play');
  expect(context.active[0]?.offset).toBeCloseTo(39.98, 2);
  press('Stop');

  expect(context.active).toHaveLength(0);
  expect(readout('0:00 / 3:20')).not.toBeNull();
  expect(slider().value).toBe('0');
  expect(button('Play')).not.toBeNull();
});

test('issue 14 AC2: moving the slider continues from there while playing, and is silent otherwise', async () => {
  await show();

  seek(65);
  expect(readout('1:05 / 3:20')).not.toBeNull();
  expect(context.sources).toHaveLength(0);

  press('Play');
  seek(120);

  expect(context.active.map((source) => source.offset)).toEqual([120]);
  expect(readout('2:00 / 3:20')).not.toBeNull();
});

test('issue 14 AC3: the time and slider update at least 4 times a second while playing', async () => {
  await show();
  press('Play');

  const seen: number[] = [];
  for (let step = 0; step < 4; step++) {
    context.currentTime = step + 1.5;
    act(() => void vi.advanceTimersByTime(250));
    expect(readout(`0:0${step + 1} / 3:20`)).not.toBeNull();
    seen.push(Number(slider().value));
  }

  expect(seen.map(Math.round)).toEqual([1, 2, 3, 4]);
});

test('issue 14 AC3: from one hour the times read h:mm:ss', async () => {
  context.duration = 3725;
  await show();
  seek(3600);

  expect(readout('1:00:00 / 1:02:05')).not.toBeNull();
});

test('issue 14 AC5: while loading, a message shows and the controls are unavailable', async () => {
  let arrive!: (data: ArrayBuffer) => void;
  fetchAudio.mockReturnValue(new Promise((resolve) => (arrive = resolve)));
  await show();

  expect(screen.getByRole('status').textContent).toBe('Loading the audio...');
  expect(button('Play').disabled).toBe(true);
  expect(button('Stop').disabled).toBe(true);
  expect(slider().disabled).toBe(true);

  arrive(new ArrayBuffer(8));
  await settle();

  expect(screen.queryByRole('status')).toBeNull();
  expect(button('Play').disabled).toBe(false);
  expect(button('Stop').disabled).toBe(false);
  expect(slider().disabled).toBe(false);
});

test('issue 14 AC6: a failed fetch is explained, and Try again loads the audio', async () => {
  fetchAudio.mockRejectedValueOnce(new Error('HTTP 404'));
  await show();

  expect(screen.getByRole('alert').textContent).toBe('The audio could not be loaded.');
  expect(button('Play').disabled).toBe(true);
  const again = button('Try again');
  again.focus();

  fireEvent.click(again);
  expect(document.activeElement).toBe(screen.getByRole('heading', { level: 2 }));
  await settle();

  expect(screen.queryByRole('alert')).toBeNull();
  expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
  expect(button('Play').disabled).toBe(false);
});

test('issue 14 AC7: a file that cannot be decoded is named, and the controls are unavailable', async () => {
  context.duration = null;
  await show();

  expect(screen.getByRole('alert').textContent).toBe('song.mp3 cannot be played.');
  expect(button('Play').disabled).toBe(true);
  expect(button('Stop').disabled).toBe(true);
  expect(slider().disabled).toBe(true);
  expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
});

test('issue 14 AC9: audio loaded for another track is never shown as this one', async () => {
  player.load('other.mp3');
  await show(false);

  expect(screen.getByRole('status').textContent).toBe('Loading the audio...');
  expect(button('Play').disabled).toBe(true);
  expect(readout('0:00 / 0:00')).not.toBeNull();
});

test('issue 14 AC11: at the end the position returns to 0:00 and the button shows Play', async () => {
  await show();
  press('Play');
  pass(100);
  expect(readout('1:39 / 3:20')).not.toBeNull();
  expect(button('Pause')).not.toBeNull();

  pass(101);
  act(() => context.sources[0]?.onended?.());

  expect(readout('0:00 / 3:20')).not.toBeNull();
  expect(slider().value).toBe('0');
  expect(button('Play')).not.toBeNull();
});

test('issue 14 AC14: controls are named, the slider reads as a time and nothing announces it', async () => {
  await show();
  seek(65);

  expect(slider().getAttribute('aria-valuetext')).toBe('1:05 of 3:20');
  expect(button('Play')).not.toBeNull();
  expect(button('Stop')).not.toBeNull();
  press('Play');
  expect(button('Pause')).not.toBeNull();
  const time = screen.getByText('1:05 / 3:20');
  expect(time.closest('[aria-live], [role=status], [role=alert], [role=timer], output')).toBeNull();
});

test('issue 14 AC4: leaving releases the timer and listeners, and the sound goes on', async () => {
  const view = await show();
  press('Play');
  expect(vi.getTimerCount()).toBe(1);
  expect(listeners).toBeGreaterThan(0);

  view.unmount();

  expect(vi.getTimerCount()).toBe(0);
  expect(listeners).toBe(0);
  expect(context.active).toHaveLength(1);
});

const pressPointer = (mouseButton = 0) => fireEvent.pointerDown(slider(), { button: mouseButton });
const releasePointer = () => fireEvent.lostPointerCapture(slider());
/** fireEvent gives false when the default action, the native step, was prevented. */
const key = (name: string, modifiers: object = {}) =>
  fireEvent.keyDown(slider(), { key: name, ...modifiers });
const offsets = () => context.sources.map((source) => source.offset);

test('issue 14 AC15: a drag moves the thumb and time only, and seeks once on release', async () => {
  await show();
  press('Play');
  pass(10);

  pressPointer();
  seek(60);
  seek(90);
  pass(5);

  expect(slider().value).toBe('90');
  expect(slider().getAttribute('aria-valuetext')).toBe('1:30 of 3:20');
  expect(readout('1:30 / 3:20')).not.toBeNull();
  // The one source from the start still sounds.
  expect(offsets()).toEqual([0]);
  expect(context.active).toHaveLength(1);

  releasePointer();

  expect(offsets()).toEqual([0, 90]);
  expect(context.active.map((source) => source.offset)).toEqual([90]);
  pass(2);
  expect(readout('1:31 / 3:20')).not.toBeNull();
});

test('issue 14 AC15: playback does not move a pressed thumb, and no move means no seek', async () => {
  await show();
  press('Play');
  pass(10);
  const at = slider().value;

  pressPointer();
  pass(5);
  expect(slider().value).toBe(at);
  releasePointer();

  expect(offsets()).toEqual([0]);
  expect(readout('0:14 / 3:20')).not.toBeNull();
});

test('issue 14 AC2: a drag while paused moves the position and stays silent', async () => {
  await show();

  pressPointer();
  seek(45);
  releasePointer();

  expect(readout('0:45 / 3:20')).not.toBeNull();
  expect(context.sources).toHaveLength(0);
});

test('issue 14 AC15: only the main mouse button starts a drag', async () => {
  await show();

  pressPointer(2);
  seek(45);
  press('Play');

  // Had a drag started, the seek would still be waiting for a release.
  expect(offsets()).toEqual([45]);
});

test('issue 14 AC13: Left and Down go back 5 seconds, Right and Up forward', async () => {
  await show();
  seek(60);

  for (const [name, time] of [
    ['ArrowRight', '1:05'],
    ['ArrowUp', '1:10'],
    ['ArrowLeft', '1:05'],
    ['ArrowDown', '1:00'],
  ]) {
    expect(key(name)).toBe(false);
    expect(readout(`${time} / 3:20`)).not.toBeNull();
  }
});

test('issue 14 AC13: an arrow steps from where playback is, not from the last refresh', async () => {
  await show();
  press('Play');
  context.currentTime = 30.02;

  key('ArrowRight');

  expect(context.active[0]?.offset).toBeCloseTo(35, 2);
});

test('issue 14 AC13: Home, End, paging and Alt with an arrow are left to the browser', async () => {
  await show();
  seek(60);

  for (const name of ['Home', 'End', 'PageUp', 'PageDown', 'Tab']) expect(key(name)).toBe(true);
  for (const modifier of ['altKey', 'ctrlKey', 'metaKey']) {
    expect(key('ArrowLeft', { [modifier]: true })).toBe(true);
  }
  expect(readout('1:00 / 3:20')).not.toBeNull();
});

test('issue 14 AC15: arrows do nothing during a drag', async () => {
  await show();
  press('Play');
  pressPointer();
  seek(90);

  expect(key('ArrowRight')).toBe(false);

  expect(slider().value).toBe('90');
  expect(offsets()).toEqual([0]);
  releasePointer();
  expect(offsets()).toEqual([0, 90]);
  // Positive control: after the release the same key acts.
  key('ArrowRight');
  expect(offsets().at(-1)).toBeCloseTo(95, 1);
});

/** The audio runs out: the clock passes the end and the source says so. */
function runOut() {
  pass(201);
  act(() => context.sources.at(-1)?.onended?.());
}

/** Playing, the thumb pressed and moved back to `to`, held until the sound has ended. */
async function holdPastEnd(to: number | null) {
  const view = await show();
  press('Play');
  pass(190);
  pressPointer();
  if (to !== null) seek(to);
  runOut();
  return view;
}

const expectStoppedAtStart = () => {
  expect(context.active).toHaveLength(0);
  expect(readout('0:00 / 3:20')).not.toBeNull();
  expect(button('Play')).not.toBeNull();
};

test('issue 14 AC15: held past the end, the release plays on from the released position', async () => {
  await holdPastEnd(60);
  // Still held: the button does not change under the pointer.
  expect(button('Pause')).not.toBeNull();
  expect(slider().value).toBe('60');

  releasePointer();

  expect(context.active.map((source) => source.offset)).toEqual([60]);
  expect(button('Pause')).not.toBeNull();
  // The next end is an ordinary one.
  runOut();
  expectStoppedAtStart();
});

test('issue 14 AC11: held past the end and released at the very end, it stops at 0:00', async () => {
  await holdPastEnd(200);
  expect(button('Pause')).not.toBeNull();

  releasePointer();

  expectStoppedAtStart();
  expect(offsets()).toEqual([0]);
});

test('issue 14 AC11: held past the end without a move, the release is an ordinary end', async () => {
  await holdPastEnd(null);
  expect(button('Pause')).not.toBeNull();

  releasePointer();

  expectStoppedAtStart();
  expect(offsets()).toEqual([0]);
});

test.each(['stopped', 'paused'])(
  'issue 14 AC15: a drag that began %s stays silent on release',
  async (state) => {
    await show();
    if (state === 'paused') {
      press('Play');
      pass(10);
      press('Pause');
    }
    pressPointer();
    seek(60);
    pass(201);

    releasePointer();

    expect(context.active).toHaveLength(0);
    expect(readout('1:00 / 3:20')).not.toBeNull();
    expect(button('Play')).not.toBeNull();
  },
);

test.each(['Pause', 'Stop'])(
  'issue 14 AC15: %s pressed by keyboard while held after the end keeps the release silent',
  async (name) => {
    await holdPastEnd(60);

    press(name);
    expect(button('Play')).not.toBeNull();
    releasePointer();

    expect(context.active).toHaveLength(0);
    expect(offsets()).toEqual([0]);
    expect(readout('1:00 / 3:20')).not.toBeNull();
  },
);

test.each(['another track is loaded', 'the track is unloaded'])(
  'issue 14 AC15: when %s during a held drag, the release plays nothing',
  async (what) => {
    await holdPastEnd(60);

    act(() => (what === 'the track is unloaded' ? player.unload() : player.load('other.mp3')));
    await settle();
    releasePointer();

    expect(context.active).toHaveLength(0);
    expect(offsets()).toEqual([0]);
    expect(player.getSnapshot().state).toBe('stopped');
  },
);

test('issue 14 AC11: leaving during a drag held past the end leaves the track stopped at 0:00', async () => {
  const view = await holdPastEnd(60);

  view.unmount();

  expect(player.getSnapshot().state).toBe('stopped');
  expect(player.getPosition()).toBe(0);
  expect(offsets()).toEqual([0]);
});

test('issue 14 AC11: a drag left unfinished on leaving does not keep a later end from stopping', async () => {
  const view = await show();
  press('Play');
  pressPointer();
  seek(60);

  view.unmount();
  expect(context.active).toHaveLength(1);
  runOut();

  expect(player.getSnapshot().state).toBe('stopped');
});

/** Playing from here, the slider follows the audio, takes arrows and stops at the end. */
function expectSliderLive() {
  press('Play');
  pass(10);
  expect(readout('0:09 / 3:20')).not.toBeNull();
  key('ArrowRight');
  expect(readout('0:14 / 3:20')).not.toBeNull();
  runOut();
  expectStoppedAtStart();
}

// A disabled slider takes no pointer capture, so no lostPointerCapture ever follows these presses.
test('issue 14 AC15: a press on the slider while loading starts no drag', async () => {
  let arrive!: (data: ArrayBuffer) => void;
  fetchAudio.mockReturnValue(new Promise((resolve) => (arrive = resolve)));
  await show();

  pressPointer();
  arrive(new ArrayBuffer(8));
  await settle();

  expectSliderLive();
});

test('issue 14 AC15: a press on the slider after a failed load starts no drag', async () => {
  fetchAudio.mockRejectedValueOnce(new Error('HTTP 404'));
  await show();

  pressPointer();
  press('Try again');
  await settle();

  expectSliderLive();
});

test('issue 14 AC15: a drag under way when the controls go disabled is given up', async () => {
  await show();
  pressPointer();
  seek(60);

  act(() => player.load('other.mp3'));
  await settle();
  act(() => player.load('a/song.mp3'));
  await settle();

  expectSliderLive();
});
