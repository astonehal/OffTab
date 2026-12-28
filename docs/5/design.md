# Issue 5: Design

## Architecture notes

**Modules** (new folder `src/lib/theory/`, no barrel file; consumers import the module they need):

| File | Holds | Imports |
|---|---|---|
| `note.ts` | result and note types, parse/format, pitch class, enharmonics, MIDI | none |
| `interval.ts` | interval type, parse/format, size in semitones, interval between notes | `note.ts` |
| `transpose.ts` | transposition by interval or semitones, lists, interval sets | `note.ts`, `interval.ts` |

All functions are pure. There is no state and no resource to release, and inputs are never
mutated. `src/lib/sidecar.ts` is not changed. Only a test imports its `TONICS`.

**Model**

- A note is `{ letter, alter, octave? }`, with `alter` from -2 to 2. A note without an octave has
  no `octave` property (not `octave: undefined`). Scientific pitch notation: the octave changes at
  C and follows the letter.
- `midi = (octave + 1) * 12 + naturalPc[letter] + alter`, where C D E F G A B = 0 2 4 5 7 9 11.
- An interval is `{ quality, number }`. Its size is the base size plus a quality offset. The base
  is `[0,2,4,5,7,9,11][(number-1) % 7] + 12 * floor((number-1) / 7)`.
  - Perfect class (1, 4, 5, 8, 11, 12, ...): `P` = 0, `A` x k = +k, `d` x k = -k.
  - Major class (2, 3, 6, 7, ...): `M` = 0, `m` = -1, `A` x k = +k, `d` x k = -(k+1).

**Transposition by interval.** The letter moves `number - 1` steps in the given direction (this
sets the octave). The accidental is whatever makes the semitone distance right. If it falls
outside -2..2, the result is a failure. A note without an octave is calculated at any reference
octave, which is then dropped. So C4 down m3 is A3, B3 up m2 is C4, G#4 up M7 is F##5.

**Transposition by semitones**

- A shift of 0 or any multiple of 12 (either sign) keeps the spelling and adds `shift / 12` to the
  octave. B#3 +12 is B#4, and Cb4 -12 is Cb3.
- Any other shift, positive or negative and of any size, gives a natural, else a sharp (flat on
  request). The octave comes from the resulting pitch: B3 +1 is C4, C4 -1 is B3, C4 +25 is C#6.

**Interval between notes**

- Without octaves (always `'up'`): different letters give `number` = letter steps upward + 1. The
  same letter gives 1 if the second accidental is equal or higher, otherwise 8.
- With octaves: direction comes from the written position (`octave * 7 + letter index`). On the
  same position, a lower accidental means `'down'`, and identical notes are `'up'` P1. `number` is
  the position distance + 1.
  - B#3 to C4 is up d2 (0), and C4 to B#3 is down d2 (0).
  - C4 to Cb4 is down A1 (1), and C4 to C3 is down P8 (12).
- `semitones` is measured in the returned direction and follows the spelling. It can exceed 12, or
  be 0 or negative for diminished intervals (B## to Cbb without octaves is `dddd2`, -3).
- Invariant to test: transposing `a` by `intervalBetween(a, b)` in its direction gives `b`.

**Edge rules**

- Note text: `^([A-G])(##|#|bb|b)?(0|-?[1-9]\d*)?$`. Negative octaves are valid (`C-1`). `C-0`
  and `C04` are not.
- Interval text: `^(P|M|m|A+|d+)([1-9]\d*)$`, case sensitive. Quality must fit the number class,
  so `P3`, `M5` and `m4` fail. A diminished unison (`d1`, `dd1`) also fails.
- Octaves, MIDI numbers, semitone shifts and interval numbers must be safe integers, and so must
  every value computed from them. Otherwise (including `NaN`, `Infinity`, 1.5) the result is a
  failure. There is no 0-127 MIDI clamp.
- Hand-built `Interval` objects and octaves are validated where used, because the types allow
  `P3` or `octave: 1.5`.
- Arguments are validated before lists are processed, so an invalid shift or interval fails even
  on an empty list. A list failure returns the first failing item's error and no partial result.
- Subtracting is `direction: 'down'` for intervals and a negative number for semitones.
- Failures are returned, never thrown. `value` holds the bad input and `message` names it (for an
  accidental overflow, the note and the interval).

**Later issues (interfaces only, nothing implemented here)**

- #6 can store scales as interval text and use `applyIntervals`. `quality` + `number` is enough
  to derive labels such as b3.
- #7 and #10 can match positions with `noteToMidi`, `noteFromMidi` and `pitchClass`, and mark
  roots with `isSameSpelling` or `isEnharmonic`.
- #8 can compare pitch class sets.
- #28 can reuse `intervalBetween` and `pitchClass`.

**Verification**

- AC15 is enforced two ways.
  - `src/lib/theory/tsconfig.json` extends the root config with `"lib": ["ES2023"]` and
    `"types": []`, includes `*.ts` and excludes `*.test.ts`. `typecheck` becomes
    `tsc --noEmit && tsc --noEmit -p src/lib/theory`. The designer checked with the installed
    TypeScript that such a config rejects `document` (TS2584).
  - That config does not block a React import, so `purity.test.ts` reads the sources with
    `import.meta.glob('./*.ts', { query: '?raw', import: 'default', eager: true })`, skips test
    files, and asserts every import specifier starts with `./`.
- There is no UI, so AC1-AC14 can only be proven by unit tests and AC15 only by the compiler
  check and the source test. Phase 4 has nothing new to exercise in the browser and only confirms
  that the existing checks (`verify.sh`) still pass. There is no human task.

**Choices for the gate**

1. **Direction between enharmonic notes with octaves.** Recommended: follow the written position,
   so B#3 to C4 is an ascending diminished second of 0 semitones. This matches how spelled
   intervals are named. The alternative, deciding by pitch, gives no direction when the pitches
   are equal.
2. **One note with an octave and one without, in `intervalBetween`.** Recommended: a failure, so
   nothing is guessed (a caller can drop the octave first). `isEnharmonic` compares pitch classes
   in this case, which is what fretboard matching needs.
3. **Diminished unison (`d1`).** Recommended: reject it. The engine never produces it, since
   lowering the same note is a descending augmented unison or, without octaves, a diminished
   octave.
4. **MIDI and octave range.** Recommended: any whole number (C-2 is MIDI -12), with range limits
   left to the fretboard and audio code.

## Interfaces

```ts
// note.ts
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
  kind: 'invalid-note' | 'invalid-interval' | 'invalid-number' | 'accidental-limit' | 'mixed-octaves';
  value: unknown;
  message: string;
}
export type Result<T> = { ok: true; value: T } | { ok: false; error: TheoryError };

export function parseNote(text: string): Result<Note>;
export function formatNote(note: Note): string;
export function pitchClass(note: Note): number; // 0..11
/** MIDI equality if both have octaves, otherwise pitch class equality. */
export function isEnharmonic(a: Note, b: Note): boolean;
/** Letter and accidental only; octaves are ignored. */
export function isSameSpelling(a: Note, b: Note): boolean;
export function noteToMidi(note: OctaveNote): Result<number>;
export function noteFromMidi(midi: number, prefer?: Preference): Result<OctaveNote>; // default 'sharp'

// interval.ts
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

export function parseInterval(text: string): Result<Interval>;
export function formatInterval(interval: Interval): string;
export function intervalSemitones(interval: Interval): Result<number>;
export function intervalBetween(from: Note, to: Note): Result<MeasuredInterval>;

// transpose.ts
/** A note with an octave stays one; a note without stays without. */
export type Shifted<N extends Note> = N extends OctaveNote ? OctaveNote : Note;

export function transpose<N extends Note>(
  note: N, interval: Interval, direction?: Direction, // default 'up'
): Result<Shifted<N>>;
export function transposeSemitones<N extends Note>(
  note: N, semitones: number, prefer?: Preference,
): Result<Shifted<N>>;
export function transposeAll<N extends Note>(
  notes: readonly N[], interval: Interval, direction?: Direction,
): Result<Shifted<N>[]>;
export function transposeAllSemitones<N extends Note>(
  notes: readonly N[], semitones: number, prefer?: Preference,
): Result<Shifted<N>[]>;
/** One note per interval, upward from the root, in the same order. */
export function applyIntervals<N extends Note>(
  root: N, intervals: readonly Interval[],
): Result<Shifted<N>[]>;
```

## Dependencies added

None.

## Task graph

Tasks run in order, each test-first.

| ID | Task | Type | Depends on | Files | ACs |
|----|------|------|------------|-------|-----|
| T1 | Note types, parse/format, enharmonics, MIDI | claude-code | - | `src/lib/theory/note.ts`, `note.test.ts` | 1, 4, 9, 12, 14 |
| T2 | Intervals and interval between notes | claude-code | T1 | `src/lib/theory/interval.ts`, `interval.test.ts` | 2, 4, 7, 8, 12 |
| T3 | Transposition and interval sets | claude-code | T2 | `src/lib/theory/transpose.ts`, `transpose.test.ts` | 2, 3, 4, 5, 6, 10, 11, 12, 13 |
| T4 | No React or DOM enforcement | claude-code | T3 | `src/lib/theory/tsconfig.json`, `purity.test.ts`, `package.json` | 4, 15 |

```yaml
tasks:
  - id: T1
    type: claude-code
    depends_on: []
    files: [src/lib/theory/note.ts, src/lib/theory/note.test.ts]
    summary: >
      Result and note types, parseNote, formatNote, pitchClass, isEnharmonic, isSameSpelling,
      noteToMidi, noteFromMidi. Tests: AC1 round trips and every pair (plus B#3/C4 and B#4/C4),
      AC9 values, AC12 bad note texts, octave and MIDI edges (C-1, negative MIDI, 1.5, NaN,
      unsafe integers), and all 17 TONICS from src/lib/sidecar.ts (AC14).
  - id: T2
    type: claude-code
    depends_on: [T1]
    files: [src/lib/theory/interval.ts, src/lib/theory/interval.test.ts]
    summary: >
      parseInterval, formatInterval, intervalSemitones, intervalBetween. Tests: P1, m3, AA4, dd5,
      M10; failures P3, M5, m4, d1, P0, m03; every AC7 and AC8 example; C to E; enharmonic and
      same-position directions; mixed octave and octave-less failure.
  - id: T3
    type: claude-code
    depends_on: [T2]
    files: [src/lib/theory/transpose.ts, src/lib/theory/transpose.test.ts]
    summary: >
      transpose, transposeSemitones, list forms, applyIntervals. Tests: AC2, AC3, AC5 and AC6
      examples; wraparound (B to C, G to A); octave boundaries with B# and Cb; double sharps and
      flats; G## up A1 fails alone and in a list; shifts of 0, +-12, +-24, 25 and negative;
      sharp and flat preference; 1.5, NaN, Infinity; empty list; input unchanged, order and
      duplicates kept; round trip with intervalBetween.
  - id: T4
    type: claude-code
    depends_on: [T3]
    files: [src/lib/theory/tsconfig.json, src/lib/theory/purity.test.ts, package.json]
    summary: >
      DOM-free tsconfig for the theory sources, added to the typecheck script; a source test that
      allows only relative './' imports. Run verify.sh.
```

## Amendment (2026-12-28): hasOctave

Review finding 3. User's choice: "Add it now". `note.ts` also exports:

```ts
export function hasOctave(note: Note): note is OctaveNote;
```

It is true when the note has an `octave`. It does not check that the octave is a whole number;
the functions that use it still do. It serves criterion 9 (a parsed note with an octave can be
converted to MIDI without a cast). No behaviour changes.

| ID | Task | Type | Depends on | Files | ACs |
|----|------|------|------------|-------|-----|
| T5 | `hasOctave` type guard | claude-code | T1 | `src/lib/theory/note.ts`, `note.test.ts`, `interval.ts` | 9 |

```yaml
tasks:
  - id: T5
    type: claude-code
    depends_on: [T1]
    files: [src/lib/theory/note.ts, src/lib/theory/note.test.ts, src/lib/theory/interval.ts]
    summary: Export hasOctave and use it where the theory sources rebuild a note to narrow it.
```

## Amendment (2026-12-28): guards after review

Review rounds 1 and 2. This replaces what Verification and T4 say about the two AC15 guards:

- Both guards cover subfolders and `.tsx` files, and skip `.test.ts` and `.test.tsx`.
- A source may import by any relative path, `../` included, that stays inside
  `src/lib/theory/`.
- No non-test source may be a `.tsx` file, because JSX imports React without an import line.

## Status: APPROVED
