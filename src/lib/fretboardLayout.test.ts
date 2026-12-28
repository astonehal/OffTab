import { describe, expect, test } from 'vitest';
import {
  DEFAULT_FRET_COUNT,
  fretCentreX,
  fretCountProblem,
  markers,
  NECK_HEIGHT,
  STRING_COUNT,
  stringWidth,
  stringY,
  wireX,
  type Orientation,
} from './fretboardLayout';

const orientations: Orientation[] = ['right-handed', 'left-handed'];
const strings = [1, 2, 3, 4, 5, 6];
const upTo = (last: number) => Array.from({ length: last }, (_, index) => index + 1);
const fretsOf = (count: number) => markers(count).map((marker) => marker.fret);

const UP_TO_12 = [3, 5, 7, 9, 12, 12];
const UP_TO_22 = [...UP_TO_12, 15, 17, 19, 21];
const UP_TO_24 = [...UP_TO_22, 24, 24];
const UP_TO_36 = [...UP_TO_24, 27, 29, 31, 33, 36, 36];

test('issue 9 AC1: the default neck has 6 strings, 22 frets and is 200 px tall', () => {
  expect(STRING_COUNT).toBe(6);
  expect(DEFAULT_FRET_COUNT).toBe(22);
  expect(NECK_HEIGHT).toBe(200);
});

test('issue 9 AC1: strings run from top to bottom, evenly spaced inside the neck', () => {
  expect(strings.map(stringY)).toEqual([20, 52, 84, 116, 148, 180]);
});

test('issue 9 AC1: the default markers are single dots with a double dot at 12', () => {
  expect(fretsOf(22)).toEqual(UP_TO_22);
});

test('issue 9 AC1: a single dot is between strings 3 and 4, a double between 2-3 and 4-5', () => {
  expect(markers(12)).toEqual([
    { fret: 3, y: 100 },
    { fret: 5, y: 100 },
    { fret: 7, y: 100 },
    { fret: 9, y: 100 },
    { fret: 12, y: 68 },
    { fret: 12, y: 132 },
  ]);
});

test.each(orientations)(
  'issue 9 AC1: %s markers are halfway between the wires bounding their fret',
  (orientation) => {
    for (const fret of upTo(22)) {
      const middle = (wireX(fret - 1, 22, orientation) + wireX(fret, 22, orientation)) / 2;
      expect(fretCentreX(fret, 22, orientation)).toBeCloseTo(middle, 10);
    }
  },
);

test('issue 9 AC2: right-handed has the nut on the left and frets rising to the right', () => {
  expect(wireX(0, 12, 'right-handed')).toBeCloseTo(0.01, 10);
  expect(wireX(6, 12, 'right-handed')).toBeCloseTo(0.5, 10);
  expect(wireX(12, 12, 'right-handed')).toBeCloseTo(0.99, 10);
  expect(fretCentreX(1, 1, 'right-handed')).toBeCloseTo(0.5, 10);
});

test('issue 9 AC2: left-handed mirrors the frets and markers', () => {
  expect(wireX(0, 12, 'left-handed')).toBeCloseTo(0.99, 10);
  expect(wireX(12, 12, 'left-handed')).toBeCloseTo(0.01, 10);
  for (const fret of upTo(12)) {
    expect(fretCentreX(fret, 12, 'left-handed')).toBeCloseTo(
      1 - fretCentreX(fret, 12, 'right-handed'),
      10,
    );
  }
});

test('issue 9 AC2: a fret count of 12 has no markers beyond fret 12', () => {
  expect(fretsOf(12)).toEqual(UP_TO_12);
});

describe.each(orientations)('%s', (orientation) => {
  test.each([1, 12, 22, 24, 36])('issue 9 AC7: %i frets are equally wide', (count) => {
    const wires = [0, ...upTo(count)].map((fret) => wireX(fret, count, orientation));
    const gaps = wires.slice(1).map((x, index) => Math.abs(x - wires[index]));

    expect(gaps).toHaveLength(count);
    for (const gap of gaps) expect(gap).toBeCloseTo(0.98 / count, 10);
  });
});

test.each<[number, number[]]>([
  [1, []],
  [24, UP_TO_24],
  [36, UP_TO_36],
])('issue 9 AC7: %i frets have markers only up to that fret', (count, frets) => {
  expect(fretsOf(count)).toEqual(frets);
});

test('issue 9 AC7: the double dots at 24 and 36 sit like the one at 12', () => {
  const heights = (fret: number) => markers(36).filter((marker) => marker.fret === fret);

  expect(heights(24).map((marker) => marker.y)).toEqual([68, 132]);
  expect(heights(36).map((marker) => marker.y)).toEqual([68, 132]);
});

test.each([0, -1, 1.5, 37, NaN])(
  'issue 9 AC8: a fret count of %s is named as a problem',
  (count) => {
    expect(fretCountProblem(count)).toBe(
      `Cannot draw a fretboard with ${count} frets. Use a whole number from 1 to 36.`,
    );
  },
);

test.each([1, 12, 22, 24, 36])('issue 9 AC8: a fret count of %i is no problem', (count) => {
  expect(fretCountProblem(count)).toBeUndefined();
});

test('issue 9 AC9: each string is thicker than the one above it, all at least 1 px', () => {
  const widths = strings.map(stringWidth);

  expect(widths[0]).toBeGreaterThanOrEqual(1);
  for (let index = 1; index < widths.length; index++) {
    expect(widths[index]).toBeGreaterThan(widths[index - 1]);
  }
});
