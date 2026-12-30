import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { StrictMode, useState } from 'react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { createPlayer, type Player } from '../audio/player';
import { positionBoxes, type ViewMode } from '../lib/boxes';
import type { LabelMode } from '../lib/fretboardNotes';
import type { ListedFile, TrackListing } from '../lib/library';
import { parseNote } from '../lib/theory/note';
import { findScale } from '../lib/theory/scale';
import { FakeContext } from './fakeAudio';
import { PositionControls } from './PositionControls';
import { PracticeView } from './PracticeView';

interface Request {
  folder: string;
  signal: AbortSignal;
  reply(listing: TrackListing): void;
  fail(): void;
}

let requests: Request[];
let answer: ((folder: string) => TrackListing) | null;
let consoleError: ReturnType<typeof vi.spyOn>;
let context: FakeContext;
let player: Player;
let audioAsked: string[];

beforeEach(() => {
  history.replaceState(null, '', '/practice');
  requests = [];
  answer = null;
  consoleError = vi.spyOn(console, 'error');
  context = new FakeContext();
  audioAsked = [];
  player = createPlayer({
    createContext: () => context as unknown as AudioContext,
    fetchAudio: async (track) => {
      audioAsked.push(track);
      return new ArrayBuffer(8);
    },
  });
  vi.stubGlobal('fetch', (url: string, init: RequestInit) => {
    const folder = new URL(url, 'http://localhost').searchParams.get('folder') ?? '';
    return new Promise<Response>((resolve, reject) => {
      const request: Request = {
        folder,
        signal: init.signal!,
        reply: (listing) => resolve(Response.json(listing)),
        fail: () => reject(new TypeError('Failed to fetch')),
      };
      requests.push(request);
      if (answer) request.reply(answer(folder));
    });
  });
});

afterEach(() => {
  expect(consoleError).not.toHaveBeenCalled();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

const audio = (name: string): ListedFile => ({ name, size: 10 });
const sidecar = (name: string, value: object): ListedFile => ({
  name,
  size: 100,
  text: JSON.stringify(value),
});
const meta = (tonic: string, mode: string, tempo: number, extra: object = {}) => ({
  version: 1,
  key: { tonic, mode },
  tempo,
  ...extra,
});
const folderOf = (folder: string, files: ListedFile[]): TrackListing => ({
  status: 'ok',
  root: 'tracks',
  folder,
  folders: [],
  files,
});

function show(address: string) {
  history.pushState(null, '', address);
  return render(<Practice />, { wrapper: StrictMode });
}

/** Holds the label and view modes, as App does. */
function Practice() {
  const [labelMode, setLabelMode] = useState<LabelMode>('names');
  const [viewMode, setViewMode] = useState<ViewMode>('full');
  return (
    <PracticeView
      player={player}
      labelMode={labelMode}
      onLabelModeChange={setLabelMode}
      viewMode={viewMode}
      onViewModeChange={setViewMode}
    />
  );
}

const latest = () => requests[requests.length - 1];
// The position text is a status region too, so loading is told by its words.
const loading = () => screen.queryByText('Loading the track...');
const libraryLink = () => screen.queryByRole('link', { name: 'Go to the Library' });

// Waits for the listing and then the audio, whose loading message is a status region too.
async function settled() {
  await waitFor(() => expect(loading()).toBeNull());
  await waitFor(() => expect(screen.queryByText('Loading the audio...')).toBeNull());
}

test.each(['/practice', '/practice?track='])(
  'issue 4 AC19: %s says no track is selected and links to the Library',
  (address) => {
    show(address);

    expect(screen.queryByRole('heading', { level: 2, name: 'Practice' })).not.toBeNull();
    expect(screen.queryByText(/No track is selected/)).not.toBeNull();
    expect(libraryLink()?.getAttribute('href')).toBe('/library');
    expect(requests).toHaveLength(0);

    fireEvent.click(libraryLink()!);
    expect(location.pathname).toBe('/library');
  },
);

test('issue 4 AC9: a loading status is shown while the track is fetched', () => {
  show('/practice?track=a.mp3');

  expect(screen.queryByRole('heading', { level: 2, name: 'Practice' })).not.toBeNull();
  expect(loading()?.textContent).toContain('Loading');
  expect(screen.queryByText(/BPM/)).toBeNull();
});

test.each([
  ['a.mp3', '', 'a.mp3', meta('A', 'major', 96, { title: 'Slow blues' }), 'Slow blues', 'A major'],
  [
    'Blues/Slow/take 2 & 3.wav',
    'Blues/Slow',
    'take 2 & 3.wav',
    meta('F#', 'minor', 92.5),
    'take 2 & 3',
    'F# minor',
  ],
])(
  'issue 4 AC3: %s shows its name, key, tempo and the player',
  async (path, folder, fileName, value, name, key) => {
    answer = (asked) =>
      folderOf(asked, [
        audio('other.mp3'),
        sidecar('other.json', meta('C', 'major', 200)),
        audio(fileName),
        sidecar(`${fileName.slice(0, -4)}.json`, value),
      ]);
    show(`/practice?track=${encodeURIComponent(path)}`);
    await settled();

    expect(latest().folder).toBe(folder);
    expect(screen.queryByRole('heading', { level: 3, name })).not.toBeNull();
    expect(screen.queryByText(key)).not.toBeNull();
    expect(screen.queryByText(`${value.tempo} BPM`)).not.toBeNull();
    expect(screen.queryByRole('button', { name: 'Play' })).not.toBeNull();
    expect(screen.queryByText(/Playback comes later/)).toBeNull();
    expect(screen.queryByText('200 BPM')).toBeNull();
  },
);

test.each<[string, TrackListing]>([
  ['the file is gone', folderOf('a', [audio('other.mp3')])],
  ['the folder is gone', { status: 'not-found', root: 'tracks' }],
  ['the track folder is gone', { status: 'no-root', root: 'tracks' }],
  ['only its sidecar is left', folderOf('a', [sidecar('song.json', meta('A', 'major', 96))])],
])('issue 4 AC20: when %s the view says so and links to the Library', async (_, listing) => {
  answer = () => listing;
  show('/practice?track=a/song.mp3');
  await settled();

  expect(screen.queryByText(/could not be found/)?.textContent).toContain('a/song.mp3');
  expect(libraryLink()?.getAttribute('href')).toBe('/library');
  expect(screen.queryByText(/BPM|Playback/)).toBeNull();
});

test.each<[string, ListedFile[]]>([
  ['missing', []],
  ['invalid', [sidecar('song.json', {})]],
  ['unreadable', [{ name: 'song.json', size: 2, error: 'EACCES' }]],
])('issue 4 AC20: a %s sidecar is explained, with a Library link', async (_, files) => {
  answer = () => folderOf('', [audio('song.mp3'), ...files]);
  show('/practice?track=song.mp3');
  await settled();

  expect(screen.queryByText(/cannot be opened/)).not.toBeNull();
  expect(screen.getAllByText(/^song\.json: /).length).toBeGreaterThan(0);
  expect(libraryLink()?.getAttribute('href')).toBe('/library');
  expect(screen.queryByText(/BPM|Playback/)).toBeNull();
});

test('issue 4 AC20: a failed request offers to try again and keeps focus in the view', async () => {
  show('/practice?track=song.mp3');
  await act(async () => latest().fail());

  expect(screen.getByRole('alert').textContent).toContain('could not be loaded');
  expect(libraryLink()?.getAttribute('href')).toBe('/library');
  const button = screen.getByRole('button', { name: 'Try again' });
  button.focus();

  fireEvent.click(button);

  expect(document.activeElement).toBe(screen.getByRole('heading', { level: 2 }));
  expect(loading()).not.toBeNull();
  await act(async () =>
    latest().reply(folderOf('', [audio('song.mp3'), sidecar('song.json', meta('E', 'minor', 70))])),
  );
  expect(screen.queryByText('70 BPM')).not.toBeNull();
});

const fretboard = () => screen.queryByRole('img', { name: /fretboard/ });

test('issue 9 AC5: an opened track shows the default fretboard below the key and tempo', async () => {
  answer = () => folderOf('', [audio('song.mp3'), sidecar('song.json', meta('A', 'major', 96))]);
  show('/practice?track=song.mp3');
  await settled();

  const image = screen.getByRole('img', {
    name: 'Guitar fretboard, 6 strings, 22 frets, right-handed, showing A Major: A, B, C#, D, E, F#, G#; root A',
  });
  for (const text of ['A major', '96 BPM']) {
    const fact = screen.getByText(text);
    expect(fact.compareDocumentPosition(image) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  }
});

test('issue 9 AC5: no fretboard without a track or while it loads', () => {
  show('/practice');
  expect(fretboard()).toBeNull();

  show('/practice?track=song.mp3');
  expect(loading()).not.toBeNull();
  expect(fretboard()).toBeNull();
});

test.each<[string, TrackListing]>([
  ['missing', folderOf('', [])],
  ['without a sidecar', folderOf('', [audio('song.mp3')])],
  ['invalid', folderOf('', [audio('song.mp3'), sidecar('song.json', {})])],
])('issue 9 AC5: no fretboard when the track is %s', async (_, listing) => {
  answer = () => listing;
  show('/practice?track=song.mp3');
  await settled();

  expect(libraryLink()).not.toBeNull();
  expect(fretboard()).toBeNull();
});

test('issue 9 AC5: no fretboard when the request fails', async () => {
  show('/practice?track=song.mp3');
  await act(async () => latest().fail());

  expect(screen.queryByRole('alert')).not.toBeNull();
  expect(fretboard()).toBeNull();
});

test.each([
  ['C', 'major', 'C Major', 'C, D, E, F, G, A, B; root C'],
  ['A', 'minor', 'A Natural minor (Aeolian)', 'A, B, C, D, E, F, G; root A'],
])('issue 10 AC14: a %s %s track highlights %s', async (tonic, mode, scale, notes) => {
  answer = () => folderOf('', [audio('song.mp3'), sidecar('song.json', meta(tonic, mode, 96))]);
  show('/practice?track=song.mp3');
  await settled();

  const name = `Guitar fretboard, 6 strings, 22 frets, right-handed, showing ${scale}: ${notes}`;
  expect(screen.queryByRole('img', { name })).not.toBeNull();
});

const picker = () => screen.queryByRole<HTMLSelectElement>('combobox', { name: 'Scale' });
const chosen = () => picker()?.selectedOptions[0]?.textContent;
const offered = () => Array.from(picker()!.options, (option) => option.textContent);

function choose(name: string) {
  const option = Array.from(picker()!.options).find((candidate) => candidate.textContent === name);
  expect(option, `an option named ${name}`).toBeDefined();
  fireEvent.change(picker()!, { target: { value: option!.value } });
}

const neckName = (scale: string) =>
  `Guitar fretboard, 6 strings, 22 frets, right-handed, showing ${scale}`;

const C_MAJOR_GROUPS = [
  ['Diatonic', ['C Major', 'C Major pentatonic']],
  ['Idiomatic', ['C Minor pentatonic', 'C Blues', 'C Lydian', 'C Mixolydian']],
];
const A_MINOR_GROUPS = [
  ['Diatonic', ['A Natural minor (Aeolian)', 'A Minor pentatonic']],
  ['Idiomatic', ['A Harmonic minor', 'A Melodic minor', 'A Blues', 'A Dorian', 'A Phrygian']],
];

async function openSong(tonic: string, mode: string) {
  answer = () => folderOf('', [audio('song.mp3'), sidecar('song.json', meta(tonic, mode, 96))]);
  const view = show('/practice?track=song.mp3');
  await settled();
  return view;
}

test.each([
  ['C', 'major', C_MAJOR_GROUPS],
  ['A', 'minor', A_MINOR_GROUPS],
])(
  'issue 11 AC1: a %s %s track offers exactly the scales for its key, in order',
  async (tonic, mode, groups) => {
    await openSong(tonic, mode);

    expect(offered()).toEqual(groups.flatMap(([, names]) => names));
  },
);

test.each([
  ['C', 'major', C_MAJOR_GROUPS],
  ['A', 'minor', A_MINOR_GROUPS],
])(
  'issue 11 AC8: the options of a %s %s track are grouped Diatonic then Idiomatic',
  async (tonic, mode, groups) => {
    await openSong(tonic, mode);

    const found = Array.from(picker()!.children, (group) => [
      group.getAttribute('label'),
      Array.from(group.children, (option) => option.textContent),
    ]);
    expect(found).toEqual(groups);
  },
);

test.each([
  ['C', 'major', 'C Major', 'C, D, E, F, G, A, B; root C'],
  ['A', 'minor', 'A Natural minor (Aeolian)', 'A, B, C, D, E, F, G; root A'],
])(
  'issue 11 AC3: a %s %s track starts with %s selected and highlighted',
  async (tonic, mode, scale, notes) => {
    await openSong(tonic, mode);

    expect(chosen()).toBe(scale);
    expect(screen.queryByRole('img', { name: neckName(`${scale}: ${notes}`) })).not.toBeNull();
  },
);

test('issue 11 AC2: choosing a scale redraws the fretboard without another request', async () => {
  await openSong('C', 'major');
  const sent = requests.length;

  choose('C Blues');

  expect(chosen()).toBe('C Blues');
  const name = neckName('C Blues: C, Eb, F, Gb, G, Bb; root C');
  expect(screen.queryByRole('img', { name })).not.toBeNull();
  expect(screen.getAllByRole('img', { name: /fretboard/ })).toHaveLength(1);
  expect(requests).toHaveLength(sent);
  expect(loading()).toBeNull();
});

test('issue 11 AC9: the picker keeps focus while the fretboard follows each change', async () => {
  await openSong('A', 'minor');
  const select = picker()!;
  select.focus();

  for (const [scale, notes] of [
    ['A Minor pentatonic', 'A, C, D, E, G; root A'],
    ['A Dorian', 'A, B, C, D, E, F#, G; root A'],
  ]) {
    choose(scale);

    expect(screen.queryByRole('img', { name: neckName(`${scale}: ${notes}`) })).not.toBeNull();
    expect(document.activeElement).toBe(select);
  }
});

test('issue 11 AC10: the picker is named Scale by a label, above the fretboard', async () => {
  await openSong('C', 'major');

  const label = screen.queryByText('Scale', { selector: 'label' });
  expect(label).not.toBeNull();
  expect(screen.getByLabelText('Scale', { selector: 'select' })).toBe(picker());
  expect((label as HTMLLabelElement).control).toBe(picker());
  expect(
    picker()!.compareDocumentPosition(fretboard()!) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();
  expect(screen.queryByText(/^Scale:/)).toBeNull();
});

test('issue 11 AC4: with no track selected there is no scale picker', () => {
  show('/practice');

  expect(screen.queryByRole('combobox')).toBeNull();
  expect(screen.queryByText(/No track is selected/)).not.toBeNull();
  expect(libraryLink()).not.toBeNull();
});

test('issue 11 AC5: there is no scale picker while the track loads, and one once it has', async () => {
  show('/practice?track=song.mp3');

  expect(loading()).not.toBeNull();
  expect(screen.queryByRole('combobox')).toBeNull();

  await act(async () =>
    latest().reply(folderOf('', [audio('song.mp3'), sidecar('song.json', meta('A', 'major', 96))])),
  );
  expect(chosen()).toBe('A Major');
});

test.each<[string, TrackListing, RegExp]>([
  ['not found', folderOf('', []), /could not be found/],
  ['missing its sidecar', folderOf('', [audio('song.mp3')]), /cannot be opened/],
  [
    'broken in its sidecar',
    folderOf('', [audio('song.mp3'), sidecar('song.json', {})]),
    /cannot be opened/,
  ],
])('issue 11 AC5: there is no scale picker when the track is %s', async (_, listing, message) => {
  answer = () => listing;
  show('/practice?track=song.mp3');
  await settled();

  expect(screen.queryByText(message)).not.toBeNull();
  expect(screen.queryByRole('combobox')).toBeNull();
});

test('issue 11 AC5: a failed load has no picker, and Try again brings the default', async () => {
  show('/practice?track=song.mp3');
  await act(async () => latest().fail());

  expect(screen.queryByRole('alert')).not.toBeNull();
  expect(screen.queryByRole('combobox')).toBeNull();

  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  await act(async () =>
    latest().reply(folderOf('', [audio('song.mp3'), sidecar('song.json', meta('E', 'minor', 70))])),
  );
  expect(chosen()).toBe('E Natural minor (Aeolian)');
});

test('issue 11 AC6: another track in the same folder and key starts at the default', async () => {
  answer = () =>
    folderOf('', [
      audio('song.mp3'),
      sidecar('song.json', meta('A', 'major', 96)),
      audio('other.mp3'),
      sidecar('other.json', meta('A', 'major', 96)),
    ]);
  show('/practice?track=song.mp3');
  await settled();
  choose('A Blues');
  expect(chosen()).toBe('A Blues');
  const sent = requests.length;

  // As a jump in the browser's Back menu does: the address changes under a mounted view.
  act(() => {
    history.pushState(null, '', '/practice?track=other.mp3');
    dispatchEvent(new PopStateEvent('popstate'));
  });

  // The same folder, so nothing is loaded again and the track's details stay on screen.
  expect(requests).toHaveLength(sent);
  expect(screen.queryByRole('heading', { level: 3, name: 'other' })).not.toBeNull();
  expect(chosen()).toBe('A Major');
  const name = neckName('A Major: A, B, C#, D, E, F#, G#; root A');
  expect(screen.queryByRole('img', { name })).not.toBeNull();
});

test('issue 11 AC7: opening the track again reads the sidecar and selects its default', async () => {
  const first = await openSong('C', 'major');
  choose('C Lydian');
  expect(chosen()).toBe('C Lydian');

  first.unmount();
  await openSong('C', 'major');
  expect(chosen()).toBe('C Major');
});

test('issue 11 AC7: an edited key gives the new list and default on the next visit', async () => {
  const first = await openSong('C', 'major');
  choose('C Blues');
  expect(chosen()).toBe('C Blues');

  first.unmount();
  await openSong('A', 'minor');

  expect(offered()).toEqual(A_MINOR_GROUPS.flatMap(([, names]) => names));
  expect(chosen()).toBe('A Natural minor (Aeolian)');
});

test('issue 4 AC18: unmounting aborts the request', () => {
  const { unmount } = show('/practice?track=song.mp3');
  expect(latest().signal.aborted).toBe(false);

  unmount();

  expect(requests.every((request) => request.signal.aborted)).toBe(true);
});

const toggle = () => screen.queryByRole('radiogroup', { name: 'Labels' });
const option = (name: string) => screen.getByRole<HTMLInputElement>('radio', { name });
const checked = () => ['Note names', 'Degrees'].filter((name) => option(name).checked);

test('issue 12 AC5: an opened track starts on note names', async () => {
  await openSong('C', 'major');

  expect(checked()).toEqual(['Note names']);
  const name = neckName('C Major: C, D, E, F, G, A, B; root C');
  expect(screen.queryByRole('img', { name })).not.toBeNull();
});

test('issue 12 AC7: the toggle is two options in a group named Labels, above the neck', async () => {
  await openSong('C', 'major');

  const radios = within(toggle()!).getAllByRole<HTMLInputElement>('radio');
  expect(radios).toEqual([option('Note names'), option('Degrees')]);
  expect(radios.every((radio) => toggle()!.contains(radio))).toBe(true);
  expect(new Set(radios.map((radio) => radio.name)).size).toBe(1);
  expect(toggle()!.textContent).toContain('Labels');
  expect(picker()!.compareDocumentPosition(toggle()!)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  expect(
    toggle()!.compareDocumentPosition(fretboard()!) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();
});

test('issue 12 AC1: switching relabels the neck both ways without another request', async () => {
  await openSong('C', 'major');
  choose('C Lydian');
  const sent = requests.length;

  fireEvent.click(option('Degrees'));

  expect(checked()).toEqual(['Degrees']);
  expect(chosen()).toBe('C Lydian');
  const degrees = neckName('C Lydian degrees: 1, 2, 3, #4, 5, 6, 7; root C');
  expect(screen.queryByRole('img', { name: degrees })).not.toBeNull();

  fireEvent.click(option('Note names'));

  expect(checked()).toEqual(['Note names']);
  const names = neckName('C Lydian: C, D, E, F#, G, A, B; root C');
  expect(screen.queryByRole('img', { name: names })).not.toBeNull();
  expect(requests).toHaveLength(sent);
  expect(loading()).toBeNull();
});

test('issue 12 AC3: the choice stays when another scale is selected, in both modes', async () => {
  await openSong('A', 'minor');
  fireEvent.click(option('Degrees'));

  choose('A Blues');

  expect(checked()).toEqual(['Degrees']);
  const degrees = neckName('A Blues degrees: 1, b3, 4, b5, 5, b7; root A');
  expect(screen.queryByRole('img', { name: degrees })).not.toBeNull();

  fireEvent.click(option('Note names'));
  choose('A Dorian');

  expect(checked()).toEqual(['Note names']);
  const names = neckName('A Dorian: A, B, C, D, E, F#, G; root A');
  expect(screen.queryByRole('img', { name: names })).not.toBeNull();
});

test('issue 12 AC3: a track with another key shows the degrees of its own scale and root', async () => {
  answer = () =>
    folderOf('', [
      audio('song.mp3'),
      sidecar('song.json', meta('A', 'major', 96)),
      audio('other.mp3'),
      sidecar('other.json', meta('E', 'minor', 96)),
    ]);
  show('/practice?track=song.mp3');
  await settled();
  fireEvent.click(option('Degrees'));

  act(() => {
    history.pushState(null, '', '/practice?track=other.mp3');
    dispatchEvent(new PopStateEvent('popstate'));
  });

  expect(checked()).toEqual(['Degrees']);
  const name = neckName('E Natural minor (Aeolian) degrees: 1, 2, b3, 4, 5, b6, b7; root E');
  expect(screen.queryByRole('img', { name })).not.toBeNull();
});

test('issue 12 AC9: the chosen option keeps focus while the fretboard follows', async () => {
  await openSong('C', 'major');
  const degrees = option('Degrees');
  degrees.focus();

  fireEvent.click(degrees);

  expect(document.activeElement).toBe(degrees);
  expect(option('Degrees')).toBe(degrees);
  expect(fretboard()?.getAttribute('aria-label')).toContain('C Major degrees');
});

test('issue 12 AC11: switching keeps the same scroll box and neck', async () => {
  await openSong('C', 'major');
  const image = fretboard()!;
  const box = image.parentElement;

  fireEvent.click(option('Degrees'));

  expect(option('Degrees').checked).toBe(true);
  expect(fretboard()).toBe(image);
  expect(image.parentElement).toBe(box);
});

test.each<[string, TrackListing | null, RegExp]>([
  ['none is selected', null, /No track is selected/],
  ['it is not found', folderOf('', []), /could not be found/],
  ['its sidecar is missing', folderOf('', [audio('song.mp3')]), /cannot be opened/],
  [
    'its sidecar is broken',
    folderOf('', [audio('song.mp3'), sidecar('song.json', {})]),
    /cannot be opened/,
  ],
])('issue 12 AC8: there is no toggle when %s', async (_, listing, message) => {
  if (listing) answer = () => listing;
  show(listing ? '/practice?track=song.mp3' : '/practice');
  await settled();

  expect(screen.queryByText(message)).not.toBeNull();
  expect(toggle()).toBeNull();
  expect(screen.queryByRole('radio')).toBeNull();
});

test('issue 12 AC8: no toggle while loading or after a failure, and one once it opens', async () => {
  show('/practice?track=song.mp3');
  expect(loading()).not.toBeNull();
  expect(toggle()).toBeNull();

  await act(async () => latest().fail());
  expect(screen.queryByRole('alert')).not.toBeNull();
  expect(toggle()).toBeNull();

  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  await act(async () =>
    latest().reply(folderOf('', [audio('song.mp3'), sidecar('song.json', meta('E', 'minor', 70))])),
  );
  expect(toggle()).not.toBeNull();
});

const view = () => screen.queryByRole('radiogroup', { name: 'View' });
const step = (name: 'Lower position' | 'Higher position') => screen.getByRole('button', { name });
const positionText = () => screen.getByRole('status').textContent;
const neck = () => fretboard()!.getAttribute('aria-label')!;
const dots = () => document.querySelectorAll('svg.fretboard-note');
const fadedDots = () => document.querySelectorAll('svg.fretboard-note.faded');
const fullDots = () => dots().length - fadedDots().length;

/** An A minor track, on A minor pentatonic in box mode. */
async function openBoxes() {
  await openSong('A', 'minor');
  choose('A Minor pentatonic');
  fireEvent.click(option('One position'));
}

test('issue 13 AC11: an opened track shows the full neck, with no position controls', async () => {
  await openSong('A', 'minor');

  expect(option('Full neck').checked).toBe(true);
  expect(option('One position').checked).toBe(false);
  expect(screen.queryByRole('button', { name: /position/ })).toBeNull();
  expect(positionText()).toBe('');
  expect(dots().length).toBeGreaterThan(0);
  expect(fadedDots()).toHaveLength(0);
});

test('issue 13 AC16: the view is a group named View after the labels, above the neck', async () => {
  await openSong('A', 'minor');

  const radios = within(view()!).getAllByRole('radio');
  expect(radios).toEqual([option('Full neck'), option('One position')]);
  expect(toggle()!.compareDocumentPosition(view()!)).toBe(Node.DOCUMENT_POSITION_FOLLOWING);
  expect(
    view()!.compareDocumentPosition(fretboard()!) & Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();
});

test('issue 13 AC1: switching fades all but position 1 and back, with no new request', async () => {
  await openSong('A', 'minor');
  choose('A Minor pentatonic');
  const sent = requests.length;
  const status = screen.getByRole('status');

  fireEvent.click(option('One position'));

  expect(fullDots()).toBe(12);
  expect(fadedDots().length).toBeGreaterThan(0);
  expect(neck()).toMatch(/root A\. Position 1 \(E shape\), frets 5-8$/);
  // The same live region, so that the new text is announced.
  expect(screen.getByRole('status')).toBe(status);
  expect(status.textContent).toBe('Position 1 (E shape), frets 5-8');
  expect(
    fretboard()!.compareDocumentPosition(step('Higher position')) &
      Node.DOCUMENT_POSITION_FOLLOWING,
  ).toBeTruthy();

  fireEvent.click(option('Full neck'));

  expect(fadedDots()).toHaveLength(0);
  expect(neck()).toMatch(/root A$/);
  expect(status.textContent).toBe('');
  expect(screen.queryByRole('button', { name: /position/ })).toBeNull();
  expect(requests).toHaveLength(sent);
});

test('issue 13 AC2: Higher and Lower move to the next box up and down the neck', async () => {
  await openBoxes();

  fireEvent.click(step('Higher position'));

  expect(positionText()).toBe('Position 2 (D shape), frets 7-10');
  expect(neck()).toMatch(/Position 2 \(D shape\), frets 7-10$/);
  expect(fullDots()).toBe(12);

  fireEvent.click(step('Lower position'));
  fireEvent.click(step('Lower position'));

  expect(positionText()).toBe('Position 5 (G shape), frets 2-5');
});

test('issue 13 AC7: the buttons stop at the lowest and highest box, keeping focus', async () => {
  await openBoxes();
  const unavailable = () =>
    (['Lower position', 'Higher position'] as const).filter(
      (name) => step(name).getAttribute('aria-disabled') === 'true',
    );
  expect(unavailable()).toEqual([]);

  for (const [name, texts] of [
    ['Lower position', ['Position 5 (G shape), frets 2-5', 'Position 4 (A shape), frets 0-3']],
    [
      'Higher position',
      [
        ...[
          'Position 5 (G shape), frets 2-5',
          'Position 1 (E shape), frets 5-8',
          'Position 2 (D shape), frets 7-10',
        ],
        ...[
          'Position 3 (C shape), frets 9-13',
          'Position 4 (A shape), frets 12-15',
          'Position 5 (G shape), frets 14-17',
        ],
        ...['Position 1 (E shape), frets 17-20', 'Position 2 (D shape), frets 19-22'],
      ],
    ],
  ] as const) {
    const button = step(name);
    button.focus();
    for (const text of texts) {
      fireEvent.click(button);
      expect(positionText()).toBe(text);
    }
    expect(unavailable()).toEqual([name]);

    fireEvent.click(button);

    expect(positionText()).toBe(texts[texts.length - 1]);
    expect(document.activeElement).toBe(button);
  }
});

test('issue 13 AC4: switching keeps the scale and the label choice', async () => {
  await openSong('A', 'minor');
  choose('A Blues');
  fireEvent.click(option('Degrees'));

  for (const name of ['One position', 'Full neck']) {
    fireEvent.click(option(name));

    expect(chosen()).toBe('A Blues');
    expect(checked()).toEqual(['Degrees']);
    expect(neck()).toContain('A Blues degrees: 1, b3, 4, b5, 5, b7; root A');
  }
});

test('issue 13 AC9: another scale starts again at its position 1, still in box mode', async () => {
  await openBoxes();
  fireEvent.click(step('Higher position'));
  expect(positionText()).toBe('Position 2 (D shape), frets 7-10');

  // Natural minor has the same anchors, so a kept choice would show position 2.
  choose('A Natural minor (Aeolian)');

  expect(option('One position').checked).toBe(true);
  expect(positionText()).toBe('Position 1 (E shape), frets 4-8');

  fireEvent.click(step('Higher position'));
  choose('A Minor pentatonic');

  expect(positionText()).toBe('Position 1 (E shape), frets 5-8');
});

test('issue 13 AC9: another track starts at position 1, still in box mode', async () => {
  answer = () =>
    folderOf('', [
      audio('song.mp3'),
      sidecar('song.json', meta('A', 'minor', 96)),
      audio('other.mp3'),
      sidecar('other.json', meta('A', 'minor', 96)),
    ]);
  show('/practice?track=song.mp3');
  await settled();
  fireEvent.click(option('One position'));
  fireEvent.click(step('Higher position'));
  expect(positionText()).toMatch(/^Position 2 \(D shape\),/);

  act(() => {
    history.pushState(null, '', '/practice?track=other.mp3');
    dispatchEvent(new PopStateEvent('popstate'));
  });

  // The other track's audio has a status of its own while it loads.
  await waitFor(() => expect(screen.queryByText('Loading the audio...')).toBeNull());
  expect(option('One position').checked).toBe(true);
  expect(positionText()).toMatch(/^Position 1 \(E shape\),/);
});

test('issue 13 AC10: the same box returns after a look at the full neck', async () => {
  await openBoxes();
  fireEvent.click(step('Higher position'));

  fireEvent.click(option('Full neck'));
  fireEvent.click(option('One position'));

  expect(positionText()).toBe('Position 2 (D shape), frets 7-10');
});

test.each<[string, TrackListing | null, RegExp]>([
  ['none is selected', null, /No track is selected/],
  ['it is not found', folderOf('', []), /could not be found/],
  ['its sidecar is missing', folderOf('', [audio('song.mp3')]), /cannot be opened/],
  [
    'its sidecar is broken',
    folderOf('', [audio('song.mp3'), sidecar('song.json', {})]),
    /cannot be opened/,
  ],
])('issue 13 AC13: there are no view or position controls when %s', async (_, listing, text) => {
  if (listing) answer = () => listing;
  show(listing ? '/practice?track=song.mp3' : '/practice');
  await settled();

  expect(screen.queryByText(text)).not.toBeNull();
  expect(view()).toBeNull();
  expect(screen.queryByRole('button', { name: /position/ })).toBeNull();
  expect(screen.queryByText(/Position \d/)).toBeNull();
});

test('issue 13 AC13: no view toggle while loading or after a failure', async () => {
  show('/practice?track=song.mp3');
  expect(view()).toBeNull();

  await act(async () => latest().fail());
  expect(screen.queryByRole('alert')).not.toBeNull();
  expect(view()).toBeNull();

  fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
  await act(async () =>
    latest().reply(folderOf('', [audio('song.mp3'), sidecar('song.json', meta('E', 'minor', 70))])),
  );
  expect(view()).not.toBeNull();
});

test('issue 13 AC18: with no whole box both buttons are unavailable and do nothing', () => {
  const root = parseNote('A');
  const scale = findScale('minor-pentatonic');
  if (!root.ok || !scale.ok) throw new Error('no selection');
  const set = positionBoxes({ root: root.value, scale: scale.value }, 2)!;
  expect(set.boxes).toEqual([]);
  const onSelect = vi.fn();
  render(<PositionControls box={set.initial} onSelect={onSelect} />);

  expect(positionText()).toBe('Position 1 (E shape)');
  for (const name of ['Lower position', 'Higher position'] as const) {
    expect(step(name).getAttribute('aria-disabled')).toBe('true');
    fireEvent.click(step(name));
  }
  expect(onSelect).not.toHaveBeenCalled();
});

/**
 * Clicks the middle of a fret column, 0 being the open area. jsdom has no layout, so the neck is
 * given 1000 px; the column is found from the drawn wires.
 */
function clickFret(fret: number) {
  const drawn = fretboard()!;
  vi.spyOn(drawn, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 1000, 200));
  // Nor any scrolling, which the new box asks for.
  Object.assign(drawn.parentElement!, { scrollBy: () => {} });
  const nut = parseFloat(drawn.querySelector('.fretboard-nut')!.getAttribute('x')!);
  const edges = [
    nut,
    ...Array.from(drawn.querySelectorAll('.fretboard-wire'), (wire) =>
      parseFloat(wire.getAttribute('x1')!),
    ),
  ];
  const at = fret === 0 ? nut / 2 : (edges[fret - 1] + edges[fret]) / 2;
  fireEvent.click(drawn, { clientX: at * 10 });
}

test('issue 13 AC20: a click on the neck shows the box of that fret', async () => {
  await openBoxes();
  const status = screen.getByRole('status');

  clickFret(14);

  expect(status.textContent).toBe('Position 4 (A shape), frets 12-15');
  expect(neck()).toMatch(/Position 4 \(A shape\), frets 12-15$/);
  expect(fullDots()).toBe(12);

  choose('A Natural minor (Aeolian)');
  choose('A Minor pentatonic');
  clickFret(1);

  expect(status.textContent).toBe('Position 4 (A shape), frets 0-3');
});

test('issue 13 AC21: a click within the box, or on the full neck, changes nothing', async () => {
  await openBoxes();

  for (const fret of [5, 6, 7, 8]) {
    clickFret(fret);
    expect(positionText()).toBe('Position 1 (E shape), frets 5-8');
  }

  fireEvent.click(option('Full neck'));
  clickFret(14);
  expect(positionText()).toBe('');
  expect(fadedDots()).toHaveLength(0);
  fireEvent.click(option('One position'));

  expect(positionText()).toBe('Position 1 (E shape), frets 5-8');
  // The same click does change the box once the view is one position.
  clickFret(14);
  expect(positionText()).toBe('Position 4 (A shape), frets 12-15');
});

test('issue 13 AC23: the status and the neck name give the shape of the position shown', async () => {
  await openBoxes();

  for (const text of [
    'Position 1 (E shape), frets 5-8',
    'Position 2 (D shape), frets 7-10',
    'Position 3 (C shape), frets 9-13',
    'Position 4 (A shape), frets 12-15',
    'Position 5 (G shape), frets 14-17',
  ]) {
    expect(positionText()).toBe(text);
    expect(neck().endsWith(`root A. ${text}`)).toBe(true);
    fireEvent.click(step('Higher position'));
  }
});

const song = (value: object = meta('A', 'major', 96)) => [
  audio('song.mp3'),
  sidecar('song.json', value),
];
const playerButton = (name: string) => screen.queryByRole<HTMLButtonElement>('button', { name });

async function playable() {
  await waitFor(() => expect(playerButton('Play')?.disabled).toBe(false));
}

/** Opens song.mp3 and starts it. */
async function playSong() {
  answer = (folder) => folderOf(folder, song());
  const view = show('/practice?track=song.mp3');
  await playable();
  fireEvent.click(playerButton('Play')!);
  expect(context.active).toHaveLength(1);
  return view;
}

test('issue 14 AC1: opening a track loads it, between its facts and the scale picker', async () => {
  answer = (folder) => folderOf(folder, song());
  show('/practice?track=song.mp3');
  await playable();

  expect(audioAsked).toEqual(['song.mp3']);
  expect(screen.queryByText('0:00 / 3:20')).not.toBeNull();
  expect(context.sources).toHaveLength(0);
  const play = playerButton('Play')!;
  const follows = Node.DOCUMENT_POSITION_FOLLOWING;
  expect(screen.getByText('96 BPM').compareDocumentPosition(play) & follows).toBe(follows);
  const picker = screen.getByRole('combobox', { name: 'Scale' });
  expect(play.compareDocumentPosition(picker) & follows).toBe(follows);
});

test.each<[string, ListedFile[]]>([
  ['an invalid sidecar', [audio('song.mp3'), sidecar('song.json', {})]],
  ['no sidecar', [audio('song.mp3')]],
  ['no file', []],
])('issue 14 AC8: a track with %s has no player controls', async (_, files) => {
  answer = (folder) => folderOf(folder, files);
  show('/practice?track=song.mp3');
  await settled();

  expect(screen.queryByRole('slider')).toBeNull();
  expect(screen.queryByRole('button', { name: /^(Play|Pause|Stop)$/ })).toBeNull();
  expect(audioAsked).toEqual([]);
});

test('issue 14 AC9: opening another track stops the old one and loads the new one at 0:00', async () => {
  await playSong();
  answer = null;

  act(() => {
    history.pushState(null, '', '/practice?track=b/next.mp3');
    dispatchEvent(new PopStateEvent('popstate'));
  });

  // Stopped as soon as it is opened, while its folder is still being listed.
  expect(loading()).not.toBeNull();
  expect(context.active).toHaveLength(0);
  await act(async () =>
    latest().reply(
      folderOf('b', [audio('next.mp3'), sidecar('next.json', meta('C', 'major', 80))]),
    ),
  );
  await playable();
  expect(audioAsked).toEqual(['song.mp3', 'b/next.mp3']);
  expect(screen.queryByText('0:00 / 3:20')).not.toBeNull();
  expect(context.active).toHaveLength(0);
});

test('issue 14 AC4: returning to a track that is still there leaves it playing', async () => {
  const view = await playSong();
  view.unmount();
  context.currentTime = 30;

  show('/practice?track=song.mp3');
  await settled();

  expect(context.sources).toHaveLength(1);
  expect(context.active).toHaveLength(1);
  expect(playerButton('Pause')).not.toBeNull();
  expect(screen.queryByText('0:29 / 3:20')).not.toBeNull();
});

test.each<[string, TrackListing | null]>([
  ['removed', folderOf('', [])],
  ['given an invalid sidecar', folderOf('', song({}))],
  ['in a folder that cannot be listed', null],
])('issue 14 AC10: a playing track since %s stops on return', async (_, listing) => {
  const view = await playSong();
  view.unmount();
  answer = listing && (() => listing);

  show('/practice?track=song.mp3');
  if (!listing) await act(async () => latest().fail());
  await settled();

  expect(context.active).toHaveLength(0);
  expect(player.getSnapshot().track).toBeNull();
});

test('issue 14 AC4: a track opened with a leading slash is left playing on return', async () => {
  answer = (folder) => folderOf(folder, song());
  const view = show('/practice?track=/song.mp3');
  await playable();
  fireEvent.click(playerButton('Play')!);
  view.unmount();

  // Back on Practice, with the listing not yet answered and then answered.
  answer = null;
  show('/practice?track=/song.mp3');
  expect(player.getSnapshot()).toMatchObject({ track: 'song.mp3', state: 'playing' });
  await act(async () => latest().reply(folderOf('', song())));

  expect(player.getSnapshot().state).toBe('playing');
  expect(context.active).toHaveLength(1);
  expect(audioAsked).toEqual(['song.mp3']);
});
