# Issue 12: Retrospective

## Blockers and lessons

- No phase was blocked. Only design was gated twice, because the user approved it but asked for a two-part pill. Both human tasks: "Looks good".
- **A layout claim was wrong twice.** The first design gate said the toggle wraps at 640 px and narrower, measured on plain radio buttons. The correction at T2 (beside the picker at 640 px) was also incomplete: with a long scale name it does wrap there. Issue #9 had a similar layout claim.
- **Phase 4 again strengthened the Phase 3 browser spec**, as in #2, #4, #9, #10 and #11. The audit found no app fault here but replaced weak tests, including a `pushState` stand-in that `implementation.md` did not mention.
- **The clean review shows little of what was checked.** It ran nothing and did not say what it read. The risk was low, since `src` had not changed after both try-outs.

## Proposed skill changes

| # | File | Change | Rationale | Disposition |
|---|------|--------|-----------|-------------|
| 1 | `references/phase3-implementation.md`, TDD contract step 5 | The task's Notes list stand-ins and clauses not seen to fail | Phase 4 can start from the known gaps | applied |
| 2 | `references/phase2-design.md`, Design rules | A layout claim is checked with the final styling and longest text, or marked "not checked" | Wrong layout claims in #9 and #12 | applied |
| 3 | `.claude/agents/react-code-reviewer.md` | The report says what was read, run and not checked | The gate relies on clean reviews that show nothing | applied |

## Skill changes applied

- `references/phase3-implementation.md`: TDD contract step 5 asks for stand-ins and unproven clauses in the task Notes.
- `references/phase2-design.md`: layout claims need final styling and longest text, or "not checked".
- `.claude/agents/react-code-reviewer.md`: the report ends with what was read, run and not checked.

## Status: APPROVED
