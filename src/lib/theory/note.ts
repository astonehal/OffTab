export type Letter = 'C' | 'D' | 'E' | 'F' | 'G' | 'A' | 'B';
export type Alter = -2 | -1 | 0 | 1 | 2;
export interface Note {
  readonly letter: Letter;
  readonly alter: Alter;
  readonly octave?: number;
}
export interface OctaveNote extends Note {
  readonly octave: number;
}
export type Preference = 'sharp' | 'flat';

export interface TheoryError {
  kind:
    | 'invalid-note'
    | 'invalid-interval'
    | 'invalid-number'
    | 'accidental-limit'
    | 'mixed-octaves'
    | 'unknown-scale'
    | 'invalid-fret'
    | 'invalid-tuning'
    | 'invalid-key';
  value: unknown;
  message: string;
}
export type Result<T> = { ok: true; value: T } | { ok: false; error: TheoryError };

export const LETTERS: readonly Letter[] = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
/** Semitones above C of each letter without an accidental, in LETTERS order. */
export const NATURAL_PCS: readonly number[] = [0, 2, 4, 5, 7, 9, 11];

/** The accidental as written, indexed by alter + 2. */
const ACCIDENTALS = ['bb', 'b', '', '#', '##'];
const NOTE_REGEXP = /^([A-G])(##|#|bb|b)?(0|-?[1-9]\d*)?$/;

/** Narrows to a note with an octave. Whether the octave is a whole number is not checked. */
export function hasOctave(note: Note): note is OctaveNote {
  return note.octave !== undefined;
}

export function success<T>(value: T): Result<T> {
  return { ok: true, value };
}

export function failure(
  kind: TheoryError['kind'],
  value: unknown,
  message: string,
): { ok: false; error: TheoryError } {
  return { ok: false, error: { kind, value, message } };
}

export function parseNote(text: string): Result<Note> {
  const match = NOTE_REGEXP.exec(text);
  const octave = match?.[3] === undefined ? undefined : Number(match[3]);
  if (!match || (octave !== undefined && !Number.isSafeInteger(octave))) {
    return failure('invalid-note', text, `${JSON.stringify(text)} is not a note`);
  }
  // The pattern only lets these letters and accidentals through.
  const letter = match[1] as Letter;
  const alter = (ACCIDENTALS.indexOf(match[2] ?? '') - 2) as Alter;
  return success(octave === undefined ? { letter, alter } : { letter, alter, octave });
}

export function formatNote(note: Note): string {
  return `${note.letter}${ACCIDENTALS[note.alter + 2]}${note.octave ?? ''}`;
}

/** Semitones above C, ignoring the octave: B# is 12 and Cb is -1. */
export function semitonesAboveC(note: Note): number {
  return NATURAL_PCS[LETTERS.indexOf(note.letter)] + note.alter;
}

function modulo12(value: number): number {
  return ((value % 12) + 12) % 12;
}

export function pitchClass(note: Note): number {
  return modulo12(semitonesAboveC(note));
}

/** MIDI equality if both have octaves, otherwise pitch class equality. */
export function isEnharmonic(a: Note, b: Note): boolean {
  if (!hasOctave(a) || !hasOctave(b)) return pitchClass(a) === pitchClass(b);
  const first = noteToMidi(a);
  const second = noteToMidi(b);
  return first.ok && second.ok && first.value === second.value;
}

/** Letter and accidental only; octaves are ignored. */
export function isSameSpelling(a: Note, b: Note): boolean {
  return a.letter === b.letter && a.alter === b.alter;
}

export function noteToMidi(note: OctaveNote): Result<number> {
  const octaveStart = (note.octave + 1) * 12;
  const midi = octaveStart + semitonesAboveC(note);
  if (![note.octave, octaveStart, midi].every(Number.isSafeInteger)) {
    return failure('invalid-number', note.octave, `${note.octave} is not a usable octave`);
  }
  return success(midi);
}

export function noteFromMidi(midi: number, prefer: Preference = 'sharp'): Result<OctaveNote> {
  if (!Number.isSafeInteger(midi)) {
    return failure('invalid-number', midi, `${midi} is not a whole MIDI number`);
  }
  const pc = modulo12(midi);
  const natural = NATURAL_PCS.indexOf(pc);
  // A pitch class without a natural lies between two, so either neighbour is one.
  const alter: Alter = natural >= 0 ? 0 : prefer === 'sharp' ? 1 : -1;
  const letter = LETTERS[NATURAL_PCS.indexOf(pc - alter)];
  return success({ letter, alter, octave: Math.floor(midi / 12) - 1 });
}
