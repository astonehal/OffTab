# Spike 15: tempo change without pitch change

Throwaway code for [issue #15](https://github.com/astonehal/OffTab/issues/15). The design is in
`docs/15/design.md`; nothing in `src/` uses anything here.

Run these from the repository root. The root `npm ci` comes first, for Vite and Playwright, and
`npx playwright install chromium` if the browser is not there yet.

```
npm --prefix spikes/15-tempo ci
npm --prefix spikes/15-tempo run measure       # every comparison
npm --prefix spikes/15-tempo run dev           # listening page at http://127.0.0.1:5175/
```

Type check: `npx tsc -p spikes/15-tempo/tsconfig.json`.

## Measurements

All test audio is generated in the browser. The command prints markdown tables and writes JSON to
`test-results/spike-15/` (git-ignored, and cleared by end-to-end runs).

| Option            | Comparisons                                           | Takes about |
| ----------------- | ----------------------------------------------------- | ----------- |
| `-- --only=cpu`   | CPU (offline renders) and load time                   | 6 minutes   |
| `-- --only=pitch` | pitch, duration, fixed delay                          | 4 minutes   |
| `-- --only=live`  | latency, position error, dropouts, the minified build | 16 minutes  |

`-- --only=echo` (silent, about a minute) counts fainter copies of each burst, and `-- --only=position`
(a few minutes, opens a browser window) runs the position test alone.

`-- --only=clicks` (silent, about a minute) renders bass and chords with nothing above 1.5 kHz and
reports what each engine put above 6 kHz, as energy and as clicks per second. It also renders
full-scale drums and chords and counts the output samples over 1.0. The media element cannot render
offline and is not in either table.

The live runs open a browser window and play faint test tones on the real output device. Leave the
machine idle while they run.

## Listening page

Chrome or Edge, headphones. Choose an audio file (it is read in the browser only), pick engine A, B
or C, press Play and try 50%, 75%, 100% and 120%. A score and a note belong to the engine, file and
tempo shown above them, and are kept in the browser's `localStorage`. "Run 20 changes" plays a
scripted session of tempo changes, pauses and seeks. "Copy results" gives a markdown table.

Signalsmith uses its default preset here and in the measurements, where `signalsmith-cheaper`
(offline only) is the other one.

`http://127.0.0.1:5175/?compare=preset` compares Signalsmith's two presets, `cheaper` and the
default, blind as A and B. It has its own scores and order, so those of the page above are neither
shown nor changed. It wants 18 ratings: three files at 50%, 75% and 120% (100% can be chosen too).

## Libraries

Installed here only, not by the app: `signalsmith-stretch` 1.3.2 (MIT, Copyright (c) 2022 Geraint
Luff / Signalsmith Audio Ltd.) and `@soundtouchjs/audio-worklet` 2.1.1 with its own packages
(MPL-2.0). No third-party code is copied into the repository.
