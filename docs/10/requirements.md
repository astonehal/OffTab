# Issue 10: Highlight scale notes on fretboard

Source: https://github.com/astonehal/OffTab/issues/10  |  Milestone: Phase 1: Core Fretboard & Scale Engine

## Summary (in our own words)

Give the fretboard a root note and a scale, and it draws a labelled dot at every place on the neck
that plays a note of that scale, with the root notes standing out. The dots follow when the root or
scale changes. There is no scale picker yet (#11), so the Practice view shows the default scale for
the track's key.

## Overview cross-references

- Section 3, Phase 1: "Fretboard SVG/canvas component with highlighted scale notes". #9 drew the
  neck; this issue adds the highlighting.
- Section 1: the fretboard shows notes of a scale suited to the backing track's key. This issue
  shows the default one; choosing is #11.
- Conflicts: none.

## Prerequisites

All exist on this branch, which was cut from up-to-date `main`.

- Spelled notes (#5): `src/lib/theory/note.ts`.
- Scale library and `scaleNotes` (#6): `src/lib/theory/scale.ts`.
- `scalesForKey`, diatonic scales first (#8): `src/lib/theory/key.ts`.
- `findPositions` (#7): `src/lib/theory/fretboard.ts`.
- SVG neck (#9): `src/components/Fretboard.tsx` and `src/lib/fretboardLayout.ts`, shown in
  `src/components/PracticeView.tsx`. It has no room for open-string dots yet.

## Acceptance criteria

In these criteria a "note dot" is a highlight for a scale note, as opposed to the neck's position
markers. "Fret count" and "right-handed" mean what they do in #9.

1. Given a root and a scale definition, when the fretboard is drawn, then it shows a note dot at
   every string and fret from 0 to the fret count that plays a note of that scale, and nowhere else.
   Each dot is centred on its string and, above fret 0, halfway between the wires bounding its fret.
   With C, Major and a fret count of 3 there are exactly 17 dots: string 6 frets 0, 1, 3; string 5
   frets 0, 2, 3; string 4 frets 0, 2, 3; string 3 frets 0, 2; string 2 frets 0, 1, 3; string 1
   frets 0, 1, 3.
2. Given highlighted notes, when the dots are compared, then every dot playing the root's pitch, in
   any octave, differs from the other dots in shape as well as colour (open question 3), so it can
   be told apart in greyscale. With C, Major and a fret count of 3, exactly 2 dots are root dots:
   string 5 fret 3 and string 2 fret 1.
3. Given a fretboard showing a scale, when the root or the scale definition it is given changes,
   then it shows exactly the dots, labels and root dots of the new selection, with none left from
   the old one and without a reload. Changing C Major to A Minor pentatonic, or to C Minor
   pentatonic, is an example of each.
4. Given any root, scale and fret count, when the dots are compared with the mapping engine
   (`findPositions` for the notes of `scaleNotes`, frets 0 to the fret count), then the strings,
   frets and note spellings are the same, one dot per position.
5. (added) Given a note dot, when it is shown, then it is labelled with its note name without an
   octave, as the scale spells it: D# Harmonic minor shows `C##`, not `D`, and Gb Blues shows `Bbb`
   and `Dbb`. The label lies wholly inside its dot and is never mirrored.
6. (added) Given a fret 0 position, when it is highlighted, then its dot is on the open-string side
   of the nut (left when right-handed, right when left-handed), clear of the nut and not clipped.
   This space is there with or without a scale, so the neck does not shift when a scale appears.
7. (added) Given a left-handed fretboard with a scale, when it is drawn, then the dots are mirrored
   with the frets, string 1 stays at the top, and labels read normally. In either orientation a
   fretboard that has to scroll starts with the nut and open-string dots visible.
8. (added) Given fret counts from 1 to 36 and panel widths from 360 to 1920 px, when a scale is
   shown, then dots are 22 px across (within 1 px) and do not overlap each other. The neck is never
   narrower than the larger of 640 px and 26 px times (fret count + 1), and scrolls inside its own
   box below that.
9. (added) Given the dark theme, when dots are shown, then each dot has a contrast of at least 3:1
   against the neck, its label at least 4.5:1 against the dot, and dots are drawn above the strings,
   wires and position markers.
10. (added) Given a root that has an octave (A2), when the fretboard is drawn, then the octave is
    ignored and the scale is highlighted across the whole neck.
11. (added) Given no root and scale, when the fretboard is drawn, then it shows the neck with no
    note dots and no message.
12. (added) Given a root and scale that cannot be turned into notes (for example B## Major, which
    needs more than a double sharp, or an unreadable interval in the definition), when the fretboard
    is drawn, then the neck is drawn with no dots, a visible message says why, and the rest of the
    view still works. An earlier selection's dots do not remain.
13. (added) Given a screen reader and a highlighted scale, when it reaches the fretboard, then it
    still hears one image, whose name adds the scale, its notes in degree order and the root to the
    #9 name, for example "Guitar fretboard, 6 strings, 22 frets, right-handed, showing A Minor
    pentatonic: A, C, D, E, G; root A". The dots and labels are not read separately, and the name
    changes with the selection.
14. (added) Given a track that opened successfully, when the Practice view is shown, then the
    fretboard highlights the first scale `scalesForKey` returns for the track's key, rooted on the
    tonic (C major key: C Major; A minor key: A Natural minor). Opening a track with a different key
    shows that key's scale.
15. (added) Given the Practice view showing highlights, when it is read, then visible text above the
    fretboard names the root and scale, for example "Scale: A Natural minor (Aeolian)".
16. (added, 2026-12-28) Given any fret count and orientation, when the fretboard is drawn, then
    every fret that has a position marker (3, 5, 7, 9, 12, 15, ...) has its number above the neck,
    centred over that fret, once per fret (one "12"). The numbers are there with or without a scale,
    scroll with the neck, are never mirrored, have a contrast of at least 4.5:1, and are not read
    out by a screen reader.

AC16 was asked for at the early look (T3), in the user's words: "This looks good but I think it's
difficult to tell which fret it is so maybe needs not just the fret markers but numbers above for
each fret marker to make it easier to distinguish."

## Out of scope

- The scale picker, or any other control for choosing root or scale (#11).
- The note-name / scale-degree toggle and degree labels (#12).
- The box or single-position view (#13).
- Telling degrees other than the root apart, such as the blues b5.
- Clicking, hovering, playing sounds or keyboard movement between dots.
- A handedness or fret count setting, other tunings, capo.
- Chord tones or highlighting that follows the track's chords.
- Reading out each dot's string and fret to a screen reader.

## Open questions

1. Until #11 adds a picker, should the Practice view show the track key's default scale (major key:
   Major; minor key: Natural minor) with its name above the neck (AC14, AC15)? Recommended: yes.
   The feature can be seen in the app, and #11 can preselect the same scale.
2. Should dots be labelled with note names now, leaving the switch to degrees to #12 (AC5)?
   Recommended: yes. Unlabelled dots are of little use for practice, and #12 then only adds the
   toggle.
3. Should root dots be rounded squares filled with the amber accent, and other scale tones light
   circles (AC2)? Recommended: yes. The difference does not depend on colour. "Dots" in the issue is
   read as including the square root marker.
4. Should open-string notes get their own dots beyond the nut, with that space always reserved,
   which moves the #9 nut inwards (AC6)? Recommended: yes. Without them the dots would not match the
   mapping engine, which includes fret 0.
5. Should dots be 22 px at every fret count, with the neck's minimum width growing above 23 frets
   (962 px at 36 frets) and scrolling (AC8)? Recommended: yes. At the default 22 frets the #9
   minimum of 640 px is unchanged, and labels stay readable.
6. Should a root and scale that cannot be spelled keep the neck and show a message, rather than
   replace the fretboard or respell the notes (AC12)? Recommended: yes. No track key reaches this
   through the default scale, so it guards callers only.
7. Should a screen reader get the scale name, its notes and the root, but not every position
   (AC13)? Recommended: yes. A list of around 100 positions would not be usable.

## Status: APPROVED
