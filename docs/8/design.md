# Issue 8: Design

## Architecture notes

One new pure module, `src/lib/theory/key.ts`. It holds the key vocabulary (tonics and modes) and
the filter. There is no UI, state, I/O or new resource to release, and no browser API, so there
is no human try-out task.

```
TrackKey --> scalesForKey --> parseNote(tonic)        --> root
                          \-> mode table over SCALES  --> [{ scale, mark }]
```

### Where the module lives

The purity test (`theory/purity.test.ts`) rejects every import that leaves `theory/`, including
type-only ones: `'./note.ts', '../sidecar.ts'` is an explicit `false` case. So a theory module
cannot take `TONICS`, `MODES` or `TrackKey` from `src/lib/sidecar.ts`.

Those definitions (`TONICS`, `MODES`, `Tonic`, `Mode`, `TrackKey`, and the guards `isTonic` and
`isMode`) therefore move into `theory/key.ts`. `sidecar.ts` imports them from there and
re-exports `TONICS`, `MODES`, `Tonic`, `Mode` and `TrackKey`, so no other importer changes.

- There is still one list of tonics.
- The new module is covered by both existing checks with no configuration change. The purity test
  globs `./**/*.{ts,tsx}`, and `theory/tsconfig.json` includes `**/*.ts` without DOM types.
  `./key.ts` is added to the purity test's `arrayContaining` list so that it cannot drop out
  unnoticed.

The alternative is `src/lib/keyScales.ts`, which imports from `./sidecar.ts` and `./theory/`. It
leaves `sidecar.ts` alone and meets AC10 by inspection, but neither the purity test nor the
DOM-free compile would check it. Recommended: the move into `theory/`.

### Diatonic mark: hand-written table

The module states, for each mode, which scale ids are diatonic and which are idiomatic. The mark
is not computed at run time.

- Which scales are listed is convention (AC1). A table of ids is needed even if the marks are
  computed.
- A computed mark would add note generation and comparison, with their failure paths, to every
  call. The answer depends only on the mode, so it never varies between tonics.
- The AC2 rule is checked in the tests instead. For all 34 keys, an entry must be `diatonic`
  exactly when every note of its scale is in the key's own scale. A wrong mark in the table fails
  that test.

The result is built by filtering `SCALES` once for `diatonic` and then once for `idiomatic`.
Library order (AC5) therefore does not depend on the order in which ids are written in the table.
A mistyped id would drop its scale silently, which the full expected results (AC3) catch.

## Interfaces

```ts
// src/lib/theory/key.ts
export const TONICS = [/* the 17 spellings, moved unchanged */] as const;
export const MODES = ['major', 'minor'] as const;
export type Tonic = (typeof TONICS)[number];
export type Mode = (typeof MODES)[number];
export interface TrackKey {
  tonic: Tonic;
  mode: Mode;
}
export function isTonic(value: unknown): value is Tonic;
export function isMode(value: unknown): value is Mode;

export type ScaleMark = 'diatonic' | 'idiomatic';
export interface KeyScale {
  readonly scale: ScaleDefinition; // the frozen library object
  readonly mark: ScaleMark;
}
export interface KeyScales {
  readonly root: Note; // the key's tonic, no octave
  readonly scales: KeyScale[]; // a new array and new entries on each call
}

export function scalesForKey(key: TrackKey | undefined): Result<KeyScales>;
```

`note.ts` gains one member of `TheoryError['kind']`: `'invalid-key'`.

Behaviour of `scalesForKey`:

- Failures use `failure('invalid-key', value, message)`. It never throws and never returns a
  partial list.
- A missing key (`undefined` or `null`) fails with a message saying that no key was given.
- A bad or missing tonic or mode fails with that field's value as `error.value`, and a message
  naming the field and the value. A string is quoted with `JSON.stringify`. Anything else is
  described by its type ("missing", "a number"), so that building the message cannot throw.
- Both fields are checked with `isTonic` and `isMode` before the table is read. `parseNote` alone
  would accept `B#` and `G##`, and a bare object lookup would accept a mode such as `toString`.
- The root is `parseNote(tonic)`, which keeps the spelling.
- The key passed in is only read, and `SCALES` is only filtered.

## Dependencies added

None.

## Task graph

| ID | Task | Type | Depends on | Files | ACs |
|----|------|------|------------|-------|-----|
| T1 | Move the key definitions into the theory folder, add `scalesForKey` and its tests | claude-code | none | `src/lib/theory/key.ts`, `src/lib/theory/key.test.ts`, `src/lib/theory/note.ts`, `src/lib/theory/purity.test.ts`, `src/lib/sidecar.ts` | 1-10 |

Tests in `key.test.ts`, named by AC:

| AC | Check |
|----|-------|
| 1 | For each mode, each of the 12 library scales has the mark in the AC1 table or is absent. The table is written out in the test. |
| 2 | For all 34 keys, `diatonic` if and only if every scale note is spelled as a note of the key's `major` or `natural-minor` scale. |
| 3, 4, 5 | The full ordered result for C major and A minor. |
| 6 | All 34 keys succeed, the ids and marks equal those of the same mode on another tonic, and `scaleNotes` succeeds for every entry. |
| 7 | The root of a `Bb` key is `{ letter: 'B', alter: -1 }` with no octave, and each entry's `scale` is the object in `SCALES`. |
| 8 | A missing key, a missing tonic, a missing mode, `H`, `c`, `B#`, `G##`, `Major`, `dorian` and a non-string value each fail with `invalid-key` and name the value. |
| 9 | A frozen key is accepted and unchanged, `SCALES` is unchanged, and emptying a returned list does not affect the next call. |
| 10 | The extended purity test and the DOM-free half of `npm run typecheck`. |

The existing sidecar, sidecar schema, note and scale tests pass unchanged, which shows that the
move altered nothing. `verify.sh` runs all five checks.

```yaml
tasks:
  - id: T1
    type: claude-code
    depends_on: []
    files:
      - src/lib/theory/key.ts
      - src/lib/theory/key.test.ts
      - src/lib/theory/note.ts
      - src/lib/theory/purity.test.ts
      - src/lib/sidecar.ts
    summary: >-
      Move TONICS, MODES, Tonic, Mode, TrackKey, isTonic and isMode from sidecar.ts to
      theory/key.ts (sidecar.ts imports and re-exports them); add the invalid-key error kind and
      scalesForKey with a per-mode table of diatonic and idiomatic scale ids; add tests for
      AC1-AC9 and add key.ts to the purity test's file list.
```

## Status: APPROVED
