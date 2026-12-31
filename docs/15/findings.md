# Issue 15: Tempo control findings

## Recommendation

**Use Signalsmith Stretch (MIT) with its default preset for #16.**

Why:

- It scored best by ear: 4.7 average at 75-120% (needs 4) and 4.0 at 50% (needs 3), with no
  crackling heard. The same library's `cheaper` preset scored 4.0 and 3.0 in the same test and
  crackled. In the first test, against `cheaper`, the browser's method scored 3.4 and 1.3 and
  SoundTouch 3.1 and 1.0.
- No gaps or clicks in the 20-change run, by ear.
- Position error 2 ms, tempo-change latency about 120 ms and CPU about 2.3% of real time.
- It has loop points, which #17 will need (from its README; not tried).

Main trade-off: **low notes play sharp.** At low E the default preset is 16 cents sharp at 50% and
about 10 at 75% and 100% (limit 10). The listener heard the pitch as "a little off" at 50% on one of
two tracks. The `cheaper` preset has no measurable pitch error but adds clicks when the tempo is
changed, so it was rejected. Against the browser's free, near-instant method, Signalsmith costs a new
worklet, 120 ms from play to sound and more memory.

Risks, and what #16 should do:

1. **Pitch of low notes.** The offset is roughly constant in Hz (about 0.7 Hz at 50%, 0.4-0.5 Hz at
   75-120%). Try other block settings (`configure({ blockMs, intervalMs })`) and compare by ear and
   with `measure -- --only=pitch` and `--only=clicks`. Not tried.
2. **Output can exceed full scale.** On full-scale drums and chords the default preset peaks at up
   to 1.22, with 7-28 samples over 1.0 in each render, including at 100%. A device would clip these.
   Leave headroom or add a limiter; consider keeping today's plain source at 100%. Neither was
   tried, and nobody reported hearing it.
3. The library has one main author, ships no TypeScript types and no licence file in its package.
4. It gives no end-of-track event, and its processor never stops, so nodes must be reused.

Why not the others:

- **Signalsmith `cheaper`:** clicks at 50% (53 a second on the click test) and 75% (14 a second),
  which is probably what the listener heard as
  crackling.
- **Browser `preservesPitch`:** warble and smeared drum hits when slowed (1.3 average at 50%, 2.0 at
  75%), and gaps and clicks in the 20-change run. It also has no range looping.
- **SoundTouch:** the lowest scores, warble at every changed tempo and gaps in the 20-change run. It
  also misses low E at 50% and 75%, and used the most CPU.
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

### First test: three approaches

"Signalsmith" here is the `cheaper` preset.

By the user, 2026-12-30, on headphones in Chrome 159, engines shown blind as A, B and C. Three of
their own commercial backing tracks, here called clips 1-3 (not in the repo). Scores are 1 unusable,
3 fine to practise to, 5 no flaw noticed. They are the user's and cannot be reproduced by a command.

| Approach | Clip | 50% | 75% | 100% | 120% | Heard |
|---|---|---|---|---|---|---|
| Signalsmith `cheaper` | 1 | 3 | 3 | 5 | 5 | 50%: significant crackling in the background. 75%: very low crackling, otherwise much higher |
| Signalsmith `cheaper` | 2 | 3 | 3 | 5 | 5 | 50%: crackling, a tiny bit of smearing. 75%: a little crackling |
| Signalsmith `cheaper` | 3 | 4 | 5 | 5 | 5 | 50%: some smearing on snare hits |
| Browser | 1 | 2 | 3 | 5 | 3 | 50%: warble, especially bass; drums odd. 75%: less warble. 120%: slight warble, "a bit of pitch increase?" |
| Browser | 2 | 1 | 1 | 5 | 3 | Warble and smeared drum hits, less at 120% |
| Browser | 3 | 1 | 2 | 5 | 4 | 50%: very bad warble and crackle on strong bass; 75%: the same on bass; 120%: very slight warble |
| SoundTouch | 1 | 1 | 1 | 5 | 1 | Warble and crackling |
| SoundTouch | 2 | 1 | 2 | 5 | 2 | Warble, crackling and smearing |
| SoundTouch | 3 | 1 | 3 | 5 | 4 | 50%: warble and crackle on all drum hits; less at faster tempos |

| Average | 50% | 75% | 100% | 120% | 75-120% | 75% and 120% only |
|---|---|---|---|---|---|---|
| Signalsmith `cheaper` | 3.3 | 3.7 | 5.0 | 5.0 | 4.6 | 4.3 |
| Browser | 1.3 | 2.0 | 5.0 | 3.3 | 3.4 | 2.7 |
| SoundTouch | 1.0 | 2.0 | 5.0 | 2.3 | 3.1 | 2.2 |

The bar is met by Signalsmith with or without the unchanged 100% rows. At 75% alone it averages 3.7.

20-change run (on clip 3): Signalsmith "no gaps, clicks or anything"; browser "lots of gaps and cut
outs of audio plus clicking throughout"; SoundTouch "major gaps, weird artifacts in all different
pitches". The script itself pauses and seeks.

By ear for Signalsmith `cheaper`, asked at 50, 75 and 120%: the tempo changed with the pitch unchanged, and
play, pause, seek, stop and end of track behaved.

### Second test: the two Signalsmith presets

By the user, 2026-12-30, after the review found the clicks. The letters hid which preset was which,
but the listener had been told that `cheaper` clicks when slowed and that the default plays low
notes sharp, so a crackle or a sour note could give the preset away. Clips 1 and 2 only (16 ratings;
clip 3 was not rated).

| Preset | Clip | 50% | 75% | 100% | 120% | Heard |
|---|---|---|---|---|---|---|
| default | 1 | 4 | 4 | 5 | 5 | 50%: "Pitch sounds a little off". 75%: "Sounds good overall" |
| default | 2 | 4 | 4 | 5 | 5 | 20 changes: no clicks or gaps |
| `cheaper` | 1 | 3 | 3 | 5 | 4 | 50%: significant crackling. 75%: a little. 120%: very hard to notice |
| `cheaper` | 2 | 3 | 3 | 5 | 4 | 50% and 75%: crackling. 20 changes: no clicks or gaps |

| Average | 50% | 75% | 100% | 120% | 75-120% | 75% and 120% only |
|---|---|---|---|---|---|---|
| default | 4.0 | 4.0 | 5.0 | 5.0 | 4.7 | 4.5 |
| `cheaper` | 3.0 | 3.0 | 5.0 | 4.0 | 4.0 | 3.5 |

## Against the thresholds

| Measure (threshold) | Signalsmith default | SoundTouch | Browser |
|---|---|---|---|
| Listening (4+ at 75-120%, 3+ at 50%) | **pass**: 4.7 and 4.0 | fail | fail |
| CPU (under 25% of real time) | pass: 2.3% offline; 6.5% of one core above plain, live at 50% | pass when idle: 4-23% offline (see Limits) | pass: no measurable cost above plain, live. No offline figure |
| Dropouts, 60 s at 50% (none) | pass | pass | pass |
| Tempo-change latency (200 ms) | pass: 119-121 ms | pass: 153-158 ms | pass: about 10 ms |
| Play latency (no threshold) | 120 ms | 151 ms | under 1 ms on the audio clock |
| Position error (50 ms) | pass: 2 ms | pass: 10 ms | pass: 33 ms |
| Duration (within 1%) | pass | pass | pass |
| Pitch, 440 and 1318.5 Hz (10 cents) | pass | pass | pass |
| Pitch, 82.4 Hz, low E (10 cents) | **fail** at 50% (15.9 cents), 75% (10.5) and 100% (worst window 10.3); 120% passes | **fail**: about 11 cents at 50% and 75% | pass |

### Missed thresholds of the recommended approach

- **Low E:** mean 15.9 cents at 50%, 10.5 at 75% and 9.7 at 100% (worst windows 16.3, 10.8 and
  10.3), against a limit of 10. 120% passes. The user accepted this when choosing the preset.

### How earlier figures were wrong

An earlier version of this document said `cheaper` missed low E at 50% by 19 cents and failed the
position test. Both were measurement faults found in review: a click near a zero crossing was counted
as an extra cycle, and faint copies of a burst were counted as bursts in the wrong place.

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
| Other costs | Copies the samples into the worklet (about 90-150 ms for 5 minutes), so memory roughly doubles; its processor never stops, so nodes must be reused | Most CPU of the three | No dependency |

At 100%, #16 could keep today's plain source and switch engines only when the tempo changes; this
was not tried.

## Limits of the measurements

- Latency figures exclude the output device's own delay.
- Pitch ignores loudness wobble, the gap detector ignores phase jumps, and live capture records the
  left channel only. The click test uses one bass-and-chord signal.
- Dropouts were run at 50% only, on a tone.
- CPU is sensitive to what else the machine is doing. SoundTouch read 4% to 23% in quiet runs and up
  to 41% at 50%, over the limit, in one run while the machine was busy.
- SoundTouch's delay table was calibrated with the same kind of signal the position test uses.

## Measurements

Reproduce with `npm --prefix spikes/15-tempo ci` then `npm --prefix spikes/15-tempo run measure`
(see `spikes/15-tempo/README.md`). All audio is generated. "signalsmith" is the default preset.
The tables are from the full run at commit `8434697`, except CPU and load, from `--only=cpu` at the
same commit, rerun because the full run's CPU figures were up to about three times higher.

#### Machine

| CPU | Threads | RAM GiB | OS | Browser | Date |
| --- | --- | --- | --- | --- | --- |
| 11th Gen Intel(R) Core(TM) i7-11700F @ 2.50GHz | 16 | 32 | Windows 11 Home 10.0.26300 | Chromium 161.0.8219.4 (Playwright) | 2026-12-31 |

#### CPU: offline render of 60 s of output, wall time / duration (median of 3)

| Engine | 50% | 75% | 100% | 120% |
| --- | --- | --- | --- | --- |
| plain | 0.06% | 0.06% | 0.03% | 0.06% |
| signalsmith | 2.34% | 2.36% | 2.34% | 2.28% |
| signalsmith-cheaper | 1.84% | 1.84% | 2.02% | 2.02% |
| soundtouch | 22.54% | 4.12% | 13.60% | 4.95% |

#### Load: decoded 5-minute stereo buffer to ready (median of 3)

| Engine | ms |
| --- | --- |
| signalsmith | 91.9 |
| soundtouch | 24.1 |
| element | 47.7 |

#### Pitch: cents from the input tone, mean / worst 200 ms window (limit 10). "plain" is the control: it must fail away from 100%

| Engine | Tone | 50% | 75% | 100% | 120% |
| --- | --- | --- | --- | --- | --- |
| plain | 82.4 Hz | -1200.0 / -1200.0 FAIL | -498.0 / -498.0 FAIL | 0.0 / 0.0 pass | 315.6 / 315.6 FAIL |
| plain | 440 Hz | -1200.0 / -1200.0 FAIL | -498.0 / -498.0 FAIL | 0.0 / 0.0 pass | 315.6 / 315.6 FAIL |
| plain | 1318.5 Hz | -1200.0 / -1200.0 FAIL | -498.0 / -498.0 FAIL | 0.0 / -0.0 pass | 315.6 / 315.6 FAIL |
| signalsmith | 82.4 Hz | 15.9 / 16.3 FAIL | 10.5 / 10.8 FAIL | 9.7 / 10.3 FAIL | 8.6 / 9.0 pass |
| signalsmith | 440 Hz | 2.6 / 2.7 pass | 1.7 / 1.7 pass | 1.5 / 1.5 pass | 1.4 / 1.5 pass |
| signalsmith | 1318.5 Hz | 0.9 / 0.9 pass | 0.7 / 0.7 pass | 0.7 / 0.7 pass | 0.6 / 0.6 pass |
| signalsmith-cheaper | 82.4 Hz | -0.0 / 0.9 pass | 0.0 / -0.9 pass | 0.0 / -0.0 pass | -0.0 / -0.5 pass |
| signalsmith-cheaper | 440 Hz | 0.0 / -0.0 pass | -0.0 / 0.0 pass | 0.0 / 0.0 pass | 0.0 / -0.0 pass |
| signalsmith-cheaper | 1318.5 Hz | 0.0 / -0.0 pass | -0.0 / 0.0 pass | 0.0 / -0.0 pass | 0.0 / -0.0 pass |
| soundtouch | 82.4 Hz | -3.3 / -11.2 FAIL | -2.6 / -10.9 FAIL | 1.5 / 9.4 pass | -1.3 / -9.0 pass |
| soundtouch | 440 Hz | -0.1 / -0.8 pass | -0.1 / -0.9 pass | -0.0 / -0.0 pass | 0.1 / 0.4 pass |
| soundtouch | 1318.5 Hz | -0.1 / -0.2 pass | -0.0 / -1.1 pass | -0.0 / 0.0 pass | 0.1 / 0.4 pass |
| element | 82.4 Hz | -0.3 / -0.6 pass | -0.2 / -0.3 pass | 0.0 / 0.0 pass | 0.1 / 0.3 pass |
| element | 440 Hz | 0.0 / 0.0 pass | 0.0 / 0.0 pass | 0.0 / 0.0 pass | 0.0 / -0.0 pass |
| element | 1318.5 Hz | 0.0 / 0.0 pass | 0.0 / 0.0 pass | 0.0 / -0.0 pass | -0.0 / -0.0 pass |

#### Duration: first to last burst of 30 s of markers, by the main piece of each, against input spacing / tempo (limit 1%), bursts found

| Engine | 50% | 75% | 100% | 120% |
| --- | --- | --- | --- | --- |
| plain | 0.00% (120/120) pass | 0.00% (120/120) pass | 0.00% (120/120) pass | -0.00% (120/120) pass |
| signalsmith | 0.00% (120/120) pass | -0.00% (120/120) pass | 0.00% (120/120) pass | -0.00% (120/120) pass |
| soundtouch | -0.03% (120/120) pass | -0.06% (120/120) pass | 0.00% (120/120) pass | 0.01% (120/120) pass |
| element | -0.01% (120/120) pass | -0.01% (120/120) pass | -0.00% (120/120) pass | 0.07% (120/120) pass |
| control: plain at 100%, judged as 75% |  | -25.00% (120/120) FAIL |  |  |

#### Fixed delay, offline: ms the main bursts lag their ideal time, median (range), first onset. Signalsmith is measured from its scheduled start

| Engine | 50% | 75% | 100% | 120% |
| --- | --- | --- | --- | --- |
| plain | 0 (-0 to 0), onset 4 | 0 (-0 to 0), onset 3 | 0 (-0 to 0), onset 2 | -0 (-0 to -0), onset 2 |
| signalsmith | 1 (1 to 1), onset -110 | 1 (0 to 1), onset 1 | 1 (0 to 1), onset 3 | 1 (0 to 2), onset -1 |
| soundtouch | 107 (102 to 124), onset 150 | 118 (105 to 133), onset 147 | 133 (123 to 133), onset 139 | 131 (122 to 137), onset 128 |

#### Echoes: fainter copies of the tone bursts in the output (energy against the main burst)

| Engine | 50% | 75% | 100% | 120% |
| --- | --- | --- | --- | --- |
| plain | none | none | none | none |
| signalsmith | 1 in 80, up to 147 ms away, energy median 1.1% max 1.1% | none | none | none |
| signalsmith-cheaper | 160 in 80, up to 123 ms away, energy median 1.3% max 6.2% | 1 in 80, up to 128 ms away, energy median 1.0% max 1.0% | none | none |
| soundtouch | 1 in 80, up to 62 ms away, energy median 3.0% max 3.0% | none | none | none |

#### Clicks: bass and chords with nothing above 1.5 kHz; energy above 6 kHz against the total, and peaks over 0.003 up there per second (count)

| Engine | 50% | 75% | 100% | 120% |
| --- | --- | --- | --- | --- |
| plain | -81.0 dB, none | -83.5 dB, none | -133.8 dB, none | -84.6 dB, none |
| signalsmith | -73.2 dB, 0.03/s (1) | -78.2 dB, none | -78.0 dB, none | -78.1 dB, none |
| signalsmith-cheaper | -49.2 dB, 53.47/s (1657) | -58.5 dB, 13.88/s (282) | -132.0 dB, none | -64.4 dB, 0.73/s (9) |
| soundtouch | -85.4 dB, none | -57.1 dB, 0.10/s (2) | -104.2 dB, none | -66.7 dB, none |
| control: plain at 100%, one sample moved by 0.01 |  |  | -83.1 dB, 0.07/s (1) |  |

#### Full-scale drums and chords (input peak 1.0): output peak (samples over 1.0, which a device would clip)

| Engine | 50% | 75% | 100% | 120% |
| --- | --- | --- | --- | --- |
| plain | 1.000 (0) | 0.944 (0) | 1.000 (0) | 0.951 (0) |
| signalsmith | 1.221 (22) | 1.115 (28) | 1.203 (19) | 1.116 (7) |
| signalsmith-cheaper | 1.203 (31) | 1.228 (32) | 1.000 (0) | 1.165 (10) |
| soundtouch | 1.000 (0) | 0.953 (0) | 1.000 (0) | 0.955 (0) |
| control: plain at 100%, input peak 1.1 |  |  | 1.100 (27) |  |

#### Play latency: play() to first captured sound, ms (median of 5). Excess = over an immediate start: "plain" less the 20 ms it schedules ahead

| Engine | Median | Range | Excess |
| --- | --- | --- | --- |
| plain | 20.0 | 20.0 to 20.0 | 20.0 |
| signalsmith | 120.0 | 120.0 to 122.0 | 120.0 |
| soundtouch | 150.7 | 150.7 to 150.7 | 150.7 |
| element | 0.0 | 0.0 to 0.0 | 0.0 |

#### Tempo-change latency: setRate to the bend in the output timing, ms (median of 5, range)

| Engine | 100% to 50% | 50% to 120% |
| --- | --- | --- |
| plain | -0 (-0 to 0), fitted 1.00x then 0.50x | -0 (-0 to -0), fitted 0.50x then 1.20x |
| signalsmith | 119 (119 to 119), fitted 1.00x then 0.50x | 121 (121 to 121), fitted 0.50x then 1.20x |
| soundtouch | 158 (157 to 160), fitted 1.00x then 0.50x | 153 (150 to 153), fitted 0.50x then 1.20x |
| element | 10 (10 to 18), fitted 1.00x then 0.50x | 6 (-2 to 8), fitted 0.50x then 1.20x |

#### Position error over 20 tempo changes with pause and seek, ms (limit 50, excluding 200 ms after each command)

| Engine | Largest | Median | Markers over 50 ms | Verdict | Largest, main bursts | Over 50 ms, main bursts |
| --- | --- | --- | --- | --- | --- | --- |
| control: plain | 1 | 0 | 0/71 | pass | 1 | 0/71 |
| control: plain, report biased +60 ms | 61 | 60 | 69/69 | FAIL | 61 | 69/69 |
| signalsmith | 2 | 1 | 0/76 | pass | 2 | 0/76 |
| soundtouch | 10 | 3 | 0/72 | pass | 10 | 0/72 |
| element | 33 | 7 | 0/73 | pass | 33 | 0/73 |

#### Dropouts while playing a tone, headed browser, real output device; CPU of renderer and audio service as % of one core (minus plain)

| Run | Seconds | Device underrun events | Underrun ms | Gaps over 5 ms (longest) | SoundTouch short blocks | Live CPU (minus plain) |
| --- | --- | --- | --- | --- | --- | --- |
| control: plain, 20 ms gap injected | 6 | 0 | 0.0 | 1 (20.0 ms) | n/a |  |
| plain 100% | 60 | 0 | 0.0 | 0 (0.0 ms) | n/a | 2.4% (0.0) |
| signalsmith 50% | 60 | 0 | 0.0 | 0 (0.0 ms) | n/a | 8.9% (6.5) |
| soundtouch 50% | 60 | 0 | 0.0 | 0 (0.0 ms) | 0 | 18.0% (15.6) |
| element 50% | 60 | 0 | 0.0 | 0 (0.0 ms) | n/a | 2.2% (-0.2) |

#### Built app: 440 Hz pitch check against the minified vite build, cents mean / worst

| Engine | 50% | 75% | 100% | 120% |
| --- | --- | --- | --- | --- |
| signalsmith | 2.6 / 2.7 pass | 1.7 / 1.7 pass | 1.5 / 1.5 pass | 1.4 / 1.5 pass |
| soundtouch | -0.1 / -0.8 pass | -0.1 / -0.9 pass | -0.0 / -0.0 pass | 0.1 / 0.4 pass |
| element | 0.0 / 0.0 pass | 0.0 / 0.0 pass | 0.0 / 0.0 pass | 0.0 / -0.0 pass |
