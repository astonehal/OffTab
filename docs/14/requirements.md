# Issue 14: Audio playback engine (play/pause/stop/seek)

Source: https://github.com/astonehal/OffTab/issues/14  |  Milestone: Phase 2: Backing Track Playback

## Summary (in our own words)

The track open in Practice can be heard. The app loads and decodes its audio file and offers
play/pause, stop, a seek slider and current time / duration (the controls were decided by the user
on 2026-12-29). Playback belongs to the app, not to the Practice view, so changing views does not
disturb it. Its position and duration are available to later features.

## Overview cross-references

- Section 3, milestone 2 (Backing Track Playback): "Audio playback engine (play/pause/stop/seek)".
  The other items there are #15-#19.
- Section 3, milestone 3: recording synced to playback (#20) will rely on this playback position.
- Section 2: local only. Audio goes from `tracks/` to the browser through the app's own Vite server.
- Conflicts with the issue: none.

## Prerequisites

- On `main`: the track list and sidecar loader, `src/data/trackLibrary.ts` (`Track.path`), and
  `PracticeView.tsx`, which shows the track named by `?track=` and says "Playback comes later."
- On `main`: the server plugin lists folders at `/api/tracks` only. `server/trackPlugin.ts` has no
  route to a file, so there is no content type or range handling for audio. This issue adds the
  route. (The dev server's ordinary static serving may expose files under `tracks/`, not checked;
  the preview server of the built app cannot rely on that.)
- Not present: `src/audio/` or any audio code. This issue adds it.

## Acceptance criteria

1. (AC1) Given a track with a valid sidecar and a decodable audio file (`.mp3`, `.wav`, `.flac`,
   `.ogg`, `.opus`, `.m4a`, `.aac`), when it is opened in Practice, then the file is loaded and
   decoded, and the controls show position 0:00 and its duration, without starting to play. This
   works on both the dev and preview servers.
2. (AC2) Given a loaded track, when the user plays, pauses, stops or seeks, then:
   - Play starts from the current position, and Pause holds it.
   - Stop silences the track and returns to 0:00.
   - Seeking while playing continues from the new position. Seeking while paused or stopped moves
     the position and stays silent.
   - The reported position stays within 50 ms of the audio actually scheduled, also after 20 mixed
     play, pause and seek actions.
3. (AC3) Given a loaded track, when other code or the UI asks for playback information, then state
   (stopped, playing, paused), position and duration are available. The view shows position and
   duration as m:ss (h:mm:ss from one hour), and the time and slider update at least 4 times a
   second while playing.
4. (AC4) Given a track is playing, when the user goes to Library or Review and back (by nav links or
   browser Back/Forward), then the audio continues without restart, gap or jump, and Practice shows
   the current position and Pause. A paused track keeps its position. After repeated navigation and
   play/pause/seek, at most one sound source is active (none when paused or stopped) and the app has
   created only one audio context.
5. (added) Given a track is loading or decoding, when Practice is shown, then a loading message
   appears, play, stop and seek are unavailable, and the fretboard stays usable.
6. (added) Given the audio file cannot be fetched (server stopped, file removed after listing), when
   loading fails, then Practice says the audio could not be loaded and offers "Try again".
7. (added) Given a corrupt or unsupported audio file, when decoding fails, then Practice says the
   file cannot be played and names it. Controls are unavailable and the rest of the view works.
8. (added) Given a track "cannot be opened" (invalid or missing sidecar) or is not found, when
   Practice is shown, then there are no player controls.
9. (added) Given a track is playing or paused, when a different track is opened in Practice, then
   the old audio stops and the new track loads stopped at 0:00. Browsing the Library alone does not
   stop it. If loads overlap, only the last opened track can ever play.
10. (added) Given a track is playing, when the user returns to Practice and it can no longer be
    shown (removed, sidecar now invalid, listing failed), then playback stops.
11. (added) Given a playing track, when it reaches the end, then it stops, the position returns to
    0:00 and the button shows Play.
12. (added) Given a track was playing, when the page is reloaded, then the same track loads stopped
    at 0:00.
13. (added) Given only the keyboard, when the user tabs through Practice, then play/pause, stop and
    the slider are reachable and operable, with visible focus. On the slider, Left/Right move 5
    seconds and Home/End go to the start and end. Focus stays on a button after it is used.
14. (added) Given a screen reader, when it reaches the controls, then the buttons are named by their
    current action ("Play" or "Pause", and "Stop"), the slider is named and its value reads as a
    time out of the duration, and the running time is not announced continuously.
15. (added) Given the user drags the slider, when dragging, then the time readout follows the thumb
    and playback does not move it back. The audio jumps once, on release.
16. (added) Given a request to the new audio route, when it names anything other than an audio file
    that the listing would show (`..`, links, names starting with ".", non-audio files), then no
    file content is returned. Only GET and HEAD are accepted.
17. (added at review, 2026-12-30) Given a track was playing when the slider drag began, when the
    audio reaches its end while the thumb is still held, then the button keeps showing "Pause", and
    releasing after a move plays from the released position (at the very end it stops at 0:00).
    Releasing without a move leaves it stopped at 0:00.

Notes:

- "Local audio file" means a file in `tracks/`. There is no file picker.
- "Position" is what the app has sent to the audio output. Compensating for output-device delay is
  left to #20.
- Returning to the same track reuses the loaded audio. A file replaced under the same name is picked
  up after a page reload.
- Test audio is generated (public-repo rule). Playwright's Chromium may not decode `.m4a` or `.aac`,
  so those two may need a manual check in Chrome or Edge.
- Existing text and tests for "Playback comes later." will change.

## Out of scope

- Tempo change and time-stretch (#15, #16), A/B loops (#17), drone (#18), chord timeline (#19),
  recording (#20).
- Volume and mute, waveform, repeat, playlists or next/previous.
- App-wide keyboard shortcuts such as Space to play (milestone 6).
- A mini-player or playing indicator outside Practice.
- Saving position across reloads.
- File picker, upload or drag-and-drop.

## Open questions

1. Should a playing track keep playing while you are on Library or Review, with the controls only in
   Practice (you return there to pause it)? Recommended: yes. It reads "survives view navigation" as
   uninterrupted sound; pausing on leave is the alternative.
2. Is 50 ms an acceptable tolerance between the reported position and the audio (AC2)? Recommended:
   yes. It is unnoticeable on screen, and #20 can tighten it if recording needs to.
3. At the end of a track, should it stop and return to 0:00 (AC11), not stay at the end or repeat?
   Recommended: yes. Play then starts it again, and repeating belongs to #17.
4. Should the arrow keys on the seek slider move 5 seconds (AC13)? Recommended: yes.

## Status: APPROVED
