import {
  DEFAULT_FRET_RANGE,
  HIGHEST_FRET,
  STANDARD_TUNING,
  type FretRange,
} from './theory/fretboard';

export type Orientation = 'right-handed' | 'left-handed';

export const NECK_HEIGHT = 200;
export const DEFAULT_FRET_COUNT: number = DEFAULT_FRET_RANGE.last;
export const STRING_COUNT: number = STANDARD_TUNING.length;

export const DOT_SIZE = 22;

/** Margin after the last wire, as a fraction of the width, so it is not clipped. */
const MARGIN = 0.01;
/** The neck is drawn at least this wide, and wider if its frets would get too narrow for dots. */
const MIN_NECK_WIDTH = 640;
const MIN_WIDTH_PER_FRET = 26;
/** Space beyond the nut for open-string dots, in pixels of a neck at its minimum width. */
const OPEN_SPACE = 34;
const TOP_STRING_Y = 20;
const STRING_GAP = 32;
const MIDDLE_Y = NECK_HEIGHT / 2;

/** Undefined when fretCount is a whole number from 1 to HIGHEST_FRET, else the message to show. */
export function fretCountProblem(fretCount: number): string | undefined {
  if (Number.isInteger(fretCount) && fretCount >= 1 && fretCount <= HIGHEST_FRET) return undefined;
  return `Cannot draw a fretboard with ${fretCount} frets. Use a whole number from 1 to ${HIGHEST_FRET}.`;
}

export function minNeckWidth(fretCount: number): number {
  return Math.max(MIN_NECK_WIDTH, MIN_WIDTH_PER_FRET * (fretCount + 1));
}

/** The open-string space as a fraction of the width, so it grows in proportion with the neck. */
const openFraction = (fretCount: number) => OPEN_SPACE / minNeckWidth(fretCount);

const mirrored = (fromLeft: number, orientation: Orientation) =>
  orientation === 'left-handed' ? 1 - fromLeft : fromLeft;

/** Horizontal positions are fractions 0..1 of the drawing width, already mirrored. 0 is the nut. */
export function wireX(fret: number, fretCount: number, orientation: Orientation): number {
  const nut = openFraction(fretCount);
  return mirrored(nut + ((1 - MARGIN - nut) * fret) / fretCount, orientation);
}

/** Halfway between the wires bounding `fret`, from 1 to fretCount. */
export function fretCentreX(fret: number, fretCount: number, orientation: Orientation): number {
  return (wireX(fret - 1, fretCount, orientation) + wireX(fret, fretCount, orientation)) / 2;
}

/** Where a dot is centred: fret 0 is the middle of the open-string space. */
export function dotX(fret: number, fretCount: number, orientation: Orientation): number {
  if (fret > 0) return fretCentreX(fret, fretCount, orientation);
  return mirrored(openFraction(fretCount) / 2, orientation);
}

/** Pixels from the top. String 1 is high E. */
export function stringY(string: number): number {
  return TOP_STRING_Y + (string - 1) * STRING_GAP;
}

/** Pixels, from 1 for string 1 to 3.5 for string 6. */
export function stringWidth(string: number): number {
  return 1 + (string - 1) * 0.5;
}

/** The frets that have a position marker, each once. */
export function markerFrets(fretCount: number): number[] {
  return [...new Set(markers(fretCount).map((marker) => marker.fret))];
}

/** One entry per dot, so a double-dot fret appears twice. */
export function markers(fretCount: number): { fret: number; y: number }[] {
  const dots: { fret: number; y: number }[] = [];
  for (let fret = 1; fret <= fretCount; fret++) {
    const inOctave = fret % 12;
    if ([3, 5, 7, 9].includes(inOctave)) {
      dots.push({ fret, y: MIDDLE_Y });
    } else if (inOctave === 0) {
      // Between strings 2 and 3, and between strings 4 and 5.
      dots.push({ fret, y: (stringY(2) + stringY(3)) / 2 });
      dots.push({ fret, y: (stringY(4) + stringY(5)) / 2 });
    }
  }
  return dots;
}

/** Rounding, so that a pointer exactly on a wire stays there after mirroring. */
const ON_WIRE = 1e-9;

/**
 * The fret under a point, given as a fraction of the drawing width from its left. 0 is the open
 * area, a wire belongs to the lower fret, and the margin after the last wire has no fret.
 */
export function fretAt(
  fraction: number,
  fretCount: number,
  orientation: Orientation,
): number | undefined {
  const fromNut = mirrored(fraction, orientation);
  for (let fret = 0; fret <= fretCount; fret++) {
    if (fromNut <= wireX(fret, fretCount, 'right-handed') + ON_WIRE) return fret;
  }
  return undefined;
}

/** Fractions of the drawing width, from <= to, covering the fret columns first..last. */
export function fretSpan(
  { first, last }: FretRange,
  fretCount: number,
  orientation: Orientation,
): { from: number; to: number } {
  // The open area, fret 0, starts at the edge of the drawing.
  const start = first === 0 ? mirrored(0, orientation) : wireX(first - 1, fretCount, orientation);
  const end = wireX(last, fretCount, orientation);
  return { from: Math.min(start, end), to: Math.max(start, end) };
}
