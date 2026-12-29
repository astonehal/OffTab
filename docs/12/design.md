# Issue 12: Design

## Architecture notes

**Modules touched**

| File | Change |
|---|---|
| `src/lib/fretboardNotes.ts` | New `LabelMode` type and pure `noteLabels()`. |
| `src/components/Fretboard.tsx` | New optional `labelMode` prop. It picks the dot text and the list in the neck's accessible name. |
| `src/components/LabelToggle.tsx` (new) | Two native radio buttons in a `radiogroup` named "Labels". |
| `src/components/PracticeView.tsx` | Passes the mode down to `ScaleFretboard`, which renders the picker and the toggle in one row above the neck. |
| `src/App.tsx` | Holds the mode. |
| `src/app.css` | Controls row, two-part pill style for the toggle, amber focus ring on the focused part. |

**State and data flow**

- The mode is `useState<LabelMode>('names')` in `App`, beside `last`. `App` stays mounted across in-app navigation, so the mode survives leaving Practice and no-track states (AC6) and other tracks and scales (AC3). A reload starts `App` again at `'names'` (AC5). Nothing is stored.
- `App` renders `PracticeView` with the two props explicitly. `VIEW_COMPONENTS` then covers the other routes only (`Record<Exclude<Route, 'practice'>, ComponentType>`).
- The props pass through `PracticeView`, `SelectedTrack` and `TrackDetails` to `ScaleFretboard`. A context or a module-level store is not needed for this.
- The toggle is rendered in `ScaleFretboard`, where the picker is, so it is absent in every state without a usable track (AC8). `TrackDetails` also has a picker-less branch for a key that `scalesForKey` rejects. A validated sidecar cannot reach it, because `isTonic` limits the tonics, and that branch gets no toggle.
- `Fretboard` computes `noteLabels(...)` once per render and uses it for both the dots (`labels[dot.noteIndex]`) and the accessible name, so the two cannot differ.
- Root marking, dot positions and dot keys do not depend on the mode (AC1).

**Accessible name (AC10)**

- Names mode is unchanged: `..., showing A Minor pentatonic: A, C, D, E, G; root A`.
- Degrees mode: `..., showing A Minor pentatonic degrees: 1, b3, 4, 5, b7; root A`.
- The "Cannot show ..." path is unchanged in both modes.

**Control (AC7, AC9, AC10)**

A `div role="radiogroup" aria-labelledby` holds the visible text "Labels" and two `<label><input type="radio"></label>` options sharing a `useId()` name. It is styled as a two-part pill like the top navigation (user, 2026-12-29):

- A rounded, bordered track holds the two parts. The radio inputs are visually hidden but stay in the page and focusable; never `display: none` or `visibility: hidden`, which would remove the keyboard and screen reader behaviour. The label is the click target.
- The current part is filled amber with `--on-accent` text at weight 700, as `nav a[aria-current='page']` is, so it does not rely on colour alone. The other part is `--text-muted` on the track.
- Each part reserves the width of its bold text, so switching does not change the size of either part (AC11).
- The amber focus outline is drawn on the focused part (`input:focus-visible + span`).

The native radio markup (before the pill styling) was prototyped by injecting it into the running app (dev server, Chromium, a C# minor track):

- Tab goes from the picker to the checked radio, and the next Tab goes to the neck's scroll box.
- All four arrow keys switch between the two options, wrapping, and focus stays on the group.
- With an added CSS rule, the focused radio showed the 3 px `--accent-strong` outline. The pill moves that outline to the visible part.
- Chromium's accessibility tree reads radiogroup "Labels", then radios "Note names" and "Degrees" with their checked state.
- The page had no sideways overflow at 1920, 1024, 800, 640, 480, 400 and 360 px.
- The toggle was beside the picker at 800 px and wider and wrapped to its own line at 640 px and narrower.
- The pill's own look, width and wrap widths were not prototyped: T2 looks at them and T3 tests them.
- After a reload, script-created radios were not restored to the earlier choice.

**AC4**

- Degree labels use the same `.fretboard-note text` rule as note names (10 px, weight 700, `--on-accent` in `src/app.css`) in the same 22 px dot.
- For note names, `e2e/highlight.spec.ts` already proves contrast ("issue 10 AC2 AC9: dots are painted over the neck with contrast...") and that ink stays inside the dot, including the three-character `C##`, `Bbb` and `Dbb` ("issue 10 AC5: D# harmonic minor and Gb blues...").
- Degrees are at most two characters. In the prototype, the text boxes of `1`, `b3`, `#4`, `b5` and `b7` reached at most 9.6 px from the centre, inside the 11 px radius.
- `.fretboard` sets `direction: ltr`, so a left-handed neck should not reorder `#4`. T3 checks this.
- These tests do not run in degrees mode, so T3 adds the degrees-mode check.

**AC11**

Switching changes only the label text and the `aria-label`. The scroll box is not remounted, and the controls row has the same size in both modes. Existing "issue 11 AC11" in `e2e/picker.spec.ts` shows the same for a scale change, but not for this toggle. In the prototype, arrow keys on the radios left `scrollLeft` at 200. T3 tests the real toggle by keyboard and by click.

**Existing tests**

- `PracticeView.test.tsx` renders `<PracticeView />` with no props. It needs a small stateful wrapper that owns the mode.
- From reading the specs, no existing e2e assertion should break:
  - `fretboard.spec.ts` "issue 9 AC10" presses Tab 8 times at 360 px and expects to reach the scroll box. With the new tab stop the box is the 7th, so it still passes, with one press to spare.
  - The picker and highlight specs find the picker by its role and name, or by `select`, which radios do not match.
- `e2e/fretboardHarness.tsx` takes `ComponentProps<typeof Fretboard>`, so it accepts `labelMode` without a change.

No timers, listeners or other resources are added, and there is no audio.

## Interfaces

```ts
// src/lib/fretboardNotes.ts
export type LabelMode = 'names' | 'degrees';

/** One label per scale note, indexed by NoteDot.noteIndex. */
export function noteLabels(
  notes: readonly Note[],        // Highlight.notes
  scale: ScaleDefinition,
  mode: LabelMode,
): readonly string[];            // formatNote of each note, or scale.degrees

// src/components/Fretboard.tsx: new optional prop, default 'names'
labelMode?: LabelMode;

// src/components/LabelToggle.tsx
export function LabelToggle(props: {
  value: LabelMode;
  onChange: (mode: LabelMode) => void;
}): JSX.Element;

// src/components/PracticeView.tsx
export function PracticeView(props: {
  labelMode: LabelMode;
  onLabelModeChange: (mode: LabelMode) => void;
}): JSX.Element;
```

## Dependencies added

None

## Task graph

| ID | Task | Type | Depends on | Files | ACs |
|----|------|------|------------|-------|-----|
| T1 | Labels function, fretboard prop, toggle, state and unit tests | claude-code | none | `src/lib/fretboardNotes.ts`, `src/lib/fretboardNotes.test.ts`, `src/components/Fretboard.tsx`, `src/components/Fretboard.test.tsx`, `src/components/LabelToggle.tsx`, `src/components/PracticeView.tsx`, `src/components/PracticeView.test.tsx`, `src/App.tsx`, `src/App.test.tsx`, `src/app.css` | 1-11 |
| T2 | Early look at the toggle and degree labels | human | T1 | none | 4, 7 |
| T3 | Browser tests | claude-code | T2 | `e2e/labels.spec.ts` | 1-11 |
| T4 | Final try-out | human | T3 | none | 1-11 |

```yaml
tasks:
  - id: T1
    type: claude-code
    depends_on: []
    files:
      - src/lib/fretboardNotes.ts
      - src/lib/fretboardNotes.test.ts
      - src/components/Fretboard.tsx
      - src/components/Fretboard.test.tsx
      - src/components/LabelToggle.tsx
      - src/components/PracticeView.tsx
      - src/components/PracticeView.test.tsx
      - src/App.tsx
      - src/App.test.tsx
      - src/app.css
    summary: >
      Add LabelMode and noteLabels, the Fretboard labelMode prop and degrees accessible name,
      LabelToggle (two-part pill over hidden but focusable radios), the mode state in App and the controls row. Unit tests: labels for all 12
      scales and the AC2 examples (A minor pentatonic, C Blues b5, C Lydian #4, Eb Major);
      neck name in both modes; toggle present only with a usable track; choice kept across
      scale and track changes; in App.test, kept after leaving Practice and after a no-track
      or broken-sidecar state.
  - id: T2
    type: human
    depends_on: [T1]
    files: []
    summary: >
      Run npm run dev, open http://localhost:5173/library, click the slow-blues track, click
      "Degrees". Judge the toggle's look and place, and the degree labels, in a wide window
      and a narrow one.
  - id: T3
    type: claude-code
    depends_on: [T2]
    files: [e2e/labels.spec.ts]
    summary: >
      Browser tests for switching (within 100 ms, no listing request, dots and colours
      unchanged), reload default, leaving and returning, keyboard and focus outline,
      accessibility tree, fit and text contrast of the toggle at 360-1920 px, scroll position
      at 360 px, and degree labels inside their dots, unmirrored and at 4.5:1, for 1, 22 and
      36 frets in both orientations (harness, dev server only).
  - id: T4
    type: human
    depends_on: [T3]
    files: []
    summary: >
      Undirected try-out. Needs a track in tracks/ (git-ignored) with a valid sidecar;
      tracks/slow-blues.mp3 with slow-blues.json (A major) is there now. Run npm run dev,
      open http://localhost:5173/library, click the track. Click "Degrees" and "Note names";
      pick "A Blues", "A Lydian" and "A Minor pentatonic" in the Scale dropdown; go to Review
      and back through the top bar; reload; use Tab and the arrow keys on the toggle; narrow
      the window, scroll the neck sideways and switch again.
```

## Choices made

1. **Look of the toggle:** a two-part pill like the top navigation (user, 2026-12-29: "Two part pill would be better look").
2. **Narrow windows:** the toggle goes on its own line under the picker when both do not fit (user, 2026-12-29: accepted).

## Status: APPROVED
