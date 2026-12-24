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
   - **Done by A, with the project owner's agreement (2026-12-23):** branch `e6-golden-ci`
     (`fe6d974`, stacked on #44) commits `web/fixtures/golden-exp1/` (1.1 MB, CC BY 4.0). It holds
     the score columns 1-2, each shape's stack, and the golden file's slicer, index-set and
     group sections. `golden.test.ts` now reads the fixture everywhere and drops the
     home-folder default. With `SSE_EXAMPLE_DATA` set, it also checks the fixture against the
     full files. B: please don't edit those lines in #44; merge `e6-golden-ci` after #44, or
     into it.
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

## C4 size report and faster feature read (PR #52, branch `c4-size-report`, C)

**Verdict: approve.** Nits only.

### What I checked
- The diffs of `matfile.py`, `readers.py`, `test_matfile.py` and `docs/size-report.md`.
- **Ran:** the fast `V73File.scalar_field` against the generic `MatFile.scalar_field` on the
  real Experiment 1 `Morphframe.mat`, every field. All 20 scalar features are byte-identical
  (`tobytes()`), at about 1.0 s against 2.9 s a field. All 13 non-scalar fields raise
  `ValueError` on both paths.
- **Ran:** an instrumented `_convert` on the new test file. The 1×1 double takes the fast path;
  the empty and `single` elements take the slow one. A NaN element and −0.0 come through
  unchanged.
- **Ran:** the converter suite at the top of the stack: 187 passed. CI on #52 is green.
- **Read:** the fast path fires only on a (1,1) little-endian `<f8` dataset. Big-endian,
  `single`, logical, the empty marker, complex and struct elements all fall back to
  `_convert`, in the same element order as `iter_field`.

### Nits
- `tests/test_matfile.py:133`: nothing asserts that the fast path ran, so a refactor that turned
  it off would pass. Count `_convert` calls with monkeypatch (expect 2), and add a `[[nan]]`
  element.
- `docs/size-report-chunks.json` is one line (unreadable diffs) and holds absolute paths from
  the development machine. Write it with `indent=1` and bundle names only.
- `size-report.md`: the summary says Experiment 3 takes "3 min 50 s"; the table says
  "3 min 51 s".
- `MatFile.scalar_field` (base class) collects every element before checking sizes, so called
  on `Image` it would read all 7,845 images before raising. Fine for the features.

## F6 fixture and contract test (PR #53, branch `f6-fixture`, C; stacked on #52)

**Verdict: approve with changes.** Finding 1 is needed before CI gap 3 counts as closed.
Finding 2 sets the merge order with #48.

### What I checked
- The diffs of `cli.py`, `model.py`, `writer.py`, `make_contract_bundles.py`,
  `test_fixture.py`, `contract.test.ts`, `ci.yml` and the fixture README; BUNDLE_FORMAT §2 and
  §11 check 6.
- **Ran:** the fixture is 36 files and 914,426 bytes, under 1 MB. The manifest says 132 shapes,
  18 tracks, 3 chunks.
- **Ran:** the converter suite (187 passed), including
  `test_fixture_is_what_the_converter_writes`, which ran because Experiment 1 is on disk. So the
  committed fixture is exactly what the converter writes today.
- **Ran:** `make_contract_bundles.py` (3 mixes), then `contract.test.ts` on them: 16 passed.
  The `contract` job is green on #53.

### Findings
1. **The contract test checks structure, not layout or values.** *Verified by running:* a copy
   of the `all-v73` bundle with `points/score.f64` transposed (same size, still finite),
   `points/frame.u16` reversed and the sha256s updated still passes `contract.test.ts` (8 of 8).
   - So a converter that switched to column-major output, or a viewer that misread it, stays
     green. Only manifest, size, dtype and hash drift fail it.
   - **Change:** have `make_contract_bundles.py` write an `expected.json` beside each bundle,
     from the converter's in-memory model. It would hold:
     - score rows 0 and n−1;
     - `stack`, `track` and `frame` for a few shapes;
     - one feature value, including a NaN;
     - outline point 0 of shape 0;
     - the first track's `n_frames` and the length of its first contour.
   - Have `contract.test.ts` compare `readPoints` and raw reads against it. Commit the same
     file for the fixture, regenerated by `test_fixture_is_what_the_converter_writes`.
2. **Conflict with #48 that git won't show.** `contract.test.ts:25,49,126` imports
   `type BundleFiles` and calls `readPoints(files)` with a map. #48 (E1) removes `BundleFiles`,
   and `readPoints` there takes a `DataSource`.
   - Each PR is green on its own. After both merge, `tsc` fails on the import.
   - **Change:** whichever merges second switches the test to
     `readPoints(await openLocalBundle(folderFromFileList(list)))`, which also exercises E1's
     `LocalDirSource`. **If #53 merges first, A makes this change in #48.**
   - *Verified in both branches.*
3. **`.gitattributes` belongs in this PR.** git counts three binary fixture files as text:
   `Dist_ratio.f32`, `Irregularity.f32` and `MajorAxisLength.f32` (the diffstat shows `| 1 +`).
   On a Windows checkout with `autocrlf=true`, their bytes change and the sha256 checks fail.
   #54 adds `web/fixtures/.gitattributes` (`* -text`); move it here. *Inferred.*
4. **CC BY 4.0 attribution has no creator names.** `web/fixtures/README.md` gives the title,
   DOI, licence and changes, but CC BY §3(a)(1)(A)(i) asks for the creators to be named. Add the
   authors from the Zenodo record. *Read.* (A's `golden-exp1/` fixture README has the same gap,
   and the names should go there too.)
5. **The plan's "done when" isn't met yet.** It says the fixture is "used by Vitest and
   Playwright", and no Playwright test uses it. C's plan note says so honestly. It needs a
   follow-up ticket rather than F6 being marked done.

### Nits
- Renumbering shapes in the subset loses the link to Experiment 1's shape indices, which E5's
  golden comparisons would need. Consider an optional `points/source_index.u32` for subsets, or
  say how to rebuild it from `subset_tracks`.
- `_write_shapes(..., keep=None, bits=16)`: putting `keep` before `bits` changes the positional
  signature. Harmless now; keyword-only would be safer.
- `ci.yml` `contract` job: `timeout-minutes: 10` would do (it takes about 30 s).

## CI gap 1: OS matrix and retrying folder swap (PR #54, branch `ci-gap1-os-matrix`, C; stacked on #53)

**Verdict: request changes.** Finding 1 can delete a user's only copy of a bundle.

### What I checked
- The diffs of `writer.py` (`_prepare_tmp`, `_retry`, `_remove`, `_swap_in`), `test_writer.py`,
  `ci.yml` and `.gitattributes`.
- **Ran:** the converter suite (187 passed), and a crash simulation (finding 1).
- On GitHub: the ubuntu and windows jobs passed. **macOS was still queued** when checked, so it
  isn't proven yet.
- **Read:** the Windows job's defaults are right. It runs `shell: bash` everywhere, lint and
  tools tests on Linux only, and keys the pip cache on `requirements-dev.txt`. No path-separator
  problems.

### Findings
1. **A run can delete the only copy of a bundle.** `writer.py:352-355`: `_prepare_tmp` now deletes
   `<out>.old` at the start of every run, even when `<out>` itself is missing. `.old` is the only
   copy whenever a run died between the two renames in `_swap_in` (killed, power cut), or the
   rollback failed.
   - *Verified by running:* convert a bundle, rename `bundle` to `bundle.old`, then run a
     conversion that fails. Afterwards only `bundle.tmp` is left; the old bundle is gone.
   - **Change:** in `_prepare_tmp`, if `out` is missing and `old` is a bundle, rename `old` back
     to `out` (with retries) and log that it was restored. Only delete `old` when `out` exists.
2. **An interrupted delete leaves a folder the next run refuses.**
   - `shutil.rmtree` goes in directory order, which is alphabetical on NTFS. `manifest.json` is
     deleted before `points/`, `shapes/` and `tracks/`, and `.sse-convert-incomplete` first of
     all.
   - If a file in `shapes/` stays open through all five attempts, `.old` loses its manifest. The
     next run then stops at "exists and is not a bundle; remove it first", which contradicts the
     warning "the next run deletes it". `.tmp` fails the same way once its marker is gone.
   - **Change:** rename the folder to a uniquely named trash folder (for example
     `<out>.old-<pid>`), recognised by its name, before deleting it. Or delete everything else
     first and the manifest and marker last.
   - *Inferred.*
3. **The rollback can hide the real error.** `writer.py:437-438`: `old.rename(out)` has no retry
   and no guard. If it raises, the `OSError` replaces the `ConvertError` that explains what
   happened, `out` is left missing, and finding 1 follows on the next run.
   - **Change:** wrap it in `_retry`, and on failure raise a `ConvertError` that says where the
     old bundle is.
   - *Read.*
4. **No test of a real Windows lock.** All four swap tests fake `PermissionError` with
   monkeypatch, so the Windows job proves the code runs on Windows, not that the swap survives a
   lock.
   - **Change:** add a `skipif(sys.platform != "win32")` test that:
     - holds `out/shapes/chunk-0000.f32` open and runs `convert`;
     - expects a `ConvertError`, with the old bundle intact;
     - closes the file, converts again, and expects success.
   - That is what gap 1 is about. *Read.*
5. **Required checks.** `master` requires `Converter and tools (Python)`, which this PR splits
   into three names, and bypassing is off. Once #54 targets `master`, it and every later PR
   would wait for a check that never reports.
   - **Change (project owner, at merge time):** swap the three new names into the rule and add
     the `contract` check from #53 (`A-repository-settings.md`, step 2, item 4).

### Nits
- The plan's gap-1 note says "not yet run on GitHub", which is now stale. Update it once macOS
  passes.
- `_retry(action: Any, ...)`: type it as `Callable[[], object]`. Log retries at WARNING, so the
  user sees why the run paused (about 3 s in all).
- `writer.py:440`: `(out / MARKER).unlink()` is unguarded. If it fails, the new bundle keeps a
  file the manifest doesn't list, which the viewer's file-list check reports.

## Second round, 2026-12-23

### C4 and F6 (PR #52, `c4-size-report` at `c31a5a9`, including #53's merge `45a230e`)

**Verdict: approve the final commit.** Every finding from the first round is addressed.

- **#53 finding 1, the contract test.** *Verified by running:* the converter's contract bundles,
  then the first round's mutation on `all-v5` (score transposed, frame reversed, sha256s
  updated). `contract.test.ts` now fails at "score row 0"; unmutated, all 20 pass. The
  expected values come from the source `.mat` files (`tests/expected_values.py`), not from the
  converter's own output.
- **#53 finding 2, the conflict with #48.** Agreed: if #52 merges first, A switches
  `contract.test.ts` to `openLocalBundle` in #48.
- **#53 finding 3, line endings.** `web/fixtures/.gitattributes` (`* -text`) is in, and
  `git check-attr` shows `text: unset` on `Dist_ratio.f32`.
- **#53 finding 4, attribution.** The creators are named in `web/fixtures/README.md`.
- **#53 finding 5, Playwright.** Now a follow-up in the plan.
- **#52 nits:**
  - the fast-path test counts `_convert` calls and has a NaN element;
  - the chunk list JSON is indented and holds bundle names only;
  - the summary says 3 min 51 s, matching the table.
- **CI on #52:** all 9 checks green, the contract check included.

### CI gap 1 (PR #54, `ci-gap1-os-matrix` at `290bef8`, now based on `c4-size-report`)

**Verdict: approve the final commit.**

- **Finding 1, the only copy deleted.** *Read:* `_prepare_tmp` now renames a `.old` with no
  `<out>` back to `<out>` before anything else, and only discards `.old` when a newer `<out>`
  exists. The first round's reproduction is now a unit test.
- **Finding 2, interrupted deletes.** Every delete goes through a rename to
  `<out>.trash-<pid>-<n>`, and the next run clears those. A half-deleted folder can only ever be
  trash.
- **Finding 3, the rollback.** It is retried, and if it still fails, the `ConvertError` says
  where the old bundle is.
- **Finding 4, a real Windows lock.** There are now three Windows-only tests; they are skipped
  here and run on the Windows job.
- **Nits:** `_retry` is typed and logs at WARNING; the marker is removed only once the new
  bundle is in place, with a warning if that fails.
- *Ran:* converter suite at `290bef8`: 197 passed, 3 skipped (Windows only); ruff clean.
- **CI on #54:** all 11 checks green, including Windows and **macOS**.

**Merge order:**
1. Merge #54 into `c4-size-report`.
2. Merge #52 into `master`, **and swap the required checks at that point**: remove
   `Converter and tools (Python)`; add the three per-OS checks and
   `Converter output read by the viewer (contract)`.
3. Every other open PR then needs **Update branch**.

### E3 follow-up (PR #43, `e3-followup`, B's `1b3f65c`; not pushed when this was written)

B reports that every finding is addressed:
- the second-cancel test waits 100 ms;
- timing tests have no retries, and Playwright uses 1 worker in CI;
- `drop()` refills spares;
- the log is reworded.

A agrees with the 1-worker change in `playwright.config.ts`, which costs about 11 s of the
e2e step. The project owner's new rule, cancels on one pool at least 100 ms apart, is now in
the plan's E5 and U3 rows. A reviews the final commit once it is pushed.

### E6 review fixes (branch `e6-review-fixes` at `92c6f9f`, B; a PR stacked on #43; reviewed before it was pushed)

**Verdict: approve.**

- **Finding 1 (CI):** done by #57.
- **Findings 2 and 5:** documented, in the `medoid.test.ts` header and `pcaFirstAxis`. E7's
  comparison rule is now in the plan's E7 row.
- **Finding 3:** a new inventory row, S19a. `golden.test.ts` asserts `explorer_lookup_matches`
  inside the medoid test, leaving the fixture header alone.
- **Finding 4:** `referenceByAxisDistance` returns `members[0]` when every distance is NaN, as
  MATLAB's `min` does. The test covers `[3, 0]`, which gives 3.
- **Nits:**
  - `runMedoid` copies `y` when it shares `x`'s buffer, with a test that fails without the fix;
  - a new e2e test cancels a medoid mid-loop (B: 30 of 30 within 100 ms);
  - the `complex.ts` wording is softened.
- *Ran:* vitest at `92c6f9f`: 107 passed, 1 skipped. Typecheck and lint clean.
- *Not run here:* the e2e tests (B reports 33 passed and 6 skipped under `CI=1`).

### E3 follow-up, second round (PR #43, `e3-followup` at `5085fde`, including B's `1b3f65c`)

**Verdict: approve.** One nit, which can wait.

- **Finding 1:**
  - the second-cancel test waits 100 ms;
  - timing tests have no retries;
  - `playwright.config.ts` uses 1 worker in CI (A agreed; about 11 s more).
  
  B's 10-run tables under `CI=1` replace both earlier tables, and the gap between them is
  explained.
- **Finding 2:** the log is reworded. The project owner's rule (cancels on one pool at least
  100 ms apart) is in the E3, E5 and U3 rows.
- **Finding 3:** the pool of 8 checks the median rejection below 9 processors, and the plan says
  the "freed" target is unverified there.
- **Finding 4:** `drop()` calls `refillSpares()`, with a unit test (a ready spare that crashes is
  replaced, and the pool has 2 spares again).
- **Finding 5:** documented in the `pool.ts` header.
- **Nits:** done (`readySpares` reported; about 3 × size threads briefly).
- **New nit:** a ready spare that crashes is now replaced every time, with no limit. A worker
  that always crashes soon after "ready" (out of memory on a small machine, say) would make the
  pool restart spares without end. Start-up failures are capped by `WorkerStartError`; later
  crashes aren't. Suggest a cap, such as no more than `size` spare replacements a minute. Fine
  for E5 to pick up.
- **CI** at `5085fde`: green under the old check names. After **Update branch** it runs the
  per-OS and contract checks.
