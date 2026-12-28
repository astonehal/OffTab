# Issue 8: "Valid scales for key" filter logic

Source: https://github.com/astonehal/OffTab/issues/8  |  Milestone: Phase 1: Core Fretboard & Scale Engine

## Summary (in our own words)

Given a track's key (tonic plus major or minor), return the library scales worth playing over
it, each marked as either diatonic (stays inside the key) or idiomatic (uses notes outside the
key, but in an accepted way). Every returned scale is rooted on the key's tonic. This is logic
only, with no screen. The scale picker and later views build on it.

## Overview cross-references

- Section 3, Phase 1: "'Valid scales for this key' filter, derived from track metadata" (this issue).
- Section 1: the fretboard shows scales "appropriate for the backing track's key".
- Section 3, Phase 1: scale picker (#11), a later user of the result.
- Section 3, Phase 4: "Idiom-aware weighting" (#29) is related, but it weights individual notes
  and is separate from this filter.
- Conflicts: none.

## Prerequisites

- Scale library (#6): `src/lib/theory/scale.ts`, 12 frozen scales, `scaleNotes`, `findScale`. Exists on main.
- Note, interval and transposition logic (#5): `src/lib/theory/`. Exists on main.
- Track key (#3): `TrackKey`, `TONICS` (17 spellings) and `MODES` in `src/lib/sidecar.ts`. Exists on main.
- Key filter code: none yet.
- Nothing is missing.

## Acceptance criteria

1. Given a track key, when the filter is called, then it returns exactly the library scales
   marked diatonic or idiomatic for that mode in this table, and none marked "not listed":

   | Scale | Major key | Minor key |
   |---|---|---|
   | `major` | diatonic | not listed |
   | `natural-minor` | not listed | diatonic |
   | `harmonic-minor` | not listed | idiomatic |
   | `melodic-minor` | not listed | idiomatic |
   | `major-pentatonic` | diatonic | not listed |
   | `minor-pentatonic` | idiomatic | diatonic |
   | `blues` | idiomatic | idiomatic |
   | `dorian` | not listed | idiomatic |
   | `phrygian` | not listed | idiomatic |
   | `lydian` | idiomatic | not listed |
   | `mixolydian` | idiomatic | not listed |
   | `locrian` | not listed | not listed |

2. Given a returned scale, when its mark is read, then it is `diatonic` or `idiomatic`, and it is
   `diatonic` exactly when every note of the scale on the tonic is in the key's own scale
   (`major` for a major key, `natural-minor` for a minor key). For example, over C major,
   C major pentatonic is diatonic and C blues is idiomatic.
3. Given a major key and a minor key, when the filter is called, then the results are:
   - C major: diatonic `major`, `major-pentatonic`; idiomatic `minor-pentatonic`, `blues`,
     `lydian`, `mixolydian`.
   - A minor: diatonic `natural-minor`, `minor-pentatonic`; idiomatic `harmonic-minor`,
     `melodic-minor`, `blues`, `dorian`, `phrygian`.
4. Given the test suite, when `npm run test` runs, then it passes and checks the full expected
   result (scales, marks and order) for at least one major key and one minor key.
5. (added) Given any result, when the list is read, then all diatonic scales come before all
   idiomatic ones, each group in library order, so the first entry is `major` for a major key and
   `natural-minor` for a minor key.
6. (added) Given each of the 17 track tonics with each of the 2 modes, when the filter is called,
   then all 34 keys succeed, the scales, marks and order depend only on the mode, and every
   returned scale generates its notes on that tonic without failure.
7. (added) Given a successful result, when read, then it holds the root note, spelled as the key's
   tonic (`Bb` stays B flat, never A sharp) and without an octave, and a list of entries, each with
   the library's scale definition and its mark.
8. (added) Given a missing key, a missing tonic or mode, or a value outside the 17 tonics and 2
   modes (for example `H`, `c`, `B#`, `G##`, `Major`, `dorian`), when the filter is called, then
   it returns a failure that names the bad value. It does not throw, guess or return a partial
   list.
9. (added) Given any call, when it finishes, then the key passed in and the scale library are
   unchanged, and changing a returned list does not affect later results.
10. (added) Given the filter source, when inspected, then it is in `src/lib/`, imports no React and
    uses no DOM.

How the table is produced (all scales compared on the same tonic):

- **Diatonic:** every note is in the key's own scale.
- **Idiomatic, one-note variants:** a seven-note scale that keeps the key's tonic chord (1 3 5 for
  major, 1 b3 5 for minor) and differs from the key's own scale by one note. For major keys these
  are Lydian and Mixolydian. For minor keys they are Dorian, Phrygian and harmonic minor.
- **Idiomatic, named conventions:** blues and minor pentatonic over a major key, blues over a minor
  key, and melodic minor over a minor key (it differs by two notes). These are musical convention
  and do not follow from the interval rule.
- **Not listed:** everything else. Over a major key these scales have a minor third without being a
  blues convention. Over a minor key they have a major third, or, for Locrian, no perfect fifth.

Outside notes of the idiomatic scales, for checking by ear:

| Over C major | Outside notes | Over A minor | Outside notes |
|---|---|---|---|
| C minor pentatonic | Eb Bb | A harmonic minor | G# |
| C blues | Eb Gb Bb | A melodic minor | F# G# |
| C Lydian | F# | A blues | Eb |
| C Mixolydian | Bb | A Dorian | F# |
| | | A Phrygian | Bb |

## Out of scope

- The scale picker, choosing the default scale and the "no track loaded" message (#11).
- Fretboard drawing, highlighting and the degree-label toggle (#9, #10, #12).
- Note weighting and fit scoring (#29, milestone 4).
- Using the chord changes or tempo, or changing scales chord by chord.
- Scales rooted on other notes (relative or other modes), and showing all 12 scales regardless of key.
- Detecting a blues or other style from the track. The sidecar states only tonic and major or minor.
- Ranking within a group, user-edited rules, new scales and changes to the sidecar format.

## Open questions

1. Should every scale be rooted on the track's tonic only, with no relative-key suggestions (for
   example A minor pentatonic over C major, which has the same notes as C major pentatonic)?
   Recommended: yes.
2. Should "diatonic" in a minor key mean natural minor only, so that harmonic and melodic minor are
   marked idiomatic (AC1, AC2)? Recommended: yes.
3. Should a major key list minor pentatonic, blues, Lydian and Mixolydian as idiomatic, and leave
   out Dorian, although Dorian is sometimes played over blues and funk in a major key?
   Recommended: yes.
4. Should a minor key list harmonic minor, melodic minor, blues, Dorian and Phrygian as idiomatic,
   and leave out Locrian? Phrygian is the most style-specific of these (metal, flamenco).
   Recommended: yes.
5. Should the order be diatonic first, then idiomatic, each in library order (AC5)? This puts blues
   after the key's own scales even on a blues track. Recommended: yes.
6. Should the result be one root note plus one ordered list of scale-and-mark entries, with unlisted
   scales omitted and no reason text or outside-note list (AC7)? Recommended: yes.
7. Should the filter accept only the 17 sidecar tonics and fail for any other spelling (AC8)? All 17
   work with all 12 scales, so no real track is affected, and no rule is needed for scales that
   cannot be spelled. Recommended: yes.

## Status: APPROVED
