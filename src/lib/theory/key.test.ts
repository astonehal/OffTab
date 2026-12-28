import { describe, expect, test } from 'vitest';
import { scalesForKey, type KeyScales, type TrackKey } from './key.ts';
import { formatNote, parseNote, type Result, type TheoryError } from './note.ts';
import { findScale, SCALES, scaleNotes, type ScaleDefinition } from './scale.ts';

function valueOf<T>(result: Result<T>): T {
  if (!result.ok) expect.fail(result.error.message);
  return result.value;
}

function errorOf<T>(result: Result<T>): TheoryError {
  if (result.ok) expect.fail(`expected a failure, got ${JSON.stringify(result.value)}`);
  return result.error;
}

/** Written out here, not taken from the code's own list. */
const TONICS = 'C C# Db D D# Eb E F F# Gb G G# Ab A A# Bb B'.split(' ') as TrackKey['tonic'][];
const MODES = ['major', 'minor'] as const;
const KEYS: TrackKey[] = TONICS.flatMap((tonic) => MODES.map((mode) => ({ tonic, mode })));

/** The AC1 table: scale, mark in a major key, mark in a minor key. */
const TABLE = [
  ['major', 'diatonic', 'not listed'],
  ['natural-minor', 'not listed', 'diatonic'],
  ['harmonic-minor', 'not listed', 'idiomatic'],
  ['melodic-minor', 'not listed', 'idiomatic'],
  ['major-pentatonic', 'diatonic', 'not listed'],
  ['minor-pentatonic', 'idiomatic', 'diatonic'],
  ['blues', 'idiomatic', 'idiomatic'],
  ['dorian', 'not listed', 'idiomatic'],
  ['phrygian', 'not listed', 'idiomatic'],
  ['lydian', 'idiomatic', 'not listed'],
  ['mixolydian', 'idiomatic', 'not listed'],
  ['locrian', 'not listed', 'not listed'],
] as const;

/** The AC3 results, in the order of AC5. */
const EXPECTED = {
  major: [
    'major diatonic',
    'major-pentatonic diatonic',
    'minor-pentatonic idiomatic',
    'blues idiomatic',
    'lydian idiomatic',
    'mixolydian idiomatic',
  ],
  minor: [
    'natural-minor diatonic',
    'minor-pentatonic diatonic',
    'harmonic-minor idiomatic',
    'melodic-minor idiomatic',
    'blues idiomatic',
    'dorian idiomatic',
    'phrygian idiomatic',
  ],
};

const listed = (result: KeyScales): string[] =>
  result.scales.map(({ scale, mark }) => `${scale.id} ${mark}`);

const spelled = (tonic: string, scale: ScaleDefinition): string[] =>
  valueOf(scaleNotes(valueOf(parseNote(tonic)), scale)).map(formatNote);

describe('scalesForKey', () => {
  test('the tables of this file cover the 34 keys and the 12 library scales', () => {
    expect(new Set(KEYS.map(({ tonic, mode }) => `${tonic} ${mode}`)).size).toBe(34);
    expect(TABLE.map(([id]) => id)).toEqual(SCALES.map((scale) => scale.id));
  });

  test.each([
    ['C', 'major', 1],
    ['A', 'minor', 2],
  ] as const)(
    'issue 8 AC1: over %s %s, each library scale has its mark in the table or is absent',
    (tonic, mode, column) => {
      const { scales } = valueOf(scalesForKey({ tonic, mode }));
      const marks = TABLE.map(([id]) => [
        id,
        scales.find(({ scale }) => scale.id === id)?.mark ?? 'not listed',
      ]);
      expect(marks).toEqual(TABLE.map((row) => [row[0], row[column]]));
      expect(scales).toHaveLength(TABLE.filter((row) => row[column] !== 'not listed').length);
    },
  );

  test.each(KEYS)(
    'issue 8 AC2: over $tonic $mode, a scale is diatonic exactly when its notes are in the key',
    ({ tonic, mode }) => {
      const own = valueOf(findScale(mode === 'major' ? 'major' : 'natural-minor'));
      const inKey = new Set(spelled(tonic, own));
      const { scales } = valueOf(scalesForKey({ tonic, mode }));
      expect(scales.length).toBeGreaterThan(0);
      for (const { scale, mark } of scales) {
        const inside = spelled(tonic, scale).every((note) => inKey.has(note));
        expect([scale.id, mark]).toEqual([scale.id, inside ? 'diatonic' : 'idiomatic']);
      }
    },
  );

  test.each([
    ['C', 'major'],
    ['A', 'minor'],
  ] as const)(
    'issue 8 AC3, AC4, AC5: %s %s gives the full result, diatonic first, in library order',
    (tonic, mode) => {
      expect(listed(valueOf(scalesForKey({ tonic, mode })))).toEqual(EXPECTED[mode]);
    },
  );

  test.each(KEYS)(
    'issue 8 AC6: $tonic $mode succeeds, depends only on the mode and spells every scale',
    ({ tonic, mode }) => {
      const result = valueOf(scalesForKey({ tonic, mode }));
      expect(listed(result)).toEqual(EXPECTED[mode]);
      for (const { scale } of result.scales) {
        expect(scaleNotes(result.root, scale)).toMatchObject({ ok: true });
      }
    },
  );

  test('issue 8 AC7: the root keeps the tonic spelling and each scale is the library object', () => {
    const result = valueOf(scalesForKey({ tonic: 'Bb', mode: 'minor' }));
    expect(result.root).toStrictEqual({ letter: 'B', alter: -1 });
    expect(result.scales).toHaveLength(EXPECTED.minor.length);
    for (const entry of result.scales) {
      expect(Object.keys(entry).sort()).toEqual(['mark', 'scale']);
      expect(entry.scale).toBe(SCALES.find((scale) => scale.id === entry.scale.id));
    }
  });

  test.each([
    ['no key (undefined)', undefined, undefined, 'no key'],
    ['no key (null)', null, null, 'no key'],
    ['no tonic', { mode: 'major' }, undefined, 'tonic is missing'],
    ['no mode', { tonic: 'C' }, undefined, 'mode is missing'],
    ['tonic H', { tonic: 'H', mode: 'major' }, 'H', 'tonic "H"'],
    ['tonic c', { tonic: 'c', mode: 'major' }, 'c', 'tonic "c"'],
    ['tonic B#', { tonic: 'B#', mode: 'major' }, 'B#', 'tonic "B#"'],
    ['tonic G##', { tonic: 'G##', mode: 'minor' }, 'G##', 'tonic "G##"'],
    ['mode Major', { tonic: 'C', mode: 'Major' }, 'Major', 'mode "Major"'],
    ['mode dorian', { tonic: 'C', mode: 'dorian' }, 'dorian', 'mode "dorian"'],
    ['mode toString', { tonic: 'C', mode: 'toString' }, 'toString', 'mode "toString"'],
    ['a number as tonic', { tonic: 7, mode: 'major' }, 7, 'tonic is a number'],
    ['null as mode', { tonic: 'C', mode: null }, null, 'mode is null'],
  ])('issue 8 AC8: %s is a failure naming the bad value', (_, key, value, message) => {
    const error = errorOf(scalesForKey(key as TrackKey | undefined));
    expect(error.kind).toBe('invalid-key');
    expect(error.value).toBe(value);
    expect(error.message).toContain(message);
  });

  test('issue 8 AC8: a value that cannot be turned into text is a failure, not a throw', () => {
    const bare: unknown = Object.create(null);
    const error = errorOf(scalesForKey({ tonic: bare, mode: 'major' } as TrackKey));
    expect(error.kind).toBe('invalid-key');
    expect(error.value).toBe(bare);
    expect(error.message).toContain('tonic is an object');
  });

  test('issue 8 AC9: the key and the library are unchanged, and each result is new', () => {
    const key: TrackKey = Object.freeze({ tonic: 'C', mode: 'major' });
    const library = [...SCALES];
    const first = valueOf(scalesForKey(key));

    expect(listed(first)).toEqual(EXPECTED.major);
    Object.assign(first.scales[0], { mark: 'idiomatic' });
    first.scales.length = 0;

    expect(listed(valueOf(scalesForKey(key)))).toEqual(EXPECTED.major);
    expect(key).toEqual({ tonic: 'C', mode: 'major' });
    expect(SCALES).toEqual(library);
  });
});
