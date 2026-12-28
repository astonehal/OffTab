# Issue 7: Design

## Architecture notes

**Modules** (in `src/lib/theory/`, no barrel file):

| File | Change |
|---|---|
| `fretboard.ts` (new) | tuning and fret range types, standard tuning data, the one position finder |
| `fretboard.test.ts` (new) | tests for AC1-AC13 |
| `note.ts` | export the existing `semitonesAboveC`; add `'invalid-fret'` and `'invalid-tuning'` to `TheoryError['kind']` |
| `purity.test.ts` | add `./fretboard.ts` to the list of sources that must be found (AC14) |

`fretboard.ts` imports only `note.ts`. It is pure, with no state and no resource to release. Putting it
in `theory/` means two existing checks cover it: `src/lib/theory/tsconfig.json` compiles every
non-test `.ts` there without DOM types (no config change needed), and `purity.test.ts` rejects any
import from outside the folder, React included. The list in that test only proves the file was
found, so it gains the new name.

**Data.** A tuning is a list of open notes with octaves, ordered from the highest-numbered string to
string 1, as tunings are usually written (E A D G B E). The string number is `tuning.length - index`,
so nothing assumes six strings or rising pitches. `STANDARD_TUNING` is E2 A2 D3 G3 B3 E4. The list
and each note in it are frozen, and so is the default range.

**Matching.** A position sounds at MIDI `m` = open note + fret. An input note is `s` semitones above
the C of its own octave (`semitonesAboveC`: B# is 12, Cb is -1, B## is 13, Cbb is -2). Its octave at
that position is `o = (m - s) / 12 - 1`. It matches when `o` is a whole number and the input has
either no octave or octave `o`.

This one rule covers AC6 and AC7, and keeps the spelled octave right where it differs from the
sounding register:

| Input | Found at (example) | Reported | Note |
|---|---|---|---|
| B#3 | string 2 fret 1 | B#3 | sounds as C4 |
| Cb4 | string 2 fret 0 | Cb4 | sounds as B3 |
| Fb2, D##2 | string 6 fret 0 | Fb2, D##2 | sound as E2 |
| Cbb3 | string 5 fret 1 | Cbb3 | sounds as Bb2 |
| Dbb2, B#1 | nowhere | empty success | both sound as C2, below the neck |

The range test is on the sounding pitch, never on the written octave. `pitchClass` alone would not
do, because it loses the octave that belongs to the spelling.

**Order and duplicates.** The finder walks strings in tuning order, then frets upward, so AC9 needs
no sort. At each position it takes the first matching input and stops, so AC10 needs no de-duplication.
With `[C4, C]`, the C4 positions are matched to entry 0 and the other Cs to entry 1.

**Validation** happens in full before any position is produced, in this order: frets, tuning, notes.
An empty note list therefore does not hide a bad range or tuning.

| Case | Kind | `value` |
|---|---|---|
| A fret that is not a whole number from 0 to 36 (includes `NaN`) | `invalid-fret` | that fret |
| First fret above the last | `invalid-fret` | the range |
| Tuning with no strings | `invalid-tuning` | the tuning |
| Open note without an octave | `invalid-tuning` | that note |
| Fractional or `NaN` octave, on an input or open note | `invalid-number` (from `noteToMidi`) | the octave |

Each message names the bad value. Letters and alters are not re-checked: the types restrict them and
`parseNote` is the boundary, as in `transpose.ts`.

**Mutation (AC13).** Inputs are only read. Each result position holds a new note object with only
`letter`, `alter` and `octave`, so nothing is shared with the input list or tuning.

**Already checked.** The designer ran a throwaway inline script (Node 26.7, nothing written) applying
the matching rule with the existing `parseNote` and `noteToMidi`. E gave the 12 positions of AC2, C
major over frets 0 to 3 gave 17, E2, E4, C3, C4 and C5 included the positions in AC4, and the table
above held. No browser API is involved.

**How later issues use it** (nothing is built for them):

- #9 reads `STANDARD_TUNING` and `DEFAULT_FRET_RANGE` to size the neck.
- #10 highlights the positions of `scaleNotes`; `noteIndex === 0` is the root.
- #12 shows `formatNote` of the note without its octave, or `definition.degrees[noteIndex]`.
- #13 passes a narrower `frets` range.

**Choices:**

1. Tuning is listed from string 6 to string 1, not indexed by string number. It reads as guitarists
   write tunings and gives the result order directly.
2. Optional settings go in an options object, so a caller can pass a range or a tuning alone.
3. Two new failure kinds (`invalid-fret`, `invalid-tuning`) rather than reusing `invalid-number`,
   so that a caller can tell what to correct.

**Verification.** There is no user-visible change, so unit tests, the source test and the two
compiler checks prove every criterion. There is no human task.

## Interfaces

```ts
// fretboard.ts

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
  readonly frets?: FretRange;      // default DEFAULT_FRET_RANGE
  readonly tuning?: Tuning;        // default STANDARD_TUNING
}

/** E2 A2 D3 G3 B3 E4. Frozen, notes included. */
export const STANDARD_TUNING: readonly OctaveNote[];

/** Frets 0 to 22. Frozen. */
export const DEFAULT_FRET_RANGE: FretRange;

/** Ordered from string 6 to string 1 (in general, highest number first), then by rising fret. */
export function findPositions(
  notes: Note | readonly Note[],
  options?: PositionOptions,
): Result<FretPosition[]>;

// note.ts
export function semitonesAboveC(note: Note): number; // existing function, now exported
// TheoryError['kind'] gains 'invalid-fret' | 'invalid-tuning'
```

To tell a single note from a list, use `'letter' in notes`, which narrows a `readonly` array
cleanly (`Array.isArray` does not).

## Dependencies added

None.

## Task graph

One task, done test-first.

| ID | Task | Type | Depends on | Files | ACs |
|----|------|------|------------|-------|-----|
| T1 | Tuning data and position finder | claude-code | - | `src/lib/theory/fretboard.ts`, `fretboard.test.ts`, `note.ts`, `purity.test.ts` | 1-14 |

```yaml
tasks:
  - id: T1
    type: claude-code
    depends_on: []
    files:
      - src/lib/theory/fretboard.ts
      - src/lib/theory/fretboard.test.ts
      - src/lib/theory/note.ts
      - src/lib/theory/purity.test.ts
    summary: >
      Tuning, FretRange, FretPosition, frozen STANDARD_TUNING and DEFAULT_FRET_RANGE,
      findPositions, the exported semitonesAboveC and the 'invalid-fret' and 'invalid-tuning'
      kinds. Tests (named "issue 7 ACn"): AC1 standard tuning notes and drop D; AC2 the exact 12
      positions of E; AC3 the exact 17 of C major over frets 0-3; AC4 open strings, E2, E4 and
      the C3, C4 and C5 shapes; AC5 default 0-22, range 5-8, first equal to last, last 36;
      AC6 with and without octave; AC7 E#, B#3, Cb4, double sharps and flats at the low end
      (Fb2, D##2, Cbb3, and Dbb2 and B#1 empty) and at the top fret of string 1; AC8 every
      field, the sounding octave for input without one, noteIndex against the degrees of a
      scaleNotes list, and 0 for a single note; AC9 order with shuffled input; AC10 C C,
      C# Db, Db C#, [C4, C] and [C, C4]; AC11 empty list and C1; AC12 each row of the
      validation table, with frets -1, 1.5, 37 and NaN at either end, and a bad range or
      tuning with an empty list; AC13 frozen inputs left unchanged, STANDARD_TUNING, its notes
      and DEFAULT_FRET_RANGE frozen, result notes not the input objects; AC14 add
      './fretboard.ts' to the expected sources in purity.test.ts. Run verify.sh.
```

## Status: APPROVED
