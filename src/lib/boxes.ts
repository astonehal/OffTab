import { highlightScale, type NoteDot, type ScaleSelection } from './fretboardNotes';
import { STANDARD_TUNING, type FretRange } from './theory/fretboard';
import { noteToMidi, pitchClass } from './theory/note';

export type ViewMode = 'full' | 'box';

export interface Box {
  readonly position: number; // 1 to 5
  readonly anchorFret: number; // on string 6
  readonly dots: readonly NoteDot[];
  /** Lowest and highest dot fret; absent only when a very short neck has no dot of it. */
  readonly frets?: FretRange;
}

export interface BoxSet {
  readonly boxes: readonly Box[]; // whole boxes, rising up the neck
  readonly initial: Box;
}

/** Semitones above the root of the five anchors, which make the pentatonic on that root. */
const MINOR_ANCHORS = [0, 3, 5, 7, 10];
const MAJOR_ANCHORS = [0, 2, 4, 7, 9];

/** The CAGED shape of positions 1 to 5. */
const SHAPES = ['E', 'D', 'C', 'A', 'G'];

/** The MIDI number of each open string, from string 6 to string 1. */
const OPEN = STANDARD_TUNING.map((note) => {
  const midi = noteToMidi(note);
  if (!midi.ok) throw new Error(midi.error.message);
  return midi.value;
});

/** A box starts this far below its anchor. */
const BELOW = 1;

/**
 * How far above its first fret a box goes on each string, from 6 to 1: up to the note before the
 * next string's first, so that each pitch is there once. String 1 goes 4 frets.
 */
const REACH = OPEN.map((open, index) => (index + 1 < OPEN.length ? OPEN[index + 1] - open - 1 : 4));

/** Every pitch a box anchored at `anchorFret` asks for, on the neck or beyond its ends. */
function boxPitches(anchorFret: number): number[] {
  const last = OPEN.length - 1;
  const from = OPEN[0] + anchorFret - BELOW;
  const to = OPEN[last] + anchorFret - BELOW + REACH[last];
  return Array.from({ length: to - from + 1 }, (_, index) => from + index);
}

function makeBox(position: number, anchorFret: number, scaleDots: readonly NoteDot[]): Box {
  const dots = scaleDots.filter(({ string, fret }) => {
    const first = anchorFret - BELOW;
    return fret >= first && fret <= first + REACH[OPEN.length - string];
  });
  if (dots.length === 0) return { position, anchorFret, dots };
  const used = dots.map((dot) => dot.fret);
  return {
    position,
    anchorFret,
    dots,
    frets: { first: Math.min(...used), last: Math.max(...used) },
  };
}

/** Undefined when the scale cannot be highlighted. */
export function positionBoxes(selection: ScaleSelection, fretCount: number): BoxSet | undefined {
  const highlight = highlightScale(selection, fretCount);
  if (!highlight.ok) return undefined;
  const { root, notes, dots } = highlight.value;
  const classes = new Set(notes.map(pitchClass));
  const offsets = selection.scale.intervals.includes('m3') ? MINOR_ANCHORS : MAJOR_ANCHORS;
  // The lowest fret of string 6 that plays each anchor.
  const lowest = offsets.map((offset) => (pitchClass(root) + offset - (OPEN[0] % 12) + 24) % 12);

  const boxes: Box[] = [];
  lowest.forEach((first, index) => {
    for (let anchor = first; anchor <= fretCount + BELOW; anchor += 12) {
      const box = makeBox(index + 1, anchor, dots);
      // Whole: no pitch of the scale in the box is lost off either end of the neck.
      const wanted = boxPitches(anchor).filter((midi) => classes.has(midi % 12));
      if (box.dots.length === wanted.length) boxes.push(box);
    }
  });
  boxes.sort((a, b) => a.anchorFret - b.anchorFret);

  const initial =
    boxes.find((box) => box.position === 1) ?? boxes[0] ?? makeBox(1, lowest[0], dots);
  return { boxes, initial };
}

const holds = ({ frets }: Box, fret: number) =>
  frets !== undefined && fret >= frets.first && fret <= frets.last;

/** How far `fret` is from the middle of a box that holds it. */
const fromMiddle = ({ frets }: Box, fret: number) =>
  Math.abs((frets!.first + frets!.last) / 2 - fret);

/**
 * The box a click on `fret` would change to: none if `fret` is in `current` or in no box.
 * Otherwise the one with the nearest middle, the lower on a tie.
 */
export function boxAtFret(boxes: readonly Box[], current: Box, fret: number): Box | undefined {
  if (holds(current, fret)) return undefined;
  let nearest: Box | undefined;
  for (const box of boxes) {
    if (holds(box, fret) && (!nearest || fromMiddle(box, fret) < fromMiddle(nearest, fret))) {
      nearest = box;
    }
  }
  return nearest;
}

/** "Position 1 (E shape), frets 5-8"; "Position 1 (E shape), fret 0"; "Position 1 (E shape)". */
export function boxText({ position, frets }: Box): string {
  const name = `Position ${position} (${SHAPES[position - 1]} shape)`;
  if (!frets) return name;
  const { first, last } = frets;
  return first === last ? `${name}, fret ${first}` : `${name}, frets ${first}-${last}`;
}
