import { parseInterval, type Interval } from './interval.ts';
import { failure, success, type Note, type Result } from './note.ts';
import { applyIntervals, type Shifted } from './transpose.ts';

export interface ScaleDefinition {
  readonly id: string;
  readonly name: string;
  /** Interval text from the root, ascending, for example 'm3'. */
  readonly intervals: readonly string[];
  /** One label per interval, for example 'b3'. */
  readonly degrees: readonly string[];
}

/** Frozen, so that no user of the library can change it for the others. */
function define(id: string, name: string, intervals: string, degrees: string): ScaleDefinition {
  return Object.freeze({
    id,
    name,
    intervals: Object.freeze(intervals.split(' ')),
    degrees: Object.freeze(degrees.split(' ')),
  });
}

/** The 12 scales, in picker order. Frozen. */
export const SCALES: readonly ScaleDefinition[] = Object.freeze([
  define('major', 'Major', 'P1 M2 M3 P4 P5 M6 M7', '1 2 3 4 5 6 7'),
  define('natural-minor', 'Natural minor (Aeolian)', 'P1 M2 m3 P4 P5 m6 m7', '1 2 b3 4 5 b6 b7'),
  define('harmonic-minor', 'Harmonic minor', 'P1 M2 m3 P4 P5 m6 M7', '1 2 b3 4 5 b6 7'),
  define('melodic-minor', 'Melodic minor', 'P1 M2 m3 P4 P5 M6 M7', '1 2 b3 4 5 6 7'),
  define('major-pentatonic', 'Major pentatonic', 'P1 M2 M3 P5 M6', '1 2 3 5 6'),
  define('minor-pentatonic', 'Minor pentatonic', 'P1 m3 P4 P5 m7', '1 b3 4 5 b7'),
  define('blues', 'Blues', 'P1 m3 P4 d5 P5 m7', '1 b3 4 b5 5 b7'),
  define('dorian', 'Dorian', 'P1 M2 m3 P4 P5 M6 m7', '1 2 b3 4 5 6 b7'),
  define('phrygian', 'Phrygian', 'P1 m2 m3 P4 P5 m6 m7', '1 b2 b3 4 5 b6 b7'),
  define('lydian', 'Lydian', 'P1 M2 M3 A4 P5 M6 M7', '1 2 3 #4 5 6 7'),
  define('mixolydian', 'Mixolydian', 'P1 M2 M3 P4 P5 M6 m7', '1 2 3 4 5 6 b7'),
  define('locrian', 'Locrian', 'P1 m2 m3 P4 d5 m6 m7', '1 b2 b3 4 b5 b6 b7'),
]);

export function findScale(id: string): Result<ScaleDefinition> {
  const found = SCALES.find((scale) => scale.id === id);
  if (found) return success(found);
  return failure('unknown-scale', id, `${JSON.stringify(id)} is not a known scale`);
}

/** One note per interval, upward from the root, in the same order. */
export function scaleNotes<N extends Note>(root: N, scale: ScaleDefinition): Result<Shifted<N>[]> {
  const intervals: Interval[] = [];
  for (const text of scale.intervals) {
    const interval = parseInterval(text);
    if (!interval.ok) return interval;
    intervals.push(interval.value);
  }
  return applyIntervals(root, intervals);
}
