# Issue 13: Full-neck vs. single-position (box) view toggle

Source: https://github.com/astonehal/OffTab/issues/13  |  Milestone: Phase 1: Core Fretboard & Scale Engine

## Summary (in our own words)

In the Practice view, let the player switch between seeing the scale over the whole neck and picking out one hand position (a "box") of it, with the other notes faded, and move from box to box with buttons or by clicking the neck. The root, scale and note labels do not change when switching.

**What a box is (recommended, open questions 1 and 2):**

- Every scale has five CAGED positions. Each has an **anchor**: a fret on string 6 (low E) that plays one of the five notes of the pentatonic on the same root.
  - Scales with a minor third (natural, harmonic and melodic minor, minor pentatonic, blues, Dorian, Phrygian, Locrian) use 1, b3, 4, 5, b7.
  - Scales with a major third (major, major pentatonic, Lydian, Mixolydian) use 1, 2, 3, 5, 6.
- Position 1 is anchored on the root; positions 2 to 5 follow upward.
- A box starts one fret below its anchor, `a`, and holds each pitch of the scale once, climbing from string to string. In standard tuning that is frets `a-1` to `a+3` on strings 6, 5, 4, 2 and 1, and `a-1` to `a+2` on string 3. Frets below 0 do not exist.
- The box's boundaries, as shown to the player, are the lowest and highest fret that has a dot in it.
- The positions repeat every 12 frets.

**Worked example, A minor pentatonic, 22 frets.** Position 1 is anchored at string 6 fret 5 and has 12 dots:

| String | 6 | 5 | 4 | 3 | 2 | 1 |
|---|---|---|---|---|---|---|
| Frets | 5, 8 | 5, 7 | 5, 7 | 5, 7 | 5, 8 | 5, 8 |

So it runs from fret 5 to fret 8. All the boxes that fit on the neck, from the nut upward:

| Position | 4 | 5 | 1 | 2 | 3 | 4 | 5 | 1 | 2 |
|---|---|---|---|---|---|---|---|---|---|
| Frets | 0-3 | 2-5 | 5-8 | 7-10 | 9-13 | 12-15 | 14-17 | 17-20 | 19-22 |

These are the five commonly taught minor pentatonic boxes.

## Overview cross-references

- Section 3, Phase 1: "Toggle: full neck view vs. single CAGED-style position/box" (this issue).
- Section 1: the goal is "improvisational fluency, not scale-shape memorization". A box view is shape-based, but it is listed in Phase 1 and full neck stays the default, so this is not treated as a conflict.
- Conflicts: none.

## Prerequisites

All are present on `main`.

- Fretboard SVG (#9): `src/components/Fretboard.tsx`, `src/lib/fretboardLayout.ts`.
- Scale highlighting (#10): `src/lib/fretboardNotes.ts`; position mapping (#7): `src/lib/theory/fretboard.ts`.
- Scale library (#6): `src/lib/theory/scale.ts`.
- Scale picker (#11) and label toggle (#12), composed in `src/components/PracticeView.tsx`.

## Acceptance criteria

In these criteria "box mode" is the single-position display, and "box", "anchor" and "position number" mean what the summary says. Examples use 22 frets.

1. Given a track that opened successfully, when the player switches the view from "Full neck" to "One position" or back, then within 100 ms the fretboard shows the current box's dots at full strength and the rest faded, or every dot of the scale at full strength, with no confirm button, reload or new request for the track. For A minor pentatonic, the first switch to box mode shows the 12 dots of position 1 at frets 5-8.
2. Given box mode, when the player chooses "Higher position" or "Lower position", then the next box up or down the neck is shown within 100 ms, and visible text gives its position number and frets (for example "Position 1, frets 5-8"). In A minor pentatonic, "Higher" from position 1 gives position 2 at frets 7-10, and "Lower" gives position 5 at frets 2-5.
3. Given any of the 12 scales and any root, when a box is shown, then its full-strength dots are exactly the scale's positions, as the mapping engine gives them, that fall inside the box rule for its anchor, and the frets in the text are the lowest and highest fret among those dots. No fret numbers for any key or scale are written into the code. Besides the pentatonic example:
   - A Natural minor position 1 has 17 dots at frets 4-8: string 6: 5, 7, 8; string 5: 5, 7, 8; string 4: 5, 7; string 3: 4, 5, 7; string 2: 5, 6, 8; string 1: 5, 7, 8.
   - A Blues position 1 has 14 dots at frets 4-8: the 12 pentatonic dots plus Eb at string 5 fret 6 and string 2 fret 4.
4. Given either mode, when the player switches to the other, then the root, the scale chosen in the picker and the label choice (note names or degrees) are unchanged, and root dots keep their shape and colour.
5. (added) Given any scale and root, when the player steps through box mode, then there are five position numbers, repeating in the order 1 to 5 up the neck, and every box that lies wholly between fret 0 and the last fret is reachable once. A minor pentatonic has the nine boxes in the summary table.
6. (added) Given a box that reaches fret 0, when it is shown, then its open-string notes have dots beyond the nut and its text starts at 0. E minor pentatonic position 1 is frets 0-3, and again at frets 12-15.
7. (added) Given the lowest or highest box, when it is shown, then "Lower position" or "Higher position" respectively is unavailable and choosing it does nothing. Keyboard focus is not lost when this happens.
8. (added) Given box mode, when it is shown, then dots outside the box are drawn faded (same place, shape and label, at 35% strength), while the whole neck, its markers and fret numbers stay as in full-neck mode, at the same size and position.
9. (added) Given box mode, when the player chooses another scale, then box mode stays on and the new scale's position 1 is shown, at its lowest occurrence that fits on the neck. The same applies when a track is opened.
10. (added) Given box mode, when the player switches to full neck and back without changing scale or track, then the same box is shown again.
11. (added) Given a first visit or a reload, when the Practice view shows a track, then full neck is on.
12. (added) Given box mode, when the player leaves Practice inside the app and returns, or opens another track, then box mode is still on.
13. (added) Given full-neck mode or no usable track (none selected, loading, failed, not found, broken or missing sidecar), when the Practice view is shown, then there are no position buttons or position text. With no usable track there is no view toggle either.
14. (added) Given a narrow window where the neck scrolls, when a box is shown or changed and is not wholly in view, then the neck scrolls sideways so that the whole box is visible. The page itself does not scroll.
15. (added) Given only a keyboard, when the player tabs through the controls, then the view toggle and both position buttons can be reached and operated, each with a visible focus outline; arrow keys switch the toggle.
16. (added) Given a screen reader, when it reaches the controls, then it hears a group named "View" with options "Full neck" and "One position" and which is selected, and buttons named "Lower position" and "Higher position". A change of box is announced once ("Position 2, frets 7-10"). In box mode the fretboard's name includes the position and frets.
17. (added) Given a left-handed fretboard, when a box is shown, then it is mirrored with the neck, and "Higher position" still means towards higher frets.
18. (added) Given fret counts from 1 to 36, when box mode is on, then the boxes offered follow AC5 for that count. If no box fits wholly (very short necks), the dots of position 1 that exist on the neck are at full strength, the rest faded, and both position buttons are unavailable.
19. (added) Given panel widths from 360 to 1920 px, when the controls are shown, then they fit inside the panel (wrapping if needed), their text has a contrast of at least 4.5:1, and changing box does not move the neck up or down. Full-strength dot labels keep the 4.5:1 contrast; faded ones need not.
20. (added, user) Given box mode, when the player clicks a fret column of the neck (or the open-string area beyond the nut) that is not within the current box, then within 100 ms the box containing that fret is shown, with the same text and announcement as for the buttons. In A minor pentatonic on position 1, clicking fret 14 shows position 4 at frets 12-15, and clicking fret 1 shows position 4 at frets 0-3.
21. (added) Given a clicked fret that lies in two boxes, when neither is the current one, then the box whose middle is nearest that fret is shown, and on a tie the lower one. Clicking a fret within the current box, a fret in no box, or the neck in full-neck mode changes nothing.
22. (added) Given box mode and a mouse, when the pointer is over a fret where a click would change the box, then it shows as a pointer. Clicking is a shortcut only: every box stays reachable with the position buttons.

## Out of scope

- Other position systems (three notes per string, one box per scale degree) or choosing between systems.
- Fingering numbers, playing order or highlighting chord shapes inside a box.
- Zooming or cropping the neck to the box.
- Clicking the neck in full-neck mode to enter box mode, or custom keyboard shortcuts (milestone 6).
- Other tunings or capo.
- Saving the view or position in storage, the URL or the sidecar.

## Amendment 2026-12-29

After seeing that the C shape is position 3, the user was offered three numberings and chose: "Keep the numbers and add the shape letter (1)". This replaces the position text given in AC2, AC16 and AC20, which now includes the shape.

23. (added, user) Given box mode, when a box is shown, then its text, the announcement and the fretboard's name give the CAGED shape letter after the position number, as in "Position 1 (E shape), frets 5-8". Position 1 is the E shape, 2 the D shape, 3 the C shape, 4 the A shape and 5 the G shape, for every scale and root.

Clarification of AC5, from the design gate ("Keep strict"): a box that would need a scale note below an open string is not offered. In E natural minor, position 1 therefore first appears at frets 11-15, not at the nut.

## Open questions

Settled by the user at the first gate (2026-12-29): five CAGED positions for every scale; a box starts one fret below its anchor and shows each pitch once; only whole boxes, with the buttons stopping at each end; box mode opens at position 1 and returns there on a scale or track change; the view choice is kept until reload; a two-part pill beside the label toggle with Lower and Higher buttons. Changed by the user: notes outside the box are faded, not hidden; clicking the neck changes box.

1. Should faded dots be drawn at 35% strength and keep their labels (AC8)? Recommended: yes. They stay readable without competing with the box.
2. Where neighbouring boxes overlap, should a click go by fret alone and pick the box whose middle is nearest (AC21)? Recommended: yes. In A minor pentatonic, clicking fret 14 gives position 4 (12-15) rather than 5 (14-17).
3. Should clicking do nothing in full-neck mode (AC21)? Recommended: yes. The view then only changes with the "View" control.

## Status: APPROVED
