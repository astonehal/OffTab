import { describe, expect, test } from 'vitest';
import { intervalBetween, parseInterval, type Interval } from './interval.ts';
import {
  formatNote,
  noteToMidi,
  parseNote,
  type Note,
  type OctaveNote,
  type Result,
} from './note.ts';
import {
  applyIntervals,
  transpose,
  transposeAll,
  transposeAllSemitones,
  transposeSemitones,
} from './transpose.ts';

function valueOf<T>(result: Result<T>): T {
  if (!result.ok) expect.fail(result.error.message);
  return result.value;
}

function errorOf<T>(result: Result<T>) {
  if (result.ok) expect.fail(`expected a failure, got ${JSON.stringify(result.value)}`);
  return result.error;
}

const note = (text: string): Note => valueOf(parseNote(text));
const notes = (...texts: string[]): Note[] => texts.map(note);
const interval = (text: string): Interval => valueOf(parseInterval(text));
const names = (result: Result<Note[]>): string[] => valueOf(result).map(formatNote);
const up = (from: string, by: string) =>
  formatNote(valueOf(transpose(note(from), interval(by), 'up')));
const down = (from: string, by: string) =>
  formatNote(valueOf(transpose(note(from), interval(by), 'down')));
const shift = (from: string, semitones: number, prefer?: 'sharp' | 'flat') =>
  formatNote(valueOf(transposeSemitones(note(from), semitones, prefer)));

describe('transposing by an interval', () => {
  test.each([
    ['C', 'm3', 'Eb'],
    ['F#', 'm3', 'A'],
    ['C', 'M3', 'E'],
  ])('issue 5 AC2: %s up %s is %s', (from, by, to) => {
    expect(up(from, by)).toBe(to);
  });

  test('issue 5 AC2: subtracting an interval goes down, and up is the default', () => {
    expect(down('Eb', 'm3')).toBe('C');
    expect(formatNote(valueOf(transpose(note('C'), interval('m3'))))).toBe('Eb');
  });

  test.each([
    ['B3', 'm2', 'C4'],
    ['E2', 'P8', 'E3'],
    ['G#4', 'M7', 'F##5'],
  ])('issue 5 AC3: %s up %s is %s', (from, by, to) => {
    expect(up(from, by)).toBe(to);
  });

  test.each([
    ['C4', 'm3', 'A3'],
    ['C4', 'm2', 'B3'],
    ['E3', 'P8', 'E2'],
    ['C4', 'M10', 'Ab2'],
  ])('issue 5 AC3: %s down %s is %s', (from, by, to) => {
    expect(down(from, by)).toBe(to);
  });

  test.each([
    ['B', 'm2', 'C'],
    ['G', 'M2', 'A'],
    ['B#3', 'm2', 'C#4'],
    ['B3', 'A1', 'B#3'],
    ['A#3', 'M2', 'B#3'],
    ['Bb3', 'm2', 'Cb4'],
    ['Cb4', 'M2', 'Db4'],
    ['F#', 'A1', 'F##'],
    ['Bb', 'P1', 'Bb'],
    ['C', 'd3', 'Ebb'],
  ])('issue 5 AC4: %s up %s is %s', (from, by, to) => {
    expect(up(from, by)).toBe(to);
  });

  test.each([
    ['C4', 'd2', 'B#3'],
    ['Cb4', 'm2', 'Bb3'],
    ['A', 'M2', 'G'],
    ['C', 'm2', 'B'],
  ])('issue 5 AC4: %s down %s is %s', (from, by, to) => {
    expect(down(from, by)).toBe(to);
  });

  test.each([
    ['C', 'A4', 'F#'],
    ['C', 'd5', 'Gb'],
    ['Db', 'm6', 'Bbb'],
    ['G#', 'M7', 'F##'],
  ])('issue 5 AC5: %s up %s is spelled %s', (from, by, to) => {
    expect(up(from, by)).toBe(to);
  });

  test('issue 5 AC9: a result with an octave can be used as a note with an octave', () => {
    const c4: OctaveNote = { letter: 'C', alter: 0, octave: 4 };
    const eb4 = valueOf(transpose(c4, interval('m3')));
    expect(valueOf(noteToMidi(eb4))).toBe(63);
  });
});

describe('interval sets', () => {
  const major = ['P1', 'M2', 'M3', 'P4', 'P5', 'M6', 'M7'].map(interval);

  test('issue 5 AC6: D# with the major set gives one spelled note per interval, in order', () => {
    expect(names(applyIntervals(note('D#'), major))).toStrictEqual([
      'D#',
      'E#',
      'F##',
      'G#',
      'A#',
      'B#',
      'C##',
    ]);
  });

  test('issue 5 AC6: a root with an octave gives notes with octaves', () => {
    const result = applyIntervals(note('A3'), ['P1', 'm3', 'P5', 'P8'].map(interval));
    expect(names(result)).toStrictEqual(['A3', 'C4', 'E4', 'A4']);
  });

  test('issue 5 AC6: an empty set gives no notes', () => {
    expect(valueOf(applyIntervals(note('C'), []))).toStrictEqual([]);
  });

  test('issue 5 AC13: a set with one note past the limit fails as a whole', () => {
    const error = errorOf(applyIntervals(note('G##'), ['P1', 'A1'].map(interval)));
    expect(error.kind).toBe('accidental-limit');
  });

  test('issue 5 AC12: a bad interval in a set is a failure', () => {
    const bad: Interval = { quality: 'P', number: 3 };
    const error = errorOf(applyIntervals(note('C'), [interval('P1'), bad]));
    expect(error.value).toBe(bad);
  });

  test('issue 5 AC12: a bad root octave fails even with an empty set', () => {
    const root: Note = { letter: 'C', alter: 0, octave: 1.5 };
    expect(errorOf(applyIntervals(root, [])).value).toBe(1.5);
  });
});

describe('transposing by semitones', () => {
  test.each([
    ['C', 1, 'C#'],
    ['B', 1, 'C'],
    ['D', -3, 'B'],
  ])('issue 5 AC2: %s shifted by %i semitones is %s', (from, semitones, to) => {
    expect(shift(from, semitones)).toBe(to);
  });

  test.each([
    ['B#3', 0, 'B#3'],
    ['B#3', 12, 'B#4'],
    ['Cb4', -12, 'Cb3'],
    ['Fbb4', 24, 'Fbb6'],
    ['C##4', -24, 'C##2'],
    ['E#', 12, 'E#'],
    ['Db', -24, 'Db'],
    ['Db', 0, 'Db'],
  ])('issue 5 AC10: %s shifted by %i keeps its spelling as %s', (from, semitones, to) => {
    expect(shift(from, semitones)).toBe(to);
    expect(shift(from, semitones, 'flat')).toBe(to);
  });

  test.each([
    ['C4', 1, 'C#4', 'Db4'],
    ['B3', 1, 'C4', 'C4'],
    ['C4', -1, 'B3', 'B3'],
    ['C4', 25, 'C#6', 'Db6'],
    ['C4', -14, 'A#2', 'Bb2'],
    ['B#3', 1, 'C#4', 'Db4'],
    ['Cb4', 1, 'C4', 'C4'],
    ['C-1', -1, 'B-2', 'B-2'],
    ['E#', 1, 'F#', 'Gb'],
    ['Fbb', -1, 'D', 'D'],
    ['A', 13, 'A#', 'Bb'],
  ])('issue 5 AC10: %s shifted by %i is %s, or %s with flats', (from, semitones, sharp, flat) => {
    expect(shift(from, semitones)).toBe(sharp);
    expect(shift(from, semitones, 'sharp')).toBe(sharp);
    expect(shift(from, semitones, 'flat')).toBe(flat);
  });

  test.each([1.5, NaN, Infinity, -Infinity, Number.MAX_SAFE_INTEGER + 1])(
    'issue 5 AC12: a shift of %s semitones is a failure that names it, even for no notes',
    (semitones) => {
      for (const result of [
        transposeSemitones(note('C4'), semitones),
        transposeAllSemitones(notes('C'), semitones),
        transposeAllSemitones([], semitones),
      ]) {
        const error = errorOf<unknown>(result);
        expect(error.kind).toBe('invalid-number');
        expect(error.value).toBe(semitones);
        expect(error.message).toContain(String(semitones));
      }
    },
  );

  test.each([
    ['C4', Number.MAX_SAFE_INTEGER],
    ['C', Number.MAX_SAFE_INTEGER],
  ])('issue 5 AC12: %s shifted too far to count is a failure', (from, semitones) => {
    expect(errorOf(transposeSemitones(note(from), semitones)).kind).toBe('invalid-number');
  });
});

describe('lists', () => {
  test('issue 5 AC3: a list is transposed up and down', () => {
    const chord = notes('C4', 'E4', 'G4');
    expect(names(transposeAll(chord, interval('m3')))).toStrictEqual(['Eb4', 'G4', 'Bb4']);
    expect(names(transposeAll(chord, interval('m3'), 'down'))).toStrictEqual(['A3', 'C#4', 'E4']);
  });

  test('issue 5 AC11: order, length and duplicates are kept and the input is unchanged', () => {
    const list = notes('G4', 'C', 'G4', 'B');
    const copy = structuredClone(list);
    expect(names(transposeAll(list, interval('M2')))).toStrictEqual(['A4', 'D', 'A4', 'C#']);
    expect(names(transposeAllSemitones(list, 2))).toStrictEqual(['A4', 'D', 'A4', 'C#']);
    expect(list).toStrictEqual(copy);
  });

  test('issue 5 AC11: a list shifted by semitones takes flats on request', () => {
    expect(names(transposeAllSemitones(notes('C', 'D'), 1, 'flat'))).toStrictEqual(['Db', 'Eb']);
  });

  test('issue 5 AC4: an empty list gives an empty list', () => {
    expect(valueOf(transposeAll([], interval('m3')))).toStrictEqual([]);
    expect(valueOf(transposeAllSemitones([], 3))).toStrictEqual([]);
  });

  test('issue 5 AC12: a bad interval fails even for no notes', () => {
    const bad: Interval = { quality: 'M', number: 5 };
    expect(errorOf(transposeAll([], bad)).value).toBe(bad);
  });
});

describe('failures', () => {
  test('issue 5 AC13: G## up an augmented unison fails and names the note and interval', () => {
    const from = note('G##');
    const by = interval('A1');
    const error = errorOf(transpose(from, by));
    expect(error.kind).toBe('accidental-limit');
    expect(error.value).toStrictEqual({ note: from, interval: by });
    expect(error.message).toContain('G##');
    expect(error.message).toContain('A1');
  });

  test.each([
    ['Fbb4', 'A1', 'down'],
    ['B##', 'M2', 'up'],
    ['Cbb', 'd2', 'up'],
  ] as const)('issue 5 AC4: %s by %s %s goes past the accidental limit', (from, by, direction) => {
    const error = errorOf(transpose(note(from), interval(by), direction));
    expect(error.kind).toBe('accidental-limit');
  });

  test('issue 5 AC13: one note past the limit fails the whole list with no partial result', () => {
    const result = transposeAll(notes('C', 'G##', 'B##'), interval('A1'));
    const error = errorOf(result);
    expect(error.value).toStrictEqual({ note: note('G##'), interval: interval('A1') });
    expect(result).not.toHaveProperty('value');
  });

  test.each([
    [{ quality: 'P', number: 3 }],
    [{ quality: 'M', number: 1.5 }],
    [{ quality: 'd', number: 1 }],
  ] as [Interval][])('issue 5 AC12: transposing by %j is a failure', (bad) => {
    const error = errorOf(transpose(note('C4'), bad));
    expect(error.kind).toBe('invalid-interval');
    expect(error.value).toBe(bad);
  });

  test.each([1.5, NaN, Infinity])('issue 5 AC12: a note in octave %s is a failure', (octave) => {
    const bad: Note = { letter: 'C', alter: 0, octave };
    for (const result of [
      transpose(bad, interval('P1')),
      transposeSemitones(bad, 0),
      transposeSemitones(bad, 1),
    ]) {
      const error = errorOf(result);
      expect(error.kind).toBe('invalid-number');
      expect(error.value).toBe(octave);
    }
  });

  test('issue 5 AC12: an interval that leads too far to count is a failure', () => {
    const huge = interval('M8000000000000001');
    for (const from of ['C', 'C4']) {
      expect(errorOf(transpose(note(from), huge)).value).toBe(huge);
    }
  });

  test('issue 5 AC12: an octave that moves too far to count is a failure', () => {
    const far: Note = { letter: 'C', alter: 0, octave: 750_599_937_895_080 };
    expect(valueOf(noteToMidi(far as OctaveNote))).toBeGreaterThan(0);
    expect(errorOf(transpose(far, interval('P15'))).kind).toBe('invalid-number');
    expect(errorOf(transposeSemitones(far, 24)).kind).toBe('invalid-number');
  });
});

describe('round trip', () => {
  const spellings = ['C', 'D', 'E', 'F', 'G', 'A', 'B'].flatMap((letter) =>
    ['bb', 'b', '', '#', '##'].map((accidental) => `${letter}${accidental}`),
  );

  test('issue 5 AC7: moving a note by its measured interval gives the other note', () => {
    for (const a of spellings) {
      for (const b of spellings) {
        const measured = valueOf(intervalBetween(note(a), note(b)));
        const moved = valueOf(transpose(note(a), measured, measured.direction));
        expect(formatNote(moved), `${a} to ${b}`).toBe(b);
      }
    }
  });

  test('issue 5 AC8: the same holds with octaves, in both directions', () => {
    for (const a of spellings.map((s) => `${s}4`)) {
      for (const b of spellings.flatMap((s) => [`${s}2`, `${s}4`, `${s}5`])) {
        const measured = valueOf(intervalBetween(note(a), note(b)));
        const moved = valueOf(transpose(note(a), measured, measured.direction));
        expect(formatNote(moved), `${a} to ${b}`).toBe(b);
      }
    }
  });
});

describe('results carry only the note itself', () => {
  // A caller's note may carry more than a note, such as where it sits on the fretboard.
  const placed = { letter: 'C', alter: 0, octave: 4, fret: 3 } as const;
  const unplaced = { letter: 'C', alter: 0, fret: 3 } as const;
  const single = (result: Result<Note>) => [valueOf(result)];
  const paths: [string, (from: Note) => Note[]][] = [
    ['shifting by 0', (from) => single(transposeSemitones(from, 0))],
    ['shifting by 12', (from) => single(transposeSemitones(from, 12))],
    ['shifting by -24', (from) => single(transposeSemitones(from, -24))],
    ['shifting by 1', (from) => single(transposeSemitones(from, 1))],
    ['transposing by P1', (from) => single(transpose(from, interval('P1')))],
    ['shifting a list by 0', (from) => valueOf(transposeAllSemitones([from], 0))],
    ['shifting a list by 12', (from) => valueOf(transposeAllSemitones([from], 12))],
    ['transposing a list by P1', (from) => valueOf(transposeAll([from], interval('P1')))],
    ['applying intervals', (from) => valueOf(applyIntervals(from, [interval('P1')]))],
  ];

  test.each(paths)('issue 5 AC3: %s gives letter, accidental and octave only', (_name, move) => {
    for (const result of move(placed)) {
      expect(Object.keys(result).sort()).toStrictEqual(['alter', 'letter', 'octave']);
    }
    for (const result of move(unplaced)) {
      expect(Object.keys(result).sort()).toStrictEqual(['alter', 'letter']);
    }
  });
});
