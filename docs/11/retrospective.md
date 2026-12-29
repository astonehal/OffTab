# Issue 11: Retrospective

## Blockers and lessons

- No phase was blocked. Every gate was approved first time, and the try-out found nothing.
- A browser test passed on behaviour real Chrome does not have: Playwright turns the back/forward cache off, so Back from another site seemed to reset the scale. The Phase 5 review found it, and AC7 was amended.
- A test was loosened to stop a flake (tolerance 2 to 24), and the proof that it still worked used too easy a case. The app's own hover colour passed until computed styles were compared too.
- A time limit measured to the next painted frame failed under parallel headless load.
- Worked well: the Phase 4 audit closed two test gaps, and the pause before the human task resumed cleanly.

## Proposed skill changes

| # | File | Change | Rationale | Disposition |
|---|------|--------|-----------|-------------|
| 1 | `references/phase4-testing.md`, Browser facts | Add: Playwright turns the back/forward cache off, so a pass on Back from another site proves nothing about real Chrome; check without `--disable-back-forward-cache`, or list under Gaps | A false pass only review caught | Applied (user, 2026-12-29) |
| 2 | `references/phase3-implementation.md`, Fix rules | When a fix loosens a check, show it still fails on the faintest plausible wrong result, using the app's own colours or values, and name at the gate what it now misses | The proof used an easier case than the app's hover colour | Applied (user, 2026-12-29) |
| 3 | `references/phase4-testing.md`, Browser facts | Headless runs prove signal and audio-clock timing; measure a UI time limit to the updated DOM and layout, not to the next painted frame, and say so under Gaps | The old wording was too broad | Applied (user, 2026-12-29) |
| 4 | `references/project.md`, "Scale highlighting" row | Delete "until the picker (#11) Practice shows the key's default scale" | Out of date; the "Scale picker" row covers it | Applied (user, 2026-12-29) |

## Skill changes applied

- `references/phase4-testing.md`: the back/forward cache fact, and how to measure a UI time limit.
- `references/phase3-implementation.md`: proof needed when a fix loosens a check.
- `references/project.md`: out-of-date picker line removed from "Scale highlighting".

## Status: APPROVED
