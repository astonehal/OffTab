# Issue 11: Scale picker UI

Source: https://github.com/astonehal/OffTab/issues/11  |  Milestone: Phase 1: Core Fretboard & Scale Engine

## Summary (in our own words)

In the Practice view, let the player choose which scale the fretboard highlights, from only the scales that suit the loaded track's key. The key's default scale is already chosen when the track opens, and choosing another redraws the highlights at once. With no usable track there is nothing to choose, and the view says why.

## Overview cross-references

- Section 3, Phase 1: "Scale picker UI" (this issue).
- Section 1: the fretboard shows notes "from a selected scale (filtered to scales appropriate for the backing track's key)".
- Section 3, Phase 1: the degree-label toggle (#12) and box view (#13) are separate.
- Section 3, Phase 6: "scales favored" statistics come later, so no choice is recorded here.
- Conflicts: none with the overview. The picker replaces the "Scale: ..." line from #10, which was described as lasting "until the picker (#11)" (open question 2).

## Prerequisites

All are present on `main`.

- `scalesForKey`, diatonic first and each group in library order (#8): `src/lib/theory/key.ts`.
- Scale library (#6): `src/lib/theory/scale.ts`.
- `Fretboard` with highlighting driven by its `selection` (#9, #10): `src/components/Fretboard.tsx`.
- Practice view, which now passes the first offered scale to the fretboard: `src/components/PracticeView.tsx`.
- Existing tests that expect the "Scale: ..." text, in `src/components/PracticeView.test.tsx` and `e2e/highlight.spec.ts`, will need updating if open question 2 is accepted.

## Acceptance criteria

1. Given a track that opened successfully, when the player opens the scale picker, then its options are exactly the scales `scalesForKey` returns for the track's key, in the same order, each once, named with the tonic and library name. For C major these are 6: C Major, C Major pentatonic, C Minor pentatonic, C Blues, C Lydian, C Mixolydian. For A minor these are 7: A Natural minor (Aeolian), A Minor pentatonic, A Harmonic minor, A Melodic minor, A Blues, A Dorian, A Phrygian.
2. Given the Practice view with a track, when the player selects another scale, then within 100 ms the fretboard shows exactly that scale's dots, labels and root dots on the track's tonic, with none left from the previous scale, and without a confirm button, page reload or new request for the track.
3. Given a track that opened successfully, when the Practice view is first shown, then the picker has the key's first offered scale selected (major key: Major; minor key: Natural minor (Aeolian)) and the fretboard highlights it.
4. Given the Practice view with no track selected, when it is shown, then there is no scale picker, and the existing message "No track is selected. Choose one in the Library." and the Library link are shown.
5. (added) Given a track that is still loading, failed to load, could not be found, or has a broken or missing sidecar, when the Practice view is shown, then there is no scale picker and the existing message for that state is shown. After "Try again" succeeds, the picker appears with the default scale.
6. (added) Given the player has chosen a non-default scale, when another track is shown (from the Library, or with Back or Forward), then the picker lists the new track's scales and has its default selected, even if both tracks have the same key. The previous choice is never shown for the new track.
7. (added) Given the player has chosen a non-default scale, when the page is reloaded, or the player leaves Practice and opens the track again, then the default scale is selected. A sidecar whose key was edited in the meantime gives the new key's list and default.
8. (added) Given the open picker, when its options are read, then they are in two labelled groups, "Diatonic" followed by "Idiomatic", matching each scale's mark.
9. (added) Given only a keyboard, when the player tabs to the picker, then it shows a visible focus outline, the standard dropdown keys change the scale, the fretboard follows each change and focus stays on the picker.
10. (added) Given a screen reader, when it reaches the picker, then it hears a control named "Scale" with the selected scale as its value, and the groups of AC8 are available while moving through the options. After a change, the fretboard's accessible name describes the new scale, its notes and root.
11. (added) Given a neck that has been scrolled sideways, when the scale is changed, then the scroll position stays where it was, and the neck does not move up or down.
12. (added) Given the dark theme and panel widths from 360 to 1920 px, when the picker is shown, then it has a visible "Scale" label, sits above the fretboard, fits inside the panel showing the full selected name (longest case: C# Natural minor (Aeolian)), and its text has a contrast of at least 4.5:1.

## Out of scope

- Choosing a root other than the track's tonic, or scales that `scalesForKey` does not list.
- Changing which scales are listed, their marks or their order (#8).
- The note-name / scale-degree toggle (#12) and the box view (#13).
- Saving the chosen scale, in the browser, the URL or the sidecar.
- Descriptions of scales, lists of outside notes, or marking outside notes on the fretboard.
- Custom keyboard shortcuts (milestone 6) and changing scale with the track's chords.

## Open questions

1. Should the picker be a standard browser dropdown, rather than a row of buttons or a custom list (AC9, AC10)? Recommended: yes. It takes little space for 6 or 7 options and has keyboard and screen reader support built in.
2. Should the picker replace the "Scale: ..." text line, with options that include the tonic so the closed control still reads, for example, "Scale: C Major" (AC1, AC12)? Recommended: yes. Keeping both would state the same thing twice.
3. Should diatonic and idiomatic scales be told apart only by the two group headings in the open list, with no extra text or colour once it is closed (AC8)? Recommended: yes. It shows the difference at the moment of choosing and adds nothing to the view.
4. Should the chosen scale be forgotten on a track change, reload or return to Practice, so that the default is selected every time (AC6, AC7)? Recommended: yes. It is predictable and needs no storage. The cost is that the player picks again after visiting the Library.
5. Should the default be Major for a major key and Natural minor for a minor key, as shown today, rather than a pentatonic scale (AC3)? Recommended: yes. The sidecar says nothing about style.
6. With no usable track, should the picker be left out and the existing message shown, rather than shown disabled (AC4, AC5)? Recommended: yes. The issue allows either, and there are no valid scales to put in a disabled control.

## Amendment (2026-12-29, review round 1)

AC7 does not cover leaving the app for another site and pressing the browser's Back button. The browser restores the page as it was left, so the chosen scale stays, and a sidecar edited meanwhile shows after a reload. The user chose "Keep the choice" when asked. A reload, and leaving Practice inside the app, still give the default.

## Status: APPROVED
