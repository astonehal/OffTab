import {
  failure,
  hasOctave,
  noteToMidi,
  semitonesAboveC,
  success,
  formatNote,
  type Note,
  type OctaveNote,
  type Result,
} from './note.ts';

/** Open notes from the highest-numbered string to string 1. Each needs an octave. */
export type Tuning = readonly Note[];

/** Both ends are included; whole numbers from 0 to 36, first <= last. */
export interface FretRange {
  readonly first: number;
  readonly last: number;
}

export interface FretPosition {
  /** 1 is the last note of the tuning (high E in standard tuning). */
  readonly string: number;
  /** 0 is the open string. */
  readonly fret: number;
  /** Spelled as the matched input, with the octave that belongs to that spelling. */
  readonly note: OctaveNote;
  /** Place of the matched note in the input list; 0 for a single note. */
  readonly noteIndex: number;
}

export interface PositionOptions {
  readonly frets?: FretRange; // default DEFAULT_FRET_RANGE
  readonly tuning?: Tuning; // default STANDARD_TUNING
}

export const HIGHEST_FRET = 36;

/** E2 A2 D3 G3 B3 E4. Frozen, notes included. */
export const STANDARD_TUNING: readonly OctaveNote[] = Object.freeze(
  (
    [
      { letter: 'E', alter: 0, octave: 2 },
      { letter: 'A', alter: 0, octave: 2 },
      { letter: 'D', alter: 0, octave: 3 },
      { letter: 'G', alter: 0, octave: 3 },
      { letter: 'B', alter: 0, octave: 3 },
      { letter: 'E', alter: 0, octave: 4 },
    ] as const
  ).map((note) => Object.freeze(note)),
);

/** Frets 0 to 22. Frozen. */
export const DEFAULT_FRET_RANGE: FretRange = Object.freeze({ first: 0, last: 22 });

/** The range itself if both ends are usable. */
function checkFrets(frets: FretRange): Result<FretRange> {
  const { first, last } = frets;
  for (const fret of [first, last]) {
    if (!Number.isInteger(fret) || fret < 0 || fret > HIGHEST_FRET) {
      return failure('invalid-fret', fret, `${fret} is not a fret from 0 to ${HIGHEST_FRET}`);
    }
  }
  if (first > last) {
    return failure('invalid-fret', frets, `first fret ${first} is above last fret ${last}`);
  }
  return success(frets);
}

/** The MIDI number of each open string, in tuning order. */
function openPitches(tuning: Tuning): Result<number[]> {
  if (tuning.length === 0) {
    return failure('invalid-tuning', tuning, 'the tuning has no strings');
  }
  const pitches: number[] = [];
  for (const open of tuning) {
    if (!hasOctave(open)) {
      return failure('invalid-tuning', open, `open note ${formatNote(open)} has no octave`);
    }
    const midi = noteToMidi(open);
    if (!midi.ok) return midi;
    pitches.push(midi.value);
  }
  return success(pitches);
}

/** `note` as sounded at `midi`, with the octave of its spelling, if it can be that pitch. */
function soundedAt(note: Note, midi: number): OctaveNote | undefined {
  const octave = (midi - semitonesAboveC(note)) / 12 - 1;
  if (!Number.isInteger(octave) || (hasOctave(note) && note.octave !== octave)) return undefined;
  return { letter: note.letter, alter: note.alter, octave };
}

/** Ordered from string 6 to string 1 (in general, highest number first), then by rising fret. */
export function findPositions(
  notes: Note | readonly Note[],
  options: PositionOptions = {},
): Result<FretPosition[]> {
  const frets = checkFrets(options.frets ?? DEFAULT_FRET_RANGE);
  if (!frets.ok) return frets;
  const tuning = options.tuning ?? STANDARD_TUNING;
  const pitches = openPitches(tuning);
  if (!pitches.ok) return pitches;
  const wanted = 'letter' in notes ? [notes] : notes;
  for (const note of wanted) {
    if (!hasOctave(note)) continue;
    const midi = noteToMidi(note);
    if (!midi.ok) return midi;
  }

  const positions: FretPosition[] = [];
  pitches.value.forEach((open, index) => {
    for (let fret = frets.value.first; fret <= frets.value.last; fret++) {
      // The first note of the list that fits takes the position.
      for (const [noteIndex, input] of wanted.entries()) {
        const note = soundedAt(input, open + fret);
        if (!note) continue;
        positions.push({ string: tuning.length - index, fret, note, noteIndex });
        break;
      }
    }
  });
  return success(positions);
}
