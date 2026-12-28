import { describe, expect, test } from 'vitest';
import { TONICS } from '../sidecar.ts';
import {
  formatNote,
  hasOctave,
  isEnharmonic,
  isSameSpelling,
  noteFromMidi,
  noteToMidi,
  parseNote,
  pitchClass,
  type Note,
  type OctaveNote,
  type Result,
} from './note.ts';

function valueOf<T>(result: Result<T>): T {
  if (!result.ok) throw new Error(result.error.message);
  return result.value;
}

function errorOf<T>(result: Result<T>) {
  if (result.ok) expect.fail(`expected a failure, got ${JSON.stringify(result.value)}`);
  return result.error;
}

const note = (text: string): Note => valueOf(parseNote(text));
const octaveNote = (text: string): OctaveNote => {
  const parsed = note(text);
  if (!hasOctave(parsed)) expect.fail(`${text} has no octave`);
  return parsed;
};

describe('reading and writing notes', () => {
  test.each([
    ['C', { letter: 'C', alter: 0 }],
    ['F#', { letter: 'F', alter: 1 }],
    ['Bb', { letter: 'B', alter: -1 }],
    ['F##', { letter: 'F', alter: 2 }],
    ['Bbb', { letter: 'B', alter: -2 }],
  ])('issue 5 AC1: %s is read and written back unchanged', (text, expected) => {
    const parsed = valueOf(parseNote(text));
    expect(parsed).toStrictEqual(expected);
    expect(formatNote(parsed)).toBe(text);
  });

  test.each([
    ['C4', { letter: 'C', alter: 0, octave: 4 }],
    ['C#0', { letter: 'C', alter: 1, octave: 0 }],
    ['C-1', { letter: 'C', alter: 0, octave: -1 }],
    ['Ebb-12', { letter: 'E', alter: -2, octave: -12 }],
    ['G10', { letter: 'G', alter: 0, octave: 10 }],
  ])('issue 5 AC9: %s is read with its octave and written back', (text, expected) => {
    const parsed = valueOf(parseNote(text));
    expect(parsed).toStrictEqual(expected);
    expect(formatNote(parsed)).toBe(text);
  });

  test.each([
    'H',
    'c',
    'C###',
    'bbb',
    'Cbbb',
    'C #',
    ' C',
    'C ',
    'C\n',
    '',
    'C♯',
    'B♭',
    'Cx',
    'C#b',
    'C-0',
    'C04',
    'C4.5',
    'C+4',
    'C9007199254740992',
  ])('issue 5 AC12: the note text %j is a failure that names it', (text) => {
    const error = errorOf(parseNote(text));
    expect(error.kind).toBe('invalid-note');
    expect(error.value).toBe(text);
    expect(error.message).toContain(JSON.stringify(text));
  });
});

describe('enharmonics and spelling', () => {
  test.each([
    ['C#', 'Db'],
    ['B#', 'C'],
    ['E#', 'F'],
    ['Cb', 'B'],
    ['Fb', 'E'],
    ['C##', 'D'],
  ])('issue 5 AC1: %s and %s are enharmonic but spelled differently', (a, b) => {
    expect(isEnharmonic(note(a), note(b))).toBe(true);
    expect(isEnharmonic(note(b), note(a))).toBe(true);
    expect(isSameSpelling(note(a), note(b))).toBe(false);
  });

  test('issue 5 AC1: C# and D are not enharmonic', () => {
    expect(isEnharmonic(note('C#'), note('Db'))).toBe(true);
    expect(isEnharmonic(note('C#'), note('D'))).toBe(false);
  });

  test('issue 5 AC1: spelling compares letter and accidental only', () => {
    expect(isSameSpelling(note('C#'), note('C#'))).toBe(true);
    expect(isSameSpelling(note('C#4'), note('C#2'))).toBe(true);
    expect(isSameSpelling(note('C#'), note('C'))).toBe(false);
  });

  test.each([
    ['C', 0],
    ['B#', 0],
    ['Cb', 11],
    ['Dbb', 0],
    ['B##', 1],
    ['A', 9],
  ])('issue 5 AC1: the pitch class of %s is %i', (text, expected) => {
    expect(pitchClass(note(text))).toBe(expected);
  });

  test('issue 5 AC9: with octaves, enharmonic means the same pitch', () => {
    expect(isEnharmonic(note('B#3'), note('C4'))).toBe(true);
    expect(isEnharmonic(note('B#4'), note('C4'))).toBe(false);
  });

  test('issue 5 AC9: with only one octave, pitch classes are compared', () => {
    expect(isEnharmonic(note('B#4'), note('C'))).toBe(true);
    expect(isEnharmonic(note('C'), note('B#4'))).toBe(true);
    expect(isEnharmonic(note('D'), note('B#4'))).toBe(false);
  });

  test('issue 5 AC12: a note with a fractional octave is not enharmonic with anything', () => {
    const bad = { letter: 'C', alter: 0, octave: 1.5 } as const;
    expect(isEnharmonic(note('C4'), note('C4'))).toBe(true);
    expect(isEnharmonic(bad, bad)).toBe(false);
  });
});

describe('MIDI numbers', () => {
  test.each([
    ['C4', 60],
    ['A4', 69],
    ['E2', 40],
    ['B#3', 60],
    ['Cb4', 59],
    ['C-1', 0],
    ['C-2', -12],
    ['G9', 127],
    ['C10', 132],
  ])('issue 5 AC9: %s is MIDI %i', (text, midi) => {
    expect(valueOf(noteToMidi(octaveNote(text)))).toBe(midi);
  });

  test.each([
    [61, undefined, 'C#4'],
    [61, 'sharp', 'C#4'],
    [61, 'flat', 'Db4'],
    [60, 'flat', 'C4'],
    [59, undefined, 'B3'],
    [0, undefined, 'C-1'],
    [-1, undefined, 'B-2'],
    [-12, undefined, 'C-2'],
    [128, undefined, 'G#9'],
  ] as const)('issue 5 AC9: MIDI %i (%s) is %s', (midi, prefer, text) => {
    expect(formatNote(valueOf(noteFromMidi(midi, prefer)))).toBe(text);
  });

  test.each([1.5, NaN, Infinity, -Infinity, Number.MAX_SAFE_INTEGER + 1])(
    'issue 5 AC12: MIDI number %s is a failure that names it',
    (midi) => {
      const error = errorOf(noteFromMidi(midi));
      expect(error.kind).toBe('invalid-number');
      expect(error.value).toBe(midi);
      expect(error.message).toContain(String(midi));
    },
  );

  test.each([1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER])(
    'issue 5 AC12: the MIDI number of a note in octave %s is a failure',
    (octave) => {
      const error = errorOf(noteToMidi({ letter: 'C', alter: 0, octave }));
      expect(error.kind).toBe('invalid-number');
      expect(error.value).toBe(octave);
      expect(error.message).toContain(String(octave));
    },
  );
});

describe('telling whether a note has an octave', () => {
  test.each([
    ['C4', true],
    ['C0', true],
    ['Bb-1', true],
    ['C', false],
    ['F##', false],
  ])('issue 5 AC9: %s has an octave: %s', (text, expected) => {
    expect(hasOctave(note(text))).toBe(expected);
  });

  test('issue 5 AC9: a parsed note with an octave converts to MIDI without a cast', () => {
    const parsed = note('E2');
    expect(hasOctave(parsed) && valueOf(noteToMidi(parsed))).toBe(40);
  });

  test('issue 5 AC9: a fractional octave counts as an octave and is still refused', () => {
    const bad: Note = { letter: 'C', alter: 0, octave: 1.5 };
    expect(hasOctave(bad)).toBe(true);
    expect(hasOctave(bad) && errorOf(noteToMidi(bad)).kind).toBe('invalid-number');
  });
});

describe('track tonics', () => {
  test('issue 5 AC14: all 17 sidecar tonics are read with the same spelling', () => {
    expect(TONICS).toHaveLength(17);
    for (const tonic of TONICS) {
      expect(formatNote(note(tonic))).toBe(tonic);
    }
  });
});
