# Project profile: OffTab

A guitar improvisation practice app: play along to backing tracks with an interactive fretboard,
record takes, and later get fit and "catchiness" feedback.

- Repo: `astonehal/OffTab` (**public**). Default branch: `main`.
- High-level requirements: `docs/requirements-overview.md`.
- Issues carry a `phase-<0..6>` label, an area label, a milestone and their own acceptance
  criteria checklist. The issue's checklist is the starting contract.
- "Phase" is overloaded. Say **milestone N** for the product roadmap (the issue labels) and
  **phase N** for the SDLC phases of this skill.

## Decisions

| Decision | Value | Source |
|---|---|---|
| Platform | Local web app, React + Vite + Web Audio API | issue #1, overview section 2 |
| Persistence | Local only; no sync, no remote server. The app's own Vite server may read local files | overview (recommended); user, 2026-12-24, issue #4 |
| Scoring scope | Monophonic single-note lines | overview (recommended) |
| Language | TypeScript, strict | confirmed 2026-12-23, issue #1 |
| Tests | Vitest + React Testing Library; Playwright (Chromium) | confirmed 2026-12-23, issue #1 |
| Target browser | Current desktop Chrome/Edge | confirmed 2026-12-23, issue #1 |
| Node version | `>=26.0.0` | user, 2026-12-23, issue #1 |
| Product name | OffTab (was FretWise, which other guitar products use) | user, 2026-12-23, issue #2 |
| Sample backing tracks | May be committed later, only with a recorded licence | user, 2026-12-23, issue #1 |
| Look | Designed dark theme with amber accent (`src/app.css`); new views match it | user, 2026-12-23, issue #2 |
| Sidecar format | `<track>.json` beside the audio; key tonic + major or minor; tempo 20-300 BPM; chord times in seconds; strict chord symbols; unknown fields rejected. Details: `docs/3/requirements.md` | user, 2026-12-23, issue #3 |
| Schema form | JSON Schema draft-07 in `src/data/` beside a hand-written validator; `ajv` is a development dependency, used only in tests | user, 2026-12-23, issue #3 |
| Track folder | Fixed `tracks/` in the project root (git-ignored), served by the Vite dev and preview servers; no folder picker; subfolders browsable with up and root; a page refresh shows new files | user, 2026-12-24, issue #4 |
| Note names | Spelled notes (letter plus accidental, up to double sharps and flats), not pitch numbers; C4 is middle C. Engine: `src/lib/theory/`. Details: `docs/5/requirements.md` | user, 2026-12-27, issue #5 |
| Scale library | 12 scales; blues means minor blues; natural minor and Aeolian are one entry, no separate Ionian; melodic minor ascending only; degree labels relative to major, root `1`. Code: `src/lib/theory/scale.ts`. Details: `docs/6/requirements.md` | user, 2026-12-28, issue #6 |
| Fretboard positions | Strings numbered 1 (high E) to 6 (low E), results listed 6 to 1 then by fret; frets 0-22 by default, settable 0-36; a note with an octave matches that pitch only, without one every octave; match by pitch, keep the spelling asked for. Details: `docs/7/requirements.md` | user, 2026-12-28, issue #7 |
| Scales for a key | Rooted on the key tonic only, marked diatonic (major key: major, major pentatonic; minor key: natural minor, minor pentatonic) or idiomatic (major key: minor pentatonic, blues, Lydian, Mixolydian; minor key: harmonic and melodic minor, blues, Dorian, Phrygian); Locrian never listed. Details: `docs/8/requirements.md` | user, 2026-12-28, issue #8 |
| Fretboard view | Horizontal, high E on top; orientation means right- or left-handed; SVG 200 px tall, at least 640 px wide (above 23 frets, 26 px x (frets + 1); issue #10), then scrolls sideways; frets equally wide; default 22, 1-36; no controls yet, shown in the Practice view. Details: `docs/9/requirements.md` | user, 2026-12-28, issue #9 |
| Scale highlighting | Dots labelled with note names; root an amber rounded square, others light circles; open-string dots beyond the nut. Fret numbers above each marked fret. Details: `docs/10/requirements.md` | user, 2026-12-28, issue #10 |
| Scale picker | Standard dropdown in Practice, replacing the "Scale: ..." line; options "C Major" in Diatonic and Idiomatic groups; default Major or Natural minor; choice not saved (browser Back from another site restores the page as left, choice included); no picker without a usable track. Details: `docs/11/requirements.md` | user, 2026-12-29, issue #11 |
| Label toggle | Two options, "Note names" (default) and "Degrees", a two-part pill like the top navigation, beside the scale picker (its own line in narrow windows); kept across scale and track changes and leaving Practice, back to note names on reload, nothing saved; degrees written with plain `b` and `#`. Details: `docs/12/requirements.md` | user, 2026-12-29, issue #12 |
| Box view | "Full neck" (default) / "One position" pill beside the label toggle; five CAGED positions for every scale, box from one fret below its anchor, each pitch once, whole boxes only; notes outside faded (35%), not hidden; Lower/Higher buttons stop at the ends, and clicking the neck selects a box; position 1 on scale or track change; full neck on reload; a box that would need a note below the nut is not offered; position buttons below the neck; positions numbered from the root on string 6, with the CAGED letter shown (1 E, 2 D, 3 C, 4 A, 5 G). Details: `docs/13/requirements.md` | user, 2026-12-29, issue #13 |
| Playback | Basic controls in Practice (play/pause, stop, seek slider, time / duration); keeps playing on Library and Review; reported position within 50 ms; at the end stops at 0:00, no repeat; arrows seek 5 s; a thumb held past the end plays from where it is let go; reload loads stopped at 0:00; no volume control; controls between the Key/Tempo boxes and the scale picker. Details: `docs/14/requirements.md` | user, 2026-12-30, issue #14 |
| Tempo research | Range 50-120%; libraries free with MIT, BSD, Apache, MPL or LGPL licences (GPL and paid for reference only, not committed); average listening score 4+ at 75-120% and 3+ at 50% (1-5); processing under 25% of real time, no dropouts in 60 s, tempo change audible within 200 ms. Details: `docs/15/requirements.md` | user, 2026-12-30, issue #15 |
| Tempo control | Signalsmith Stretch (`signalsmith-stretch`, MIT) with its default preset for #16 (`cheaper` rejected for clicks); low E up to 16 cents sharp accepted; output peaks over full scale are a risk for #16. Details: `docs/15/findings.md` | user, 2026-12-31, issue #15 |

Record a changed or newly made decision here, with its date and issue, in the commit that approves
the phase where it was made. A decision made between gates goes in the next commit.

## Layout

```
src/components/   React views and controls
src/lib/          Pure logic (theory engine, parsers, analysis); no React, no DOM
src/data/         Schemas, loaders, storage
src/audio/        Web Audio graph, recorder, worklets
server/           Node code of the Vite plugin that lists tracks/ and serves its audio files (dev
and preview servers only)
e2e/              Playwright specs
spikes/           Throwaway research code; never imported by src/
```

## Commands (npm scripts)

| Script | Purpose |
|---|---|
| `dev` | Vite dev server |
| `lint` | ESLint and the Prettier check; `npm run format` fixes formatting |
| `typecheck` | `tsc --noEmit` over app and tests, then `src/lib/theory` again without DOM types |
| `test` | Vitest, single run (not watch mode) |
| `build` | Production build |
| `test:e2e` | Playwright, against the dev server and the built app; its config starts both |

`bash .claude/skills/react-issue-sdlc/scripts/verify.sh` runs all five checks.

Known fault: on Windows a browser test rarely fails with `net::ERR_ADDRESS_IN_USE` (issue #2,
cause not known). `chromium-dev` therefore runs with `workers: 1`; keep it. If the error returns,
read `docs/2/testing.md` first and tell the user.

## Out of scope (unless the user says otherwise)

Polyphonic pitch tracking, live scoring while playing, mobile app, cloud sync, automatic chord
detection from audio.

## Public-repo rule

Never commit backing tracks, recorded takes or other audio that is not ours to publish. Test
audio is generated (tones, clicks) or has a licence recorded beside it.
