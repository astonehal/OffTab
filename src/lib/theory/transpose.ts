import { formatInterval, intervalSemitones, type Direction, type Interval } from './interval.ts';
import {
  failure,
  formatNote,
  LETTERS,
  noteFromMidi,
  noteToMidi,
  success,
  type Alter,
  type Note,
  type OctaveNote,
  type Preference,
  type Result,
} from './note.ts';

/** A note with an octave stays one; a note without stays without. */
export type Shifted<N extends Note> = N extends OctaveNote ? OctaveNote : Note;

/** A note without an octave is calculated at this one, which is then dropped. */
const REFERENCE_OCTAVE = 4;

function atSomeOctave(note: Note): OctaveNote {
  return { ...note, octave: note.octave ?? REFERENCE_OCTAVE };
}

/**
 * A new note with only the letter, accidental and octave of `result`, and no octave if `source`
 * has none. `result` may be built from the caller's note, which can carry other properties.
 */
function like<N extends Note>(source: N, result: OctaveNote): Shifted<N> {
  const { letter, alter, octave } = result;
  const note = source.octave === undefined ? { letter, alter } : { letter, alter, octave };
  // TypeScript cannot narrow a conditional type from the value, so assert it here.
  return note as Shifted<N>;
}

/** Applies `change` to each item, stopping at the first failure. */
function collect<T, U>(items: readonly T[], change: (item: T) => Result<U>): Result<U[]> {
  const values: U[] = [];
  for (const item of items) {
    const result = change(item);
    if (!result.ok) return result;
    values.push(result.value);
  }
  return success(values);
}

export function transpose<N extends Note>(
  note: N,
  interval: Interval,
  direction: Direction = 'up',
): Result<Shifted<N>> {
  const size = intervalSemitones(interval);
  if (!size.ok) return size;
  const from = atSomeOctave(note);
  const start = noteToMidi(from);
  if (!start.ok) return start;

  const sign = direction === 'up' ? 1 : -1;
  // The written position, in letter steps.
  const position = from.octave * 7 + LETTERS.indexOf(from.letter) + sign * (interval.number - 1);
  const target = start.value + sign * size.value;
  const octave = Math.floor(position / 7);
  const letter = LETTERS[position - octave * 7];
  const natural = noteToMidi({ letter, alter: 0, octave });
  if (!Number.isSafeInteger(position) || !Number.isSafeInteger(target) || !natural.ok) {
    const message = `${formatInterval(interval)} from ${formatNote(note)} is too far to count`;
    return failure('invalid-number', interval, message);
  }

  const alter = target - natural.value;
  if (Math.abs(alter) > 2) {
    const change = `${formatNote(note)} ${direction} ${formatInterval(interval)}`;
    const message = `${change} needs more than a double sharp or flat`;
    return failure('accidental-limit', { note, interval }, message);
  }
  return success(like(note, { letter, alter: alter as Alter, octave }));
}

/** 0 and multiples of 12 keep the spelling; anything else is respelled from the pitch. */
export function transposeSemitones<N extends Note>(
  note: N,
  semitones: number,
  prefer: Preference = 'sharp',
): Result<Shifted<N>> {
  if (!Number.isSafeInteger(semitones)) return badShift(semitones);
  const from = atSomeOctave(note);
  const start = noteToMidi(from);
  if (!start.ok) return start;
  const target = start.value + semitones;
  if (!Number.isSafeInteger(target)) return badShift(semitones);

  if (semitones % 12 === 0) {
    const moved = { ...from, octave: from.octave + semitones / 12 };
    return noteToMidi(moved).ok ? success(like(note, moved)) : badShift(semitones);
  }
  const respelled = noteFromMidi(target, prefer);
  return respelled.ok ? success(like(note, respelled.value)) : respelled;
}

function badShift(semitones: number) {
  const message = `${semitones} is not a usable number of semitones`;
  return failure('invalid-number', semitones, message);
}

export function transposeAll<N extends Note>(
  notes: readonly N[],
  interval: Interval,
  direction: Direction = 'up',
): Result<Shifted<N>[]> {
  // Checked first so that a bad interval fails even for no notes.
  const size = intervalSemitones(interval);
  if (!size.ok) return size;
  return collect(notes, (note) => transpose(note, interval, direction));
}

export function transposeAllSemitones<N extends Note>(
  notes: readonly N[],
  semitones: number,
  prefer: Preference = 'sharp',
): Result<Shifted<N>[]> {
  if (!Number.isSafeInteger(semitones)) return badShift(semitones);
  return collect(notes, (note) => transposeSemitones(note, semitones, prefer));
}

/** One note per interval, upward from the root, in the same order. */
export function applyIntervals<N extends Note>(
  root: N,
  intervals: readonly Interval[],
): Result<Shifted<N>[]> {
  // Checked first so that a bad root fails even for no intervals.
  const start = noteToMidi(atSomeOctave(root));
  if (!start.ok) return start;
  return collect(intervals, (interval) => transpose(root, interval));
}
