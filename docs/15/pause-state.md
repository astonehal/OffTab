# Issue 15: Pause state

Paused 2026-12-31 at the user's request: "Pause at the next human task and record a pause state".
Branch `issue-15`, pushed. Phases 1-4 approved; phase 5 is a draft waiting at its gate. No pull
request. No servers or agents running.

## Resume here

1. Ask the phase 5 gate question for `docs/15/review.md`. It must say:
   - Approving opens a pull request (`gh pr create --base main --head issue-15`, `Closes #15`).
   - Recommendation is now Signalsmith with its default preset. Low E is up to 16 cents sharp
     (accepted when the preset was chosen).
   - New risk for #16 not yet put to the user: on full-scale audio the output goes above full scale
     (up to 1.22), which a device would clip.
   - The user heard the default preset on two tracks, but has not been asked about play, pause, seek,
     stop and end of track with it. Offer "Try it first": start
     `npm --prefix spikes/15-tempo run dev` and open `http://127.0.0.1:5175/`, where Signalsmith is
     one of A, B and C.
2. On approval: set the footer to APPROVED, commit, push, open the pull request, then phase 6.
3. Phase 6 material: a measurement was reported to the user as a real miss before it was checked
   against a second method (low E, "19 cents"); live measurements played sound without warning; the
   findings had to be rewritten three times.
