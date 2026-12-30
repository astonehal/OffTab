# Issue 15: Tempo control findings

Status of this document: measurements complete, **listening test not done**. The recommendation
waits for the listening scores.

## Candidates

| Approach | Version | Licence | Fee | Source | Obligations if #16 adopts it | Evaluated |
|---|---|---|---|---|---|---|
| Signalsmith Stretch (WASM AudioWorklet) | `signalsmith-stretch` 1.3.2 | MIT | none | https://github.com/Signalsmith-Audio/signalsmith-stretch | Ship the copyright notice and licence text. The npm package has no licence file; copy it from the upstream repo | Measured |
| SoundTouchJS (AudioWorklet) | `@soundtouchjs/audio-worklet` 2.1.1 | MPL-2.0 | none | https://github.com/cutterbl/SoundTouchJS | Keep the notices; publish changes to MPL files under MPL | Measured |
| `HTMLMediaElement.preservesPitch` | Chromium 161 | Part of the browser | none | https://developer.mozilla.org/en-US/docs/Web/API/HTMLMediaElement/preservesPitch | None | Measured |
| Rubber Band (WASM builds) | `rubberband-wasm` 3.3.0, `rubberband-web` 0.2.1 | GPLv2 / GPL-2.0-or-later, or paid commercial | Commercial fee not listed on the licence page | https://breakfastquay.com/rubberband/license.html | GPL would set the licence of the whole app. Outside the agreed licences | Desk only |
| Tone.js `GrainPlayer` | `tone` 15.1.22 | MIT | none | https://github.com/Tonejs/Tone.js | Ship the notice | Desk only |
| `soundtouchjs`, `soundtouch-ts` | 0.3.0, 1.1.1 | LGPL-2.1 | none | https://github.com/cutterbl/SoundTouchJS, https://github.com/kirbysayshi/soundtouch-ts | LGPL notices and replaceability | Desk only |

- Rubber Band was not run because it could not be adopted.
- `GrainPlayer` was not run: from reading it, it starts a new source per grain with plain fades and
  no waveform alignment, has no public position, and the package is large (5.4 MB).
- Changing only `playbackRate` on a plain source changes pitch. It is the `plain` control below.

## Summary against the thresholds

| Measure (threshold) | Signalsmith | SoundTouch | Browser `preservesPitch` |
|---|---|---|---|
| CPU (under 25% of real time) | pass: 2.5-3.0% offline | pass: 5-14% offline | pass: 0.6% of one core above plain, live at 50%. No offline figure |
| Dropouts, 60 s at 50% (none) | pass | pass | pass |
| Tempo-change latency (200 ms) | pass: about 120 ms | pass: 127-157 ms | pass: about 10 ms |
| Play latency (no threshold) | 120 ms | 151 ms | at most 20 ms |
| Position error (50 ms) | pass: 4-7 ms | pass: 10-30 ms | pass: 33-34 ms |
| Duration (within 1%) | pass | pass | pass |
| Pitch, 440 and 1318.5 Hz (10 cents) | pass | 440 Hz at 75% fails in its worst window (19 cents) | pass |
| Pitch, 82.4 Hz, low E (10 cents) | **fail**: 15.9 cents at 50%, 10.5 at 75% | **fail**: windows up to 11 cents at 50% and 102 at 75% | pass |
| Listening (4+ at 75-120%, 3+ at 50%) | not done | not done | not done |

The position figures are the range over the two live runs made while building; the table further
down is from the later one.

### Missed thresholds so far

- **Signalsmith, default preset**, reads about 0.4-0.5 Hz sharp. In cents that only matters at low
  notes. Its `cheaper` preset has no such offset and passes except at 50% on low E (19 cents mean,
  one window at 113). It was rendered offline only; the listening page uses the default preset.
- **SoundTouch** warbles in some 200 ms windows.
- Only the browser's own method is within 10 cents everywhere.

## How each would fit the player (#16)

All three need the same changes around the engine: a rate in `Transport`, `positionAt` advancing by
`elapsed * rate`, a re-anchor (`offset`, `startedAt`) on every rate change, a `setRate` command, and
reset to 100% in the player's `discard()`, which every new track goes through.

| | Signalsmith | SoundTouch | Browser `preservesPitch` |
|---|---|---|---|
| Play, pause, seek | Replace the buffer source with one stretch node; commands are `schedule()` calls about 120 ms ahead | Keeps the buffer source and adds a worklet node; a new pair on every play and seek | Replace decode and buffer source with a media element: `play()`, `pause()`, `currentTime` |
| Stop, end of track | No end event; the engine watches the position | A silent source must keep the node fed, or the last 130 ms are lost; the engine watches the position | `ended` event |
| Position | Audio clock plus our own anchors | The same, minus a delay that varies with tempo and is calibrated by us (the library reports none) | `element.currentTime`, not the audio clock |
| Looping (#17) | The library has `loopStart` / `loopEnd` (from its README; not tried) | The source node has its own loop points; whether the worklet joins cleanly is not tried | No range looping; seeking back at B would probably leave a gap (not tried) |
| Recording sync (#20) | 120 ms start delay must be allowed for | 107-133 ms delay must be allowed for | Position is less tightly tied to the audio clock |
| Other costs | Copies the samples into the worklet (83 ms for 5 minutes), so memory roughly doubles; its processor never stops, so nodes must be reused | Most CPU of the three | No dependency |

At 100%, #16 could keep today's plain source and switch engines only when the tempo changes; this
was not tried.

## Recommendation

**Pending the listening test.** The numbers do not decide it: the sound quality bar has not been
tested, and it is where these methods are likely to differ most.

## Limits of the measurements

- Latency figures exclude the output device's own delay.
- Pitch ignores loudness wobble, the gap detector ignores phase jumps, and capture records the left
  channel only. Clicks and sound quality need a listener.
- Dropouts were run at 50% only, on an idle machine.
- SoundTouch CPU swings between 5% and 14% by tempo; the cause was not investigated.
- The browser method's duration run at 50% found 135 markers where 120 were sent (some bursts split
  or doubled); not investigated. Its duration was still within 1%.
- SoundTouch's delay table was calibrated with the same kind of signal the position test uses.

## Measurements

Reproduce with `npm --prefix spikes/15-tempo ci` then `npm --prefix spikes/15-tempo run measure`
(see `spikes/15-tempo/README.md`). All audio is generated. These tables are from the run at commit
`79a6422`.

#### Machine

| CPU | Threads | RAM GiB | OS | Browser | Date |
| --- | --- | --- | --- | --- | --- |
| 11th Gen Intel(R) Core(TM) i7-11700F @ 2.50GHz | 16 | 32 | Windows 11 Home 10.0.26300 | Chromium 161.0.8219.4 (Playwright) | 2026-12-30 |

#### CPU: offline render of 60 s of output, wall time / duration (median of 3)

| Engine | 50% | 75% | 100% | 120% |
| --- | --- | --- | --- | --- |
| plain | 0.10% | 0.13% | 0.05% | 0.06% |
| signalsmith | 2.48% | 2.96% | 2.87% | 2.91% |
| signalsmith-cheaper | 2.47% | 2.34% | 2.38% | 1.85% |
| soundtouch | 13.24% | 4.95% | 14.20% | 7.89% |

#### Load: decoded 5-minute stereo buffer to ready (median of 3)

| Engine | ms |
| --- | --- |
| signalsmith | 82.6 |
| soundtouch | 18.0 |
| element | 55.8 |

#### Pitch: cents from the input tone, mean / worst 200 ms window (limit 10). "plain" is the control: it must fail away from 100%

| Engine | Tone | 50% | 75% | 100% | 120% |
| --- | --- | --- | --- | --- | --- |
| plain | 82.4 Hz | -1200.0 / -1200.0 FAIL | -498.0 / -498.0 FAIL | 0.0 / 0.0 pass | 315.6 / 315.6 FAIL |
| plain | 440 Hz | -1200.0 / -1200.0 FAIL | -498.0 / -498.0 FAIL | 0.0 / 0.0 pass | 315.6 / 315.6 FAIL |
| plain | 1318.5 Hz | -1200.0 / -1200.0 FAIL | -498.0 / -498.0 FAIL | 0.0 / -0.0 pass | 315.6 / 315.6 FAIL |
| signalsmith | 82.4 Hz | 15.9 / 16.3 FAIL | 10.5 / 10.8 FAIL | 9.7 / 10.3 FAIL | 8.6 / 9.0 pass |
| signalsmith | 440 Hz | 2.6 / 2.7 pass | 1.7 / 1.7 pass | 1.5 / 1.5 pass | 1.4 / 1.5 pass |
| signalsmith | 1318.5 Hz | 0.9 / 0.9 pass | 0.7 / 0.7 pass | 0.7 / 0.7 pass | 0.6 / 0.6 pass |
| signalsmith-cheaper | 82.4 Hz | 19.2 / 112.6 FAIL | 0.0 / -0.9 pass | 0.0 / -0.0 pass | -0.0 / -0.5 pass |
| signalsmith-cheaper | 440 Hz | 0.0 / -0.0 pass | -0.0 / 0.0 pass | 0.0 / 0.0 pass | 0.0 / -0.0 pass |
| signalsmith-cheaper | 1318.5 Hz | 0.0 / -0.0 pass | -0.0 / 0.0 pass | 0.0 / -0.0 pass | 0.0 / -0.0 pass |
| soundtouch | 82.4 Hz | -3.3 / -11.2 FAIL | 1.9 / 102.0 FAIL | 1.5 / 9.4 pass | -1.3 / -9.0 pass |
| soundtouch | 440 Hz | -0.1 / -0.8 pass | 0.7 / 19.4 FAIL | -0.0 / -0.0 pass | 0.1 / 0.4 pass |
| soundtouch | 1318.5 Hz | -0.1 / -0.2 pass | -0.0 / -1.1 pass | -0.0 / 0.0 pass | 0.1 / 0.4 pass |
| element | 82.4 Hz | -0.3 / -0.6 pass | -0.2 / -0.3 pass | 0.0 / 0.0 pass | 0.1 / 0.3 pass |
| element | 440 Hz | 0.0 / 0.0 pass | 0.0 / 0.0 pass | 0.0 / 0.0 pass | 0.0 / -0.0 pass |
| element | 1318.5 Hz | 0.0 / 0.0 pass | 0.0 / 0.0 pass | 0.0 / -0.0 pass | -0.0 / -0.0 pass |

#### Duration: first to last marker of 30 s against input spacing / tempo (limit 1%), markers found

| Engine | 50% | 75% | 100% | 120% |
| --- | --- | --- | --- | --- |
| plain | 0.00% (120/120) pass | 0.00% (120/120) pass | 0.00% (120/120) pass | -0.00% (120/120) pass |
| signalsmith | 0.25% (121/120) pass | -0.00% (120/120) pass | 0.00% (120/120) pass | -0.00% (120/120) pass |
| soundtouch | -0.03% (121/120) pass | -0.06% (120/120) pass | 0.00% (120/120) pass | 0.01% (120/120) pass |
| element | -0.01% (135/120) pass | -0.01% (120/120) pass | -0.00% (120/120) pass | 0.07% (120/120) pass |
| control: plain at 100%, judged as 75% |  | -25.00% (120/120) FAIL |  |  |

#### Fixed delay, offline: ms the markers lag their ideal time, median (range), first onset. Signalsmith is measured from its scheduled start

| Engine | 50% | 75% | 100% | 120% |
| --- | --- | --- | --- | --- |
| plain | 0 (-0 to 0), onset 4 | 0 (-0 to 0), onset 3 | 0 (-0 to 0), onset 2 | -0 (-0 to -0), onset 2 |
| signalsmith | 1 (-145 to 1), onset -110 | 1 (0 to 1), onset 1 | 1 (0 to 1), onset 3 | 1 (0 to 2), onset -1 |
| soundtouch | 107 (102 to 164), onset 150 | 118 (105 to 133), onset 147 | 133 (123 to 133), onset 139 | 131 (122 to 137), onset 128 |

Live runs: headed Chromium 161.0.8219.4

#### Play latency: play() to first captured sound, ms (median of 5). Fixed delay = the excess over "plain"

| Engine | Median | Range | Fixed delay |
| --- | --- | --- | --- |
| plain | 20.0 | 20.0 to 20.0 | 0.0 |
| signalsmith | 120.0 | 120.0 to 120.0 | 100.0 |
| soundtouch | 150.7 | 150.7 to 150.7 | 130.7 |
| element | 0.0 | 0.0 to 0.0 | -20.0 |

#### Tempo-change latency: setRate to the bend in the output timing, ms (median of 5, range)

| Engine | 100% to 50% | 50% to 120% |
| --- | --- | --- |
| plain | -0 (-0 to 0), fitted 1.00x then 0.50x | -0 (-0 to -0), fitted 0.50x then 1.20x |
| signalsmith | 119 (119 to 119), fitted 1.00x then 0.50x | 121 (121 to 121), fitted 0.50x then 1.20x |
| soundtouch | 154 (144 to 157), fitted 1.00x then 0.50x | 127 (127 to 150), fitted 0.49x then 1.20x |
| element | 10 (10 to 27), fitted 1.00x then 0.50x | -2 (-13 to 6), fitted 0.50x then 1.20x |

#### Position error over 20 tempo changes with pause and seek, ms (limit 50, excluding 200 ms after each command)

| Engine | Largest | Median | Markers over 50 ms | Verdict |
| --- | --- | --- | --- | --- |
| control: plain | 1 | 0 | 0/71 | pass |
| control: plain, report biased +60 ms | 60 | 60 | 71/71 | FAIL |
| signalsmith | 4 | 1 | 0/75 | pass |
| soundtouch | 30 | 3 | 0/74 | pass |
| element | 34 | 8 | 0/72 | pass |

#### Dropouts while playing a tone, headed browser, real output device; CPU of renderer and audio service as % of one core (minus plain)

| Run | Seconds | Device underrun events | Underrun ms | Gaps over 5 ms (longest) | SoundTouch short blocks | Live CPU (minus plain) |
| --- | --- | --- | --- | --- | --- | --- |
| control: plain, 20 ms gap injected | 6 | 0 | 0.0 | 1 (20.0 ms) | n/a |  |
| plain 100% | 60 | 0 | 0.0 | 0 (0.0 ms) | n/a | 1.2% (0.0) |
| signalsmith 50% | 60 | 0 | 0.0 | 0 (0.0 ms) | n/a | 3.8% (2.6) |
| soundtouch 50% | 60 | 0 | 0.0 | 0 (0.0 ms) | 0 | 13.9% (12.7) |
| element 50% | 60 | 0 | 0.0 | 0 (0.0 ms) | n/a | 1.8% (0.6) |

#### Built app: 440 Hz pitch check against the minified vite build, cents mean / worst

| Engine | 50% | 75% | 100% | 120% |
| --- | --- | --- | --- | --- |
| signalsmith | 2.6 / 2.7 pass | 1.7 / 1.7 pass | 1.5 / 1.5 pass | 1.4 / 1.5 pass |
| soundtouch | -0.1 / -0.8 pass | 0.7 / 19.4 FAIL | -0.0 / -0.0 pass | 0.1 / 0.4 pass |
| element | 0.0 / 0.0 pass | 0.0 / 0.0 pass | 0.0 / 0.0 pass | 0.0 / -0.0 pass |
