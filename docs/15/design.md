# Issue 15: Design

## Architecture notes

This is a spike. The deliverable is `docs/15/findings.md` with a recommendation. There is no TDD, and
nothing in `src/` changes.

### Questions

1. Which free-licence approach meets the bar at 50-120%: listening 4+ at 75-120% and 3+ at 50%,
   processing under 25% of real time, no dropouts in 60 s, tempo change audible within 200 ms?
2. How far is the reported position (original-track seconds) from the audio across tempo changes,
   pause and seek?
3. What would #16 change in `player.ts` and `transport.ts`, and what does it mean for #17 and #20?

### Candidates

| Candidate | Version, licence | Evaluated | Notes |
|---|---|---|---|
| Signalsmith Stretch (WASM AudioWorklet) | `signalsmith-stretch` 1.3.2, MIT | Run | Takes sample buffers; has `schedule({input, rate, output, active})`, `latency()`, `inputTime`. No TypeScript types |
| SoundTouchJS (AudioWorklet) | `@soundtouchjs/audio-worklet` 2.1.1, MPL-2.0 | Run | The source node's `playbackRate` sets tempo and the worklet corrects pitch. No position or seek API of its own |
| `HTMLMediaElement.preservesPitch` | Browser built-in | Run | No dependency. Chromium uses WSOLA (20 ms window, 30 ms search). Replaces the #14 buffer source with a media element |
| Rubber Band (`rubberband-wasm` 3.3.0, GPLv2; `rubberband-web` 0.2.1, GPL-2.0-or-later) | GPL or paid commercial (fee not listed on the licence page read) | Desk only | Reference only, not installed |
| Tone.js `GrainPlayer` | `tone` 15.1.22, MIT | Desk only | A new source per grain from a clock, plain fades, no waveform alignment. No public position; 5.4 MB package |
| `soundtouchjs` 0.3.0, `soundtouch-ts` 1.1.1 | LGPL-2.1 | Desk only | Older lines of the same algorithm |
| `@soundtouchjs/phase-vocoder-worklet` 2.1.1 (MPL-2.0); hand-written WSOLA or phase vocoder | | Not run | Revisit only if all three fail (AC8) |

Baseline and control: a plain `AudioBufferSourceNode`. At 100% it must measure as error-free. With
`playbackRate` alone at 50% it must fail the pitch check. This shows the analysis can tell right from
wrong.

### Preliminary probes

Playwright Chromium 161, this machine, throwaway scripts outside the repo. The findings must use
numbers from the committed command.

- Signalsmith and the SoundTouch processor both render in an `OfflineAudioContext`. A 440 Hz tone at
  50, 75, 100 and 120% stayed within 3 cents (Signalsmith) and 1 cent (SoundTouch).
- SoundTouch output starts with about 130-150 ms of silence. Its `processOffline` sizes the output as
  input/rate, so the delayed tail is cut off. The harness pads its own renders instead.
- Signalsmith `latency()` returned 0.12 s.
- A media element routed through `createMediaElementSource` kept 440 Hz at 50% and 120%.
- `AudioContext.playbackStats` (`underrunDuration`, `underrunEvents`) exists. `renderCapacity` does
  not.

### Layout (`spikes/15-tempo/`)

```
package.json, package-lock.json, README.md (the commands), vite.config.ts
index.html, prototype.ts          listening page (plain TS, no React)
measure.html, measure/run.ts      Node runner: Vite + Playwright
measure/page.ts, recorder.js      in-browser measurements, capture worklet
engines/{types,signalsmith,soundtouch,element}.ts
lib/{signals,analysis}.ts         generated audio and pure analysis
signalsmith.d.ts
```

### State, clock and resources

- The clock is `AudioContext.currentTime`. The page creates and resumes one context on the first
  click, and it lives as long as the page.
- Each engine instance owns its nodes. `dispose()` stops and disconnects them; the element engine
  also pauses the element and revokes its object URL. Disposal happens on engine or file change.
- The position readout's animation frame is cancelled on stop and on dispose. The recorder node is
  disconnected after each run. The runner closes the browser and the Vite server in a `finally`.
- A file, engine or tempo change during playback or during the "20 changes" run cancels the run, and
  file and engine changes also dispose the engine.
- End of track: the engine stops at 0:00, as the player does.
- A file that fails to decode shows an error.
- Scores are kept in `localStorage` as `{version: 1, scores}` under `offtab-spike15`. Missing, corrupt
  or other-version data is discarded. If a write fails, the page says to copy the results now.

### Position in each engine

- Signalsmith: schedule changes `latency()` ahead, then position = `input + (now - output) * rate`,
  re-anchored at each change. `inputTime` is only a cross-check.
- SoundTouch: the same anchor arithmetic on the source node, minus `delay * rate`. Seek and pause
  need a new source, and probably a new worklet node to flush old audio (checked in T2).
- Element: `element.currentTime`.

### How each measure is taken

All generated audio is stereo, 48 kHz. Tempos are 50, 75, 100 and 120%. The machine, the browser and
its version are recorded. Live measures capture the graph output with a recorder worklet, stamped on
the same context clock.

| Measure | Method |
|---|---|
| CPU | Offline render of 60 s of synthetic drums plus chords. Wall time / output duration x 100. One warm-up discarded, median of 3; the plain-node render time is shown beside it. The element cannot render offline |
| CPU, live cross-check (all three) | Change in Chromium process CPU time (CDP `SystemInfo.getProcessInfo`, renderer and audio service) over the 60 s run, minus the plain node at 100%. Rough and not comparable with the offline figure. For the element it is the only CPU number |
| Dropouts over 60 s | Headed browser, real output device, page idle. `playbackStats` underrun events and duration; gaps over 5 ms in the captured tone; SoundTouch `metrics.underrunCount`; the user's ears on real clips. Graph capture alone cannot see device underruns |
| Play latency | Context time of the `play()` call to the first captured sample above threshold |
| Tempo-change latency | Marker signal (below), steps 100 to 50% and 50 to 120%. Fit output time against original time on 2 s each side. Latency = intersection of the two lines minus the command time. Median of 5 |
| Fixed processing delay | First-onset offset at 100% against the plain node |
| Position error | Marker signal, live. A fixed script of 20 tempo changes with pause, resume and seek between and together with them. Each marker's captured time gives the reported position then, compared with the marker's known original time. Report the largest absolute error, excluding the 200 ms after each command (settling, covered by the latency figure). State the harness's own error on the plain node |
| Pitch | 82.4, 440 and 1318.5 Hz sines. Frequency from interpolated zero crossings, in cents: mean, and worst 200 ms window (shows warble). Pass within 10 cents |
| Duration | First to last marker in a 30 s input, against input spacing / rate. Pass within 1% |
| Load | Time from decoded buffer to ready, for a 5-minute stereo buffer (Signalsmith copies samples into the worklet) |
| Built app | `vite build` of the prototype to `test-results/spike-15/dist`, then the pitch check against it. Signalsmith builds its worklet from a function's source text, which bundling or minifying could break (not checked) |

Marker signal: a 50 ms shaped tone burst every 250 ms, cycling through 16 frequencies. Pitch is
preserved, so the frequency identifies the burst. The burst's energy centre gives its time.

### Listening

- Clips of about 30 s go in `tracks/spike-15/` as `drums.*`, `chords.*` and `sustained.*`. The folder
  is git-ignored; audio extensions are also ignored everywhere. They will show up in the app's Library
  under `spike-15`.
- The page reads a clip through a file input, so no server code touches `tracks/`.
- Engines are shown as A, B and C in random order, revealed on request.
- There are 36 ratings (3 engines, 3 clips, 4 tempos), each 1-5 with an artifact note. "Copy results"
  gives a markdown table.

### Commands

In the spike README. The root `npm ci` comes first, for Vite and Playwright.

```
npm --prefix spikes/15-tempo ci
npm --prefix spikes/15-tempo run measure       # all comparisons; -- --only=cpu|pitch|live for one
npm --prefix spikes/15-tempo run dev           # prototype at http://127.0.0.1:5175/
```

`measure` prints markdown tables and writes JSON to `test-results/spike-15/` (git-ignored, and cleared
by e2e runs). Port 5175 avoids the app and e2e ports.

### Effect on repo tooling

| Tool | Effect |
|---|---|
| `tsc` (root `include`), Vitest (`src/`, `server/`), Playwright (`e2e/`), `vite build` (root `index.html`) | Do not reach `spikes/`. No change |
| Vite **dev** server | **Change needed.** With no entries set, Vite's dependency scan globs `**/*.html`, so the app's `npm run dev` would crawl the spike pages and, without the spike's packages, fail to resolve them. Add `optimizeDeps: { entries: ['index.html'] }` to the root `vite.config.ts` |
| ESLint, Prettier | Both do check `spikes/`. No change: the spike code must pass. `recorder.js` needs a `/* global */` line. No build output or generated JSON goes inside `spikes/` (ESLint ignores only the root `dist`) |

The spike TypeScript is not type-checked by `verify.sh`. T1 to T5 run `npx tsc` with a small
`spikes/15-tempo/tsconfig.json`.

## Interfaces

```ts
// spikes/15-tempo/engines/types.ts
export type EngineId = 'signalsmith' | 'soundtouch' | 'element';

export interface TempoEngine {
  load(file: { buffer: AudioBuffer; blob: Blob }): Promise<void>;
  play(): Promise<void>;
  pause(): void;
  stop(): void;
  seek(seconds: number): void; // original-track seconds
  setRate(rate: number): void; // 0.5 to 1.2
  position(): number; // original-track seconds
  dispose(): void;
}
export type CreateEngine = (context: AudioContext, output: AudioNode) => TempoEngine;
```

The offline CPU, pitch and duration renders wire the two worklets directly, not through this
interface. Nothing in `src/` depends on any of it. For #16, the findings describe the changes needed:
a rate in `Transport`, the player commands, reset to 100% on a new track, loop points and recording
sync.

## Dependencies added

In `spikes/15-tempo/package.json` only. The root `package.json` and lock file are unchanged.

| Name | Version | Licence | Unpacked size | Why |
|---|---|---|---|---|
| `signalsmith-stretch` | 1.3.2 | MIT | 232 kB | Candidate. npm release June 2025; upstream repo active October 2026 |
| `@soundtouchjs/audio-worklet` | 2.1.1 | MPL-2.0 | 296 kB | Candidate. Released August 2026 |
| its dependencies: `@soundtouchjs/core`, `worklet-base`, `interpolation-strategy-lanczos` | 2.1.1 | MPL-2.0 (check each on install) | 224, 60, 65 kB | Pulled in by the above |

Obligations if #16 adopts one:

- MIT: ship the copyright notice. The npm package contains no licence file, so copy the text from the
  upstream `LICENSE.txt` (Copyright (c) 2022 Geraint Luff / Signalsmith Audio Ltd.).
- MPL-2.0: keep the notices, and publish any changes to MPL files under MPL.

The spike copies no third-party code into the repo.

## Task graph

| ID | Task | Type | Depends on | Files | ACs |
|----|------|------|------------|-------|-----|
| T1 | Scaffold, spike packages, Vite scan setting, generated signals and analysis with controls | claude-code | - | spike package files and `lib/`, `vite.config.ts` | 5, 9, 10 |
| T2 | Three engines behind `TempoEngine` | claude-code | T1 | `engines/`, `signalsmith.d.ts` | 1, 6 |
| T3 | Runner: CPU, pitch, duration, load | claude-code | T2 | `measure/`, `measure.html` | 1, 2, 3, 5 |
| T4 | Runner: latency, dropouts, position, built app | claude-code | T3 | `measure/` | 2, 5, 6 |
| T5 | Prototype page, blind listening, 20-changes button, README; screenshot shown to the user | claude-code | T2 | `index.html`, `prototype.ts`, `README.md` | 2, 3, 6 |
| T6 | Run measurements; draft findings (everything except ear results and the final recommendation) | claude-code | T4, T5 | `docs/15/findings.md` | 1, 2, 4, 7, 8, 9, 10 |
| T7 | Supply clips, try the prototype, listen and score; Claude then records the results and the recommendation | human | T6 | `docs/15/findings.md` | 2, 3, 4, 6, 8 |

### T7 steps (Claude starts the dev server first)

1. Put the three clips in `tracks/spike-15/`.
2. In Chrome or Edge, open `http://127.0.0.1:5175/`, use "Choose audio file" and pick a clip.
3. For each of A, B and C: press Play, click 50%, 75%, 100% and 120%, and enter a score and any
   artifact (smeared hits, warble, echo). Repeat for each clip. Use headphones.
4. At 50%, 75% and 120%, say whether the tempo changes and the pitch stays.
5. Try Play, Pause, the seek slider and Stop freely. Let one clip run to its end.
6. For each engine, press "Run 20 changes" and note any click or gap.
7. Press "Copy results" and paste them into the chat.

### Time box

About 2 hours of Claude's working time for T1-T6, including measurement runs, with the user's
listening in T7 on top. A candidate still not working after three fix attempts is dropped and
recorded in the findings; at least two must remain (AC1). No extra candidates are added inside the
time box.

`README.md` at the root stays true, because the app does not change. AC9 is checked in T6:
`verify.sh` passes, a search finds no `spikes` import in `src/`, root `dependencies` are unchanged,
and `npm run dev` shows no dependency-scan error on a checkout without the spike's packages.

```yaml
tasks:
  - id: T1
    type: claude-code
    depends_on: []
    files: [spikes/15-tempo/package.json, spikes/15-tempo/package-lock.json, spikes/15-tempo/vite.config.ts, spikes/15-tempo/tsconfig.json, spikes/15-tempo/lib/signals.ts, spikes/15-tempo/lib/analysis.ts, vite.config.ts]
    summary: Scaffold the spike, install its packages, limit the app's Vite scan to index.html, write generated signals and pure analysis
  - id: T2
    type: claude-code
    depends_on: [T1]
    files: [spikes/15-tempo/engines/types.ts, spikes/15-tempo/engines/signalsmith.ts, spikes/15-tempo/engines/soundtouch.ts, spikes/15-tempo/engines/element.ts, spikes/15-tempo/signalsmith.d.ts]
    summary: Signalsmith, SoundTouch and media element engines behind TempoEngine
  - id: T3
    type: claude-code
    depends_on: [T2]
    files: [spikes/15-tempo/measure.html, spikes/15-tempo/measure/run.ts, spikes/15-tempo/measure/page.ts]
    summary: One-command runner for CPU, pitch, duration and load, with baseline controls
  - id: T4
    type: claude-code
    depends_on: [T3]
    files: [spikes/15-tempo/measure/run.ts, spikes/15-tempo/measure/page.ts, spikes/15-tempo/measure/recorder.js]
    summary: Live latency, dropout and position-error runs, and the built-app check
  - id: T5
    type: claude-code
    depends_on: [T2]
    files: [spikes/15-tempo/index.html, spikes/15-tempo/prototype.ts, spikes/15-tempo/README.md]
    summary: Prototype page with blind listening and a 20-changes button; show a screenshot
  - id: T6
    type: claude-code
    depends_on: [T4, T5]
    files: [docs/15/findings.md]
    summary: Run the measurements, draft the findings, check that the app is unaffected
  - id: T7
    type: human
    depends_on: [T6]
    files: [docs/15/findings.md]
    summary: User supplies clips, tries the prototype and scores by ear; results and recommendation are then recorded
```

## Amendment 2026-12-30: listening material

At the design gate the user wrote: "I have supplied a number of backing tracks in
docs/15/SuppliedBackingTracks. Their Title metadata contains the key." (path shortened from the
absolute one). The listening clips are chosen from that folder instead of `tracks/spike-15/`, so T7
step 1 is already done. The files are git-ignored by their audio extension and are never committed.
No BPM is needed: tempo is a percentage of the original. They are full tracks, not 30 s clips, and
are `.m4a`, so they are only for listening in Chrome or Edge; the measurements use generated audio.

## Amendment 2026-12-30: Signalsmith preset

The default preset reads about 0.45 Hz sharp, which fails the 10 cent limit on low E. Asked which
setting to hear, the user chose "Switch to cheaper". The engine now uses the library's `cheaper`
preset; the default is still measured offline, as `signalsmith-default`. No new task or dependency.

## Amendment 2026-12-30: echo count and main-burst position error

With the `cheaper` preset the position test failed, because it counted faint copies of a burst as
bursts in the wrong place. `measure` now also counts those copies (`--only=echo`) and reports the
position error for the strongest piece of each burst beside the raw figure (`--only=position` runs
that test alone). The raw figure and its limit are unchanged.

## Amendment 2026-12-31: default preset after review

Review showed that the `cheaper` preset adds clicks and that its low E miss was a counting fault.
Offered a blind comparison, the user rated both and chose "Default". The engine uses the default
preset again; `cheaper` is measured offline as `signalsmith-cheaper`. Also added: a silent click and
peak test (`measure -- --only=clicks`) and the comparison page at `?compare=preset`.

## Status: APPROVED
