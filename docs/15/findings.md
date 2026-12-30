# Issue 15: Tempo control findings

## Recommendation

**Use Signalsmith Stretch (MIT) with its `cheaper` preset for #16.**

Why:

- It is the only approach that meets the listening bar: 4.6 average at 75-120% (needs 4) and 3.3 at
  50% (needs 3). The browser's method scored 3.4 and 1.3, SoundTouch 3.1 and 1.0.
- The listener reported no gaps or clicks from it in the 20-change run ("very very smooth"), and
  heard gaps or odd artifacts from both others.
- It holds pitch: no measurable error except on low E at 50%.
- CPU (under 2% of real time offline) and tempo-change latency (117-175 ms) are within the limits.
- It has loop points, which #17 will need (from its README; not tried).

Main trade-off: **crackling at slow tempos.** The listener heard crackling or smearing at 50% and,
faintly, at 75% on two of the three clips. It costs a new worklet, 140 ms from play to sound and
roughly double the sample memory, where the browser's method is free and near-instant but sounds
clearly worse when slowed.

Risks, and what #16 should do first:

1. Find the cause of the crackling. At 50% the output has two faint copies of each tone burst (6%
   of the energy, up to 123 ms away), which the default preset does not; that may be part of it. The
   copies are nearly absent at 75%, so they do not explain the crackling heard there. Try other
   block settings (`configure({ blockMs, intervalMs })`), and check whether loud masters clip on
   output. Neither was tried.
2. The library has one main author, ships no TypeScript types and no licence file in its package.
3. It gives no end-of-track event, and its processor never stops, so nodes must be reused.

Why not the others:

- **Browser `preservesPitch`:** warble and smeared drum hits when slowed (1.3 average at 50%, 2.0 at
  75%), and gaps and clicks in the 20-change run. It also has no range looping.
- **SoundTouch:** the lowest scores, warble at every changed tempo, gaps in the 20-change run, and
  the most CPU. It did warble in the pitch measurements too.
- **Rubber Band:** GPL or paid. **Tone.js `GrainPlayer`** and the LGPL ports: not run, see below.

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

## Listening test

By the user, 2026-12-30, on headphones in Chrome 159, engines shown blind as A, B and C. Three of
their own commercial backing tracks, here called clips 1-3 (not in the repo). Scores are 1 unusable,
3 fine to practise to, 5 no flaw noticed. They are the user's and cannot be reproduced by a command.

| Approach | Clip | 50% | 75% | 100% | 120% | Heard |
|---|---|---|---|---|---|---|
| Signalsmith | 1 | 3 | 3 | 5 | 5 | 50%: significant crackling in the background. 75%: very low crackling, otherwise much higher |
| Signalsmith | 2 | 3 | 3 | 5 | 5 | 50%: crackling, a tiny bit of smearing. 75%: a little crackling |
| Signalsmith | 3 | 4 | 5 | 5 | 5 | 50%: some smearing on snare hits |
| Browser | 1 | 2 | 3 | 5 | 3 | 50%: warble, especially bass; drums odd. 75%: less warble. 120%: slight warble, "a bit of pitch increase?" |
| Browser | 2 | 1 | 1 | 5 | 3 | Warble and smeared drum hits, less at 120% |
| Browser | 3 | 1 | 2 | 5 | 4 | 50%: very bad warble and crackle on strong bass; 75%: the same on bass; 120%: very slight warble |
| SoundTouch | 1 | 1 | 1 | 5 | 1 | Warble and crackling |
| SoundTouch | 2 | 1 | 2 | 5 | 2 | Warble, crackling and smearing |
| SoundTouch | 3 | 1 | 3 | 5 | 4 | 50%: warble and crackle on all drum hits; less at faster tempos |

| Average | 50% | 75% | 100% | 120% | 75-120% | 75% and 120% only |
|---|---|---|---|---|---|---|
| Signalsmith | 3.3 | 3.7 | 5.0 | 5.0 | 4.6 | 4.3 |
| Browser | 1.3 | 2.0 | 5.0 | 3.3 | 3.4 | 2.7 |
| SoundTouch | 1.0 | 2.0 | 5.0 | 2.3 | 3.1 | 2.2 |

The bar is met by Signalsmith with or without the unchanged 100% rows. At 75% alone it averages 3.7.

20-change run (on clip 3): Signalsmith "no gaps, clicks or anything"; browser "lots of gaps and cut
outs of audio plus clicking throughout"; SoundTouch "major gaps, weird artifacts in all different
pitches". The script itself pauses and seeks.

By ear for Signalsmith, asked at 50, 75 and 120%: the tempo changed with the pitch unchanged, and
play, pause, seek, stop and end of track behaved.

## Against the thresholds

| Measure (threshold) | Signalsmith `cheaper` | SoundTouch | Browser |
|---|---|---|---|
| Listening (4+ at 75-120%, 3+ at 50%) | **pass**: 4.6 and 3.3 | fail | fail |
| CPU (under 25% of real time) | pass: 1.9% offline; 6% of one core above plain, live at 50% | pass: 6-18% offline | pass: 1.4% of one core above plain. No offline figure |
| Dropouts, 60 s at 50% (none) | pass | one 10 ms device underrun in the second run, none in the first | pass |
| Tempo-change latency (200 ms) | pass: 117-175 ms | pass: 139-157 ms | pass: about 10 ms |
| Play latency (no threshold) | 140 ms | 151 ms | at most 20 ms |
| Position error (50 ms) | raw **fail**: 64 ms; main bursts 1 ms (see below) | pass: 30 ms | pass: 32 ms |
| Duration (within 1%) | pass | pass | pass |
| Pitch, 440 and 1318.5 Hz (10 cents) | pass | 440 Hz at 75% fails in its worst window (19 cents) | pass |
| Pitch, 82.4 Hz, low E (10 cents) | **fail at 50% only**: 19 cents mean, one window at 113 | **fail**: up to 11 cents at 50% and 102 at 75% | pass |

### Missed thresholds of the recommended approach

- **Low E at 50%:** 19 cents mean against 10. It passes at 75, 100 and 120%. The default preset is
  worse: about 0.45 Hz sharp at every tempo, 16 cents at 50% and about 10 at 75% and 100%.
- **Position, as first measured:** 64 ms against 50. The test counted the faint copies of a burst as
  bursts in the wrong place. Counting only the strongest piece of each burst the largest error is
  1 ms, and a control with the report deliberately 60 ms wrong still fails that way of counting.
  The reported position is right; the copies are a sound-quality flaw, listed under Risks.

The default preset was not heard at length: the user chose to hear `cheaper` for its pitch.

## How each would fit the player (#16)

All three need the same changes around the engine: a rate in `Transport`, `positionAt` advancing by
`elapsed * rate`, a re-anchor (`offset`, `startedAt`) on every rate change, a `setRate` command, and
reset to 100% in the player's `discard()`, which every new track goes through.

| | Signalsmith | SoundTouch | Browser `preservesPitch` |
|---|---|---|---|
| Play, pause, seek | Replace the buffer source with one stretch node; commands are `schedule()` calls about 140 ms ahead | Keeps the buffer source and adds a worklet node; a new pair on every play and seek | Replace decode and buffer source with a media element: `play()`, `pause()`, `currentTime` |
| Stop, end of track | No end event; the engine watches the position | A silent source must keep the node fed, or the last 130 ms are lost; the engine watches the position | `ended` event |
| Position | Audio clock plus our own anchors | The same, minus a delay that varies with tempo and is calibrated by us (the library reports none) | `element.currentTime`, not the audio clock |
| Looping (#17) | The library has `loopStart` / `loopEnd` (from its README; not tried) | The source node has its own loop points; whether the worklet joins cleanly is not tried | No range looping; seeking back at B would probably leave a gap (not tried) |
| Recording sync (#20) | 140 ms start delay must be allowed for | 107-133 ms delay must be allowed for | Position is less tightly tied to the audio clock |
| Other costs | Copies the samples into the worklet (159 ms for 5 minutes), so memory roughly doubles; its processor never stops, so nodes must be reused | Most CPU of the three | No dependency |

At 100%, #16 could keep today's plain source and switch engines only when the tempo changes; this
was not tried.

## Limits of the measurements

- Latency figures exclude the output device's own delay.
- Pitch ignores loudness wobble, the gap detector ignores phase jumps, and capture records the left
  channel only. Crackling is not measured by any of them.
- Dropouts were run at 50% only, on an otherwise idle machine.
- SoundTouch CPU swings between 6% and 18% by tempo; the cause was not investigated.
- SoundTouch's delay table was calibrated with the same kind of signal the position test uses.

## Measurements

Reproduce with `npm --prefix spikes/15-tempo ci` then `npm --prefix spikes/15-tempo run measure`
(see `spikes/15-tempo/README.md`). All audio is generated. "signalsmith" is the `cheaper` preset.
The tables are from the full run at commit `2ab13d8`, except the position and echo tables, from
`--only=position` and `--only=echo` at `c728e32`, which added those columns and that table without
changing any engine.

#### Machine

| CPU | Threads | RAM GiB | OS | Browser | Date |
| --- | --- | --- | --- | --- | --- |
| 11th Gen Intel(R) Core(TM) i7-11700F @ 2.50GHz | 16 | 32 | Windows 11 Home 10.0.26300 | Chromium 161.0.8219.4 (Playwright) | 2026-12-30 |

#### CPU: offline render of 60 s of output, wall time / duration (median of 3)

| Engine | 50% | 75% | 100% | 120% |
| --- | --- | --- | --- | --- |
| plain | 0.06% | 0.06% | 0.03% | 0.06% |
| signalsmith | 1.84% | 1.85% | 1.85% | 1.85% |
| signalsmith-default | 2.27% | 2.30% | 2.28% | 2.29% |
| soundtouch | 15.27% | 5.54% | 17.83% | 6.44% |

#### Load: decoded 5-minute stereo buffer to ready (median of 3)

| Engine | ms |
| --- | --- |
| signalsmith | 159.2 |
| soundtouch | 15.3 |
| element | 68.1 |

#### Pitch: cents from the input tone, mean / worst 200 ms window (limit 10). "plain" is the control: it must fail away from 100%

| Engine | Tone | 50% | 75% | 100% | 120% |
| --- | --- | --- | --- | --- | --- |
| plain | 82.4 Hz | -1200.0 / -1200.0 FAIL | -498.0 / -498.0 FAIL | 0.0 / 0.0 pass | 315.6 / 315.6 FAIL |
| plain | 440 Hz | -1200.0 / -1200.0 FAIL | -498.0 / -498.0 FAIL | 0.0 / 0.0 pass | 315.6 / 315.6 FAIL |
| plain | 1318.5 Hz | -1200.0 / -1200.0 FAIL | -498.0 / -498.0 FAIL | 0.0 / -0.0 pass | 315.6 / 315.6 FAIL |
| signalsmith | 82.4 Hz | 19.2 / 112.6 FAIL | 0.0 / -0.9 pass | 0.0 / -0.0 pass | -0.0 / -0.5 pass |
| signalsmith | 440 Hz | 0.0 / -0.0 pass | -0.0 / 0.0 pass | 0.0 / 0.0 pass | 0.0 / -0.0 pass |
| signalsmith | 1318.5 Hz | 0.0 / -0.0 pass | -0.0 / 0.0 pass | 0.0 / -0.0 pass | 0.0 / -0.0 pass |
| signalsmith-default | 82.4 Hz | 15.9 / 16.3 FAIL | 10.5 / 10.8 FAIL | 9.7 / 10.3 FAIL | 8.6 / 9.0 pass |
| signalsmith-default | 440 Hz | 2.6 / 2.7 pass | 1.7 / 1.7 pass | 1.5 / 1.5 pass | 1.4 / 1.5 pass |
| signalsmith-default | 1318.5 Hz | 0.9 / 0.9 pass | 0.7 / 0.7 pass | 0.7 / 0.7 pass | 0.6 / 0.6 pass |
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
| signalsmith | 0.40% (360/120) pass | 0.32% (121/120) pass | 0.00% (120/120) pass | -0.00% (120/120) pass |
| soundtouch | -0.03% (121/120) pass | -0.06% (120/120) pass | 0.00% (120/120) pass | 0.01% (120/120) pass |
| element | -0.01% (120/120) pass | -0.01% (120/120) pass | -0.00% (120/120) pass | 0.07% (120/120) pass |
| control: plain at 100%, judged as 75% |  | -25.00% (120/120) FAIL |  |  |

#### Fixed delay, offline: ms the markers lag their ideal time, median (range), first onset. Signalsmith is measured from its scheduled start

| Engine | 50% | 75% | 100% | 120% |
| --- | --- | --- | --- | --- |
| plain | 0 (-0 to 0), onset 4 | 0 (-0 to 0), onset 3 | 0 (-0 to 0), onset 2 | -0 (-0 to -0), onset 2 |
| signalsmith | 1 (-123 to 117), onset -91 | -0 (-128 to -0), onset -100 | -0 (-0 to 0), onset 2 | 0 (0 to 0), onset -2 |
| soundtouch | 107 (102 to 164), onset 150 | 118 (105 to 133), onset 147 | 133 (123 to 133), onset 139 | 131 (122 to 137), onset 128 |

#### Play latency: play() to first captured sound, ms (median of 5). Fixed delay = the excess over "plain"

| Engine | Median | Range | Fixed delay |
| --- | --- | --- | --- |
| plain | 20.0 | 20.0 to 20.0 | 0.0 |
| signalsmith | 140.0 | 140.0 to 140.0 | 120.0 |
| soundtouch | 150.7 | 150.7 to 150.7 | 130.7 |
| element | 0.0 | 0.0 to 0.0 | -20.0 |

#### Tempo-change latency: setRate to the bend in the output timing, ms (median of 5, range)

| Engine | 100% to 50% | 50% to 120% |
| --- | --- | --- |
| plain | -0 (-0 to 0), fitted 1.00x then 0.50x | -0 (-0 to -0), fitted 0.50x then 1.20x |
| signalsmith | 175 (174 to 176), fitted 1.00x then 0.49x | 117 (117 to 117), fitted 0.49x then 1.20x |
| soundtouch | 157 (144 to 160), fitted 1.00x then 0.50x | 139 (126 to 150), fitted 0.49x then 1.20x |
| element | 10 (9 to 27), fitted 1.00x then 0.50x | -2 (-2 to -2), fitted 0.50x then 1.20x |

#### Position error over 20 tempo changes with pause and seek, ms (limit 50, excluding 200 ms after each command)

| Engine | Largest | Median | Markers over 50 ms | Verdict | Largest, main bursts | Over 50 ms, main bursts |
| --- | --- | --- | --- | --- | --- | --- |
| control: plain | 1 | 0 | 0/71 | pass | 1 | 0/71 |
| control: plain, report biased +60 ms | 60 | 60 | 71/71 | FAIL | 60 | 71/71 |
| signalsmith | 64 | 0 | 17/91 | FAIL | 1 | 0/74 |
| soundtouch | 30 | 3 | 0/73 | pass | 11 | 0/72 |
| element | 32 | 8 | 0/72 | pass | 32 | 0/72 |

#### Dropouts while playing a tone, headed browser, real output device; CPU of renderer and audio service as % of one core (minus plain)

| Run | Seconds | Device underrun events | Underrun ms | Gaps over 5 ms (longest) | SoundTouch short blocks | Live CPU (minus plain) |
| --- | --- | --- | --- | --- | --- | --- |
| control: plain, 20 ms gap injected | 6 | 0 | 0.0 | 1 (20.0 ms) | n/a |  |
| plain 100% | 60 | 0 | 0.0 | 0 (0.0 ms) | n/a | 2.3% (0.0) |
| signalsmith 50% | 60 | 0 | 0.0 | 0 (0.0 ms) | n/a | 8.3% (6.0) |
| soundtouch 50% | 60 | 1 | 10.0 | 0 (0.0 ms) | 0 | 22.1% (19.8) |
| element 50% | 60 | 0 | 0.0 | 0 (0.0 ms) | n/a | 3.7% (1.4) |

#### Built app: 440 Hz pitch check against the minified vite build, cents mean / worst

| Engine | 50% | 75% | 100% | 120% |
| --- | --- | --- | --- | --- |
| signalsmith | 0.0 / -0.0 pass | -0.0 / 0.0 pass | 0.0 / 0.0 pass | 0.0 / -0.0 pass |
| soundtouch | -0.1 / -0.8 pass | 0.7 / 19.4 FAIL | -0.0 / -0.0 pass | 0.1 / 0.4 pass |
| element | 0.0 / 0.0 pass | 0.0 / 0.0 pass | 0.0 / 0.0 pass | 0.0 / -0.0 pass |

#### Echoes: fainter copies of the tone bursts in the output (energy against the main burst)

| Engine | 50% | 75% | 100% | 120% |
| --- | --- | --- | --- | --- |
| plain | none | none | none | none |
| signalsmith | 160 in 80, up to 123 ms away, 6% energy | 1 in 80, up to 128 ms away, 1% energy | none | none |
| signalsmith-default | 1 in 80, up to 147 ms away, 1% energy | none | none | none |
| soundtouch | 1 in 80, up to 62 ms away, 3% energy | none | none | none |
