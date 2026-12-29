import { findPositions } from './theory/fretboard';
import { formatNote, pitchClass, success, type Note, type Result } from './theory/note';
import { scaleNotes, type ScaleDefinition } from './theory/scale';

export interface ScaleSelection {
  /** Any octave is ignored. */
  readonly root: Note;
  readonly scale: ScaleDefinition;
}

export interface NoteDot {
  /** 1 is high E. */
  readonly string: number;
  /** 0 is the open string. */
  readonly fret: number;
  /** Spelled as the scale spells it, without an octave. */
  readonly note: Note;
  /** Place of the note in `notes` and in the scale's degrees. */
  readonly noteIndex: number;
  /** Same pitch class as the root. */
  readonly isRoot: boolean;
}

export interface Highlight {
  /** Without an octave. */
  readonly root: Note;
  /** In degree order. */
  readonly notes: readonly Note[];
  readonly dots: readonly NoteDot[];
}

/** The scale's notes and every place from fret 0 to fretCount that plays one of them. */
export function highlightScale(selection: ScaleSelection, fretCount: number): Result<Highlight> {
  const { letter, alter } = selection.root;
  const root: Note = { letter, alter };
  const notes = scaleNotes(root, selection.scale);
  if (!notes.ok) return notes;
  const positions = findPositions(notes.value, { frets: { first: 0, last: fretCount } });
  if (!positions.ok) return positions;
  const dots = positions.value.map(({ string, fret, noteIndex }) => {
    const note = notes.value[noteIndex];
    return { string, fret, note, noteIndex, isRoot: pitchClass(note) === pitchClass(root) };
  });
  return success({ root, notes: notes.value, dots });
}

export type LabelMode = 'names' | 'degrees';

/** One label per scale note, indexed by NoteDot.noteIndex. */
export function noteLabels(
  notes: readonly Note[],
  scale: ScaleDefinition,
  mode: LabelMode,
): readonly string[] {
  return mode === 'degrees' ? scale.degrees : notes.map(formatNote);
}
