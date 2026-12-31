# Phase 4: Testing

Goal: show the whole feature meets every AC in a real browser wherever the browser can affect the
result.

## Procedure

1. Launch `react-e2e-tester` with the ACs, architecture notes and task table.
2. It audits any spec Phase 3 wrote, looking for wrong behaviour each AC clause's test would
   still pass, then strengthens or adds specs in `e2e/` driving the UI as a user would, runs
   them, and reports per AC.
3. A failure is a real defect or a test bug; say which, with evidence. Do not record a failure
   as a known limitation without the user's agreement.
   Call a cause known only if you can trigger the failure at will or show the mechanism;
   otherwise write "cause not known". Investigate and try a workaround before offering it. For
   a failure seen at rate p, about 3/p clean runs are needed to suggest it is gone; with fewer,
   say "not proven gone".
4. Main thread: run `verify.sh` on the committed tree, or reuse a run ("Full check" in
   `SKILL.md`). Tester: run the new specs three times (`--repeat-each=3`) to catch flakiness.
5. For visual ACs, capture screenshots and open them yourself before claiming a pass.
6. Write `testing.md`, commit, push, run the gate.

## Issues with no UI

- Pure logic with no browser API: skip steps 1 to 3 and 5, and the repeat runs in step 4. The
  orchestrator maps each AC to its unit test in `testing.md` and applies the
  `verify.sh` rule in step 4; no new specs.
- Code that uses a browser API (files, storage, audio): test the browser-dependent ACs and edge
  cases in Chromium by importing the module from the dev server. If the app does not import it
  yet, skip the built-app project with a stated reason.
- List under Gaps what no user action reaches, and which issue will connect it.
- Spike: skip steps 1 to 3 and 5, and the repeat runs in step 4; no new specs. Map each AC to the
  measure command (with its controls), `findings.md` or the user's own test, and rerun at least one
  comparison from a fresh clone.

## Browser facts

- Except as above, every spec runs against both the dev server and the built app
  (`vite build` + `vite preview`), the two projects in `playwright.config.ts`. Keep both, so dev-only behaviour cannot hide a
  broken build.
- Microphone: Chromium flags `--use-fake-ui-for-media-stream`,
  `--use-fake-device-for-media-stream` and `--use-file-for-fake-audio-capture=<fixture.wav>`,
  plus the `microphone` permission. Cover the denied-permission path too.
- Audio playback needs a user gesture: click before asserting. Assert on reported position,
  node state or captured samples, not on a button label alone.
- Headless runs prove signal and audio-clock timing, not how it sounds. Measure a UI time limit to
  the updated DOM and layout, not to the next painted frame, which parallel load can delay by
  hundreds of ms, and say so under Gaps. Tag a test `@alone` (see `playwright.config.ts`) if
  other tests' load can break its limit. Latency, click-free loops, pitch
  shifting quality and recording sync on real hardware are `human` checks.
- Before comparing screenshots, take each one until two in a row agree: Chromium now and then
  draws an edge pixel differently.
- Fixtures are generated tones and clicks with known pitch and tempo.
- Playwright turns Chromium's back/forward cache off, so a pass on Back from another site proves
  nothing about real Chrome, which can restore the page as it was left. Check it without
  `--disable-back-forward-cache`, or list it under Gaps.
- Each spec starts with empty storage. Reload-persistence is tested deliberately.
- Every spec fails on uncaught page errors and console errors.

## Coverage principle

Each AC needs a test that would fail if the behaviour were wrong for that case, not only absent.
Where behaviour depends on input (key, scale, tempo), test at least two inputs with different
expected outputs. Split an AC into its clauses and cover each. A stand-in (setting state
directly instead of the user's action) is named in the table and is not a pass for that action.

## Template

```markdown
# Issue <n>: Testing

## End-to-end coverage

| AC | Test | Reachable by the user via | Result |
|----|------|---------------------------|--------|

## Human verification

<What the user tried, when, on which commit, and their words. "Not yet" if not.>

## Gaps

<Anything not automated and why. "None" if none.>

## Verification

<verify.sh RESULT lines and commit hash>

## Status: DRAFT
```
