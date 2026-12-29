# Issue 11: Design

## Architecture notes

A native `<select>` replaces the "Scale: ..." line in `src/components/PracticeView.tsx`. The theory code (`key.ts`, `scale.ts`), `highlightScale` and `Fretboard.tsx` do not change. `Fretboard` already redraws its dots and accessible name from its `selection` prop.

**Components**

- `src/components/ScalePicker.tsx` (new): presentational and controlled. A visible "Scale" `<label>` and a `<select>`, with `<optgroup label="Diatonic">` then `<optgroup label="Idiomatic">`. Each option's value is the scale id, its text `${formatNote(root)} ${scale.name}`. Filtering by `mark` keeps the order `scalesForKey` returns, because diatonic scales already come first.
- `ScaleFretboard` (new, inside `PracticeView.tsx`): holds the chosen scale id and renders the picker, then `Fretboard`. Hooks cannot follow the early return in `TrackDetails`, so the state needs its own component.
- `TrackDetails`: keeps the key, tempo and messages, and renders `ScaleFretboard` where the "Scale:" line and `Fretboard` are now.

**State and data flow**

The only new state is `useState(keyScales.scales[0].scale.id)` in `ScaleFretboard`. The first entry is Major for a major key and Natural minor for a minor key. A change sets the id, the matching scale becomes `selection`, and `Fretboard` redraws in the same React update. Nothing is stored, put in the URL or fetched again, because `useTrackListing` sits above this state.

**Reset on a track change (AC6, AC7)**

`ScaleFretboard` must be keyed by the track: `<ScaleFretboard key={track.path} ... />`. Without the key the choice can carry over:

- `SelectedTrack` is the same component instance when only `?track=` changes.
- `useTrackListing` is keyed by folder, so for two tracks in the same folder the listing stays `ok` and `TrackDetails` stays mounted.
- A user can reach this by jumping two entries with the browser's Back history menu (Practice A, Library, Practice B, then straight back to A).

`track.path` includes the folder and file extension, so it differs for every track. The remount also returns the neck's scroll position to the start for the new track. A scale change does not change the key, so the neck stays mounted then.

Leaving Practice unmounts the view and a reload starts the app again. Both give the default, and the sidecar is read again, so an edited key gives its new list.

**States with no usable track (AC4, AC5)**

No track, loading, request error, not found and bad sidecar all return before `ScaleFretboard`, so no extra code is needed. If `scalesForKey` fails (a validated sidecar should not allow it), keep today's behaviour: a plain `<Fretboard />` and no picker.

**Layout and look (AC11, AC12)**

- The label sits beside the control, in a wrapping flex row (`.scale-picker`: centred, `flex-wrap: wrap`, gap, top margin), so at narrow widths the label goes above the control.
- The list is the browser's own, not `appearance: base-select`.
- The `select` uses `font: inherit`, `max-width: 100%`, `color: var(--text)`, `background: var(--bg)` and a `var(--border)` edge. `color-scheme: dark` is already set.
- Add `select:focus-visible` to the existing focus outline rule.
- The control's width comes from the longest option, so it did not change between selections in the probe. Its height is fixed, so the neck does not move vertically.
- The other thing that could shift the neck is `Fretboard`'s "Cannot show ..." message. All 221 offered tonic, mode and scale combinations were run through `scaleNotes`, and all spell.

**No resources to release.** No listeners, timers or effects are added, so StrictMode needs nothing special.

**Browser behaviour, run in Chromium 161.0.8219.4 on Windows** (automated keys, headless and headed, on a probe page rather than the app)

| Case | Observed |
|---|---|
| Closed, focused: arrows, Home, End, PageUp, PageDown | The value changes at once and `input` and `change` fire. No wrap at the ends. Crosses group boundaries. |
| Closed, typing a letter | Moves through matching options. All options start with the tonic, so typing the tonic letter steps through the list. |
| Space, Enter, Alt+Down, F4 | Opens the list. Arrows move the highlight without changing the value. Enter commits. |
| Escape in the open list after an arrow | **Commits the highlighted option rather than cancelling.** Not checked with a physical keyboard; in the try-out. |
| Focus | Stays on the select; `:focus-visible` matches after Tab. |
| Accessibility tree | `combobox "Scale"` with the selected text as its value; `group "Diatonic"` and `group "Idiomatic"` contain the options. |

So the fretboard follows every change of value (AC9). It does not preview while the list is open.

**Not checked, for Phase 4 or the try-out**

- What a real screen reader speaks, including group names (AC10).
- The look of the open list, which is a separate popup that page screenshots do not include.
- Fit at 360 px in the running app. The probe control was 229 px wide without custom padding, against about 262 px of panel content (computed).
- Whether Chrome restores an old select value on reload or on Back from another site. The AC7 browser test covers reload. Add `autoComplete="off"` only if a test shows restoration.
- The 100 ms limit (AC2) and the scroll position (AC11) in the running app.

**Existing tests that change**

- `PracticeView.test.tsx`: the "issue 10 AC15" test that expects "Scale: ..." becomes a picker test.
- `e2e/highlight.spec.ts`: the "Scale: ..." assertions use the picker's selected option (`getByRole('combobox', { name: 'Scale' }).locator('option:checked')`). The check that the line sits above the neck measures the select.
- `e2e/fretboard.spec.ts`: the select adds one Tab stop. From reading the specs, their Tab walks still pass.

## Interfaces

```tsx
// src/components/ScalePicker.tsx
export function ScalePicker(props: {
  root: Note;
  scales: readonly KeyScale[];
  value: string; // ScaleDefinition.id
  onChange: (scaleId: string) => void;
}); // return type inferred, as elsewhere in the project

// src/components/PracticeView.tsx, not exported
function ScaleFretboard(props: { keyScales: KeyScales });
// rendered with key={track.path}
```

#12 and #13 can add their own state in `ScaleFretboard`, beside the selection. Nothing is added for them now.

## Dependencies added

None.

## Task graph

| ID | Task | Type | Depends on | Files | ACs |
|----|------|------|------------|-------|-----|
| T1 | Picker, state, styles and unit tests; update the old "Scale:" assertions; screenshots as the early look | claude-code | - | `src/components/ScalePicker.tsx`, `src/components/PracticeView.tsx`, `src/components/PracticeView.test.tsx`, `src/app.css`, `e2e/highlight.spec.ts` | 1-10, 12 |
| T2 | Browser spec for the picker | claude-code | T1 | `e2e/picker.spec.ts` | 1-12 |
| T3 | Try-out in the browser | human | T2 | none | 2, 6, 8, 9, 10, 11, 12 |

**T1 unit tests**

- Exact option lists, order and group labels for C major and A minor.
- The default and its highlight.
- A change updates the fretboard's name without another request.
- No combobox in each state with no usable track; after "Try again", the default appears.
- Reset across two tracks in the same folder with the same key, switched by `history` plus `popstate` without unmounting. This test must fail if `key={track.path}` is removed.

**Early look:** run `highlight.spec.ts` and open its 360 px and 1024 px screenshots before starting T2. Show them to the user if the layout looks doubtful.

**T2** (dev and built projects)

- AC2: dots match the chosen scale for two keys, within 100 ms, with no new track request.
- AC6 and AC7: Library, Back and Forward, `history.go(-2)`, reload, and an edited sidecar key.
- AC9: keyboard only, with the focus outline and focus staying on the picker.
- AC10: the accessibility tree.
- AC11: at 360 px, scroll the neck, change scale, compare `scrollLeft` and the neck's top; left-handed too if the harness can drive the picker, otherwise say it is not covered.
- AC12: widths 360 to 1920 with "C# Natural minor (Aeolian)": no page overflow, the control inside the panel, unclipped, above the neck, and measured contrast.

**T3 route and clicks**

1. For the track change and longest name, add a second track: copy `tracks/slow-blues.mp3` to `tracks/test-minor.mp3` and `tracks/slow-blues.json` to `tracks/test-minor.json`; in the copy set the title to "Test minor" and the key to `{ "tonic": "C#", "mode": "minor" }`. `tracks/` is git-ignored.
2. Run `npm run dev` and open `http://localhost:5173/library`.
3. Click "Slow blues in A". The picker shows "A Major". Open it, look at the two groups and the dark list, and choose "A Blues".
4. Narrow the window to about 360 px, scroll the neck sideways and change the scale. The neck should not jump.
5. Click "Library" in the top bar, then "Test minor". It shows "C# Natural minor (Aeolian)" in full.
6. Hold the browser's Back button and pick the Slow blues Practice entry. It shows "A Major".
7. Press F5, then Tab to the picker. Use the arrows, then Space or Enter to open it. Arrow to another option, press Escape, and say whether what happens is acceptable.
8. If Narrator or NVDA is available, listen to the picker's name, value and groups.
9. Delete the two test files afterwards.

```yaml
tasks:
  - id: T1
    type: claude-code
    depends_on: []
    files:
      - src/components/ScalePicker.tsx
      - src/components/PracticeView.tsx
      - src/components/PracticeView.test.tsx
      - src/app.css
      - e2e/highlight.spec.ts
    summary: Scale picker replacing the Scale line, state keyed by track path, styles, unit tests, updated old assertions, screenshots as an early look.
  - id: T2
    type: claude-code
    depends_on: [T1]
    files:
      - e2e/picker.spec.ts
    summary: Browser tests for the picker against the dev server and built app.
  - id: T3
    type: human
    depends_on: [T2]
    files: []
    summary: Try the picker from http://localhost:5173/library following the listed clicks, and judge looks, keyboard feel and screen reader speech.
```

## Status: APPROVED
