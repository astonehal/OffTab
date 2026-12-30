# Issue 14: Testing

## End-to-end coverage

Specs: `e2e/player.spec.ts` (helper `e2e/audioProbe.ts`), plus the AC1 and AC8 tests in
`e2e/library.spec.ts`. All run on the dev and built projects. The probe wraps AudioContext, source
start/stop, the slider's value setter and `decodeAudioData` from outside, and taps what each source
sends to the output. A 60 s ramp file makes each captured sample say which second is sounding.

| AC | Test | Reachable by the user via | Result |
|----|------|---------------------------|--------|
| 1 | WAV and MP3 open silent at 0:00 (library); FLAC, Ogg Opus, AAC and M4A files generated in code decode and play; controls screenshots at 1280 and 360 px, no sideways scroll | Opening a track | Pass |
| 2 | Play, pause, stop and seek act on the audio, from stopped, paused and playing; reported position within 50 ms over 24 mixed actions (max 11 ms against the source calls, 10 ms against captured output) | Buttons, slider click, arrow keys | Pass (see Gaps: on-screen lag) |
| 3 | Time and slider update at least 4 times a second; m:ss, and h:mm:ss from one hour (3605 s WAV, 3 kHz context to keep memory small) | Playing; End and arrow keys | Pass. "Available to other code" has no user path: unit tests in `src/audio/player.test.ts` |
| 4 | Playing runs on through Library, Review, Back and Forward (one start, no stop, no gap or jump in captured output, one fetch, one context); a paused track keeps its position and repeated use keeps to one source | Nav links, browser Back/Forward | Pass |
| 5 | While fetching or decoding, a message shows, controls are off and the neck works | Opening a track. Stand-ins: held request, held decode | Pass |
| 6 | A file removed after listing, and a stopped server, give an error; "Try again" loads it | Real 404 and refused connection; the request is held so the file or server can go first | Pass |
| 7 | A corrupt or unsupported file is named (text as .mp3, header-only .flac, empty .wav) | Opening such a file | Pass |
| 8 | A track that cannot be opened or is not found, or a missing folder, has no player and fetches no audio | Practice address | Pass |
| 9 | From playing and paused, another track stops the old one; a late fetch or decode never plays; an unopenable track also stops the old one | Library, then a track link. Stand-ins: held fetch or decode; `history.pushState` for the unopenable track | Pass |
| 10 | Returning after the file is removed, the sidecar is invalid or listing fails stops playback | Nav links after changing files. Stand-in for listing failure: aborted request | Pass |
| 11 | At the end it stops at 0:00, shows Play and does not repeat, also while on Library | Playing a 3 s track; seek near the end; End key | Pass |
| 12 | A reload while playing or paused loads the same track stopped at 0:00 | Reload on Practice | Pass |
| 13 | Tab reaches Play, Stop and the slider, each operable with visible focus; focus stays on the button when the track ends | Keyboard only, apart from programmatic focus in two steps after Tab order is proven | Pass |
| 14 | Names follow the action, the slider carries a time, nothing is announced continuously | Accessible names, `aria-valuetext`, live regions | Pass for the DOM; speech not checked |
| 15 | Dragging while playing shows the thumb time and jumps once on release; paused drags stay silent, release outside counts, a still press does nothing | Real mouse drag | Pass |
| 16 | The audio route returns listed audio only, to GET and HEAD only (`..`, encoded, absolute, junction, dot names, non-audio, Windows aliases; POST, PUT, DELETE, PATCH), both servers | Raw HTTP requests | Pass |
| 17 | A thumb held until the audio runs out plays on from where it is let go (browser); release at the end, without a move, after Pause or Stop, another track or unmount (unit tests) | Real mouse drag | Pass (added at review) |

Added at review round 1: AC4 with a leading slash in the address (unit test, f62e968..c92e5c7 fixes),
and a download given up before sending starts is not logged (server unit tests).

Added at review round 2: AC15, a press on the slider while loading or after a failed load starts no
drag (unit and browser tests, f125261).

### Seen to fail by temporary violation

Each was applied to the app, run on the dev project, then restored. All were caught: autoplay on
load; wrong FLAC content type; position +80 ms; pause or stop leaving sound; seek not restarting or
sounding while paused; 400 ms refresh; hours not shown; leaving Practice unloading; return
restarting or resuming; a new context per load; controls enabled while loading or on error; no
loading message; "Try again" doing nothing; wrong error kind or file not named; player for a bad
sidecar; old source or late decode kept; end staying or looping; 10 s arrows, Up left native,
button blurring; `aria-valuetext` in seconds, time in a live region, wrong names; seek on every drag
move or on press; non-audio or dot files served; POST accepted.

Removing only the slider's focus style was not caught, because the browser's own ring stays.

Not seen to fail: a wrong duration or a dev/preview difference (AC1); fretboard unusable while
loading (AC5); the not-found case (AC8); Library browsing stopping audio, seen only through AC4
(AC9); another track or position after reload (AC12); Home/End and Tab order (AC13); `..`, link and
HEAD handling, also covered by the server unit tests (AC16).

## Human verification

- T5, 2026-12-30, at c0cc0ce: "Looks and sounds good.  Would there be a way to stop the stutter
  when seeking?"
- T9, 2026-12-30, at b9d6588: "All looking good"
- Review gate, 2026-12-30, code of f125261, the two slider fixes (held past the end; press while
  loading): "both slider checks work, approve and open the PR". The leading-slash and logging fixes
  are covered by tests only.
- The user's own `.m4a`, `.aac`, `.flac`, `.ogg` and `.opus` files: "Not tried".

## Gaps

- **AC14 screen reader:** not checked by a person. Chromium's accessibility tree, read through
  DevTools, gives the slider's value text as "0", also in a bare page (Chromium, Edge and Chrome);
  cause not known. So it is unproven whether a screen reader reads "0:23 of 1:00" or a raw number,
  and how it behaves while the value of a focused slider changes.
- Audible quality (clicks, gaps, output latency): headless tests prove signal and audio-clock timing
  only.
- On-screen position is refreshed every 100 ms, so the shown value can be that old while playing
  (58-91 ms seen). The 50 ms result is for each newly reported value.
- Real files: the generated FLAC, Ogg Opus, AAC and M4A decode in Playwright Chromium, which shows
  the formats and route work, not that any given file does. Ogg Vorbis was not generated. The
  user's own files are untried (accepted).
- AC12 covers a reload on Practice. A reload on Library or Review does not bring the track back (the
  app forgets the last track on reload, as since issue 4; not re-tested).
- The specs run in Playwright Chromium only.
- Back/forward cache restore with the player loaded, and touch or pen dragging: not tested.
- Timing limits were measured to DOM updates, not painted frames.

Accepted by the user at the testing gate, 2026-12-30: the on-screen lag, the reload on Library or
Review, and the unchecked screen reader speech.

## Verification

`verify.sh` at cdd757e, clean tree (run again by the orchestrator):

- RESULT step=lint exit=0
- RESULT step=typecheck exit=0
- RESULT step=test exit=0 (1447 passed)
- RESULT step=build exit=0
- RESULT step=test:e2e exit=0 (435 passed, 41 skipped)
- RESULT commit=cdd757e dirty=0

`player.spec.ts --repeat-each=3` at cdd757e: 194 passed (the tester's run).

## Status: APPROVED
