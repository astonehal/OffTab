# Issue 6: Scale library (definitions)

Source: https://github.com/astonehal/OffTab/issues/6  |  Milestone: Phase 1: Core Fretboard & Scale Engine

## Summary (in our own words)

Describe each scale as data: an identifier, a display name, a set of intervals from the root and a
degree label for each. One piece of logic turns any root plus any of these definitions into spelled
notes, using the #5 engine. There is no screen for this issue. Fretboard mapping, the key filter,
highlighting and the scale picker build on it.

## Overview cross-references

- Section 3, Phase 1: "Scale library: major, natural/harmonic/melodic minor, major/minor
  pentatonic, blues, common modes" (this issue).
- Section 3, Phase 1: "root + interval sets → scale degrees". #5 covered notes and intervals; this
  issue covers scales and degrees.
- Section 3, Phase 1 (scale picker, key filter, degree toggle) and Phase 4 (scale tones, blues b3):
  later users of the data.
- Conflicts: none.

## Prerequisites

- The #5 engine in `src/lib/theory/` (spelled notes, `parseInterval`, `applyIntervals`, failure
  values): exists on main.
- The 17 track tonics in `src/lib/sidecar.ts`: exist.
- Scale code: none yet.
- Nothing is missing.

## Acceptance criteria

1. Given the scale library, when inspected, then each scale is a data entry (identifier, display
   name, intervals, degree labels) and one shared function generates notes for all of them, with no
   logic specific to any one scale; and when a test passes that function a definition of its own,
   then the matching notes come back.
2. Given the roots below, when each scale is generated, then the notes are exactly these, in order:
   - C major: C D E F G A B
   - A natural minor: A B C D E F G
   - A harmonic minor: A B C D E F G#
   - A melodic minor: A B C D E F# G#
   - C major pentatonic: C D E G A
   - A minor pentatonic: A C D E G
   - A blues: A C D Eb E G
3. Given the common modes, when generated, then the notes are exactly these (Aeolian is the natural
   minor entry, see open question 2):
   - C Dorian: C D Eb F G A Bb
   - C Phrygian: C Db Eb F G Ab Bb
   - C Lydian: C D E F# G A B
   - C Mixolydian: C D E F G A Bb
   - A Aeolian: A B C D E F G
   - C Locrian: C Db Eb F Gb Ab Bb
4. Given the library, when each scale is read, then it has this display name and these degree
   labels, one label per generated note and in the same order:

   | Display name | Degree labels |
   |---|---|
   | Major | 1 2 3 4 5 6 7 |
   | Natural minor (Aeolian) | 1 2 b3 4 5 b6 b7 |
   | Harmonic minor | 1 2 b3 4 5 b6 7 |
   | Melodic minor | 1 2 b3 4 5 6 7 |
   | Major pentatonic | 1 2 3 5 6 |
   | Minor pentatonic | 1 b3 4 5 b7 |
   | Blues | 1 b3 4 b5 5 b7 |
   | Dorian | 1 2 b3 4 5 6 b7 |
   | Phrygian | 1 b2 b3 4 5 b6 b7 |
   | Lydian | 1 2 3 #4 5 6 7 |
   | Mixolydian | 1 2 3 4 5 6 b7 |
   | Locrian | 1 b2 b3 4 b5 b6 b7 |

5. Given the test suite, when `npm run test` runs, then it passes and checks generated note sets
   for several known roots, including natural, flat and sharp ones: F major is F G A Bb C D E;
   F# melodic minor is F# G# A B C# D# E#; G# harmonic minor is G# A# B C# D# E F##; Eb blues is
   Eb Gb Ab Bbb Bb Db; D# major is D# E# F## G# A# B# C##.
6. (added) Given the library, when the scales are listed, then there are 12, each with a unique
   lowercase identifier, always in this order: `major`, `natural-minor`, `harmonic-minor`,
   `melodic-minor`, `major-pentatonic`, `minor-pentatonic`, `blues`, `dorian`, `phrygian`,
   `lydian`, `mixolydian`, `locrian`; and when a scale is looked up by identifier, then that scale
   is returned.
7. (added) Given each of the 17 track tonics and each of the 12 scales, when generated, then all
   204 combinations succeed, the first note is the root as spelled, and there is one note per
   interval.
8. (added) Given a root with or without an octave, when a scale is generated, then the notes
   likewise have or lack octaves, rise from the root and do not repeat the root an octave higher:
   A3 minor pentatonic is A3 C4 D4 E4 G4.
9. (added) Given a root whose scale needs more than a double sharp or flat (G## major), when
   generated, then the whole scale returns a failure, with no partial or respelled notes.
10. (added) Given an unknown scale identifier, or a root with a fractional octave, when used, then a
    failure naming the bad value is returned, not an exception or a guessed scale.
11. (added) Given any generation, when it finishes, then the root passed in and the stored
    definitions are unchanged.
12. (added) Given the scale source, when inspected, then it is in `src/lib/theory/`, imports no
    React and uses no DOM.

## Out of scope

- Fret and string positions, tunings and CAGED boxes (#7).
- Which scales suit a key, including whether a scale is strictly diatonic or idiomatic such as
  blues over a major key (#8).
- Fretboard drawing and root or note highlighting (#9, #10).
- The scale picker and the default scale for a track (#11).
- The note-name / degree-label toggle (#12).
- Other scales (for example major blues, whole tone, diminished, modes of harmonic or melodic
  minor), custom user scales, chords and arpeggios.
- Any user interface, and any change to the sidecar format.

## Open questions

1. Should "Blues" be only the minor blues scale (1 b3 4 b5 5 b7), leaving major blues
   (1 2 b3 3 5 6) for later? Recommended: yes.
2. Aeolian and natural minor have the same intervals. Should they be one entry, shown as "Natural
   minor (Aeolian)", with Ionian not listed separately from Major? Recommended: yes. This keeps the
   picker and the key filter free of duplicates.
3. Should melodic minor be the ascending form only (1 2 b3 4 5 6 7) whichever direction is played?
   Recommended: yes.
4. Should degree labels be compared with the major scale, written with plain `b` and `#`, with the
   root as `1` (not `R`) and no repeated octave (AC4, AC8)? Recommended: yes.
5. Are the display names in AC4 and the order in AC6 (major and minors, then pentatonics and blues,
   then modes) what you want the later picker to show? Recommended: yes.
6. Should a root that would need a triple sharp or flat fail rather than be respelled (AC9)? No
   track tonic is affected: all 17 work with all 12 scales, some using double sharps or flats (for
   example D# major and Eb blues). Recommended: yes.

## Status: APPROVED
