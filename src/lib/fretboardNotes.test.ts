import { describe, expect, test } from 'vitest';
import { highlightScale, noteLabels, type ScaleSelection } from './fretboardNotes';
import { findPositions } from './theory/fretboard';
import { MODES, scalesForKey, TONICS } from './theory/key';
import { formatNote, parseNote } from './theory/note';
import { findScale, scaleNotes, type ScaleDefinition } from './theory/scale';

function note(text: string) {
  const parsed = parseNote(text);
  if (!parsed.ok) throw new Error(parsed.error.message);
  return parsed.value;
}

function scale(id: string): ScaleDefinition {
  const found = findScale(id);
  if (!found.ok) throw new Error(found.error.message);
  return found.value;
}

function highlight(root: string, id: string, fretCount: number) {
  const result = highlightScale({ root: note(root), scale: scale(id) }, fretCount);
  if (!result.ok) throw new Error(result.error.message);
  return result.value;
}

type Highlighted = ReturnType<typeof highlight>;
/** "6:3 G" is string 6, fret 3, spelled G. */
const written = ({ dots }: Highlighted) =>
  dots.map((dot) => `${dot.string}:${dot.fret} ${formatNote(dot.note)}`);
const roots = ({ dots }: Highlighted) =>
  dots.filter((dot) => dot.isRoot).map((dot) => `${dot.string}:${dot.fret}`);

test('issue 10 AC1: C major on 3 frets has exactly the 17 positions', () => {
  expect(written(highlight('C', 'major', 3))).toEqual([
    ...['6:0 E', '6:1 F', '6:3 G'],
    ...['5:0 A', '5:2 B', '5:3 C'],
    ...['4:0 D', '4:2 E', '4:3 F'],
    ...['3:0 G', '3:2 A'],
    ...['2:0 B', '2:1 C', '2:3 D'],
    ...['1:0 E', '1:1 F', '1:3 G'],
  ]);
});

test('issue 10 AC2: C major on 3 frets has exactly 2 root dots', () => {
  expect(roots(highlight('C', 'major', 3))).toEqual(['5:3', '2:1']);
});

test('issue 10 AC3: A and C minor pentatonic give their own notes, dots and roots', () => {
  const inA = highlight('A', 'minor-pentatonic', 3);
  const inC = highlight('C', 'minor-pentatonic', 3);

  expect(inA.notes.map(formatNote)).toEqual(['A', 'C', 'D', 'E', 'G']);
  expect(written(inA)).toEqual([
    ...['6:0 E', '6:3 G', '5:0 A', '5:3 C', '4:0 D', '4:2 E'],
    ...['3:0 G', '3:2 A', '2:1 C', '2:3 D', '1:0 E', '1:3 G'],
  ]);
  expect(roots(inA)).toEqual(['5:0', '3:2']);
  expect(inC.notes.map(formatNote)).toEqual(['C', 'Eb', 'F', 'G', 'Bb']);
  expect(written(inC)).toEqual([
    ...['6:1 F', '6:3 G', '5:1 Bb', '5:3 C', '4:1 Eb', '4:3 F'],
    ...['3:0 G', '3:3 Bb', '2:1 C', '1:1 F', '1:3 G'],
  ]);
  expect(roots(inC)).toEqual(['5:3', '2:1']);
});

describe.each(['C', 'F#', 'Bb', 'E'])('root %s', (root) => {
  test.each(['major', 'natural-minor', 'blues', 'minor-pentatonic', 'lydian'])(
    'issue 10 AC4: %s dots are the positions of the mapping engine',
    (id) => {
      for (const fretCount of [1, 3, 12, 22, 36]) {
        const notes = scaleNotes(note(root), scale(id));
        if (!notes.ok) throw new Error(notes.error.message);
        const engine = findPositions(notes.value, { frets: { first: 0, last: fretCount } });
        if (!engine.ok) throw new Error(engine.error.message);

        const drawn = highlight(root, id, fretCount);

        expect(written(drawn)).toEqual(
          engine.value.map(({ string, fret, note: { letter, alter } }) => {
            return `${string}:${fret} ${formatNote({ letter, alter })}`;
          }),
        );
        for (const dot of drawn.dots) expect(drawn.notes[dot.noteIndex]).toEqual(dot.note);
      }
    },
  );
});

test.each<[string, string, string[]]>([
  ['D#', 'harmonic-minor', ['D#', 'E#', 'F#', 'G#', 'A#', 'B', 'C##']],
  ['Gb', 'blues', ['Gb', 'Bbb', 'Cb', 'Dbb', 'Db', 'Fb']],
])('issue 10 AC5: %s %s dots are spelled as the scale spells them', (root, id, spelled) => {
  const drawn = highlight(root, id, 12);
  const used = new Set(drawn.dots.map((dot) => formatNote(dot.note)));

  expect(drawn.notes.map(formatNote)).toEqual(spelled);
  expect(used).toEqual(new Set(spelled));
});

test('issue 10 AC10: the octave of a root is ignored', () => {
  const drawn = highlight('A2', 'natural-minor', 22);

  expect(drawn).toEqual(highlight('A', 'natural-minor', 22));
  expect(formatNote(drawn.root)).toBe('A');
  expect(drawn.dots.map((dot) => `${dot.string}:${dot.fret}`)).toContain('1:17');
});

test.each<[string, ScaleSelection, string]>([
  [
    'B## major',
    { root: note('B##'), scale: scale('major') },
    'B## up M2 needs more than a double sharp or flat',
  ],
  [
    'an unreadable interval',
    { root: note('C'), scale: { ...scale('major'), intervals: ['P1', 'X9'] } },
    '"X9" is not an interval',
  ],
])('issue 10 AC12: %s fails and says why', (_, selection, message) => {
  const result = highlightScale(selection, 22);

  expect(result.ok ? 'no failure' : result.error.message).toBe(message);
});

test('issue 10 AC12: the default scale of every track key can be highlighted', () => {
  for (const tonic of TONICS) {
    for (const mode of MODES) {
      const offered = scalesForKey({ tonic, mode });
      if (!offered.ok) throw new Error(offered.error.message);

      const result = highlightScale(
        { root: offered.value.root, scale: offered.value.scales[0].scale },
        36,
      );

      expect(result.ok && result.value.dots.length, `${tonic} ${mode}`).toBeGreaterThan(0);
    }
  }
});

const labels = (root: string, id: string, mode: 'names' | 'degrees') =>
  noteLabels(highlight(root, id, 3).notes, scale(id), mode).join(' ');

test.each([
  ['major', '1 2 3 4 5 6 7'],
  ['natural-minor', '1 2 b3 4 5 b6 b7'],
  ['harmonic-minor', '1 2 b3 4 5 b6 7'],
  ['melodic-minor', '1 2 b3 4 5 6 7'],
  ['major-pentatonic', '1 2 3 5 6'],
  ['minor-pentatonic', '1 b3 4 5 b7'],
  ['blues', '1 b3 4 b5 5 b7'],
  ['dorian', '1 2 b3 4 5 6 b7'],
  ['phrygian', '1 b2 b3 4 5 b6 b7'],
  ['lydian', '1 2 3 #4 5 6 7'],
  ['mixolydian', '1 2 3 4 5 6 b7'],
  ['locrian', '1 b2 b3 4 b5 b6 b7'],
])('issue 12 AC2: the degree labels of %s are %s', (id, degrees) => {
  expect(labels('C', id, 'degrees')).toBe(degrees);
});

test.each([
  ['A', 'minor-pentatonic', 'A C D E G', '1 b3 4 5 b7'],
  ['C', 'blues', 'C Eb F Gb G Bb', '1 b3 4 b5 5 b7'],
  ['C', 'lydian', 'C D E F# G A B', '1 2 3 #4 5 6 7'],
  ['Eb', 'major', 'Eb F G Ab Bb C D', '1 2 3 4 5 6 7'],
])('issue 12 AC2: %s %s reads %s by name and %s by degree', (root, id, names, degrees) => {
  expect(labels(root, id, 'names')).toBe(names);
  expect(labels(root, id, 'degrees')).toBe(degrees);
});
