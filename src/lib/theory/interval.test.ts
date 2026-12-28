import { describe, expect, test } from 'vitest';
import {
  formatInterval,
  intervalBetween,
  intervalSemitones,
  parseInterval,
  type Interval,
} from './interval.ts';
import { parseNote, type Note, type Result } from './note.ts';

function valueOf<T>(result: Result<T>): T {
  if (!result.ok) expect.fail(result.error.message);
  return result.value;
}

function errorOf<T>(result: Result<T>) {
  if (result.ok) expect.fail(`expected a failure, got ${JSON.stringify(result.value)}`);
  return result.error;
}

const note = (text: string): Note => valueOf(parseNote(text));
const between = (from: string, to: string) => valueOf(intervalBetween(note(from), note(to)));

describe('interval text and size', () => {
  test.each([
    ['P1', 'P', 1, 0],
    ['m2', 'm', 2, 1],
    ['M2', 'M', 2, 2],
    ['m3', 'm', 3, 3],
    ['M3', 'M', 3, 4],
    ['P4', 'P', 4, 5],
    ['A4', 'A', 4, 6],
    ['AA4', 'AA', 4, 7],
    ['d5', 'd', 5, 6],
    ['dd5', 'dd', 5, 5],
    ['P5', 'P', 5, 7],
    ['m6', 'm', 6, 8],
    ['M7', 'M', 7, 11],
    ['d2', 'd', 2, 0],
    ['dd3', 'dd', 3, 1],
    ['A1', 'A', 1, 1],
    ['P8', 'P', 8, 12],
    ['d8', 'd', 8, 11],
    ['M10', 'M', 10, 16],
    ['P11', 'P', 11, 17],
    ['P12', 'P', 12, 19],
    ['M14', 'M', 14, 23],
    ['P15', 'P', 15, 24],
  ])('issue 5 AC2: %s is quality %s, number %i, %i semitones', (text, quality, number, size) => {
    const interval = valueOf(parseInterval(text));
    expect(interval).toStrictEqual({ quality, number });
    expect(formatInterval(interval)).toBe(text);
    expect(valueOf(intervalSemitones(interval))).toBe(size);
  });

  test.each([
    'P3',
    'M5',
    'm4',
    'M1',
    'P7',
    'm8',
    'M11',
    'd1',
    'dd1',
    'P0',
    'm03',
    'a4',
    'D5',
    'p5',
    'Mm3',
    'Ad4',
    '3',
    'm',
    'm3 ',
    ' m3',
    'm-3',
    'm3.5',
    '',
    'P9007199254740993',
  ])('issue 5 AC12: the interval text %j is a failure that names it', (text) => {
    const error = errorOf(parseInterval(text));
    expect(error.kind).toBe('invalid-interval');
    expect(error.value).toBe(text);
    expect(error.message).toContain(JSON.stringify(text));
  });

  test.each([
    [{ quality: 'P', number: 3 }, 'P3'],
    [{ quality: 'M', number: 5 }, 'M5'],
    [{ quality: 'd', number: 1 }, 'd1'],
    [{ quality: 'M', number: 1.5 }, 'M1.5'],
    [{ quality: 'P', number: 0 }, 'P0'],
    [{ quality: 'M', number: -2 }, 'M-2'],
    [{ quality: 'P', number: NaN }, 'PNaN'],
    [{ quality: 'P', number: Infinity }, 'PInfinity'],
    [{ quality: 'Ax', number: 4 }, 'Ax4'],
  ] as [Interval, string][])(
    'issue 5 AC12: the hand-built interval %j has no size and is named %s',
    (interval, name) => {
      const error = errorOf(intervalSemitones(interval));
      expect(error.kind).toBe('invalid-interval');
      expect(error.value).toBe(interval);
      expect(error.message).toContain(name);
    },
  );

  test('issue 5 AC12: an interval too large to measure exactly is a failure', () => {
    const interval = valueOf(parseInterval('M9000000000000001'));
    expect(errorOf(intervalSemitones(interval)).kind).toBe('invalid-interval');
  });
});

describe('interval between notes without octaves', () => {
  test.each([
    ['C', 'E', 'M', 3, 4],
    ['E', 'C', 'm', 6, 8],
    ['A', 'C', 'm', 3, 3],
    ['F', 'B', 'A', 4, 6],
    ['B', 'F', 'd', 5, 6],
    ['G#', 'Ab', 'd', 2, 0],
    ['C', 'B#', 'A', 7, 12],
    ['C', 'Cb', 'd', 8, 11],
  ])('issue 5 AC7: %s up to %s is %s%i (%i semitones)', (from, to, quality, number, semitones) => {
    expect(between(from, to)).toStrictEqual({ quality, number, direction: 'up', semitones });
  });

  test.each([
    ['C', 'C', 'P', 1, 0],
    ['C', 'C#', 'A', 1, 1],
    ['B', 'C', 'm', 2, 1],
    ['G', 'A', 'M', 2, 2],
    ['Cb', 'C', 'A', 1, 1],
    ['B##', 'Cbb', 'dddd', 2, -3],
    ['Fbb', 'B##', 'AAAAA', 4, 10],
  ])('issue 5 AC4: %s up to %s is %s%i (%i semitones)', (from, to, quality, number, semitones) => {
    expect(between(from, to)).toStrictEqual({ quality, number, direction: 'up', semitones });
  });
});

describe('interval between notes with octaves', () => {
  test.each([
    ['C4', 'E5', 'up', 'M', 10, 16],
    ['E4', 'C4', 'down', 'M', 3, 4],
    ['C4', 'E4', 'up', 'M', 3, 4],
    ['C4', 'C4', 'up', 'P', 1, 0],
    ['B#3', 'C4', 'up', 'd', 2, 0],
    ['C4', 'B#3', 'down', 'd', 2, 0],
    ['C4', 'Cb4', 'down', 'A', 1, 1],
    ['Cb4', 'C4', 'up', 'A', 1, 1],
    ['C4', 'C3', 'down', 'P', 8, 12],
    ['B3', 'C4', 'up', 'm', 2, 1],
    ['C4', 'Cb5', 'up', 'd', 8, 11],
    ['C-1', 'C1', 'up', 'P', 15, 24],
  ])('issue 5 AC8: %s to %s is %s %s%i (%i semitones)', (from, to, direction, ...expected) => {
    const [quality, number, semitones] = expected;
    expect(between(from, to)).toStrictEqual({ quality, number, direction, semitones });
  });

  test.each([
    ['C4', 'E'],
    ['C', 'E4'],
  ])('issue 5 AC12: %s to %s, with only one octave, is a failure', (from, to) => {
    const error = errorOf(intervalBetween(note(from), note(to)));
    expect(error.kind).toBe('mixed-octaves');
    expect(error.value).toStrictEqual([note(from), note(to)]);
    expect(error.message).toContain(from);
    expect(error.message).toContain(to);
  });

  test.each([1.5, NaN, Infinity])('issue 5 AC12: octave %s is a failure', (octave) => {
    const bad: Note = { letter: 'C', alter: 0, octave };
    for (const result of [intervalBetween(bad, note('C4')), intervalBetween(note('C4'), bad)]) {
      const error = errorOf(result);
      expect(error.kind).toBe('invalid-number');
      expect(error.value).toBe(octave);
    }
  });

  test('issue 5 AC12: a distance too large to count exactly is a failure', () => {
    const low: Note = { letter: 'C', alter: 0, octave: -700_000_000_000_000 };
    const high: Note = { letter: 'C', alter: 0, octave: 700_000_000_000_000 };
    expect(errorOf(intervalBetween(low, high)).kind).toBe('invalid-number');
  });
});
