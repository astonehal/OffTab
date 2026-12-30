# Issue 15: Tempo control research spike + prototype

Source: https://github.com/astonehal/OffTab/issues/15  |  Milestone: Phase 2: Backing Track Playback

## Summary (in our own words)

Find out how OffTab can slow down or speed up a backing track without changing its pitch. At least
two time-stretch approaches are compared by measurement and by ear, a throwaway prototype shows one
working in the browser, and the findings recommend what #16 should build. Nothing in the app
changes.

## Overview cross-references

- Section 3, milestone 2: "Tempo control with independent pitch (time-stretch)". This issue is the
  research; #16 is the integration.
- The overview names "`pyrubberband`/librosa equivalents or Web Audio-compatible libraries". The app
  is a local web app, so candidates must run in the browser. The Python libraries themselves are not
  candidates.
- Section 3, milestone 3: recording synced to playback (#20) depends on what the chosen approach
  does to position and latency.
- Conflicts with the issue: none. The issue allows findings "in the issue or a docs file"; they go
  in `docs/15/findings.md`.

## Prerequisites

- On `main`: the #14 playback engine. `src/audio/player.ts` plays a decoded `AudioBuffer` through one
  `AudioBufferSourceNode`, and `src/lib/transport.ts` derives position from the audio clock on the
  assumption of 1x speed.
- Not present: `spikes/`. This issue adds `spikes/15-<name>/`.
- Not present: a LICENSE file in the repo.
- Needed from the user: listening material and a listening test (open question 4).

## Acceptance criteria

1. (AC1) Given at least two time-stretch approaches that run in the target browser, when each is run
   on the same inputs at 50%, 75%, 100% and 120% of original tempo, then `docs/15/findings.md`
   compares their results side by side.
2. (AC2) Given the evaluated approaches, when the comparison notes are read, then each approach has:
   - Audio quality: a 1-5 listening score per clip and tempo, with the artifacts heard (for example
     smeared drum hits, warble, echo). Needs a human ear.
   - CPU cost: processing time as a percentage of the output audio's duration, for stereo audio on
     the user's machine, and any dropouts heard or detected in 60 seconds of playback.
   - Latency: milliseconds from pressing play, and from changing tempo mid-playback, to audio at
     that tempo, plus any fixed processing delay.
   - Licensing: licence name, version evaluated, source link, any fee, and what it obliges this
     public repo to do.
3. (AC3) Given the prototype is running in Chrome or Edge, when a track is played at 50%, 75% and
   120%, then it takes original duration divided by the tempo factor (within 1%) and its pitch is
   unchanged: a generated test tone stays within 10 cents of the original. The user also confirms by
   ear, on a real clip, that the tempo changes and the pitch does not.
4. (AC4) Given the comparison is complete, when `docs/15/findings.md` is read, then it recommends one
   approach for #16, with the reasons, the main trade-off, the known risks and why the others were
   not chosen.
5. (added) Given a fresh clone with dependencies installed, when the one documented command for a
   comparison is run, then it reproduces that comparison using generated audio. The measured numbers
   in the findings come from these runs, with the machine and browser version recorded. Listening
   scores are recorded as the user's, not reproduced by the command.
6. (added) Given audio is playing in the prototype, when the tempo is changed 20 times, including
   together with pause and seek, then the findings report for the recommended approach the largest
   error between reported position (in original-track seconds) and the audio (target: 50 ms, as in
   #14), and any click or gap heard. The latter needs a human ear.
7. (added) Given the recommendation, when the findings describe how it would fit the player, then
   they cover play, pause, stop, seek, end of track, position reporting, reset to 100% on a new
   track, and any effect on seamless looping (#17) and recording sync (#20).
8. (added) Given no approach meets the agreed thresholds, when the findings are written, then they
   say which thresholds were missed, by how much, and what to do next.
9. (added) Given the spike is complete, when the app is checked, then nothing in `src/` imports from
   `spikes/`, the app's runtime dependencies are unchanged, and `verify.sh` passes.
10. (added) Given the repo is public, when the branch is reviewed, then it contains no user-supplied
    or unlicensed audio, committed test audio is generated or has a licence recorded beside it, and
    any third-party code copied into the repo keeps its licence notice.

Notes:

- Changing only the playback rate of the source node also changes pitch, so it does not count as one
  of the two approaches. It may be used as a baseline.
- The listening score scale is 1 = unusable, 3 = fine to practise to, 5 = no artifact noticed.

## Out of scope

- Integrating tempo control into the player or Practice UI, including persisting it (#16).
- Changes to `src/`, and TDD for the spike code.
- A/B loops (#17), drone (#18), chord timeline (#19), recording (#20).
- Pitch shifting or transposition independent of tempo.
- Server-side or Python processing.

## Open questions

1. Is 50-120% of original the range to evaluate (measured at 50, 75, 100 and 120%), following #16's
   example? Recommended: yes.
2. Should the recommendation be limited to free libraries with permissive or weak-copyleft licences
   (MIT, BSD, Apache, MPL, LGPL), with GPL and paid-licence options compared for reference only and
   not committed to the repo? Recommended: yes. The repo has no licence yet, and GPL would constrain
   how it can be licensed.
3. Is the quality bar for a recommendation an average listening score of at least 4 at 75-120% and at
   least 3 at 50%? Recommended: yes.
4. Will you supply 2-3 short clips (about 30 s each: one with prominent drums, one with bass and
   chords, one with sustained notes), kept out of git, and score them on headphones? Recommended:
   yes. Generated tones cannot show how real music sounds.
5. Are these the pass thresholds: processing under 25% of real time, no dropouts in 60 s, and a tempo
   change audible within 200 ms during playback? Recommended: yes. The last one rules out any
   approach that must reprocess the whole track before it can play at a new tempo.

## Status: APPROVED
