import { describe, expect, test } from 'vitest';
import {
  DEFAULT_FRET_RANGE,
  findPositions,
  STANDARD_TUNING,
  type FretPosition,
  type PositionOptions,
  type Tuning,
} from './fretboard.ts';
import { formatNote, parseNote, type Note, type Result } from './note.ts';
import { findScale, scaleNotes } from './scale.ts';

function valueOf<T>(result: Result<T>): T {
  if (!result.ok) expect.fail(result.error.message);
  return result.value;
}

function errorOf<T>(result: Result<T>) {
  if (result.ok) expect.fail(`expected a failure, got ${JSON.stringify(result.value)}`);
  return result.error;
}

const note = (text: string): Note => valueOf(parseNote(text));
const notes = (text: string): Note[] => text.split(' ').map(note);

/** `text` is one note, or several separated by spaces. */
function find(text: string, options?: PositionOptions): FretPosition[] {
  const list = notes(text);
  return valueOf(findPositions(list.length === 1 ? list[0] : list, options));
}

/** 'string/fret' of each position. */
const places = (positions: FretPosition[]): string[] =>
  positions.map(({ string, fret }) => `${string}/${fret}`);

/** 'string/fret note' of each position. */
const spelled = (positions: FretPosition[]): string[] =>
  positions.map(({ string, fret, note }) => `${string}/${fret} ${formatNote(note)}`);

const frets = (first: number, last: number): PositionOptions => ({ frets: { first, last } });

/** The AC3 table, with the sounding octaves. */
const C_MAJOR_OPEN = [
  '6/0 E2',
  '6/1 F2',
  '6/3 G2',
  '5/0 A2',
  '5/2 B2',
  '5/3 C3',
  '4/0 D3',
  '4/2 E3',
  '4/3 F3',
  '3/0 G3',
  '3/2 A3',
  '2/0 B3',
  '2/1 C4',
  '2/3 D4',
  '1/0 E4',
  '1/1 F4',
  '1/3 G4',
];

describe('tuning data', () => {
  test('issue 7 AC1: standard tuning is E2 A2 D3 G3 B3 E4 from string 6 to string 1', () => {
    expect(STANDARD_TUNING.map(formatNote)).toEqual(['E2', 'A2', 'D3', 'G3', 'B3', 'E4']);
  });

  test('issue 7 AC1: positions follow a tuning given as data, such as drop D', () => {
    const tuning = notes('D2 A2 D3 G3 B3 E4');
    expect(places(find('D2', { tuning }))).toEqual(['6/0']);
    expect(places(find('E2', { tuning }))).toEqual(['6/2']);
  });

  test('issue 7 AC1: strings are numbered by the length of the tuning', () => {
    const tuning = notes('E1 A1 D2 G2');
    expect(places(find('E1', { tuning }))).toEqual(['4/0']);
    expect(places(find('G2', { tuning, ...frets(0, 0) }))).toEqual(['1/0']);
  });
});

describe('findPositions', () => {
  test('issue 7 AC2: E without an octave is at exactly 12 positions', () => {
    expect(places(find('E'))).toEqual([
      '6/0',
      '6/12',
      '5/7',
      '5/19',
      '4/2',
      '4/14',
      '3/9',
      '3/21',
      '2/5',
      '2/17',
      '1/0',
      '1/12',
    ]);
  });

  test('issue 7 AC3: C major over frets 0 to 3 is at exactly 17 positions', () => {
    expect(spelled(find('C D E F G A B', frets(0, 3)))).toEqual(C_MAJOR_OPEN);
  });

  test.each([
    ['E2', '6/0'],
    ['A2', '5/0'],
    ['D3', '4/0'],
    ['G3', '3/0'],
    ['B3', '2/0'],
    ['E4', '1/0'],
  ])('issue 7 AC4: the open string note %s is found at %s', (text, place) => {
    expect(places(find(text))).toContain(place);
  });

  test('issue 7 AC4: E2 is only at string 6 fret 0', () => {
    expect(places(find('E2'))).toEqual(['6/0']);
  });

  test('issue 7 AC4: E4 is at five positions', () => {
    expect(places(find('E4'))).toEqual(['5/19', '4/14', '3/9', '2/5', '1/0']);
  });

  test.each([
    ['C3', ['6/8', '5/3']],
    ['C4', ['4/10', '3/5']],
    ['C5', ['2/13']],
  ])('issue 7 AC4: the octave shape of %s includes %j', (text, expected) => {
    expect(places(find(text))).toEqual(expect.arrayContaining(expected));
  });

  test('issue 7 AC5: without a fret range, frets 0 to 22 are searched', () => {
    expect(DEFAULT_FRET_RANGE).toEqual({ first: 0, last: 22 });
    expect(places(find('D6'))).toEqual(['1/22']);
    expect(places(find('D#6'))).toEqual([]);
    expect(places(find('D#6', frets(0, 23)))).toEqual(['1/23']);
  });

  test('issue 7 AC5: a given range limits the frets, both ends included', () => {
    expect(places(find('E', frets(5, 8)))).toEqual(['5/7', '2/5']);
    expect(places(find('E', frets(7, 9)))).toEqual(['5/7', '3/9']);
  });

  test('issue 7 AC5: the first fret may equal the last, and may be 36', () => {
    expect(places(find('E', frets(12, 12)))).toEqual(['6/12', '1/12']);
    expect(places(find('E7', frets(0, 36)))).toEqual(['1/36']);
    expect(places(find('E7', frets(36, 36)))).toEqual(['1/36']);
  });

  test('issue 7 AC6: a note with an octave matches that pitch only', () => {
    expect(spelled(find('C4'))).toEqual(['6/20 C4', '5/15 C4', '4/10 C4', '3/5 C4', '2/1 C4']);
  });

  test('issue 7 AC6: a note without an octave matches every octave', () => {
    expect(spelled(find('C'))).toEqual([
      '6/8 C3',
      '6/20 C4',
      '5/3 C3',
      '5/15 C4',
      '4/10 C4',
      '4/22 C5',
      '3/5 C4',
      '3/17 C5',
      '2/1 C4',
      '2/13 C5',
      '1/8 C5',
      '1/20 C6',
    ]);
  });

  test('issue 7 AC7: E# is found where F is and reported as E#', () => {
    expect(spelled(find('E#'))).toEqual([
      '6/1 E#2',
      '6/13 E#3',
      '5/8 E#3',
      '5/20 E#4',
      '4/3 E#3',
      '4/15 E#4',
      '3/10 E#4',
      '3/22 E#5',
      '2/6 E#4',
      '2/18 E#5',
      '1/1 E#4',
      '1/13 E#5',
    ]);
  });

  test.each([
    ['B#3', ['6/20 B#3', '5/15 B#3', '4/10 B#3', '3/5 B#3', '2/1 B#3']],
    ['Cb4', ['6/19 Cb4', '5/14 Cb4', '4/9 Cb4', '3/4 Cb4', '2/0 Cb4']],
  ])('issue 7 AC7: %s keeps the octave of its spelling', (text, expected) => {
    expect(spelled(find(text))).toEqual(expected);
  });

  test.each([
    ['Fb2', ['6/0 Fb2']],
    ['D##2', ['6/0 D##2']],
    ['Cbb3', ['6/6 Cbb3', '5/1 Cbb3']],
    ['Dbb2', []],
    ['B#1', []],
  ])('issue 7 AC7: at the low end of the neck, %s gives %j', (text, expected) => {
    // Shows that the low end is searched at all, for the empty cases.
    expect(places(find('E2'))).toEqual(['6/0']);
    expect(spelled(find(text))).toEqual(expected);
  });

  test.each(['D6', 'C##6', 'Ebb6'])('issue 7 AC7: %s is at the top fret of string 1', (text) => {
    expect(spelled(find(text))).toEqual([`1/22 ${text}`]);
  });

  test('issue 7 AC8: a position has string, fret, sounding note and matched input', () => {
    expect(valueOf(findPositions(note('E'), frets(0, 0)))).toEqual([
      { string: 6, fret: 0, note: { letter: 'E', alter: 0, octave: 2 }, noteIndex: 0 },
      { string: 1, fret: 0, note: { letter: 'E', alter: 0, octave: 4 }, noteIndex: 0 },
    ]);
  });

  test('issue 7 AC8: noteIndex of a scale is the place of the degree label', () => {
    const major = valueOf(findScale('major'));
    const scale = valueOf(scaleNotes(note('G'), major));
    const positions = valueOf(findPositions(scale, frets(0, 3)));
    expect(
      positions
        .filter(({ string }) => string === 6)
        .map(({ note, noteIndex }) => [formatNote(note), noteIndex, major.degrees[noteIndex]]),
    ).toEqual([
      ['E2', 5, '6'],
      ['F#2', 6, '7'],
      ['G2', 0, '1'],
    ]);
  });

  test('issue 7 AC9: the order of the input notes does not change the order of positions', () => {
    const positions = find('B E G C A F D', frets(0, 3));
    expect(spelled(positions)).toEqual(C_MAJOR_OPEN);
  });

  test('issue 7 AC10: a repeated note gives each position once, matched to the first', () => {
    const positions = find('C C');
    expect(places(positions)).toEqual(places(find('C')));
    expect(positions).toHaveLength(12);
    expect(positions.map(({ noteIndex }) => noteIndex)).toEqual(Array(12).fill(0));
  });

  test.each([
    ['C# Db', 'C#3'],
    ['Db C#', 'Db3'],
  ])('issue 7 AC10: of %s, the first spelling is reported', (text, lowest) => {
    const positions = find(text, frets(0, 9));
    // One C#/Db on each string but string 4, whose nearest is fret 11.
    expect(places(positions)).toEqual(['6/9', '5/4', '3/6', '2/2', '1/9']);
    expect(formatNote(positions[0].note)).toBe(lowest);
    expect(positions.map(({ noteIndex }) => noteIndex)).toEqual([0, 0, 0, 0, 0]);
  });

  test('issue 7 AC10: with C4 before C, only the other octaves fall to C', () => {
    const matched = find('C4 C').map(({ note, noteIndex }) => `${formatNote(note)} ${noteIndex}`);
    expect(matched).toEqual([
      'C3 1',
      'C4 0',
      'C3 1',
      'C4 0',
      'C4 0',
      'C5 1',
      'C4 0',
      'C5 1',
      'C4 0',
      'C5 1',
      'C5 1',
      'C6 1',
    ]);
  });

  test('issue 7 AC10: with C before C4, every position falls to C', () => {
    expect(find('C C4').map(({ noteIndex }) => noteIndex)).toEqual(Array(12).fill(0));
  });

  test('issue 7 AC11: an empty list gives an empty success', () => {
    expect(findPositions([note('E')])).not.toEqual({ ok: true, value: [] });
    expect(findPositions([])).toEqual({ ok: true, value: [] });
  });

  test('issue 7 AC11: a pitch that is not on the neck gives an empty success', () => {
    expect(find('C3')).not.toEqual([]);
    expect(findPositions(note('C1'))).toEqual({ ok: true, value: [] });
  });
});

describe('invalid input', () => {
  test.each([-1, 1.5, 37, NaN])('issue 7 AC12: a first or last fret of %s fails', (bad) => {
    for (const range of [frets(bad, 22), frets(0, bad)]) {
      for (const input of [note('E'), []]) {
        const error = errorOf(findPositions(input, range));
        expect(error.kind).toBe('invalid-fret');
        expect(error.value).toBe(bad);
        expect(error.message).toContain(String(bad));
      }
    }
  });

  test('issue 7 AC12: a first fret above the last fails, naming the range', () => {
    for (const input of [note('E'), []]) {
      const error = errorOf(findPositions(input, frets(9, 8)));
      expect(error.kind).toBe('invalid-fret');
      expect(error.value).toEqual({ first: 9, last: 8 });
      expect(error.message).toContain('9');
      expect(error.message).toContain('8');
    }
  });

  test('issue 7 AC12: a tuning with no strings fails', () => {
    for (const input of [note('E'), []]) {
      const error = errorOf(findPositions(input, { tuning: [] }));
      expect(error.kind).toBe('invalid-tuning');
      expect(error.value).toEqual([]);
      expect(error.message).toContain('no strings');
    }
  });

  test('issue 7 AC12: an open note without an octave fails, naming the note', () => {
    for (const input of [note('E'), []]) {
      const error = errorOf(findPositions(input, { tuning: notes('E2 F#') }));
      expect(error.kind).toBe('invalid-tuning');
      expect(error.value).toEqual({ letter: 'F', alter: 1 });
      expect(error.message).toContain('F#');
    }
  });

  test.each([4.5, NaN])('issue 7 AC12: an octave of %s fails with no partial result', (octave) => {
    const bad: Note = { letter: 'E', alter: 0, octave };
    const results = [
      findPositions(bad),
      findPositions([note('E'), bad]),
      findPositions(note('E'), { tuning: [note('E2'), bad] }),
      findPositions([], { tuning: [bad] }),
    ];
    for (const result of results) {
      expect(result).not.toHaveProperty('value');
      const error = errorOf(result);
      expect(error.kind).toBe('invalid-number');
      expect(error.value).toBe(octave);
      expect(error.message).toContain(String(octave));
    }
  });

  test('issue 7 AC12: frets are checked before the tuning, and the tuning before notes', () => {
    const bad: Note = { letter: 'E', alter: 0, octave: 4.5 };
    expect(errorOf(findPositions(bad, { tuning: [], ...frets(-1, 3) })).kind).toBe('invalid-fret');
    expect(errorOf(findPositions(bad, { tuning: [] })).kind).toBe('invalid-tuning');
  });
});

describe('no mutation', () => {
  test('issue 7 AC13: the inputs are left unchanged and results share no note with them', () => {
    const list = Object.freeze(notes('E2 A').map((each) => Object.freeze(each)));
    const tuning: Tuning = Object.freeze(notes('E2 A2').map((each) => Object.freeze(each)));
    const range = Object.freeze({ first: 0, last: 3 });
    const before = structuredClone({ list, tuning, range });

    const positions = valueOf(findPositions(list, { tuning, frets: range }));

    expect({ list, tuning, range }).toEqual(before);
    expect(spelled(positions)).toEqual(['2/0 E2', '1/0 A2']);
    for (const position of positions) {
      expect([...list, ...tuning]).not.toContain(position.note);
    }
  });

  test('issue 7 AC13: the standard tuning and default range are frozen', () => {
    expect(STANDARD_TUNING).toHaveLength(6);
    expect(Object.isFrozen(STANDARD_TUNING)).toBe(true);
    expect(STANDARD_TUNING.every((each) => Object.isFrozen(each))).toBe(true);
    expect(Object.isFrozen(DEFAULT_FRET_RANGE)).toBe(true);
  });
});
