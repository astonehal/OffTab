# Issue 6: Design

## Architecture notes

**Modules** (all in `src/lib/theory/`, no barrel file):

| File | Change |
|---|---|
| `scale.ts` (new) | scale type, the 12 definitions, lookup by identifier, the one generator |
| `scale.test.ts` (new) | tests for AC1-AC11 |
| `note.ts` | add `'unknown-scale'` to `TheoryError['kind']` |
| `purity.test.ts` | add `./scale.ts` to the list of sources that must be checked (AC12) |

`scale.ts` imports only `note.ts`, `interval.ts` and `transpose.ts`. All functions are pure, with no
state and no resource to release.

**Data.** Each scale is one entry with an identifier, a display name, interval text and degree
labels. The intervals use the #5 notation:

| id | Intervals |
|---|---|
| `major` | P1 M2 M3 P4 P5 M6 M7 |
| `natural-minor` | P1 M2 m3 P4 P5 m6 m7 |
| `harmonic-minor` | P1 M2 m3 P4 P5 m6 M7 |
| `melodic-minor` | P1 M2 m3 P4 P5 M6 M7 |
| `major-pentatonic` | P1 M2 M3 P5 M6 |
| `minor-pentatonic` | P1 m3 P4 P5 m7 |
| `blues` | P1 m3 P4 d5 P5 m7 |
| `dorian` | P1 M2 m3 P4 P5 M6 m7 |
| `phrygian` | P1 m2 m3 P4 P5 m6 m7 |
| `lydian` | P1 M2 M3 A4 P5 M6 M7 |
| `mixolydian` | P1 M2 M3 P4 P5 M6 m7 |
| `locrian` | P1 m2 m3 P4 d5 m6 m7 |

Names and degree labels are those in the AC4 table, and the order is that of AC6. A small local
helper builds each entry from two space-separated strings, so each scale stays about one line.

**Generation.** `scaleNotes` parses the definition's interval texts and passes them to
`applyIntervals`. It has no scale-specific code and reads only `intervals`, so a test's own
definition works the same way. Degree labels match the notes by index.

**Failures** are returned, never thrown:

| Case | Result |
|---|---|
| Unknown identifier | `findScale` returns `unknown-scale`, with the identifier as `value` and in the message. Matching is exact and case sensitive. |
| Fractional or `NaN` octave | Already handled by `applyIntervals`, which checks the root first: `invalid-number`, value `1.5`, message "1.5 is not a usable octave". |
| More than a double sharp or flat | `accidental-limit` from `transpose`. `applyIntervals` returns no partial list. |
| Bad interval text (only possible in a caller's own definition) | `invalid-interval` from `parseInterval` |

**Protection from mutation (AC11).** The types are `readonly`, and the helper also runs
`Object.freeze` on the `SCALES` list, each entry and both of its arrays. A later consumer that tries
to sort or push therefore fails at once instead of changing the library for everyone. `scaleNotes`
builds new interval and note objects, so neither the definition nor the root is changed or shared
with the result.

**Already checked.** A throwaway script outside the repo (Node 26.7) ran the interval sets above
through the existing `applyIntervals`:

- All 17 track tonics succeed with all 12 sets.
- F major, F# melodic minor, G# harmonic minor, Eb blues and D# major give the AC5 notes.
- A3 minor pentatonic gives A3 C4 D4 E4 G4.
- G## major fails with `accidental-limit`.
- Octaves 1.5 and `NaN` fail with `invalid-number`, even with an empty interval list.

No change to `transpose.ts` is needed.

**How later issues use it** (nothing is built for them):

- #7 takes the notes from `scaleNotes` and matches fretboard positions with `pitchClass`.
- #8 loops over `SCALES` and compares pitch class sets.
- #11 lists `SCALES` in order, shows `name`, and stores or looks up `id`.
- #12 shows `formatNote(notes[i])` or `definition.degrees[i]`.

**Choices** (both small, recommendations built into this design):

1. **Degree labels are written in each entry, not worked out from the intervals.** AC1 lists them as
   part of the entry, and they read directly against the AC4 table. A test checks that each label's
   number and `b` or `#` agree with its interval, so the two cannot drift apart.
2. **The definitions are frozen, not only typed `readonly`.** It costs a few lines.

**Verification.** There is no UI, so unit tests, the source test and the two compiler checks prove
every criterion. There is no human task. Phase 4 only confirms that `verify.sh` passes.

## Interfaces

```ts
// scale.ts
export interface ScaleDefinition {
  readonly id: string;
  readonly name: string;
  /** Interval text from the root, ascending, for example 'm3'. */
  readonly intervals: readonly string[];
  /** One label per interval, for example 'b3'. */
  readonly degrees: readonly string[];
}

/** The 12 scales, in picker order. Frozen. */
export const SCALES: readonly ScaleDefinition[];

export function findScale(id: string): Result<ScaleDefinition>;

/** One note per interval, upward from the root, in the same order. */
export function scaleNotes<N extends Note>(
  root: N,
  scale: ScaleDefinition,
): Result<Shifted<N>[]>;

// note.ts: TheoryError['kind'] gains 'unknown-scale'
```

## Dependencies added

None.

## Task graph

One task, done test-first.

| ID | Task | Type | Depends on | Files | ACs |
|----|------|------|------------|-------|-----|
| T1 | Scale definitions, lookup and generator | claude-code | - | `src/lib/theory/scale.ts`, `scale.test.ts`, `note.ts`, `purity.test.ts` | 1-12 |

```yaml
tasks:
  - id: T1
    type: claude-code
    depends_on: []
    files:
      - src/lib/theory/scale.ts
      - src/lib/theory/scale.test.ts
      - src/lib/theory/note.ts
      - src/lib/theory/purity.test.ts
    summary: >
      ScaleDefinition, frozen SCALES, findScale, scaleNotes, and the 'unknown-scale' failure kind.
      Tests (named "issue 6 ACn"): AC1 a definition made in the test, including a bad interval
      text; AC2, AC3 and AC5 exact note names per known root; AC4 names and degree labels, plus
      each label agreeing with its interval; AC6 12 unique lowercase ids in order and lookup of
      each; AC7 all 204 combinations of TONICS (from src/lib/sidecar.ts) and SCALES, first note
      equal to the root, one note per interval; AC8 roots with and without octaves (A3 minor
      pentatonic), notes rising, no repeated octave; AC9 G## major fails whole; AC10 unknown id
      ('nope', 'Major', '') and octaves 1.5 and NaN; AC11 frozen root left unchanged, SCALES,
      entries and arrays frozen and equal to a copy taken before generating; AC12 add
      './scale.ts' to the expected sources in purity.test.ts. Run verify.sh.
```

## Status: APPROVED
