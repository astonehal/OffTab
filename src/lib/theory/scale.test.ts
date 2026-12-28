import { describe, expect, test } from 'vitest';
import { TONICS } from '../sidecar.ts';
import {
  formatNote,
  noteToMidi,
  parseNote,
  type Note,
  type OctaveNote,
  type Result,
} from './note.ts';
import { findScale, SCALES, scaleNotes, type ScaleDefinition } from './scale.ts';

function valueOf<T>(result: Result<T>): T {
  if (!result.ok) expect.fail(result.error.message);
  return result.value;
}

function errorOf<T>(result: Result<T>) {
  if (result.ok) expect.fail(`expected a failure, got ${JSON.stringify(result.value)}`);
  return result.error;
}

const note = (text: string): Note => valueOf(parseNote(text));
const scale = (id: string): ScaleDefinition => valueOf(findScale(id));
const generate = (root: string, id: string): string =>
  valueOf(scaleNotes(note(root), scale(id)))
    .map(formatNote)
    .join(' ');

/** The AC4 table, in the order of AC6. */
const TABLE = [
  ['major', 'Major', '1 2 3 4 5 6 7'],
  ['natural-minor', 'Natural minor (Aeolian)', '1 2 b3 4 5 b6 b7'],
  ['harmonic-minor', 'Harmonic minor', '1 2 b3 4 5 b6 7'],
  ['melodic-minor', 'Melodic minor', '1 2 b3 4 5 6 7'],
  ['major-pentatonic', 'Major pentatonic', '1 2 3 5 6'],
  ['minor-pentatonic', 'Minor pentatonic', '1 b3 4 5 b7'],
  ['blues', 'Blues', '1 b3 4 b5 5 b7'],
  ['dorian', 'Dorian', '1 2 b3 4 5 6 b7'],
  ['phrygian', 'Phrygian', '1 b2 b3 4 5 b6 b7'],
  ['lydian', 'Lydian', '1 2 3 #4 5 6 7'],
  ['mixolydian', 'Mixolydian', '1 2 3 4 5 6 b7'],
  ['locrian', 'Locrian', '1 b2 b3 4 b5 b6 b7'],
] as const;
const IDS = TABLE.map(([id]) => id);

describe('scale generation', () => {
  const own: ScaleDefinition = {
    id: 'major',
    name: 'Made in the test',
    intervals: ['P1', 'A2', 'P5'],
    degrees: ['1', '#2', '5'],
  };

  test('issue 6 AC1: a definition of the caller’s own gives the matching notes', () => {
    // The id of a built-in scale shows that only the intervals are read.
    expect(valueOf(scaleNotes(note('C'), own)).map(formatNote)).toEqual(['C', 'D#', 'G']);
  });

  test('issue 6 AC1: bad interval text in a caller’s definition is a failure', () => {
    const bad = { ...own, intervals: ['P1', 'M5'] };
    expect(errorOf(scaleNotes(note('C'), bad))).toMatchObject({
      kind: 'invalid-interval',
      value: 'M5',
    });
  });

  test.each([
    ['C', 'major', 'C D E F G A B'],
    ['A', 'natural-minor', 'A B C D E F G'],
    ['A', 'harmonic-minor', 'A B C D E F G#'],
    ['A', 'melodic-minor', 'A B C D E F# G#'],
    ['C', 'major-pentatonic', 'C D E G A'],
    ['A', 'minor-pentatonic', 'A C D E G'],
    ['A', 'blues', 'A C D Eb E G'],
  ])('issue 6 AC2: %s %s is %s', (root, id, expected) => {
    expect(generate(root, id)).toBe(expected);
  });

  test.each([
    ['C', 'dorian', 'C D Eb F G A Bb'],
    ['C', 'phrygian', 'C Db Eb F G Ab Bb'],
    ['C', 'lydian', 'C D E F# G A B'],
    ['C', 'mixolydian', 'C D E F G A Bb'],
    ['A', 'natural-minor', 'A B C D E F G'],
    ['C', 'locrian', 'C Db Eb F Gb Ab Bb'],
  ])('issue 6 AC3: %s %s is %s', (root, id, expected) => {
    expect(generate(root, id)).toBe(expected);
  });

  test.each([
    ['F', 'major', 'F G A Bb C D E'],
    ['F#', 'melodic-minor', 'F# G# A B C# D# E#'],
    ['G#', 'harmonic-minor', 'G# A# B C# D# E F##'],
    ['Eb', 'blues', 'Eb Gb Ab Bbb Bb Db'],
    ['D#', 'major', 'D# E# F## G# A# B# C##'],
  ])('issue 6 AC5: %s %s is %s', (root, id, expected) => {
    expect(generate(root, id)).toBe(expected);
  });
});

describe('the scale library', () => {
  test.each(TABLE)('issue 6 AC4: %s is named %s with degrees %s', (id, name, degrees) => {
    const found = scale(id);
    expect(found.name).toBe(name);
    expect(found.degrees.join(' ')).toBe(degrees);
    expect(valueOf(scaleNotes(note('C'), found))).toHaveLength(degrees.split(' ').length);
  });

  test('issue 6 AC4: each degree label agrees with its interval', () => {
    const pairs = SCALES.flatMap(({ degrees, intervals }) =>
      degrees.map((degree, index) => [degree, intervals[index]]),
    );
    expect(pairs).toHaveLength(79);
    for (const [degree, interval] of pairs) {
      const number = degree.replace(/^[b#]/, '');
      const perfect = ['1', '4', '5'].includes(number);
      const sign = degree.slice(0, degree.length - number.length);
      const quality = { '': perfect ? 'P' : 'M', b: perfect ? 'd' : 'm', '#': 'A' }[sign];
      expect(interval, `degree ${degree}`).toBe(`${quality}${number}`);
    }
  });

  test('issue 6 AC6: there are 12 unique lowercase identifiers, in order', () => {
    const ids = SCALES.map(({ id }) => id);
    expect(ids).toEqual(IDS);
    expect(new Set(ids).size).toBe(12);
    expect(ids.filter((id) => id !== id.toLowerCase())).toEqual([]);
  });

  test.each(IDS)('issue 6 AC6: looking up %s returns that scale', (id) => {
    const found = scale(id);
    expect(found.id).toBe(id);
    expect(SCALES).toContain(found);
  });

  test('issue 6 AC7: all 204 track tonic and scale combinations succeed', () => {
    let combinations = 0;
    for (const tonic of TONICS) {
      for (const definition of SCALES) {
        const names = valueOf(scaleNotes(note(tonic), definition)).map(formatNote);
        expect(names[0]).toBe(tonic);
        expect(names).toHaveLength(definition.intervals.length);
        combinations += 1;
      }
    }
    expect(combinations).toBe(204);
  });
});

describe('octaves', () => {
  test('issue 6 AC8: A3 minor pentatonic is A3 C4 D4 E4 G4', () => {
    expect(generate('A3', 'minor-pentatonic')).toBe('A3 C4 D4 E4 G4');
  });

  test('issue 6 AC8: a root without an octave gives notes without one', () => {
    const generated = valueOf(scaleNotes(note('A'), scale('minor-pentatonic')));
    expect(generated).toHaveLength(5);
    expect(generated.filter((each) => 'octave' in each)).toEqual([]);
  });

  test('issue 6 AC8: every scale rises from the root and stops short of its octave', () => {
    expect(SCALES).toHaveLength(12);
    for (const tonic of TONICS) {
      const root = note(`${tonic}3`) as OctaveNote;
      for (const definition of SCALES) {
        const pitches = valueOf(scaleNotes(root, definition)).map((each) =>
          valueOf(noteToMidi(each)),
        );
        expect(pitches[0]).toBe(valueOf(noteToMidi(root)));
        expect(pitches).toEqual([...new Set(pitches)].sort((a, b) => a - b));
        expect(pitches[pitches.length - 1] - pitches[0]).toBeLessThan(12);
      }
    }
  });
});

describe('failures', () => {
  test('issue 6 AC9: G## major fails whole', () => {
    const result = scaleNotes(note('G##'), scale('major'));
    expect(errorOf(result).kind).toBe('accidental-limit');
    expect(result).not.toHaveProperty('value');
  });

  test.each(['nope', 'Major', ''])('issue 6 AC10: the unknown identifier "%s" is named', (id) => {
    const error = errorOf(findScale(id));
    expect(error.kind).toBe('unknown-scale');
    expect(error.value).toBe(id);
    expect(error.message).toContain(JSON.stringify(id));
  });

  test.each([1.5, Number.NaN])('issue 6 AC10: the octave %s is named', (octave) => {
    const error = errorOf(scaleNotes({ letter: 'C', alter: 0, octave }, scale('major')));
    expect(error.kind).toBe('invalid-number');
    expect(error.value).toBe(octave);
    expect(error.message).toContain(String(octave));
  });
});

describe('nothing is changed', () => {
  test('issue 6 AC11: generating leaves the root and the definitions as they were', () => {
    const before = structuredClone(SCALES);
    const root = Object.freeze({ letter: 'A', alter: 0, octave: 3 } as const);
    expect(SCALES).toHaveLength(12);
    for (const definition of SCALES) {
      const generated = valueOf(scaleNotes(root, definition));
      expect(generated[0]).toEqual(root);
      expect(generated[0]).not.toBe(root);
    }
    expect(root).toEqual({ letter: 'A', alter: 0, octave: 3 });
    expect(SCALES).toEqual(before);
  });

  test('issue 6 AC11: the list, each entry and both of its arrays are frozen', () => {
    expect(SCALES).toHaveLength(12);
    const parts = SCALES.flatMap((each) => [each, each.intervals, each.degrees]);
    expect([SCALES, ...parts].filter((part) => !Object.isFrozen(part))).toEqual([]);
  });
});
