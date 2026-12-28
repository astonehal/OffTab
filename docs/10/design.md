# Issue 10: Design

## Architecture notes

| Module | Change |
|---|---|
| `src/lib/fretboardNotes.ts` (new) | Pure: turns a root and scale into notes and dots using `scaleNotes` and `findPositions`. No React, no DOM. |
| `src/lib/fretboardLayout.ts` | Open-string space, so the nut moves inwards. Minimum neck width and dot positions. |
| `src/components/Fretboard.tsx` | New optional `selection` prop: draws dots, extends the accessible name, shows the spelling message. Still no state, effects or handlers. |
| `src/components/PracticeView.tsx` | `TrackDetails` takes the first `scalesForKey` scale, renders "Scale: ..." above the neck and passes it to `Fretboard`. |
| `src/app.css` | Dot and label styles. `min-width` moves from `.fretboard` to an inline style, because it now depends on the fret count. |

**Data flow.** `sidecar.metadata.key` -> `scalesForKey` -> `{ root, scale: scales[0].scale }` ->
`Fretboard` -> `highlightScale` -> dots. All computed during render. There is no state, listener,
observer or timer, so nothing needs releasing.

`scalesForKey` lists diatonic scales first, in library order, so `scales[0]` is Major or Natural
minor (AC14). If it fails, `Fretboard` gets no selection and no "Scale:" line is shown. A validated
sidecar cannot cause this.

**Horizontal layout.** `OPEN_SPACE = 34` px at the minimum neck width, held as the fraction
`34 / minNeckWidth(n)`.

- The nut sits at that fraction and grows in proportion on wider panels. The right margin stays at
  1% and the frets stay equally wide.
- An open dot is centred at half the fraction. At 640 px it spans 6-28 px and the nut starts at
  30 px.
- The narrowest fret space at minimum width, over 1-36 frets, is about 25.4 px (24 frets), so 22 px
  dots do not overlap. Strings are 32 px apart.
- `minNeckWidth(n) = max(640, 26 * (n + 1))`.

**Drawing.** Added as the last children of the existing SVG, so dots paint above the strings, wires
and markers (AC9).

```
g.fretboard-notes  aria-hidden="true"
  svg.fretboard-note[.root]  x="<%>" y="<px>" overflow="visible"
    circle r=11  |  root: rect x=-11 y=-11 width=22 height=22 rx=4
    text  textAnchor="middle" dominantBaseline="central"
```

- The nested `<svg>` positions each dot by percentage while its children use pixels. A `<g>`
  transform cannot take percentages.
- `aria-hidden` is required. Without it, Chromium exposes every nested svg as an `img` and every
  label as text inside the neck's `role="img"`, which breaks AC13.
- `.fretboard-notes` gets `pointer-events: none; user-select: none`, so labels give no text cursor
  and cannot be selected.
- Strings still start at the nut, so open dots sit on bare neck at their string's height (see
  Choices).

**Colours** (contrast calculated):

| Part | Fill | Against neck `#241c19` | Label `--on-accent` on it |
|---|---|---|---|
| Root | `--accent` `#f2a93b` | 8.4:1 | 9.1:1 |
| Other | `--text` `#f4f0ea` | 14.7:1 | 16.0:1 |

**Labels** are 10 px, weight 700, letter-spacing -0.02em, in the app font.

**Checked in Chromium** (static page with `setContent`, Windows fonts, not the running app):

- The nested svg dots measured 22 x 22 px.
- The widest label tried, `Dbb`, was 19.2 px wide with about 7 px of ink, which fits inside the
  22 px circle. At 11 px it was 21.1 px and crowded the edge.
- With `aria-hidden` on the group, the accessibility tree held one `image` with no descendants.
- In a `direction: rtl` box 360 px wide, the neck started at its right-hand end and the page did not
  scroll sideways.

Not checked: Edge, device pixel ratios other than 1, and the new left-handed neck in the running app
(T4).

## Interfaces

```ts
// src/lib/fretboardNotes.ts
export interface ScaleSelection {
  readonly root: Note;              // any octave is ignored
  readonly scale: ScaleDefinition;
}
export interface NoteDot {
  readonly string: number;          // 1 = high E
  readonly fret: number;            // 0 = open
  readonly note: Note;              // spelled as the scale spells it, no octave
  readonly noteIndex: number;       // index into notes and scale.degrees
  readonly isRoot: boolean;         // same pitch class as the root
}
export interface Highlight {
  readonly root: Note;              // no octave
  readonly notes: readonly Note[];  // degree order
  readonly dots: readonly NoteDot[];
}
export function highlightScale(selection: ScaleSelection, fretCount: number): Result<Highlight>;
```

`highlightScale` strips the root's octave (AC10), calls `scaleNotes`, then
`findPositions(notes, { frets: { first: 0, last: fretCount } })`. It passes on either function's
error.

```ts
// src/lib/fretboardLayout.ts (added or changed)
export const DOT_SIZE = 22;
export function minNeckWidth(fretCount: number): number;
export function wireX(fret, fretCount, orientation): number;  // same signature; 0 (nut) is now inset
export function dotX(fret, fretCount, orientation): number;   // fret 0 = open space, else fretCentreX
```

```ts
// src/components/Fretboard.tsx
export function Fretboard(props: {
  fretCount?: number;
  orientation?: Orientation;
  selection?: ScaleSelection;
}): JSX.Element;
```

- **Accessible name:** the #9 name, plus `, showing A Minor pentatonic: A, C, D, E, G; root A` when
  a highlight exists.
- **Spelling failure (AC12):**
  `<p className="message">Cannot show B## Major: B## up M2 needs more than a double sharp or flat.</p>`
  followed by the neck, with no dots and the plain name.
- **Invalid fret count:** as in #9, and checked first.
- **For #11:** pass a different `selection`. Root and scale are not stored inside `Fretboard`.
- **For #12:** the label is `formatNote(dot.note)`, or `scale.degrees[dot.noteIndex]`. The toggle
  itself is not added now.
- **For #13:** dots carry `fret` and `string`, so they can be filtered. Nothing is added for it.

## Dependencies added

None.

## Choices

1. **Open-string space:** 34 px at minimum width, growing with the neck (about 49 px in the widest
   panel). A fixed pixel width would need a second layer of positioning, since SVG percentages
   cannot be offset by pixels here.
2. **Strings behind open dots:** they end at the nut as now. Extending them into the open space is a
   one-line change that T3 can ask for, and it would change a #9 browser test.
3. **Label size:** 10 px, the size at which three-character names fit a circle. T3 judges
   legibility.

## Notes on the criteria

No criterion is impossible or contradictory. The AC1 example (17 dots), the AC2 root dots and the
AC5 spellings check out by hand.

- **AC5 "label wholly inside its dot"** can only mean the visible letters. The text's line box is
  about 14-15 px tall, and its corners fall outside a 22 px circle for wide names. Test the text
  width and ink height, not `getBoundingClientRect` of the text.
- **AC9:** a dot overlaps the neighbouring position marker by about 1 px. The dot paints on top, so
  this meets AC9.

## Existing tests this change breaks

| Test | Why |
|---|---|
| `fretboardLayout.test.ts`: AC2 right-handed, AC2 left-handed, AC7 equal widths | Nut at 0.01 or 0.99, `fretCentreX(1, 1)` = 0.5 and gaps of `0.98 / count` no longer hold |
| `Fretboard.test.tsx`: issue 9 AC3 | `nutX` is no longer 1% |
| `PracticeView.test.tsx`: issue 9 AC5 | Exact accessible name now has the scale |
| `e2e/fretboard.spec.ts`: issue 9 AC5 and AC10 | Exact name, `ariaSnapshot` and CDP name |
| `e2e/fretboard.spec.ts`: issue 9 AC4 | `toHaveText('')` on the scroll box, which now holds labels |
| `e2e/fretboard.spec.ts`: issue 9 AC11 | May still pass but samples the wrong thing: in A major, G# at fret 1 covers the point used to measure string 3. Sample where there is no dot. |

`library.spec.ts` matches "A major" with `exact: true`, so "Scale: A Major" should not collide
with it.

## Task graph

| ID | Task | Type | Depends on | Files | ACs |
|----|------|------|------------|-------|-----|
| T1 | Note and layout functions with unit tests | claude-code | none | `src/lib/fretboardNotes.ts`, `src/lib/fretboardNotes.test.ts`, `src/lib/fretboardLayout.ts`, `src/lib/fretboardLayout.test.ts`, `src/components/Fretboard.test.tsx` | 1-4, 6-8, 10, 12 |
| T2 | Component, styles, Practice view, component tests, repair old browser tests | claude-code | T1 | `src/components/Fretboard.tsx`, `src/components/Fretboard.test.tsx`, `src/components/PracticeView.tsx`, `src/components/PracticeView.test.tsx`, `src/app.css`, `e2e/fretboard.spec.ts` | 1-15 |
| T3 | Early look at the dots | human | T2 | none | 2, 5, 6, 9, 15 |
| T4 | New browser tests | claude-code | T3 | `e2e/highlight.spec.ts`, `e2e/fretboardHarness.tsx` | 1-3, 5-15 |
| T5 | README mentions highlighting | claude-code | T3 | `README.md` | none (docs) |
| T6 | Undirected try-out | human | T4, T5 | none | 1-3, 5-9, 14, 15 |

```yaml
tasks:
  - id: T1
    type: claude-code
    depends_on: []
    files: [src/lib/fretboardNotes.ts, src/lib/fretboardNotes.test.ts, src/lib/fretboardLayout.ts, src/lib/fretboardLayout.test.ts, src/components/Fretboard.test.tsx]
    summary: >
      highlightScale and the layout changes as in Interfaces. Unit tests: the 17 C major positions
      at 3 frets and 2 roots; A and C minor pentatonic; agreement with findPositions plus scaleNotes
      over several roots, scales and fret counts; D# harmonic minor and Gb blues spellings; a root
      with an octave; B## major and a bad interval fail; every track key's default scale succeeds;
      for counts 1-36, open and fretted dot spacing of at least 22 px at minNeckWidth and clearance
      from the nut and edge, in both orientations. Update the old geometry assertions.
  - id: T2
    type: claude-code
    depends_on: [T1]
    files: [src/components/Fretboard.tsx, src/components/Fretboard.test.tsx, src/components/PracticeView.tsx, src/components/PracticeView.test.tsx, src/app.css, e2e/fretboard.spec.ts]
    summary: >
      Draw dots and labels, inline min width, name, spelling message, Practice "Scale:" line.
      Tests: dot count, positions, root shape, labels, change of selection by rerender, no selection,
      B## message with no leftover dots, aria-hidden, name, C major and A minor tracks. Fix the
      browser tests listed under "Existing tests this change breaks". verify.sh passes.
  - id: T3
    type: human
    depends_on: [T2]
    files: []
    summary: >
      Run npm run dev, open http://localhost:5173/library and click "Slow blues in A". At full
      width and in a narrow window, say whether the dots, root squares, label size, open-string
      dots (with no string behind them) and "Scale: A Major" line look right.
  - id: T7
    type: claude-code
    depends_on: [T3]
    files: [src/components/Fretboard.tsx, src/components/Fretboard.test.tsx, src/lib/fretboardLayout.ts, src/lib/fretboardLayout.test.ts, src/app.css, e2e/fretboard.spec.ts]
    summary: Fret numbers above each marked fret (AC16, amendment 2026-12-28).
  - id: T4
    type: claude-code
    depends_on: [T7]
    files: [e2e/highlight.spec.ts, e2e/fretboardHarness.tsx]
    summary: >
      Fail on console errors. In both projects, open C major and A minor tracks and check dots,
      labels, names, the scale line, 22 px size, no overlap, open dots clear of the nut, label fit
      (text width and ink height), computed contrast, accessibility tree, and widths 360-1920 with
      no page sideways scroll. In chromium-dev only, extend the harness props to include selection:
      change of selection without reload, left-handed (unmirrored labels, nut and open dots in view
      at 360), 1, 24 and 36 frets, D# harmonic minor, Gb blues, B## major, no selection.
  - id: T5
    type: claude-code
    depends_on: [T3]
    files: [README.md]
    summary: Say that the fretboard highlights the key's default scale and names it.
  - id: T6
    type: human
    depends_on: [T4, T5]
    files: []
    summary: Try the highlighting freely in the browser; steps below.
```

### T6 steps

1. `tracks/` already holds `slow-blues.mp3` (an empty placeholder) and its sidecar, in A major. For
   a minor key, run this in PowerShell from the repo root.
   ```powershell
   New-Item -ItemType File tracks\minor-test.mp3
   Set-Content -Encoding ascii tracks\minor-test.json '{"version":1,"key":{"tonic":"A","mode":"minor"},"tempo":96}'
   ```
2. Run `npm run dev` and open `http://localhost:5173/library`.
3. Click "Slow blues in A" and read the neck. Then go back to the Library, click "minor-test" and
   compare.
4. Drag the window from wide to very narrow and back, scroll the neck, and click or drag over the
   dots.
5. Say anything that looks or feels wrong. Left-handed, other fret counts and other scales cannot
   be reached in the app and are covered by tests only.

## Amendment 2026-12-28: fret numbers (AC16)

Asked for at T3, in the user's words: "This looks good but I think it's difficult to tell which
fret it is so maybe needs not just the fret markers but numbers above for each fret marker to make
it easier to distinguish."

- A second, `aria-hidden` SVG inside `.fretboard-scroll`, above the neck, with the same width and
  minimum width. The neck SVG stays 200 px tall and its geometry does not change.
- One `text` per distinct fret in `markers(fretCount)`, at `fretCentreX`, in `--text-muted`, about
  12 px.

| ID | Task | Type | Depends on | Files | ACs |
|----|------|------|------------|-------|-----|
| T7 | Fret numbers above marked frets | claude-code | T3 | `src/components/Fretboard.tsx`, its test, `src/lib/fretboardLayout.ts`, its test, `src/app.css`, `e2e/fretboard.spec.ts` | 16 |

T4 now depends on T7, and also covers AC16 in the running app.

## Status: APPROVED
