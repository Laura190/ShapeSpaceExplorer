# A's reviews, week 3

Author: Claude (Opus 5.5, claude-opus-5-5), working as A (tech lead), 2026-12-23.

Each section can be pasted as the review on the pull request. The project owner posts them;
A does not post on anyone's behalf. Merge rule (week-2 review): merge only once the reviewer
has approved the final commit, with CI green. `master` now requires every check and an
up-to-date branch, so each PR below needs **Update branch** before it can merge.

A had a reviewer read each stack independently (it ran the unit tests in its own worktree and
checked the medoid and slice bounds against the golden file), then checked the main findings
against the code itself. Each finding says whether it was verified by running something or
inferred from reading.

## X0 chunk read times (PR #51, branch `x0-chunk-reads`, B)

**Verdict: approve.** One optional change.

### What I checked
- Read `chunk-reads.ts`, the `check-folder.ts` change, `chunk-reads.spec.ts` and the report.
- The numbers are used in X0 decision 3 (`X0-decisions.md`, #50).

### Findings
1. **Optional: the measurement hook now ships on the client's page.** `window.chunkReads` is set
   on every load of `check-folder.html`, which is deployed and is the page the client opens.
   It only reads the folder the user has just opened, so it is harmless. A debug API on the
   client's page is still better behind a flag, for example only when the URL has `?measure`,
   which the spec can add. *Read.*

### Nits
- With chunk size 2,048, one of the 20 "one whole chunk" samples is the short last chunk
  (948 shapes, not 2,048), and `mbPerS` divides by the first chunk's bytes. The median is
  unaffected. *Read.*

## E3 follow-up (PR #43, branch `e3-followup`, B)

**Verdict: approve with changes.** The pool change is correct, and both new unit tests fail on
the old code. The changes are about how the 100 ms target is tested and argued.

### What I checked
- The diff of `pool.ts`, `pool.test.ts`, `check-workers.ts` and `check-workers.spec.ts`; the
  E3 plan row; B's week-3 log.
- Traced by hand: spare accounting, replacement after a cancel, crash and `messageerror`, and
  a second cancel while spares load.
- Vitest, typecheck and lint on #44's head, which contains this branch: 105 of 105 pass, both
  checks clean.
- Playwright was not run here. Every timing comes from B's log.

### Findings
1. **The second-cancel test is likely flaky, and CI's retries would hide it.**
   `e2e/check-workers.spec.ts`, the "second cancel" test.
   - The test aborts with no wait between the two cancels. B's own probe for that case (log,
     "How the second cancel depends on the gap", the 0 ms row) gives medians of 29-152 ms in
     Chromium and 92-273 ms in Firefox, which disagrees with the summary table (Firefox
     44-47 ms). Chromium's margin is already thin (63-89 ms).
   - `playwright.config.ts` has `retries: inCI ? 2 : 0`, so a test that fails one run in three
     still shows green.
   - **Change:** explain the gap between the two tables. Then either set the delay explicitly,
     or fail this test on any retry (`testInfo.retry > 0`).
   - *Retries verified in the config; flakiness inferred from B's numbers.*
2. **"A person cannot cancel twice within 250 ms" doesn't hold for this app.** Log,
   Conclusions.
   - Cancels will mostly come from code. E5 and E6 jobs restart whenever the user drags the
     slicer or changes a selection, so back-to-back cancels within 100 ms are the normal case.
   - **Change:** reword the log and the plan's E3 row. Note for E5 and U3 that requests must
     be coalesced or debounced, or keep `spares` configurable per pool.
   - *Inferred.*
3. **The pool-of-8 target is checked on no machine.** The spec checks it only when
   `hardwareConcurrency >= 9`. The development machine and CI's runners both have 4.
   `rejectMs` is skipped too, although it is main-thread work.
   - **Change:** assert `rejectMs < 100` on every machine. Say in the E3 row that the
     pool-of-8 "freed" target is unverified until someone runs it on a machine with 9 or more
     logical processors.
   - *Verified in the spec.*
4. **A ready spare that crashes isn't replaced until the next replacement** (`pool.ts`
   around 348-361), so an idle pool can run below its spare target for a long time.
   - **Change:** call `refillSpares()` from `drop()`; it does nothing until every slot is
     ready. Add one unit test.
   - *Inferred.*
5. **More exposure to `WorkerStartError`.** A second cancel now often puts a spare that is
   still loading into a slot, and if that thread fails to start, the whole pool stops for good.
   - **Change:** say so in the `pool.ts` header, or treat a start failure as fatal only when no
     ready worker is left. Not a blocker.
   - *Inferred.*

### Nits
- `warmPool` gives up on spares after 5 s without saying so. Report `readySpares`.
- `pool.ts` header: "2 × size threads" is the steady state. Just after a full cancel there are
  briefly about 3 × size threads.

## E6 reference and display rules (PR #44, branch `e6-reference-rules`, B; stacked on #43)

**Verdict: approve with changes.** Every golden reference is picked identically, and the
semantics match MATLAB. The changes are about saying what CI does not check.

### What I checked
- In a separate worktree: `vitest run` (105 of 105), typecheck and lint clean.
- `golden.test.ts` with local data: all 8 golden tests ran. With `SSE_EXAMPLE_DATA=/nonexistent`
  all 8 are reported as skipped.
- A direct check against `golden_exp1.json` and `exp1/points/score.f64`:

| Check | Result |
|---|---|
| Medoid, all 5 index sets | References identical (7, 17, 679, 1026, 4421); distance sums within 2.3e-15 relative; all 7,845 shapes in 118 ms in Node |
| Medoid with sums in reverse order, and with `hypot` | Also identical |
| Runner-up gaps | 2e-5 to 5.6e-3 of the sum |
| Golden slice bounds vs. our `linspace` | Identical, both axes |
| Duplicate (x, y) score pairs, Experiments 1 and 3 | None |

- Read against `SpaceSlicer.m` (195-210, 252-277, 390-513), `InteractiveShapeSlicer.m` (145-156,
  313-380, `findSelectedIdx`), `export_golden.m` and `matlab-behaviour.md` S10-S26.
- Confirmed by reading:
  - bins (lower bin on a bound, bin 1 for NaN);
  - the slice and square reference rules;
  - members in ascending order;
  - conjugating only strips and squares;
  - the PCA sign rule;
  - −s·sign, then +45°;
  - the scale factor;
  - centres = (a+b)/2.

### Findings
1. **The golden checks never run in CI, and that isn't said where it matters.**
   - `golden.test.ts` defaults `SSE_EXAMPLE_DATA` to `/home/camdu/Documents/sse_example_data`, so
     on any other machine, CI included, the tests skip silently.
   - **Change:** state "golden checks run on the development machine only (CI has no data)" in
     the PR text and the E6 plan row. Use `SSE_EXAMPLE_DATA` only, with no hard-coded default,
     and print a line when the tests skip.
   - Worth asking the project owner: Experiment 1's score columns 1-2 are about 125 KB and are
     CC BY 4.0 (as the F6 fixture is). Committed with the golden subset, they would let bounds,
     bins and every reference run in CI.
   - *Verified (the skip behaviour, and the default path in the file).*
2. **Tie-breaking and summation order are tested only against a JavaScript copy of MATLAB's
   loop** (`medoid.test.ts`). The golden file can't test them: reversing the summation order
   or using `hypot` gives the same picks, with gaps 5 to 9 orders of magnitude above rounding.
   - **Change:** say so in the test header and the log. If F5 is ever re-run, add a case with
     exact ties (a duplicated point, or a square's four corners) to record MATLAB's own choice.
   - *Verified.*
3. **With two shapes at the same (x, y), the Interactive Shape Slicer's reference differs from
   ours.** MATLAB's `findSelectedIdx` loops over every shape with no `break`
   (`InteractiveShapeSlicer.m:350-356`), so it keeps the **last** match, and lists that shape
   twice among the members. E6 returns the first.
   - This is latent: Experiments 1 and 3 have no duplicate pairs, and the golden file records
     `explorer_lookup_matches = true` for all five sets.
   - **Change:** add an inventory row stating this as a known difference, and assert
     `explorer_lookup_matches` in `golden.test.ts`.
   - *Verified in the MATLAB source; the "no duplicates" part was verified on the data.*
4. **`referenceByAxisDistance` returns −1 when every distance is NaN, whereas MATLAB's
   `[~, i] = min(...)` returns 1** (the first element). `slicer.ts:184-195`;
   `slicer.test.ts` asserts the −1 "as MATLAB min does".
   - This only matters for a square holding only NaN scores.
   - **Change:** return `members[0]`, or document the difference and correct the test's text.
   - *−1 verified in the code; MATLAB's behaviour is from its documentation, with no MATLAB
     here to run it.*
5. **Near a 45° axis, intermediate display stages can differ from MATLAB while the final shape
   agrees.**
   - Closed-form PCA can make the opposite sign decision to MATLAB's SVD when |c1| ≈ |c2|.
     θ then shifts by π and the sign step cancels it, but `golden.test.ts` compares `signTerm`
     exactly, so another dataset could fail for no real reason.
   - **Change:** in E7, compare the final stages strictly and the intermediate stages up to
     this flip. Add a sentence to the `pcaFirstAxis` doc.
   - *Inferred.*

### Nits
- `complex.ts` says the operations match MATLAB "to the last bit". The display stages are
  within about 2e-15, and 4 of 10 strip `display` arrays are bit-identical. Soften the wording.
- `runMedoid` (`medoid-job.ts:41-45`): if `x` and `y` are views of the same buffer, it lists
  that buffer twice in the transfer list, which throws `DataCloneError`. Copy one of them when
  `x.buffer === y.buffer`. *Read.*
- `display.ts`: a NaN sum gives `signTerm` 0 (a collapsed shape) where MATLAB gives NaN. That
  needs an all-NaN shape; document it.
- The e2e test checks that the medoid reports progress, but never cancels one mid-loop. One
  `runMedoid` plus an abort, expecting `AbortError` within 100 ms, would cover E6's "in a
  worker" claim end to end.
