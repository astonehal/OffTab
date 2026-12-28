import { failure, parseNote, success, type Note, type Result } from './note.ts';
import { SCALES, type ScaleDefinition } from './scale.ts';

export const TONICS = [
  'C',
  'C#',
  'Db',
  'D',
  'D#',
  'Eb',
  'E',
  'F',
  'F#',
  'Gb',
  'G',
  'G#',
  'Ab',
  'A',
  'A#',
  'Bb',
  'B',
] as const;
export const MODES = ['major', 'minor'] as const;

export type Tonic = (typeof TONICS)[number];
export type Mode = (typeof MODES)[number];
export interface TrackKey {
  tonic: Tonic;
  mode: Mode;
}

export const isTonic = (value: unknown): value is Tonic => TONICS.some((tonic) => tonic === value);
export const isMode = (value: unknown): value is Mode => MODES.some((mode) => mode === value);

export type ScaleMark = 'diatonic' | 'idiomatic';
export interface KeyScale {
  /** The frozen library object. */
  readonly scale: ScaleDefinition;
  readonly mark: ScaleMark;
}
export interface KeyScales {
  /** The key's tonic, without an octave. */
  readonly root: Note;
  /** A new array and new entries on each call. */
  readonly scales: KeyScale[];
}

/**
 * Which scales on the tonic suit each mode. Which idiomatic ones are listed is musical
 * convention, so it is written out rather than computed. The order here does not matter.
 */
const MARKS: Record<Mode, Record<ScaleMark, readonly string[]>> = {
  major: {
    diatonic: ['major', 'major-pentatonic'],
    idiomatic: ['minor-pentatonic', 'blues', 'lydian', 'mixolydian'],
  },
  minor: {
    diatonic: ['natural-minor', 'minor-pentatonic'],
    idiomatic: ['harmonic-minor', 'melodic-minor', 'blues', 'dorian', 'phrygian'],
  },
};

/** Never converts an object to text, which could throw. */
function describe(value: unknown): string {
  if (typeof value === 'string') return JSON.stringify(value);
  if (value === undefined) return 'missing';
  if (value === null) return 'null';
  return typeof value === 'object' ? 'an object' : `a ${typeof value}`;
}

function badField(field: string, value: unknown, allowed: readonly string[]) {
  const found = typeof value === 'string' ? describe(value) : `is ${describe(value)}`;
  return failure('invalid-key', value, `${field} ${found}; expected one of ${allowed.join(', ')}`);
}

/** The scales to offer over a track's key, diatonic first, each group in library order. */
export function scalesForKey(key: TrackKey | undefined): Result<KeyScales> {
  // Callers may pass on data that was never checked, so null is handled too.
  if (key === undefined || key === null) {
    return failure('invalid-key', key, 'no key was given');
  }
  const { tonic, mode } = key;
  // Checked before use: parseNote accepts B#, and MARKS has inherited names such as toString.
  if (!isTonic(tonic)) return badField('tonic', tonic, TONICS);
  if (!isMode(mode)) return badField('mode', mode, MODES);
  const root = parseNote(tonic);
  if (!root.ok) return root;
  const marked = (mark: ScaleMark): KeyScale[] =>
    SCALES.filter((scale) => MARKS[mode][mark].includes(scale.id)).map((scale) => ({
      scale,
      mark,
    }));
  return success({ root: root.value, scales: [...marked('diatonic'), ...marked('idiomatic')] });
}
