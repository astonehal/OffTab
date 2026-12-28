import {
  failure,
  formatNote,
  LETTERS,
  NATURAL_PCS,
  noteToMidi,
  success,
  type Note,
  type OctaveNote,
  type Result,
} from './note.ts';

export type Quality = 'P' | 'M' | 'm' | `A${string}` | `d${string}`;
export interface Interval {
  readonly quality: Quality;
  readonly number: number; // 1 or more
}
export type Direction = 'up' | 'down';
export interface MeasuredInterval extends Interval {
  readonly direction: Direction;
  readonly semitones: number;
}

const INTERVAL_REGEXP = /^(P|M|m|A+|d+)([1-9]\d*)$/;

/** Unisons, fourths, fifths and their compounds take P; the other numbers take M and m. */
function isPerfectClass(number: number): boolean {
  return [0, 3, 4].includes((number - 1) % 7);
}

/** The size of the perfect or major interval of this number. */
function baseSemitones(number: number): number {
  return NATURAL_PCS[(number - 1) % 7] + 12 * Math.floor((number - 1) / 7);
}

/** How far the quality is from the base size, or undefined if it does not fit the number. */
function qualityOffset(quality: string, number: number): number | undefined {
  const perfect = isPerfectClass(number);
  if (quality === 'P') return perfect ? 0 : undefined;
  if (quality === 'M') return perfect ? undefined : 0;
  if (quality === 'm') return perfect ? undefined : -1;
  if (/^A+$/.test(quality)) return quality.length;
  // There is nothing smaller than a unison to diminish it to.
  if (/^d+$/.test(quality) && number !== 1) return -(quality.length + (perfect ? 0 : 1));
  return undefined;
}

/** The inverse of qualityOffset. */
function qualityFor(offset: number, number: number): Quality {
  const perfect = isPerfectClass(number);
  if (offset === 0) return perfect ? 'P' : 'M';
  if (offset > 0) return `A${'A'.repeat(offset - 1)}`;
  if (!perfect && offset === -1) return 'm';
  return `d${'d'.repeat(-offset - (perfect ? 1 : 2))}`;
}

export function parseInterval(text: string): Result<Interval> {
  const match = INTERVAL_REGEXP.exec(text);
  // The pattern only lets qualities through.
  const quality = match?.[1] as Quality;
  const number = Number(match?.[2]);
  if (!match || !Number.isSafeInteger(number) || qualityOffset(quality, number) === undefined) {
    return failure('invalid-interval', text, `${JSON.stringify(text)} is not an interval`);
  }
  return success({ quality, number });
}

export function formatInterval(interval: Interval): string {
  return `${interval.quality}${interval.number}`;
}

export function intervalSemitones(interval: Interval): Result<number> {
  const { quality, number } = interval;
  if (Number.isSafeInteger(number) && number >= 1) {
    const offset = qualityOffset(quality, number);
    if (offset !== undefined) {
      const semitones = baseSemitones(number) + offset;
      if (Number.isSafeInteger(semitones)) return success(semitones);
    }
  }
  const message = `${formatInterval(interval)} is not a usable interval`;
  return failure('invalid-interval', interval, message);
}

/** `semitones` must be measured in the same direction as the interval. */
function measured(number: number, direction: Direction, semitones: number): MeasuredInterval {
  const quality = qualityFor(semitones - baseSemitones(number), number);
  return { quality, number, direction, semitones };
}

function betweenPitchClasses(from: Note, to: Note): MeasuredInterval {
  const start = LETTERS.indexOf(from.letter);
  const end = LETTERS.indexOf(to.letter);
  // A lowered same letter is an octave up, not a step down.
  const isOctave = start === end && to.alter < from.alter;
  const number = isOctave ? 8 : ((end - start + 7) % 7) + 1;
  const wrap = isOctave || end < start ? 12 : 0;
  const semitones = NATURAL_PCS[end] + to.alter + wrap - (NATURAL_PCS[start] + from.alter);
  return measured(number, 'up', semitones);
}

function betweenPitches(from: OctaveNote, to: OctaveNote): Result<MeasuredInterval> {
  const low = noteToMidi(from);
  if (!low.ok) return low;
  const high = noteToMidi(to);
  if (!high.ok) return high;
  // The written position, in letter steps; the accidental only breaks a tie.
  const position = (note: OctaveNote) => note.octave * 7 + LETTERS.indexOf(note.letter);
  const steps = position(to) - position(from);
  const down = steps < 0 || (steps === 0 && to.alter < from.alter);
  const number = Math.abs(steps) + 1;
  const semitones = down ? low.value - high.value : high.value - low.value;
  if (!Number.isSafeInteger(number) || !Number.isSafeInteger(semitones)) {
    const message = `${formatNote(from)} to ${formatNote(to)} is too far to count`;
    return failure('invalid-number', [from, to], message);
  }
  return success(measured(number, down ? 'down' : 'up', semitones));
}

export function intervalBetween(from: Note, to: Note): Result<MeasuredInterval> {
  if (from.octave === undefined && to.octave === undefined) {
    return success(betweenPitchClasses(from, to));
  }
  if (from.octave === undefined || to.octave === undefined) {
    const names = `${formatNote(from)} and ${formatNote(to)}`;
    return failure('mixed-octaves', [from, to], `${names}: only one of them has an octave`);
  }
  return betweenPitches({ ...from, octave: from.octave }, { ...to, octave: to.octave });
}
