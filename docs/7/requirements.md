# Issue 7: Fretboard note-position mapping

Source: https://github.com/astonehal/OffTab/issues/7  |  Milestone: Phase 1: Core Fretboard & Scale Engine

## Summary (in our own words)

Add pure logic that says where notes are on the guitar neck. Given one note, or a list of notes such as a scale, it returns every string and fret that plays it, within a fret range. The tuning is data, with standard tuning (EADGBE) supplied. There is no screen for this issue. The fretboard highlighting and later views use the result.

## Overview cross-references

- Section 3, Phase 1: "Standard tuning fretboard-position mapping (note → all fret/string positions)". This is that item.
- Section 3, Phase 1: the fretboard component (#9), scale note highlighting (#10), the name / degree toggle (#12) and the box view (#13) use this mapping later.
- Section 5: theory logic may be reusable from an existing music generation pipeline. No such code is in scope.
- Conflicts: none.

## Prerequisites

- Spelled notes, MIDI numbers and enharmonic comparison (#5): exist in `src/lib/theory/note.ts`. A note has a letter, an accidental and an optional octave.
- Scale generation (#6): exists in `src/lib/theory/scale.ts`. `scaleNotes` returns a list of spelled notes in degree order. They have octaves only if the root has one.
- Failures are returned as `Result` values, not thrown (`note.ts`).
- Fretboard or tuning code: none yet.
- Nothing is missing.

## Acceptance criteria

In the examples, strings are numbered 1 (high E) to 6 (low E), fret 0 is the open string, and the range is frets 0 to 22 unless stated (open questions 1 and 4).

1. Given the tuning data, when standard tuning is read, then strings 6 to 1 are open notes E2, A2, D3, G3, B3 and E4; and when the mapping is given a different tuning as data (for example drop D, string 6 = D2), then positions follow it with no code change: D2 is then at string 6 fret 0, and E2 at string 6 fret 2.
2. Given a note and a fret range, when positions are asked for, then every string and fret in the range that plays the note is returned, and no others. E without an octave gives exactly 12 positions: string 6 frets 0 and 12; string 5 frets 7 and 19; string 4 frets 2 and 14; string 3 frets 9 and 21; string 2 frets 5 and 17; string 1 frets 0 and 12. Both ends of the range are included.
3. Given a set of notes, when positions are asked for, then all positions matching any of them are returned. The C major scale (no octaves) over frets 0 to 3 gives exactly these 17:

   | String | Frets (note) |
   |---|---|
   | 6 | 0 (E), 1 (F), 3 (G) |
   | 5 | 0 (A), 2 (B), 3 (C) |
   | 4 | 0 (D), 2 (E), 3 (F) |
   | 3 | 0 (G), 2 (A) |
   | 2 | 0 (B), 1 (C), 3 (D) |
   | 1 | 0 (E), 1 (F), 3 (G) |

4. Given the test suite, when `npm run test` runs, then it passes and checks known positions:
   - each open string's note is found at fret 0 of its string;
   - E2 is only at string 6 fret 0;
   - E4 is at string 1 fret 0, string 2 fret 5, string 3 fret 9, string 4 fret 14 and string 5 fret 19;
   - octave shapes (among the positions returned): C3 is at string 6 fret 8 and string 5 fret 3, C4 is at string 4 fret 10 and string 3 fret 5, and C5 is at string 2 fret 13.
5. (added) Given no fret range, when positions are asked for, then frets 0 to 22 are searched; and given a range such as 5 to 8, then only positions on those frets are returned.
6. (added) Given a note with an octave, when positions are asked for, then only positions of that exact pitch are returned; given a note without an octave, then positions in every octave are returned.
7. (added) Given an enharmonic spelling, when positions are asked for, then it matches by pitch and each position reports the spelling asked for, with the octave that belongs to that spelling: E# is found where F is and reported as E#; B#3 is found at string 2 fret 1 (the pitch of C4) and reported as B#3; Cb4 is found at string 2 fret 0 and reported as Cb4.
8. (added) Given any result, when a position is read, then it has the string number, the fret, the spelled note with its sounding octave (also when the input had none), and which input note it matched, so that a later view can tell the root and the degree. For a list from `scaleNotes`, this is the note's place in the list, which is the same place as its degree label.
9. (added) Given any result, when the positions are listed, then they are ordered from string 6 to string 1 and by rising fret on each string, whatever the order of the input notes.
10. (added) Given a list with repeated or enharmonic entries (C, C or C#, Db), when positions are asked for, then each string and fret appears once, matched to the first entry in the list that fits.
11. (added) Given an empty list, or a note whose pitch is not on the neck within the range (C1), when positions are asked for, then the result is an empty success.
12. (added) Given invalid input, when positions are asked for, then a failure naming the bad value is returned, with no partial result and no exception: a fret that is negative, fractional or above 36; a first fret above the last; a note with a fractional octave; a tuning with no strings or with an open note that has no octave.
13. (added) Given any call, when it finishes, then the notes, list, tuning and range passed in are unchanged, and the standard tuning data cannot be altered by a caller.
14. (added) Given the mapping source, when inspected, then it is pure logic in `src/lib/`, imports no React and uses no DOM.

## Out of scope

- Drawing the fretboard, strings, frets and markers (#9).
- Highlighting dots and distinguishing root notes (#10).
- The scale picker and the valid-scales-for-key filter (#11, #8).
- Note-name or degree labels on the fretboard (#12).
- CAGED boxes and position views (#13). This issue only limits results to a fret range.
- A tuning selector, any alternate tuning shipped as a preset, capo, left-handed or flipped orientation.
- Choosing fingerings or a single preferred position for a note.
- Any user interface, and any change to the sidecar format.

## Open questions

1. Should the default range be frets 0 to 22, with a caller able to set both ends anywhere from 0 to 36 (AC5, AC12)? Recommended: yes. 22 frets is common on electric guitars, and 24-fret necks can still be asked for.
2. Should a note with an octave match only that exact pitch, and a note without one match every octave (AC6)? Recommended: yes. To show a scale across the whole neck, the caller then generates it from a root without an octave.
3. Should notes match by pitch, so that enharmonics share positions, with each position keeping the spelling asked for (AC7)? Recommended: yes. F# major then shows E#, not F.
4. Should strings be numbered 1 (high E) to 6 (low E), as guitarists usually do, with results listed from string 6 to string 1 (AC9)? Recommended: yes.
5. When two entries in a list are the same pitch (C# and Db), should each position be returned once, using the first entry (AC10)? Recommended: yes. No scale in the library contains such a pair.

## Status: APPROVED
