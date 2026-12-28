# Issue 9: Design

## Architecture notes

| Module | Change |
|---|---|
| `src/lib/fretboardLayout.ts` (new) | Pure geometry, markers and fret-count validation. No React, no DOM. |
| `src/lib/theory/fretboard.ts` | Export the existing `HIGHEST_FRET` (36) so the limit is defined once. No behaviour change. |
| `src/components/Fretboard.tsx` (new) | Draws the SVG from the layout functions. No state, effects, refs or handlers. |
| `src/components/PracticeView.tsx` | Renders `<Fretboard />` in the success branch of `TrackDetails`, between the `dl` and "Playback comes later." |
| `src/app.css` | Scroll box, neck and part colours. |

**Data flow.** The props `fretCount` and `orientation` go to the pure functions, which produce SVG elements. There is no state. AC5 follows from the placement: the loading, error, not-found and invalid-sidecar branches of `PracticeView.tsx` never reach the success branch.

**Drawing.** The `<svg width="100%" height="200">` has no `viewBox`.

- Horizontal positions are percentages of the width. Vertical positions, radii and thicknesses are pixels.
- The browser re-lays it out on resize, so circles stay round and lines keep their weight. There is no measuring, `ResizeObserver` or listener, so nothing needs releasing and StrictMode has nothing to double up.
- A margin of 1% of the width at each end (6.4 px at the 640 px minimum) keeps the 8 px nut and the last fret wire unclipped.

```
div.fretboard-scroll (overflow-x: auto; "direction: rtl" when left-handed)
  svg.fretboard (role="img", aria-label; min-width 640px; direction: ltr)
    rect.fretboard-neck        full width and height
    line.fretboard-wire    x n frets 1..n, y 10..190
    rect.fretboard-nut         8 x 180 px at y 10, centred on fret position 0 by transform="translate(-4 0)"
    line.fretboard-string  x 6 from the nut to the last wire
    circle.fretboard-marker    r = 6
```

Do not add an SVG `<title>`. It would show a tooltip on hover, against AC4.

**Vertical layout.** String `s` is at `y = 20 + (s - 1) * 32`, so 20 to 180. A single dot is at y 100, between strings 3 and 4. A double dot is at y 68 and y 132. String widths from string 1 to 6 are 1, 1.5, 2, 2.5, 3 and 3.5 px. Fret wires are 2 px and the nut is 8 px.

**Colours** (contrast against the neck `#241c19`, calculated):

| Part | Colour | Contrast |
|---|---|---|
| Strings | `#cfc6b8` | 9.9:1 |
| Fret wires | `#8a8292` | 4.5:1 |
| Nut | `#f4f0ea` | 14.7:1 |
| Markers | `#a89fae` | 6.6:1 |

Markers are deliberately not amber, which leaves the accent colour free for the notes of #10.

**Browser behaviour.** The designer ran a static mock of this structure, with the current `app.css`, in Playwright's Chromium at viewport widths of 1920, 1024, 640 and 360 px, including resizing from wide to narrow.

- The SVG was 926 px wide in the panel at 1920 and 1024, and 640 px at 640 and 360. It was 200 px tall throughout, and the page did not scroll sideways.
- With `direction: rtl` on the scroll box, a left-handed neck started with the nut visible and kept it visible after narrowing. No scroll effect is needed.
- The scroll box, with no `tabindex`, took keyboard focus and scrolled with the arrow keys only when it overflowed.
- The accessibility tree held one `image` with the label and none of the shapes.
- Sizing a nested `<svg>` with CSS `calc()` did not work there (the last wire was clipped), which is why the margin is a percentage.

Not checked: Edge, the look of a visible Windows scrollbar, and device pixel ratios other than 1.

## Interfaces

```ts
// src/lib/fretboardLayout.ts
export type Orientation = 'right-handed' | 'left-handed';

export const NECK_HEIGHT = 200;
export const DEFAULT_FRET_COUNT: number; // DEFAULT_FRET_RANGE.last (22)
export const STRING_COUNT: number;       // STANDARD_TUNING.length (6)

/** Undefined when fretCount is a whole number from 1 to HIGHEST_FRET, else the message to show. */
export function fretCountProblem(fretCount: number): string | undefined;

/** Horizontal positions are fractions 0..1 of the drawing width, already mirrored. */
export function wireX(fret: number, fretCount: number, orientation: Orientation): number; // 0 = nut
export function fretCentreX(fret: number, fretCount: number, orientation: Orientation): number; // fret 1..fretCount

/** Pixels from the top. String 1 is high E. */
export function stringY(string: number): number;
export function stringWidth(string: number): number;

/** One entry per dot, so a double-dot fret appears twice. */
export function markers(fretCount: number): { fret: number; y: number }[];
```

```ts
// src/components/Fretboard.tsx
export function Fretboard(props: { fretCount?: number; orientation?: Orientation }): JSX.Element;
// defaults: DEFAULT_FRET_COUNT, 'right-handed'
```

- **Positions.** `wireX(f) = u` for right-handed and `1 - u` for left-handed, where `u = 0.01 + 0.98 * f / fretCount`. `fretCentreX(f)` is the midpoint of `wireX(f - 1)` and `wireX(f)`.
- **Markers.** With `r = fret % 12`, a single dot if `r` is 3, 5, 7 or 9, and a double dot if `r` is 0 and `fret > 0`, for frets up to `fretCount`.
- **Invalid count.** The component returns `<p className="message">` instead of the neck, for example "Cannot draw a fretboard with 37 frets. Use a whole number from 1 to 36." It does not throw.
- **Accessible name.** "Guitar fretboard, 6 strings, 22 frets, right-handed", with "1 fret" in the singular.
- **For #10.** A `FretPosition` from `findPositions` maps to `cx = fretCentreX(p.fret, ...)` and `cy = stringY(p.string)`, drawn as more children of the same SVG. Open strings (fret 0) need space beyond the nut, which #10 adds to these functions. Fret spaces at 640 px are about 29 px at 22 frets and 17 px at 36, which limits the size of note dots.
- **For #13.** A first fret above the nut would be a new parameter. Nothing is added for it now.

## Dependencies added

None.

## Choices

1. **Sizing:** percentage coordinates (recommended). Measuring with `ResizeObserver` gives exact pixel margins but adds state and cleanup. A stretched `viewBox` distorts the dots.
2. **Keyboard scrolling:** rely on Chromium's automatic focus for overflowing scroll boxes (recommended). `tabIndex={0}` would leave a tab stop even when there is nothing to scroll.
3. **Left-handed starting position:** CSS `direction: rtl` (recommended). The alternative is an effect that sets `scrollLeft` and has to react to resizing.
4. **Colours:** the dark brown neck and the table above (recommended). T3 is the point to change them.
5. **Testing left-handed and other fret counts in a real browser:** a small harness in `e2e/`, served by the dev server only (recommended), since the app has no controls for them. No app code changes for it.

## Task graph

| ID | Task | Type | Depends on | Files | ACs |
|----|------|------|------------|-------|-----|
| T1 | Layout functions and unit tests | claude-code | none | `src/lib/fretboardLayout.ts`, `src/lib/fretboardLayout.test.ts`, `src/lib/theory/fretboard.ts` | 1, 2, 7, 8, 9 |
| T2 | Component, styles, Practice view, component tests | claude-code | T1 | `src/components/Fretboard.tsx`, `src/components/Fretboard.test.tsx`, `src/components/PracticeView.tsx`, `src/components/PracticeView.test.tsx`, `src/app.css` | 1-5, 7-10 |
| T3 | Short look at the neck | human | T2 | none | 1, 11 |
| T4 | Browser tests | claude-code | T3 | `e2e/fretboard.spec.ts`, `e2e/fretboardHarness.tsx` | 3-7, 10, 11 |
| T5 | README mentions the fretboard | claude-code | T3 | `README.md` | none (docs) |
| T6 | Undirected try-out | human | T4, T5 | none | 1, 3-6, 9, 11 |

```yaml
tasks:
  - id: T1
    type: claude-code
    depends_on: []
    files: [src/lib/fretboardLayout.ts, src/lib/fretboardLayout.test.ts, src/lib/theory/fretboard.ts]
    summary: >
      Pure layout functions as in Interfaces; export HIGHEST_FRET. Unit tests cover counts 1, 12,
      22, 24 and 36; invalid 0, -1, 1.5, 37 and NaN; marker frets and heights; mirroring; equal fret
      spaces; string widths strictly rising and at least 1.
  - id: T2
    type: claude-code
    depends_on: [T1]
    files: [src/components/Fretboard.tsx, src/components/Fretboard.test.tsx, src/components/PracticeView.tsx, src/components/PracticeView.test.tsx, src/app.css]
    summary: >
      Fretboard component and CSS; show it in TrackDetails on success. CSS: the scroll box has
      align-self stretch, margin-top 1.25rem, overflow-x auto, a focus-visible outline like the
      buttons' and direction rtl when left-handed; the svg is display block, min-width 640px,
      direction ltr. Tests cover defaults and props, element counts, role and name, the invalid
      message, no controls or text, unchanged markup after click and hover, and that PracticeView
      shows the image only for an opened track.
  - id: T3
    type: human
    depends_on: [T2]
    files: []
    summary: >
      Open /practice?track=slow-blues.mp3 (setup under T6) at full width and in a narrow window,
      and say whether the neck, colours, dots and string thicknesses look right.
  - id: T4
    type: claude-code
    depends_on: [T3]
    files: [e2e/fretboard.spec.ts, e2e/fretboardHarness.tsx]
    summary: >
      Fail on console errors, as the other specs do. In both projects, open a generated track and
      at 360, 640, 1024 and 1920 px check width, height, round equal dots, equal thicknesses and
      fret spaces, nothing clipped, no page sideways scroll, nut visible, resize without reload,
      keyboard scrolling, the accessibility snapshot and computed-colour contrast of 3:1 or more.
      In chromium-dev only, import the harness in the page to mount left-handed, 1, 24, 36 and an
      invalid count inside .panel-body. The harness import is not checked yet.
  - id: T5
    type: claude-code
    depends_on: [T3]
    files: [README.md]
    summary: Say that the Practice view shows a fretboard below the key and tempo.
  - id: T6
    type: human
    depends_on: [T4, T5]
    files: []
    summary: Try the fretboard freely in the browser; steps below.
```

### T6 steps (T3 uses the same setup)

1. `tracks/` is git-ignored and currently holds no files. If you have no track of your own there, run this in PowerShell from the repo root. The audio file is an empty placeholder, which is enough because nothing plays it yet.
   ```powershell
   Copy-Item examples\slow-blues.json tracks\
   New-Item -ItemType File tracks\slow-blues.mp3
   ```
2. Run `npm run dev` and open `http://localhost:5173/library`.
3. Click the "Slow blues in A" row. This opens `/practice?track=slow-blues.mp3`.
4. Look at the neck below Key and Tempo. Drag the window from wide to very narrow and back, and scroll the neck when it is narrow. Click and hover on it, and try Tab and the arrow keys.
5. Say anything that looks or feels wrong. Left-handed and other fret counts cannot be reached in the app and are covered by tests only.

## Status: APPROVED
