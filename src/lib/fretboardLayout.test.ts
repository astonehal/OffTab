import { describe, expect, test } from 'vitest';
import {
  DEFAULT_FRET_COUNT,
  dotX,
  fretAt,
  fretSpan,
  fretCentreX,
  fretCountProblem,
  markerFrets,
  markers,
  minNeckWidth,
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

// Issue 10 moved the nut inwards: 34 px of a 640 px neck is left for open strings.
const NUT = 34 / 640;
/** Halfway between the nut and a last wire at 99%. */
const HALFWAY = (NUT + 0.99) / 2;

test('issue 9 AC2: right-handed has the nut on the left and frets rising to the right', () => {
  expect(wireX(0, 12, 'right-handed')).toBeCloseTo(NUT, 10);
  expect(wireX(6, 12, 'right-handed')).toBeCloseTo(HALFWAY, 10);
  expect(wireX(12, 12, 'right-handed')).toBeCloseTo(0.99, 10);
  expect(fretCentreX(1, 1, 'right-handed')).toBeCloseTo(HALFWAY, 10);
});

test('issue 9 AC2: left-handed mirrors the frets and markers', () => {
  expect(wireX(0, 12, 'left-handed')).toBeCloseTo(1 - NUT, 10);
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
  test.each([
    [1, 640],
    [12, 640],
    [22, 640],
    [24, 650],
    [36, 962],
  ])('issue 9 AC7: %i frets are equally wide', (count, narrowest) => {
    const wires = [0, ...upTo(count)].map((fret) => wireX(fret, count, orientation));
    const gaps = wires.slice(1).map((x, index) => Math.abs(x - wires[index]));

    expect(gaps).toHaveLength(count);
    for (const gap of gaps) expect(gap).toBeCloseTo((0.99 - 34 / narrowest) / count, 10);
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

test.each([
  [1, 640],
  [22, 640],
  [23, 640],
  [24, 650],
  [36, 962],
])('issue 10 AC8: a neck of %i frets is at least %i px wide', (count, width) => {
  expect(minNeckWidth(count)).toBe(width);
});

describe.each(orientations)('%s dots', (orientation) => {
  /** Pixels along the neck from the open-string end, at its narrowest. */
  const along = (fraction: number, count: number) =>
    (orientation === 'left-handed' ? 1 - fraction : fraction) * minNeckWidth(count);
  const centres = (count: number) =>
    [0, ...upTo(count)].map((fret) => along(dotX(fret, count, orientation), count));

  test('issue 10 AC1: a fretted dot is halfway between the wires bounding its fret', () => {
    for (const fret of upTo(22)) {
      const middle = (wireX(fret - 1, 22, orientation) + wireX(fret, 22, orientation)) / 2;
      expect(dotX(fret, 22, orientation)).toBeCloseTo(middle, 10);
    }
  });

  test('issue 10 AC6: an open dot is beyond the nut, clear of it and of the edge', () => {
    for (const count of upTo(36)) {
      const open = centres(count)[0];
      // The nut is 8 px wide, centred on its wire.
      const nutEdge = along(wireX(0, count, orientation), count) - 4;

      expect(open - 11, `${count} frets`).toBeGreaterThanOrEqual(0);
      expect(open + 11, `${count} frets`).toBeLessThan(nutEdge);
    }
  });

  test('issue 10 AC8: dots on one string do not overlap or leave the neck', () => {
    for (const count of upTo(36)) {
      const x = centres(count);
      for (let fret = 1; fret <= count; fret++) {
        expect(x[fret] - x[fret - 1], `fret ${fret} of ${count}`).toBeGreaterThanOrEqual(22);
      }
      expect(x[count] + 11, `${count} frets`).toBeLessThanOrEqual(minNeckWidth(count));
    }
  });
});

test.each([1, 22, 36])('issue 10 AC7: left-handed dots on %i frets are mirrored', (count) => {
  for (const fret of [0, ...upTo(count)]) {
    expect(dotX(fret, count, 'left-handed')).toBeCloseTo(1 - dotX(fret, count, 'right-handed'), 10);
  }
});

test.each<[number, number[]]>([
  [1, []],
  [12, [3, 5, 7, 9, 12]],
  [22, [3, 5, 7, 9, 12, 15, 17, 19, 21]],
  [36, [3, 5, 7, 9, 12, 15, 17, 19, 21, 24, 27, 29, 31, 33, 36]],
])('issue 10 AC16: %i frets number each marked fret once', (count, frets) => {
  expect(markerFrets(count)).toEqual(frets);
});

// On 22 frets the drawing is 640 px at least: 34 px of open area, then 22 equal frets up to a
// margin of one hundredth.
const FRET = (0.99 - NUT) / 22;

describe('issue 13: pointer to fret', () => {
  test.each<[string, number, number | undefined]>([
    ['the far left', 0, 0],
    ['the open area', 0.03, 0],
    ['the nut', NUT, 0],
    ['just past the nut', NUT + 0.001, 1],
    ['the wire after fret 5', NUT + 5 * FRET, 5],
    ['just past that wire', NUT + 5 * FRET + 0.001, 6],
    ['the middle', 0.5, 11],
    ['the last wire', 0.99, 22],
    ['the margin', 0.995, undefined],
  ])('issue 13 AC20: %s, in both orientations', (_, fraction, fret) => {
    expect(fretAt(fraction, 22, 'right-handed')).toBe(fret);
    expect(fretAt(1 - fraction, 22, 'left-handed')).toBe(fret);
  });
});

describe('issue 13: frets to horizontal span', () => {
  test.each<[number, number, number, number]>([
    [0, 3, 0, NUT + 3 * FRET],
    [5, 8, NUT + 4 * FRET, NUT + 8 * FRET],
    [19, 22, NUT + 18 * FRET, 0.99],
    [0, 0, 0, NUT],
  ])('issue 13 AC14: frets %i to %i, mirrored when left-handed', (first, last, from, to) => {
    const right = fretSpan({ first, last }, 22, 'right-handed');
    const left = fretSpan({ first, last }, 22, 'left-handed');

    expect(right.from).toBeCloseTo(from, 9);
    expect(right.to).toBeCloseTo(to, 9);
    expect(left.from).toBeCloseTo(1 - to, 9);
    expect(left.to).toBeCloseTo(1 - from, 9);
  });
});
