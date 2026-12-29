# Issue 12: Note-name vs. scale-degree toggle

Source: https://github.com/astonehal/OffTab/issues/12  |  Milestone: Phase 1: Core Fretboard & Scale Engine

## Summary (in our own words)

In the Practice view, let the player choose what the dots on the fretboard say: the note's name (A, C#) or its degree in the scale (1, b3, 5, b7). Only the labels change. The dots, their shapes and the root marking stay as they are.

## Overview cross-references

- Section 3, Phase 1: "Toggle: absolute note names vs. scale degrees (b3, 5, b7, etc.)" (this issue).
- Section 3, Phase 1: the box view toggle (#13) is separate.
- Conflicts: none.

## Prerequisites

All are present on this branch.

- Degree labels for all 12 scales, relative to major, root `1` (#6): `src/lib/theory/scale.ts`.
- Each dot carries `noteIndex`, its place in the scale's degrees (#10): `src/lib/fretboardNotes.ts`.
- Fretboard positions (#7) and scales for a key (#8): `src/lib/theory/fretboard.ts`, `src/lib/theory/key.ts`.
- SVG neck with note-name dots, 22 px dots and 10 px labels (#9, #10): `src/components/Fretboard.tsx`, `src/app.css`.
- Scale picker in the Practice view (#11): `src/components/ScalePicker.tsx`, `src/components/PracticeView.tsx`.

## Acceptance criteria

In these criteria "degree labels" are the scale definition's own labels, and the "toggle" is the control that chooses between note names and degrees.

1. Given a track that opened successfully, when the player switches the toggle, then within 100 ms every dot's label changes from note name to scale degree, or back, with no confirm button, page reload or new request for the track. The dots' positions, shapes and colours and the chosen scale do not change. For C Major, the C, D, E, F, G, A, B dots read 1, 2, 3, 4, 5, 6, 7.
2. Given degree labels are on, when a scale is shown, then each dot reads the degree of its note relative to the major scale on the track's tonic, written with `b` or `#`, and every root dot reads `1`. For example, A Minor pentatonic reads A `1`, C `b3`, D `4`, E `5`, G `b7`; C Blues has a `b5`; C Lydian has a `#4`; and Eb Major reads 1 to 7 with no accidentals.
3. Given degree labels are on, when the player selects another scale, or a track with another key is shown, then degree labels stay on, the toggle shows it, and the dots read the degrees of the new scale and root. The same holds for note names.
4. Given fret counts from 1 to 36, panel widths from 360 to 1920 px and either orientation, when dots are shown in either mode, then each label is at least 10 px in font size, lies wholly inside its 22 px dot (within 1 px), is not clipped, overlapped or mirrored, and has a contrast of at least 4.5:1 against the dot.
5. (added) Given a first visit or a reload, when the Practice view shows a track, then note names are on.
6. (added) Given degree labels are on, when the player leaves Practice inside the app and returns, or passes through a state with no usable track and then opens a usable one, then degree labels are still on.
7. (added) Given a track that opened successfully, when the Practice view is shown, then the toggle is a pair of options named "Note names" and "Degrees", in a group named "Labels", above the fretboard beside the scale picker, with the current option visibly marked by more than colour. It fits inside the panel at widths from 360 to 1920 px, and its text has a contrast of at least 4.5:1.
8. (added) Given no usable track (none selected, loading, failed, not found, or a broken or missing sidecar), when the Practice view is shown, then there is no toggle and the existing message for that state is shown.
9. (added) Given only a keyboard, when the player tabs to the toggle, then the focused option has a visible focus outline, the arrow keys switch between the two, the fretboard follows and focus stays on the toggle.
10. (added) Given a screen reader, when it reaches the toggle, then it hears the group name "Labels", the option name and whether it is selected. The fretboard is still one image whose name lists what the dots show: in degree mode, for example, "..., showing A Minor pentatonic degrees: 1, b3, 4, 5, b7; root A".
11. (added) Given a neck that has been scrolled sideways, when the toggle is switched, then the scroll position stays where it was and the neck does not move up or down.

## Out of scope

- Changing labels anywhere else: scale picker options, key text and fret numbers stay as they are.
- Showing name and degree together, hiding labels, or interval names (m3, P5).
- Marking or colouring degrees other than the root.
- Saving the choice in browser storage, the URL or the sidecar (open question 2).
- Choosing a root other than the track's tonic.
- The box or single-position view (#13).
- A custom keyboard shortcut (milestone 6).

Note: the library's degree labels use at most one `b` or `#` and do not depend on how the root is spelled, so double sharps and flats can appear in note names but never in degrees.

## Open questions

1. Should the choice be kept across scale changes, track changes and leaving and returning to Practice (AC3, AC6)? Recommended: yes. It is a viewing preference rather than a choice about one track, unlike the scale picker, which resets.
2. Should a reload go back to note names, with nothing saved (AC5)? Recommended: yes. Nothing else in Practice is saved yet, and it needs no storage. The cost is switching again after each reload. As with the picker, browser Back from another site restores the page as left, choice included.
3. Should note names be the default (AC5)? Recommended: yes. It is what the fretboard shows today.
4. Should the toggle be two visible options, "Note names" and "Degrees", rather than a checkbox or a dropdown (AC7, AC9)? Recommended: yes. Both modes can be read at a glance and switched in one click.
5. Should "legible" mean labels of at least 10 px, inside the 22 px dot with 1 px tolerance, at 4.5:1 contrast, for 1 to 36 frets and panel widths from 360 to 1920 px, keeping the current SVG height and minimum neck width (AC4)? Recommended: yes. These are the sizes and contrast already used in #10 and #11.
6. Should the fretboard's screen reader name list degrees instead of note names while degrees are on, still naming the root by letter (AC10)? Recommended: yes. It then matches what is on screen.
7. Should degrees be written with plain `b` and `#`, as the library and note names already are, rather than the music symbols (AC2)? Recommended: yes. It matches the issue's examples and the rest of the app.

## Status: APPROVED
