# Issue 13: Design

## Architecture notes

**Modules touched**

| File | Change |
|---|---|
| `src/lib/boxes.ts` (new) | Pure: the boxes for a scale and fret count, the initial box, click choice, box text. |
| `src/lib/fretboardLayout.ts` | Pure: `fretAt` (pointer to fret) and `fretSpan` (frets to horizontal span). |
| `src/components/Fretboard.tsx` | Optional `box`, `boxAt`, `onSelectBox`: fading, name, click, cursor, sideways scroll. |
| `src/components/PillToggle.tsx` (new) | The two-part pill taken out of `LabelToggle`, now used by two toggles. |
| `src/components/LabelToggle.tsx`, `ViewToggle.tsx` (new) | Thin users of `PillToggle`. |
| `src/components/PositionControls.tsx` (new) | Lower button, position text (live region), Higher button. |
| `src/components/PracticeView.tsx` | `ScaleFretboard` holds the chosen box and composes the above. |
| `src/App.tsx` | Holds the view mode beside `labelMode`. |
| `src/app.css` | Faded dots, position bar, unavailable button. |

**The box rule**

- Anchor pentatonic, as semitones above the root: `[0,3,5,7,10]` if `scale.intervals` includes `'m3'`, else `[0,2,4,7,9]`. Position n is the n-th entry. An anchor is any fret `a >= 0` on string 6 (E) with that pitch class.
- A box takes `highlightScale(selection, fretCount).dots` with `a - 1 <= fret <= a - 1 + reach(string)`. `reach` is derived from `STANDARD_TUNING`: the semitones to the next higher string minus 1, and 4 for string 1. This gives 4, 4, 4, 3, 4, 4 for strings 6 to 1. The dots therefore come from the mapping engine (AC3).
- **"Wholly" (AC5) means that no note of the box is lost off the neck.** The number of dots must equal the number of scale pitches from MIDI `39 + a` to `67 + a` (E2 + a - 1 to E4 + a + 3). The rule's range may reach fret -1 or `fretCount + 1`, as long as no scale note lies there.
  - E minor pentatonic at `a = 0` is whole: frets 0-3 (AC6). Nothing in that scale lies at fret -1.
  - A minor pentatonic position 2 at `a = 20` is whole at 19-22, although the rule reaches fret 23.
  - E natural minor at `a = 0` is **not** whole, because F# would be at fret -1 on string 3. Its lowest position 1 is frets 11-15.
- `frets` is the lowest and highest dot fret. Anchors with `a < 0` are never whole for these scales, so the search runs from `a = 0` to `fretCount + 1`.
- Anchors need not be scale notes: the b7 of harmonic and melodic minor, and the 5 of Locrian. The rule does not depend on it.
- Spelling, double sharps and flats included, comes from the engine. Matching is by pitch class.

**Initial box**

1. The lowest whole box with position 1.
2. If there is none but other boxes are whole (some scales at 14 frets or fewer): the lowest whole box. No AC covers this case.
3. If no box is whole (some scales at 5 frets or fewer): the dots of position 1's lowest anchor that exist. `boxes` is empty, so both buttons are unavailable and clicks do nothing (AC18). There may be no dots at all. The text is then `Position 1`, and every dot is faded.

The app always draws 22 frets and has no control for it, so cases 2 and 3 are reached only by tests.

**Checked by script** against the real engine, for 17 tonics x 12 scales x 1 to 36 frets:

- A minor pentatonic at 22 frets gives exactly the nine boxes in the requirements table.
- A natural minor position 1 has 17 dots at 4-8. A blues position 1 has 14 dots at 4-8.
- Every tonic and scale spells.
- Offered boxes are always consecutive in the order 1 to 5, rise up the neck, and no two neighbours have the same frets.
- A minor pentatonic from position 1: a click at fret 14 gives 12-15, and at fret 1 gives 0-3.
- At 22 frets, some keys have no box over fret 0, 1, 21 or 22. A click there does nothing.

**State and data flow**

| State | Where | Why |
|---|---|---|
| `viewMode: 'full' \| 'box'` | `useState('full')` in `App` | Outlives Practice and track changes (AC12). A reload gives full neck (AC11). |
| Chosen anchor, `number \| undefined` | `useState` in `ScaleFretboard` | `undefined` means the initial box. |

- `ScaleFretboard` is already keyed by `track.path`, so opening a track resets the anchor (AC9). The scale picker's `onChange` also clears it. No effect is used to reset state.
- Switching the view does not touch the anchor, so the same box returns (AC10). It does not touch the scale or label state either (AC4).
- Returning to Practice remounts `ScaleFretboard`, which gives position 1, just as the scale returns to its default.
- The view toggle is in `ScaleFretboard`, so it is absent with no usable track. If `positionBoxes` returns nothing (a spelling failure, not reachable with offered scales), no position controls are shown.

**Layout**

- The View pill follows the Labels pill in `.fretboard-controls` and wraps with the existing flex rule.
- **The position controls sit below the neck.** The neck then keeps its place both when switching modes and when changing box (AC8, AC19). Above the neck, they would push it down when box mode starts.
- The status text has a `min-width` of about 14rem, so the buttons do not shift sideways as the text changes. The row wraps if needed.
- Faded dots: `.fretboard-note.faded { opacity: 0.35 }` on the nested `<svg>`. Run in Chromium 161 on a probe page: a white circle on black painted as 89/255.
- Wrap widths and fit from 360 to 1920 px are **not checked**.

**Position controls and announcement (AC7, AC13, AC15, AC16)**

- `PositionControls` is mounted in both modes, so its `<p role="status">` exists before its text changes. In full-neck mode it has no text and no buttons.
- It is the only live region in this state, so a change of box is announced once. What a screen reader actually speaks is **not checked**.
- When a track is opened already in box mode, the text is there from the first render and will probably not be announced (**not checked**).
- Buttons use `aria-disabled="true"`, not `disabled`, and do nothing when there is no neighbour. In Chromium 161, `aria-disabled` kept focus on the button, while `disabled` moved it to `body`.
- The unavailable style keeps text at 4.5:1 (`--text-muted` with a dashed edge).
- The neck's name gets `. Position 1, frets 5-8` in box mode. The name and the visible text use the same `boxText`.

**Clicking (AC20-22)**

- `onClick` and `onPointerMove` are on the neck `<svg>` only. The fret numbers row is not the neck and does nothing.
- The fret is `fretAt((event.clientX - rect.left) / rect.width, ...)`, where `rect` is the SVG's `getBoundingClientRect()`. The rect covers the whole drawing even when scrolled, so no scroll offset is needed.
  - Left-handed: the fraction is mirrored first.
  - Left of the nut is fret 0.
  - A position exactly on a wire belongs to the lower fret.
  - The margin after the last wire gives no fret.
- Dots already have `pointer-events: none`.
- Cursor: `pointer` while `boxAt(hoveredFret)` returns a box. The last pointer x is kept in a ref, and the hovered fret is recomputed on pointer move and on the scroll box's scroll, and cleared on pointer leave. It updates after a click without the pointer moving.
- In full-neck mode `boxAt` is not passed, so the existing test "issue 9 AC4" (cursor `auto`, clicks change nothing) still applies.

**Sideways scroll (AC14, AC17)**

- A `useLayoutEffect` in `Fretboard` runs when the box's identity (scale id and anchor), fret count or orientation changes. It does not run on a label switch or a hover.
- It compares the box's span with the scroll box's rect and calls `scrollBox.scrollBy({ left: delta })` only if part is out of view. It never uses `scrollIntoView`, so the page does not scroll.
- Run in Chromium 161 on a probe page: in both `ltr` and `rtl` scroll boxes, a delta taken from rects moved the content the expected way, and `scrollY` did not change.
- At 22 frets a box is about 140 px at the minimum neck width, so it fits a 360 px window. A very short neck can make a box wider than the window. Part of it is then shown. This is not reachable by the user.
- A window resize alone does not scroll.
- The behaviour in the running app is **not checked**.

No listeners, timers or other resources are added, so StrictMode needs nothing special. The layout effect is safe to run twice.

**Existing tests**

- `e2e/labels.spec.ts` "issue 12 AC10" lists every radio group and expects only "Labels". It must add "View".
- `PracticeView.test.tsx`: its stateful wrapper also owns the view mode.
- `e2e/fretboard.spec.ts` "issue 9 AC10" presses Tab 8 times at 360 px. From counting, the scroll box becomes the 8th stop, so it passes with none to spare (**not checked**).
- "issue 12 AC7" expects Labels beside the picker at 800 px and wider. View comes after it in the DOM, so this should hold (**not checked**).

## Interfaces

```ts
// src/lib/boxes.ts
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

/** Undefined when the scale cannot be highlighted. */
export function positionBoxes(selection: ScaleSelection, fretCount: number): BoxSet | undefined;

/** The box a click on `fret` would change to: none if `fret` is in `current` or in no box.
 *  Otherwise the one with the nearest middle, the lower on a tie. */
export function boxAtFret(boxes: readonly Box[], current: Box, fret: number): Box | undefined;

/** "Position 1, frets 5-8"; "Position 1, fret 0"; "Position 1". */
export function boxText(box: Box): string;

// src/lib/fretboardLayout.ts
export function fretAt(fraction: number, fretCount: number, orientation: Orientation): number | undefined;
/** Fractions of the drawing width, from <= to, covering the fret columns first..last. */
export function fretSpan(range: FretRange, fretCount: number, orientation: Orientation): { from: number; to: number };

// src/components/Fretboard.tsx, new optional props
box?: Box;
boxAt?: (fret: number) => Box | undefined;
onSelectBox?: (box: Box) => void;

// src/components/PillToggle.tsx
export function PillToggle<T extends string>(props: {
  caption: string;
  options: readonly { value: T; text: string }[];
  value: T;
  onChange: (value: T) => void;
});

// src/components/ViewToggle.tsx: caption "View", options "Full neck" and "One position"
export function ViewToggle(props: { value: ViewMode; onChange: (mode: ViewMode) => void });

// src/components/PositionControls.tsx
export function PositionControls(props: {
  box?: Box; // undefined in full-neck mode: empty status, no buttons
  lower?: Box; // undefined: button unavailable
  higher?: Box;
  onSelect: (box: Box) => void;
});

// src/components/PracticeView.tsx: props gain
viewMode: ViewMode;
onViewModeChange: (mode: ViewMode) => void;
```

## Dependencies added

None.

## Task graph

| ID | Task | Type | Depends on | Files | ACs |
|----|------|------|------------|-------|-----|
| T1 | Box, click and span functions with unit tests | claude-code | - | `src/lib/boxes.ts`, `src/lib/boxes.test.ts`, `src/lib/fretboardLayout.ts`, `src/lib/fretboardLayout.test.ts` | 3, 5, 6, 18, 20, 21 |
| T2 | View toggle, fading, position controls, state | claude-code | T1 | `src/components/{PillToggle,LabelToggle,ViewToggle,PositionControls,Fretboard,PracticeView}.tsx`, `src/components/{Fretboard,PracticeView}.test.tsx`, `src/App.tsx`, `src/App.test.tsx`, `src/app.css`, `e2e/labels.spec.ts` | 1-4, 6-13, 15, 16, 18, 19 |
| T3 | Early look | human | T2 | none | 1, 2, 8, 19 |
| T4 | Click, cursor and sideways scroll | claude-code | T3 | `src/components/Fretboard.tsx`, `src/components/Fretboard.test.tsx`, `src/components/PracticeView.tsx`, `src/components/PracticeView.test.tsx` | 14, 17, 20-22 |
| T5 | Browser tests | claude-code | T4 | `e2e/boxes.spec.ts` | 1-22 |
| T6 | Final try-out | human | T5 | none | 1, 2, 6-10, 12, 14-16, 19-22 |

```yaml
tasks:
  - id: T1
    type: claude-code
    depends_on: []
    files:
      - src/lib/boxes.ts
      - src/lib/boxes.test.ts
      - src/lib/fretboardLayout.ts
      - src/lib/fretboardLayout.test.ts
    summary: >
      positionBoxes, boxAtFret, boxText, fretAt and fretSpan. Unit tests: the AC1-AC6 tables
      (A and E minor pentatonic, A natural minor 17 dots, A blues 14 dots with Eb at 5/6 and
      2/4); E natural minor lowest position 1 at 11-15; all 12 scales x all tonics x frets 1-36
      for consecutive positions, no note lost and no repeated range; a harmonic minor or
      Locrian case where the anchor is not a scale note; a double-flat key; the three
      initial-box cases including no dots; click examples, tie, current box and uncovered
      fret; fretAt in both orientations, open area, on a wire, at the nut and in the margin.
  - id: T2
    type: claude-code
    depends_on: [T1]
    files:
      - src/components/PillToggle.tsx
      - src/components/LabelToggle.tsx
      - src/components/ViewToggle.tsx
      - src/components/PositionControls.tsx
      - src/components/Fretboard.tsx
      - src/components/Fretboard.test.tsx
      - src/components/PracticeView.tsx
      - src/components/PracticeView.test.tsx
      - src/App.tsx
      - src/App.test.tsx
      - src/app.css
      - e2e/labels.spec.ts
    summary: >
      View pill, faded dots, neck name, position controls below the neck, view mode in App and
      anchor in ScaleFretboard. Component tests for the buttons, the ends (aria-disabled, no
      action), an empty BoxSet, resets on scale and track change, the same box after a full-neck
      round trip, and no controls without a usable track. Add "View" to the radio tree
      expectation in labels.spec. Run verify.sh, then screenshot box mode at 360 and 1024 px.
  - id: T3
    type: human
    depends_on: [T2]
    files: []
    summary: >
      Run npm run dev, open http://localhost:5173/library, click "Slow blues in A", choose
      "A Minor pentatonic", click "One position", then "Higher position" and
      "Lower position". Judge the faded strength, the pill, and the place of the buttons below
      the neck, in a wide window and a narrow one.
  - id: T4
    type: claude-code
    depends_on: [T3]
    files:
      - src/components/Fretboard.tsx
      - src/components/Fretboard.test.tsx
      - src/components/PracticeView.tsx
      - src/components/PracticeView.test.tsx
    summary: >
      boxAt and onSelectBox, click and cursor handling, and the sideways scroll effect.
      Component tests stub getBoundingClientRect for click and hover in both orientations.
  - id: T5
    type: claude-code
    depends_on: [T4]
    files:
      - e2e/boxes.spec.ts
    summary: >
      Dev and built projects. Dots full and faded against expected sets for at least two keys
      and scales; 100 ms and no new request; buttons, ends and focus; reload, leave and return,
      other track; keyboard, focus outline and accessibility tree; one live region, changing
      once per box change; real mouse clicks and cursor, including fret 14 and fret 1, open
      area, numbers row, and a scrolled neck at 360 px; auto-scroll with scrollY unchanged; fit,
      contrast and unmoved neck at 360-1920 px; full-mode neck geometry equal to box mode.
      Left-handed mirroring, click and scroll through the Fretboard harness (dev only; the
      harness needs box props wired inside the page). Buttons at other fret counts are covered
      by unit tests only, since no user action reaches them.
  - id: T6
    type: human
    depends_on: [T5]
    files: []
    summary: >
      Undirected try-out. Optionally copy tracks/slow-blues.mp3 and .json to tracks/test-e.*
      and set the copy's key to {"tonic":"E","mode":"minor"} (git-ignored; delete afterwards).
      Run npm run dev, open http://localhost:5173/library, click "Slow blues in A", choose
      "A Minor pentatonic", click "One position". Click Higher and Lower to both ends. Return to
      position 1 by changing the scale away and back, then click the neck at fret 14 and at
      fret 1, and hover to watch the cursor. Switch to "Full neck" and back. Change scale, try
      "Degrees", go to Library and back through the top bar, open the E minor copy and look at
      where position 1 lands, reload. Use Tab, arrows, Space and Enter on the controls. Narrow
      to about 360 px and change box. If Narrator or NVDA is available, listen to a box change.
```

## Amendment 2026-12-29

Two changes the user chose when asked: "Keep the numbers and add the shape letter (1) and run the 200 test on it's own."

- **AC23:** `boxText` (`src/lib/boxes.ts`) gives "Position 1 (E shape), frets 5-8"; "Position 1 (E shape), fret 0"; "Position 1 (E shape)". The letter follows from the position: 1 E, 2 D, 3 C, 4 A, 5 G. The status text's `min-width` is widened if the longest text would move the buttons.
- **Timing test:** "issue 4: a folder of 200 tracks ... within 2 seconds" runs when no other browser test is running, on each build it runs on now. The 2 second limit is unchanged.

| ID | Task | Type | Depends on | Files | ACs |
|----|------|------|------------|-------|-----|
| T7 | Shape letter in the box text | claude-code | T5 | `src/lib/boxes.ts`, its tests, `src/components/*.test.tsx`, `src/app.css`, `e2e/boxes.spec.ts` | 2, 16, 20, 23 |
| T8 | Run the 200-track timing test on its own | claude-code | T7 | `playwright.config.ts`, `e2e/library.spec.ts` | none (issue 4 limit) |

```yaml
tasks:
  - id: T7
    type: claude-code
    depends_on: [T5]
    files:
      - src/lib/boxes.ts
      - src/lib/boxes.test.ts
      - src/components/Fretboard.test.tsx
      - src/components/PracticeView.test.tsx
      - src/app.css
      - e2e/boxes.spec.ts
    summary: >
      Add the CAGED shape letter to boxText and update the expected texts (AC23).
  - id: T8
    type: claude-code
    depends_on: [T7]
    files:
      - playwright.config.ts
      - e2e/library.spec.ts
    summary: >
      Run the 200-track timing test with no other browser test running, limit unchanged.
```

T6 (final try-out) now follows T8.

## Status: APPROVED
