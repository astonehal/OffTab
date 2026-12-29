# Issue 11: Code Review

## Review rounds

### Round 1
Reviewer model: claude-opus-5-6  |  Commit: a20a168

| Finding | Severity | Outcome | Verified by |
|---------|----------|---------|-------------|
| Back from another site restores the page with the chosen scale, not the default (AC7); the e2e step hid it because Playwright turns the back/forward cache off | medium-low | user: "Keep the choice"; AC7 amended, step removed (91f9a13, c70f6aa) | reviewer's reproduction, dev and built |
| With screenshot tolerance 24, issue 9 AC4 missed a hover in the app's `--surface-raised` colour | low | fixed: computed styles are compared too (91f9a13) | the two hover rules added to `app.css` failed AC4 on dev and built |

### Round 2
Reviewer model: claude-opus-5-6  |  Range: a20a168..c70f6aa

No confirmed findings (review by reading).

## Final state

Clean, with these accepted or known limits:

- After Back from another site the chosen scale stays, and an edited sidecar shows after a reload.
- The new style comparison does not read `::before`/`::after` or elements outside the neck's scroll box.
- The label-inside-dot check keeps the tolerance of 24.

## Verification

At c70f6aa, clean tree: lint, typecheck, test (1141 passed), build and test:e2e (256 passed, 26 skipped) all exit=0.

## Status: APPROVED
