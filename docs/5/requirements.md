# Issue 5: Note/interval engine

Source: https://github.com/astonehal/OffTab/issues/5  |  Milestone: Phase 1: Core Fretboard & Scale Engine

## Summary (in our own words)

Add the basic music theory logic in `src/lib/`: spelled notes (letter plus accidental),
intervals, and transposition. A note keeps its spelling, so a minor third above C is Eb, not D#
(user, 2026-12-27). There is no screen for this issue. The scale library, fretboard mapping and
later note analysis build on it.

## Overview cross-references

- Section 3, Phase 1: "Note/interval/scale theory engine (root + interval sets → scale degrees)".
  This issue covers notes and intervals; scales and degree labels are #6.
- Section 3, Phase 1 (degree toggle) and Phase 4 (note classification, blues b3): later users of
  the engine.
- Section 5: says theory logic may be reusable from an existing music generation pipeline. No
  such code is in scope here.
- Conflicts: none.

## Prerequisites

- Project scaffold, Vitest and strict TypeScript: exist.
- `src/lib/sidecar.ts` (#3): defines the 17 track tonics, major/minor mode, and chord symbol
  strings. Exists.
- Theory code: none yet.
- Nothing is missing.

## Acceptance criteria

1. Given the note texts C, F#, Bb, F## and Bbb, when each is read and written back, then the same
   letter and accidental come out; and when two notes are compared for enharmonic equivalence,
   then C#/Db, B#/C, E#/F, Cb/B, Fb/E and C##/D are equivalent, C#/D is not, and C#/Db are still
   reported as different spellings.
2. Given a note, when semitones or an interval are added or subtracted, or the interval between
   two notes is asked for, then the results are correct: C plus 1 semitone is C#, B plus 1 is C,
   D minus 3 is B; C up a minor third is Eb; F# up a minor third is A; and from C to E is a major
   third (4 semitones).
3. Given a note with an octave, or a list of notes, when it is transposed up or down, then letter,
   accidental and octave are all correct: B3 up a minor second is C4, C4 down a minor third is A3,
   E2 up an octave is E3, and [C4, E4, G4] up a minor third is [Eb4, G4, Bb4].
4. Given the test suite, when `npm run test` runs, then it passes and includes cases for
   wraparound (B to C, G to A), enharmonics (each pair in AC1) and transposition edges (octave
   boundary, B# and Cb, double sharps and flats, going past the accidental limit, empty list).
5. (added) Given a root and an interval, when transposed, then the letter is set by the interval
   number and the accidental by its size: C up an augmented fourth is F#, C up a diminished fifth
   is Gb, Db up a minor sixth is Bbb, and G# up a major seventh is F##.
6. (added) Given a root and a list of intervals (an interval set), when the set is applied, then
   one spelled note per interval comes back in the same order: D# with P1, M2, M3, P4, P5, M6, M7
   gives D#, E#, F##, G#, A#, B#, C##.
7. (added) Given two notes without octaves, when the interval from the first to the second is
   asked for, then it is measured upward and returns number, quality and semitones: E to C is a
   minor sixth (8), A to C a minor third (3), F to B an augmented fourth (6), B to F a diminished
   fifth (6), G# to Ab a diminished second (0), C to B# an augmented seventh (12), and C to Cb a
   diminished octave (11).
8. (added) Given two notes with octaves, when the interval between them is asked for, then it
   returns direction, number, quality and semitones, including spans over an octave: C4 to E5 is
   an ascending major tenth (16), and E4 to C4 is a descending major third (4).
9. (added) Given a note with an octave, when converted to its MIDI number, then C4 is 60, A4 is
   69, E2 is 40, B#3 is 60 and Cb4 is 59; and when a MIDI number is converted to a note, then 61
   is C#4, or Db4 if flats are asked for. B#3 and C4 are enharmonic; B#4 and C4 are not.
10. (added) Given a semitone shift that is not 0 or a multiple of 12, when applied, then the
    result is spelled as a natural if one exists, otherwise with a sharp, or a flat if the caller
    asks. A shift of 0 or any multiple of 12 keeps the original spelling (B#3 plus 12 is B#4).
11. (added) Given a list of notes, when transposed, then the result has the same length and
    order, duplicates are kept, the input list is unchanged, and an empty list gives an empty
    list.
12. (added) Given invalid input (such as H, c, C###, "C #", an empty string, the interval P3 or
    M5, or 1.5 semitones), when the engine receives it, then it returns a failure that names the
    bad value, and does not guess or return a note.
13. (added) Given a transposition whose correct spelling needs more than a double sharp or flat
    (G## up an augmented unison), when performed, then it returns a failure and does not respell;
    for a list, the whole operation fails.
14. (added) Given each of the 17 track tonics in `src/lib/sidecar.ts`, when read by the engine,
    then all are accepted with the same spelling.
15. (added) Given the engine's source, when inspected, then it is in `src/lib/`, imports no React
    and uses no DOM.

## Out of scope

- Scale definitions, scale names and degree labels such as b3 and b7 (#6).
- Fret and string positions and tunings (#7).
- Valid scales for a key (#8) and fretboard highlighting (#10).
- Frequency (Hz) conversion, pitch tracking and note classification (#26-#29).
- Parsing chord symbols into chord tones.
- Any user interface, and any change to the sidecar format or its validator.

## Open questions

1. Should the engine handle both notes without an octave (C#, for keys and scales) and notes with
   an octave (C#4, for the fretboard and pitch), with C4 as middle C, the octave number changing
   at C and following the letter, and any whole-number octave allowed? Recommended: yes.
2. Should the limit be double sharps and double flats, with anything beyond that a failure
   (AC13)? This covers major, minor, the modes and blues on all 17 track tonics. Recommended: yes.
3. When only a number of semitones is given, should the result be a natural where one exists,
   otherwise a sharp by default, with flats on request (AC10)? Recommended: yes.
4. Should accepted note text be only an uppercase A-G, then nothing, `#`, `##`, `b` or `bb`, then
   an optional octave number, with no lowercase, no spaces, and no `♯`, `♭` or `x` symbols?
   Recommended: yes.
5. Should invalid input and impossible results come back as a failure value the caller must
   check, as the sidecar parser does, instead of a thrown error? Recommended: yes.
6. Should intervals be written as quality plus number (`P1`, `m3`, `M3`, `A4`, `d5`, `P8`,
   `M10`, with `AA`/`dd` and so on where needed), so that the interval between any two valid notes
   can always be named? Recommended: yes.
7. For two notes without octaves, should the interval always be measured upward, with a lowered
   same letter counted as a diminished octave (C to Cb, AC7)? Recommended: yes.

## Status: APPROVED
