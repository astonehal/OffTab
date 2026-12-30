# Issue 14: Design

## Architecture notes

**Modules**

| File | Role |
|---|---|
| `src/lib/transport.ts` (new) | Pure play/pause/stop/seek and position arithmetic |
| `src/lib/formatTime.ts` (new) | `m:ss`, `h:mm:ss` from one hour, rounded down |
| `src/audio/player.ts` (new) | Owns the `AudioContext`, the decoded buffer and the one source node; external store |
| `src/data/trackLibrary.ts` | Adds `fetchAudio` |
| `src/components/PlayerControls.tsx` (new) | Buttons, time readout, seek slider, loading and error messages |
| `src/App.tsx`, `src/components/PracticeView.tsx` | Own and pass the player; load and unload |
| `server/trackLibrary.ts`, `server/trackPlugin.ts` | New `GET/HEAD /api/audio?track=<path>` |

**Data flow.** `SelectedTrack` settles the listing and calls `player.load(track.path)`; the player
fetches `/api/audio` and calls `decodeAudioData`; the controls read it through
`useSyncExternalStore`.

**State**

- `App` holds the player (`const [player] = useState(() => createPlayer())`), so it outlives
  Practice, like `labelMode`. It is passed down as a prop, so tests can give `PracticeView` a fake.
- The player holds track, load state, play state and duration. The position is computed on demand,
  never stored as a ticking value.
- `PlayerControls` holds only the displayed position and the drag draft.

**Clock**

- The clock is `AudioContext.currentTime`.
- Playing creates a new `AudioBufferSourceNode` and calls `start(when, offset)` with
  `when = currentTime + 0.02`.
- Position is `offset + max(0, currentTime - when)`, clamped to the duration, so it matches what was
  scheduled.

**Unlocking**

- The one context is created on the first `load`. Creating the player itself is inert.
- With no prior gesture, such as a reload, the context is `suspended`. Chromium then logs a console
  warning (not an error), and decoding still works.
- `play()` calls `resume()` synchronously in the click whenever the state is not `running`, then
  schedules without awaiting.
- Checked: `start()` on a suspended context followed by `resume()` played exactly from `when`.

**Load and unload** (one effect in `SelectedTrack`)

```ts
// undefined while the listing loads; null when the track cannot be shown
const wanted = listing.status === 'loading' ? undefined : track?.sidecar.ok ? track.path : null;
useEffect(() => {
  if (wanted) player.load(wanted);
  else if (wanted === null || player.getSnapshot().track !== path) player.unload();
}, [player, path, wanted]);
```

- A different track stops the old one as soon as it is opened (AC9). The same track keeps playing
  while its listing reloads (AC4).
- A removed file, invalid sidecar or failed listing unloads (AC10).
- The effect has no cleanup, because leaving Practice must not stop playback. `load` and `unload`
  are idempotent, so StrictMode's double run is harmless.
- `load` of the same track does nothing while loading or ready. After an error it retries, so "Try
  again" is just `load`.
- `PlayerControls` treats a snapshot for another track as loading, so it never shows the old track's
  controls.
- `/practice` with no `?track=` (reachable by Back) leaves playback running.

**Resources**

| Resource | Released by |
|---|---|
| `AudioContext` | Never closed; one per page, released with the page |
| Source node | `onended = null`, `stop()`, `disconnect()` on pause, stop, seek, unload, new load; also after a natural end |
| Fetch | `AbortController`, aborted by unload or a newer load |
| Decode | Cannot be aborted; the result is dropped if its controller was aborted (AC9) |
| Decoded buffer | Reference dropped on unload or new load; only one is kept (about 23 MB per minute, 48 kHz stereo) |
| Position interval (100 ms) and subscription | Effect cleanup in `PlayerControls` |
| Server file handle | Closed by the stream `pipeline`, and directly for HEAD or errors |

**Position display.** `useState(() => player.getPosition())`, refreshed by a subscription and a
100 ms interval (AC3). `getPosition` is not passed to `useSyncExternalStore`: its value changes
between calls.

**Server boundary (AC16)**

- `findAudioFile` splits the path and reuses `findFolder`, which matches exact `readdir` names and
  rejects links and dot folders.
- The file must be an exact `readdir` entry with `isFile()` true, pass `isSafeSegment` and pass
  `isAudioName`.
- A refused or missing file (including `ENOENT` in a race) gets 404. Other errors get 500 with no
  path in the body. Methods other than GET and HEAD get 405.
- Headers: `Content-Type` by extension, `Content-Length`, `Cache-Control: no-store`,
  `Cross-Origin-Resource-Policy: same-origin`, `X-Content-Type-Options: nosniff`.
- The whole file is streamed; `Range` is ignored. Vite's host check and CORS apply as they do to
  `/api/tracks`.
- The dev server's ordinary static serving of `tracks/` is not this route and is unchanged (not
  checked).

**Controls**

- Buttons have visible text "Play"/"Pause" and "Stop". Focus stays because they are the same
  elements, and Stop is never disabled while the track is ready.
- While not ready, all controls are `disabled`.
- Messages: "Loading the audio..." (`role="status"`); "The audio could not be loaded." with "Try
  again" (`role="alert"`, focus moves to the `h2` first, as in the listing error);
  "`<file name>` cannot be played." (`role="alert"`).
- Slider: `type="range"`, `step="any"`, `max={duration}`, `aria-label="Seek"`,
  `aria-valuetext="1:05 of 3:20"`. The readout is plain text with no live region (AC14).
- Keys: Left/Down and Right/Up call `seek(position -/+ 5)` with `preventDefault`. Home, End, PageUp
  and PageDown stay native.
- Seeking to the end while playing ends the track (stopped, 0:00). `play()` at the end while paused
  starts from 0.
- Drag: `pointerdown` (button 0 only) sets a ref. `onChange` then updates only the draft, which
  drives the thumb and readout. `lostpointercapture` commits one seek. With no drag, `onChange`
  seeks at once. Arrow keys are ignored during a drag.

**Checked in Playwright Chromium**

| Behaviour | Result |
|---|---|
| Corrupt, empty or header-only input to `decodeAudioData` | `EncodingError` |
| Truncated WAV | Decodes the part present |
| Input buffer after decoding | Detached |
| `start` twice, `stop` before `start` | `InvalidStateError` |
| Negative offset | `RangeError` |
| Offset at or past the end | `onended` fires almost at once |
| `onended` after `stop()` | Fires, asynchronously |
| `resume()` without a gesture | Stays pending until a click |
| Dragging a range away and back before release | No `change` event, so release uses `lostpointercapture` (fires, also when released outside the window) |
| Right click on a range | No input, no capture |
| `preventDefault` on arrow `keydown` | Stops the native step |

- `page.evaluate` counts as a user gesture, so an unlock test must not rely on the context being
  suspended after one.
- Silent MPEG frames generated in code decode as MP3.

**Not checked**

- Controls layout at any width.
- How screen readers announce a focused slider whose value changes while playing (AC14 risk).
- Restore from the back/forward cache.
- Decoding of real `.flac`, `.ogg`, `.opus`, `.m4a` and `.aac` files. `canPlayType` reports all of
  them "probably", which is not proof.

**Existing tests that will change**

- "Playback comes later" assertions in `PracticeView.test.tsx` and `e2e/library.spec.ts`.
- `PracticeView.test.tsx` needs a ready fake player. `App.test.tsx` needs the audio fetch and
  context stubbed.
- The server test "there is no file route" is renamed; it still holds for `/api/tracks/...`.
- `e2e/trackFixtures.ts` writes placeholder bytes, which would now show a decode error. Audio names
  get a short generated WAV by default.
- `e2e/boxes.spec.ts` expects no buttons and one live region in the whole accessibility tree.
- The request-counting tests in `boxes.spec.ts` and `labels.spec.ts` must wait for the audio to be
  ready first.

**Testing AC2 and AC4.** Phase 4 can wrap `AudioContext` and
`AudioBufferSourceNode.prototype.start/stop` with `addInitScript`, so the app needs no test hooks.
After a pause or a paused seek, the slider value equals the reported position exactly.

## Interfaces

```ts
// src/lib/transport.ts
export type PlayState = 'stopped' | 'playing' | 'paused';
export interface Transport { state: PlayState; offset: number; startedAt: number }
export const STOPPED: Transport;
export function positionAt(t: Transport, now: number, duration: number): number;
export function playFrom(t: Transport, when: number, duration: number): Transport; // offset >= duration restarts at 0
export function pauseAt(t: Transport, now: number, duration: number): Transport;
/** Clamps; ignores non-finite. Keeps the state; while playing restarts at `when`, or STOPPED at the end. */
export function seekTo(t: Transport, seconds: number, when: number, duration: number): Transport;

// src/lib/formatTime.ts
export function formatTime(seconds: number): string;

// src/audio/player.ts
export type AudioState = 'idle' | 'loading' | 'ready' | 'load-error' | 'decode-error';
export interface PlayerSnapshot {
  track: string | null;   // Track.path
  audio: AudioState;
  state: PlayState;
  duration: number;       // 0 unless ready
}
export interface Player {
  subscribe(listener: () => void): () => void;
  getSnapshot(): PlayerSnapshot;  // new object after every command, stable between
  getPosition(): number;          // seconds, from the audio clock
  load(track: string): void;
  unload(): void;
  play(): void;                   // call from a user gesture; no-op unless ready
  pause(): void;
  stop(): void;
  seek(seconds: number): void;
}
export function createPlayer(deps?: {
  createContext?: () => AudioContext;
  fetchAudio?: (track: string, signal: AbortSignal) => Promise<ArrayBuffer>;
}): Player;

// src/data/trackLibrary.ts
export function fetchAudio(track: string, signal: AbortSignal): Promise<ArrayBuffer>; // rejects on !ok

// server/trackLibrary.ts
export function findAudioFile(rootDir: string, track: string): Promise<string | null>;
```

`getPosition`, `duration` and `state` are what #19 and #20 read. Nothing is added for tempo, loops or
drone.

## Dependencies added

None.

## Task graph

| ID | Task | Type | Depends on | Files | ACs |
|----|------|------|------------|-------|-----|
| T1 | Transport and time formatting | claude-code | - | `src/lib/` | 2, 3, 11 |
| T2 | Audio route | claude-code | - | `server/` | 1, 16 |
| T3 | Player engine and audio fetch | claude-code | T1 | `src/audio/`, `src/data/` | 1-4, 6, 7, 9-12 |
| T4 | Controls wired into Practice | claude-code | T2, T3 | `src/components/`, App, CSS | 1, 3-11, 14 |
| T5 | Early look | human | T4 | none | 5, 14 |
| T6 | Slider drag and keyboard | claude-code | T5 | `PlayerControls` | 2, 13, 15 |
| T7 | Fixtures and existing browser tests | claude-code | T4 | `e2e/` | 1, 8 |
| T8 | README | claude-code | T4 | `README.md` | 1 |
| T9 | Listening try-out | human | T6, T7, T8 | none | 1-15 |

```yaml
tasks:
  - id: T1
    type: claude-code
    depends_on: []
    files: [src/lib/transport.ts, src/lib/transport.test.ts, src/lib/formatTime.ts, src/lib/formatTime.test.ts]
    summary: Pure transport and formatTime with tests, including 20 mixed actions, end clamping, restart at end and the one-hour boundary.
  - id: T2
    type: claude-code
    depends_on: []
    files: [server/trackLibrary.ts, server/trackLibrary.test.ts, server/trackPlugin.ts, server/trackPlugin.test.ts]
    summary: findAudioFile and GET/HEAD /api/audio; test on dev and preview the bytes, headers, traversal, links, dot names, non-audio, methods and foreign Host; update the plugin comment and renamed test.
  - id: T3
    type: claude-code
    depends_on: [T1]
    files: [src/audio/player.ts, src/audio/player.test.ts, src/data/trackLibrary.ts, src/data/trackLibrary.test.ts]
    summary: createPlayer with a fake context in tests; one context, one source, overlapping loads, errors and retry, natural end, stale onended.
  - id: T4
    type: claude-code
    depends_on: [T2, T3]
    files: [src/components/PlayerControls.tsx, src/components/PlayerControls.test.tsx, src/components/PracticeView.tsx, src/components/PracticeView.test.tsx, src/App.tsx, src/App.test.tsx, src/app.css]
    summary: Buttons, readout, basic slider, messages, load/unload effect, focus ring on the slider; remove "Playback comes later"; take screenshots at 1280 and 360 px.
  - id: T5
    type: human
    depends_on: [T4]
    files: []
    summary: With a track in tracks/, run npm run dev, open Library, click the track, look at the controls (and the T4 screenshots), press Play and Pause. Say whether placement and look are right.
  - id: T6
    type: claude-code
    depends_on: [T5]
    files: [src/components/PlayerControls.tsx, src/components/PlayerControls.test.tsx, src/app.css]
    summary: Drag draft with one seek on release, arrow keys 5 s, Home/End, any changes from T5.
  - id: T7
    type: claude-code
    depends_on: [T4]
    files: [e2e/audioFixtures.ts, e2e/trackFixtures.ts, e2e/library.spec.ts, e2e/boxes.spec.ts, e2e/labels.spec.ts]
    summary: Generated tone WAV and silent MP3; audio names default to a valid WAV; update the affected existing specs (and any other that the run shows).
  - id: T8
    type: claude-code
    depends_on: [T4]
    files: [README.md]
    summary: Say the Practice view plays the track and describe the controls; playback continues on other views; the server also serves the audio files.
  - id: T9
    type: human
    depends_on: [T6, T7, T8]
    files: []
    summary: In Chrome or Edge, npm run dev; Library, open a track, Play, listen; drag the slider; Tab to it and use arrows and End; Pause, Stop, Play; go to Library and Review and Back while playing; open another track; reload and press Play; try your own .m4a, .aac, .flac, .ogg and .opus files where you have them. Report anything wrong, including clicks or gaps.
```

## Choices made (user, 2026-12-30)

1. The controls go between the Key/Tempo boxes and the Scale dropdown.
2. Up/Down arrows on the slider also move 5 seconds.

## Amendment (2026-12-30, review round 1)

The user chose "Play from there" for a thumb held past the end of the track (AC17): "You were
playing when you grabbed the slider, so it carries on from where you let go. The button keeps
showing \"Pause\" while you hold, even after the sound ends."

`Player` gains two methods, used by `PlayerControls` for a drag:

```ts
hold(): void;                    // while held, a natural end leaves the state playing, with no source
letGo(to: number | null): void;  // a position seeks there; null (no move) stops if the track has ended
```

Pause, Stop, another load or unload during a drag ends or overrides the hold, and unmounting
calls `letGo(null)`. A press on the slider while the controls are disabled starts no drag, and a
drag under way is given up if they become disabled (review round 2).

The "Load and unload" effect above changed in review round 1: it compares the player's track with
`listed`, the path built from `splitTrackPath(path)` as the listing names it, not with the raw
`path`, so that a leading "/" in the address does not stop playback.

| ID | Task | Type | Depends on | Files | ACs |
|----|------|------|------------|-------|-----|
| T10 | Play on after a thumb held past the end | claude-code | T9 | `src/audio/`, `PlayerControls` | 11, 15, 17 |

```yaml
tasks:
  - id: T10
    type: claude-code
    depends_on: [T9]
    files: [src/audio/player.ts, src/components/PlayerControls.tsx, src/components/PlayerControls.test.tsx, e2e/player.spec.ts]
    summary: hold/letGo so that a drag begun while playing plays on from the released position.
```

## Status: APPROVED
