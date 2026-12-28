# Issue 9: Fretboard SVG/canvas component (static render)

Source: https://github.com/astonehal/OffTab/issues/9  |  Milestone: Phase 1: Core Fretboard & Scale Engine

## Summary (in our own words)

Draw a guitar neck as a static picture: nut, 6 strings, frets and position markers. The number of frets and the orientation can be set by whatever uses the component. It stays sharp and undistorted as the window width changes. It shows no notes and does not react to input. So that it can be tried, it appears in the Practice view.

## Overview cross-references

- Section 3, Phase 1: "Fretboard SVG/canvas component with highlighted scale notes". This issue draws the neck only; the highlighting is #10.
- Section 2 and section 1: local web app with SVG/canvas rendering. This is already decided (web app).
- Conflicts: none.

## Prerequisites

- App shell and routes (#2): exist.
- Practice view showing a loaded track's name, key and tempo (`src/components/PracticeView.tsx`): exists.
- Dark theme with amber accent (`src/app.css`): exists.
- String numbering 1 (high E) to 6 (low E), and frets 0 to 22 by default, up to 36 (#7): decided. This issue needs no note data.
- Fretboard component: none yet.
- Nothing is missing.

## Acceptance criteria

In these criteria the "fret count" is the number of the last fret drawn, counted from the nut. "Right-handed" means the nut is on the left.

1. Given the default settings, when the fretboard is shown, then it has:
   - a neck running horizontally, with a nut visibly thicker than the fret wires;
   - 6 strings running the length of the neck;
   - 22 fret wires after the nut;
   - a single dot at frets 3, 5, 7, 9, 15, 17, 19 and 21, and a double dot at fret 12.

   Each marker is halfway between the fret wires that bound its fret. A single dot is centred between strings 3 and 4. A double dot has one dot between strings 2 and 3 and one between strings 4 and 5.
2. Given the component, when it is given a fret count and an orientation, then it draws them:
   - a fret count of 12 gives 12 fret wires after the nut and no markers beyond fret 12;
   - "right-handed" puts the nut on the left and fret numbers rise to the right;
   - "left-handed" puts the nut on the right and mirrors the frets and markers;
   - in both, string 1 (high E) is at the top and string 6 (low E) at the bottom;
   - with neither given, it draws 22 frets, right-handed.
3. Given viewport widths of 360, 640, 1024 and 1920 px, when the fretboard is shown, then it is a vector graphic (SVG), and:
   - it fills the width available in the Practice panel (within 2 px), but is never narrower than 640 px;
   - its height is 200 px (within 1 px) at every width;
   - every marker is a circle (width and height within 0.5 px of each other) of the same size at every width;
   - the thickness of each string, fret wire and the nut is the same at every width (within 0.5 px), and at least 1 px;
   - the fret spaces are equal to each other (within 1 px);
   - nothing is clipped, including the outer strings, the nut and the last fret wire.

   When the window is resized, the drawing follows without a reload.
4. Given the fretboard, when it is shown, then it needs no note, scale or key input and displays no note names or highlights. Clicking or hovering over it changes nothing, and it has no controls.
5. (added) Given a track that opened successfully, when the Practice view is shown, then the fretboard appears below the key and tempo, at the default settings. With no track, while loading, or when the track is missing or cannot be opened, no fretboard appears.
6. (added) Given the fretboard is wider than the space available, when it is shown, then it scrolls sideways inside its own box and the page itself does not scroll sideways. It starts scrolled so that the nut is visible, in either orientation.
7. (added) Given fret counts of 1, 24 and 36, when the fretboard is drawn, then it shows that many fret wires after the nut, with markers only up to that fret. The standard pattern continues above fret 22: a double dot at 24, single dots at 27, 29, 31 and 33, and a double dot at 36.
8. (added) Given a fret count of 0, a negative or fractional number, or a number above 36, when the component is drawn, then no fretboard is drawn, a short message names the bad value, and the rest of the view still works.
9. (added) Given the 6 strings, when they are compared, then each is thicker than the one above it, from string 1 (thinnest) to string 6 (thickest).
10. (added) Given a screen reader, when it reaches the fretboard, then it hears one image with a name giving the string count, fret count and handedness (for example "Guitar fretboard, 6 strings, 22 frets, right-handed"), and none of the separate shapes. The image itself takes no keyboard focus; only its scroll box may, so that it can be scrolled by keyboard.
11. (added) Given the dark theme, when the fretboard is shown, then the strings, fret wires, nut and markers each have a contrast of at least 3:1 against the neck behind them.

## Out of scope

- Highlighting scale notes and telling root notes apart (#10), including any space or markers for open-string notes.
- The scale picker (#11) and the note-name / scale-degree toggle (#12).
- The box or position view, and drawing a neck that starts above the nut (#13).
- General visual polish (#42).
- Any on-screen control or saved setting for fret count or handedness.
- Vertical (chord-chart) layout, or flipping the string order.
- Fret numbers, string names, other tunings, other string counts and capo.

## Open questions

1. Should "orientation" mean handedness only: right-handed (default, nut on the left) or left-handed (mirrored, nut on the right), always horizontal with high E on top as in tab (AC2)? Recommended: yes. A vertical layout or a flipped string order can be added later if wanted.
2. Should the fretboard appear in the Practice view, below the key and tempo of a successfully opened track, with no on-screen controls, so that left-handed and other fret counts are checked by tests only (AC5)? Recommended: yes. You can try the default neck in the app, and it is where #10 will need it.
3. Should the fret count default to 22 and accept whole numbers from 1 to 36, showing a message instead of a neck for anything else (AC2, AC7, AC8)? Recommended: yes. This matches the default and upper limit from #7; 0 would be a neck with no frets.
4. Should "standard fret markers" mean dots at 3, 5, 7, 9, 12 (double), 15, 17, 19, 21, then 24 (double), 27, 29, 31, 33 and 36 (double) (AC1, AC7)? Recommended: yes.
5. Should "crisp, without distortion at multiple widths" mean a vector graphic with a fixed 200 px height, where only the fret spacing changes with width, checked at viewports of 360, 640, 1024 and 1920 px (AC3)? Recommended: yes. Dots stay round and lines keep their weight at any fret count.
6. Should the neck stop shrinking at 640 px wide and scroll sideways below that (AC3, AC6)? Recommended: yes. It keeps the frets far enough apart for the note dots of #10.
7. Should all frets be equally wide, rather than narrowing towards the body as on a real guitar (AC3)? Recommended: yes. High frets stay readable once notes are drawn on them.
8. Should strings get thicker from high E to low E (AC9)? Recommended: yes. It shows at a glance which way up the neck is.

## Status: APPROVED
