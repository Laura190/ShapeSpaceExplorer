# A's reviews, week 2

Author: Claude (Opus 5.5, claude-opus-5-5), working as A (tech lead), 2026-12-22.

Each section can be pasted as the review on the pull request. The project owner posts them;
A does not post on anyone's behalf.

## C3: bundle writer (PR #31, branch `c3-writer`)

Reviewed up to `5fd7e4c`, which PR #31 already includes. C made both suggested changes in
`e1f3758` (with tests, 157 passing). A checked the diff: it is correct. Push `e1f3758` before
merging.

**Verdict: approve.** C has already made both suggested changes below.

### What I checked

- **An independent reader, in JavaScript, of both real bundles** (`exp1`, 67 files; `exp3`,
  158 files). It did not use C's Python. It checked:
  - every file against the C3 schemas and its sha256 and size;
  - §11 checks 1-9;
  - the §6 chunk order and each `bbox`, recomputed with the generator's own Hilbert code
    (`make-test-bundle.mjs`);
  - every §7.2 track record, read byte by byte: the layout and `raw.bytes`, zero padding,
    closed contours with steps of at most 1 px, and tracks that cover every shape exactly
    once, with matching `track`, `frame` and `stack` values;
  - feature `min`, `max` and `missing` against the files;
  - the group shape counts;
  - that every file on disk is listed in the manifest.

  It found no problems. The run took 1.0 s for `exp1` and 2.6 s for `exp3`.
- **The checker finds faults.** I made a copy of `exp1` with three faults put in:
  - two shapes swapped in a chunk index, with the sha256 updated so that only the logic can
    catch it;
  - a wrong feature `max`;
  - one byte changed in a track block.

  It reported all three, with the swap showing up as chunk/slot and order errors.
- **Golden centres of mass (G1).** For the three tracks in `golden_exp1.json` (entries 1, 90
  and 186, 106 frames), the stored f32 values equal MATLAB's centres rounded to f32 in every
  frame. The largest difference is 3.0e-5 px, which comes from storing them as f32.
- **Tests.** I ran the 151 tests on a clean copy of the branch, using C's virtual environment:
  all pass, in 26 s. Ruff is clean.
- **Code reading.** I read `writer.py`, and skimmed `bundle.py`, `poly2mask.py` and
  `hilbert.py`:
  - The writer refuses everything §5, §7.2 and §9 say it must.
  - It writes to `<out>.tmp`, checks the result and then swaps it in, and it keeps the
    "incomplete" marker until the end.
  - `skipped_fields` is written only when a field was skipped, which matches the spec.
  - `poly2mask` uses rounding with halves away from zero, as MATLAB's `round` does.

### Suggested changes (not blocking)

1. **Check the output folder before converting.** If `<out>.old` already exists and is not a
   bundle, `_swap_in` (`writer.py:350-353`) leaves it in place, and then `out.rename(old)`
   fails with a raw `OSError` ("Directory not empty"). This happens only after the whole
   conversion has run, which takes minutes for Experiment 3. Check `<out>.old` in
   `_prepare_tmp`, along with `<out>.tmp`, and fail early with a clear message.
2. **Check the chunk limit before writing.** The limit of 65,535 chunks (`writer.py:523`) is
   checked after every chunk file has been written. It needs only `ceil(n / chunk_size)`, so
   move the check to the top of `_write_shapes`.

### Nit

`requirements-dev.txt` now includes `jsonschema`. The main checkout's `.venv` predates this,
so `pytest` fails at collection there until someone runs
`pip install -r requirements-dev.txt` again. A line in C's PR description would save the next
person a confusing error.

## L1: local-folder reading (branch `l1-local-folder`)

Reviewed up to `5429236`.

**Verdict: approve, with changes.** The core is sound:

- Reads are lazy: `readRange` uses `File.slice`.
- Paths with `..`, empty parts or a leading `/` are refused.
- `readEntries` batches are read until the list is empty.
- Cancelling the picker shows "Cancelled.".
- The check page is a second Vite entry, so `dist/check-folder.html` is in every build (H1).

Make changes 1-3 before E1 builds on it.

### What I checked

On a clean copy of the branch:

- Vitest: 29 tests pass.
- tsc and ESLint: clean.
- Build: includes the check page.
- Playwright (Chromium and Firefox): 6 pass, 2 skipped. The skipped ones are the `L1_FOLDER` test, which needs that variable set. WebKit is not available on this machine.

A trial merge with V1 (`453d6db`) has no conflicts. On the merged tree, 46 unit tests pass and the three tsc configs, ESLint and the build are all clean.

### Changes

1. **A bundle one folder down is not found.**
   - Where: `folder-check.ts:130` looks for `manifest.json` only at the top of the chosen folder, and `LocalFolder` cannot treat a subfolder as the root.
   - Failing case: the user picks `bundles/` instead of `bundles/exp3/`. The page says there is no manifest, times a read of the largest file, and never says that the bundle is one level down.
   - V1's `filesFromDirectoryInput` (`bundle.ts`) already handles this. L1 must too before it replaces V1's reading in E1.
   - Fix: add `subfolder(folder, prefix)` or `findBundleRoot(listing)`.
2. **Every browser error becomes "file not found".**
   - Where: `asNotFound` (`local-folder.ts:325-328`) turns any `DOMException` into `FileNotFoundError`, and any `TypeError` too.
   - Failing cases:
     - In Chrome, the site's permission for the folder is revoked or lapses. The read fails with `NotAllowedError`, but the user is told "No file X in the opened folder".
     - A file changes on disk while it is open. The read fails with `NotReadableError`, which gets the same wrong message.
   - Fix: map only `NotFoundError`, `TypeMismatchError` and the `TypeError` thrown for bad names. Let other errors through, with the path added as `cause`.
3. **The sha256 check does not test the range read.**
   - Brief B asks that a `readRange` of one whole chunk hashes to the manifest's value.
   - `folder-check.ts:148-153` instead throws the range read's result away and hashes a separate `readFile`. So the range read is never verified, and the file is read twice.
   - Fix: when `bytes === target.size`, hash the buffer that `readRange` returned.

### Smaller points

- **Nested paths in drag and drop.** `root.getFile(path)` with a nested path (`local-folder.ts:228`) is tested only with fakes. Either walk the path one part at a time, as the handle code does, or add it to the client's manual check sheet.
- **Check page (`check-folder.ts`):**
  - A folder dropped outside the drop zone makes the browser open it in place of the page. Cancel `dragover` and `drop` on the whole document.
  - Choosing the same folder again does nothing. Clear the input's value after each run.
  - Choosing an empty folder is silently ignored (line 81).
  - Two checks can run at the same time.
- **Listing speed.** `walkHandle` (line 349) calls `getFile()` for one file after another. That is fine for a bundle, but slow on a large folder, and it inflates the listing time measured.
- **E2E test bundle.** The test writes its own small bundle, which is not a valid one. Once V1 is in `master`, switch to `make-test-bundle.mjs`, as brief B says.

### Fitting with V1

L1 can replace V1's minimal folder input:

- `readPoints` would take a `LocalFolder`: sizes from `listFiles()`, bytes from `readFile()`.
- `BundleError` stays as it is.

The one real gap is change 1.

## `matlab-behaviour.md` (branch `matlab-behaviour`, `0e18d33`)

**Verdict: accurate. Ready to use as the checklist for U3, U4 and U6 once the fixes below are made.**

I checked all 64 numbered items (S1-S45 and T1-T19) against the `.m` files. 57 are right, including:

- every rule behind the golden files: bins, `linspace`, the reference shapes, the medoid, the conjugate step, the PCA sign, the 45° rotation, the scaling and the centre of mass;
- the CSV formats;
- the group colours;
- the defaults.

The other seven:

### Errors

1. **S9.** There is no second "Select Group Directory" button: `guiShapeSlicer.fig` has no `pushbutton3` or `edit2`. `guiShapeSlicer.m:140-147` is a leftover callback that nothing calls.
2. **S27.** In the combined figure (`plotFigureGrid`, `SpaceSlicer.m:527-549`), each strip shape sits in its own subplot with `axis equal`. `xShapes{i}` is stored before the centre is added (`:490` and `:491`). The centre placement applies only to the standalone strip figures (S28, S29).
3. **T1.** If `Bigcellarrayandindex.mat` is missing, nothing is said and loading carries on (`CellTrackViewer.m:273`). The viewer then runs with `indices = []`, draws no path, and labels the track `1/0`.
4. **T8.** A failed load does not clear the plots. It returns at `:269` and `:271` without calling `resetGUI`, so the previous folder stays on screen. Only an empty stack list resets the window (`:276`).

### Incomplete

5. **T7.** On opening a folder, the viewer always shows stack 1 (`:277`). If stack 1 has no tracks, it returns at `:281`, before the stack menu is filled and enabled (`:283-284`). The viewer is then stuck.
6. **T17.** The first track after launch keeps the slider's `Min` of 0 from the `.fig`. On a track with one frame, a slider value below 1 gives index 0, so `x(0)` and `track.Contours{0}` fail (`:216`, `:240`).

### Omissions that the U tickets need

- **One group crashes the Slicer.** With a single group, `matrix` is 2-D, so `s(3)` fails in `write2Histo` (`SpaceSlicer.m:303`). The Group CSV is written, but the group histogram and the group averages are not. U3's CSV comparison should cover the one-group case.
- **Frames are paired with SCORE rows by order only.** The frame slider runs over the contours (`:129-130`), but the dot in shape space is the i-th SCORE row matching `cell_indices` (`:206`, `:216`). Nothing checks the frame number. If a track has more contours than matching rows, MATLAB fails. U4 uses the bundle's explicit `points.frame` instead, and should say so.
- **Dead code.** `getStackNumbers` calls `resetPopups`, which does not exist (`:300`). That line cannot be reached. List it with T2 and T3.

### Nits

- **Header.** It cites `5787369`, which is `origin/master`, not local `master`. The `.m` files are the same in both.
- **S13.** With groups on, the slices are computed four times, not three: `calculateHistos` adds one (`:390-391`).
- **S6.** The reference pick skips entries with an empty `Stack_number` or `Cell_number` (`:142`). It does not skip entries with empty `Contours`.
- **S11.** MATLAB's `linspace` formula has changed between releases. Name the release the golden file was made with.
- **T13.** The lines are `:194-195`.
- **S34.** Each bar is drawn at x = its subplot index (`bar(idx, num)`). This only affects how the bars look.

## E3: worker pool (branch `e3-worker-pool`, `c090703`)

**Verdict: changes needed (three small fixes).** The design is right:

- Cancelling terminates the worker and swaps in a warm spare.
- Every job's promise settles exactly once.
- Cancelling a queued job does not touch any worker.
- Replies that arrive late from a cancelled job are ignored.
- Transferred buffers are detached in both directions, and the tests check this.
- `terminate()` rejects all jobs and stops the spare workers.

The 100 ms median is measured honestly, by the project owner's definition.

### What I checked

On a clean copy of the branch:

- Vitest: 17 tests pass.
- tsc and ESLint: clean.
- Build: includes `check-workers.html` and the worker chunk.
- Playwright: 6 pass in Chromium and Firefox.
  - Chromium: `rejectMs` 0.4-10 ms and `freedMs` 3-41 ms.
  - Firefox: `rejectMs` 2-25 ms and `freedMs` 4-26 ms.

### Changes

1. **If `postMessage` fails, the slot stays busy for good.**
   - `dispatch()` (`pool.ts:220-223`) sets `slot.job` before calling `postMessage`, and does not catch its error.
   - **Case 1:** a payload that cannot be cloned, such as a function, on a pool of one worker. The job rejects with `DataCloneError`, but the slot stays marked busy, so every later job waits for ever. This was shown in a scratch test.
   - **Case 2:** two queued jobs that transfer the same `ArrayBuffer`. The second throws inside `onReply`'s call to `dispatch`, and it and every job queued behind it hang.
   - **Fix:** wrap the call in `try/catch`. On failure, clear the slot, reject that job, and go on dispatching.
2. **A worker script that cannot load makes the pool start workers without end.**
   - `onerror` calls `replaceWorker` (`pool.ts:209-211`, `256-268`). That starts a new worker and refills the spares, and the new worker crashes the same way.
   - A fake worker that crashes 1 ms after starting made the pool start 648 workers in 200 ms.
   - In a browser, a missing chunk or a Content Security Policy block would cause repeated fetches and constant churn of threads.
   - B's log says a script that cannot load does not loop. That is true only for the spare workers.
   - **Fix:** if a worker crashes before it has ever replied, stop replacing it. Reject the running and queued jobs with a clear error, or cap the restarts and wait between them. Add a test.
3. **`messageerror` is not handled** (`pool.ts:207-213`). If a reply cannot be deserialised, its job never settles. Treat it as a crash.

### Smaller points

- **When a payload is cloned.** It is cloned when the job is sent to a worker, not when `run()` is called. So a change the caller makes to a queued job's payload reaches the worker. The doc comment should say so.
- **Test name versus coverage.** `pool.test.ts:269` "starts a new worker when the spares run out" never runs out of spares, because they are refilled at once. The fallback to `createWorker()` is reached only with `spares: 0`, and no test covers it.
- **Thread count.** Spares default to `size`. With 9 or more cores that is 16 threads per pool, and the plan has one pool for each kind of worker. This matches brief B, but the cost should be written down.
- **Rejection reason.** A cancel with a custom reason rejects with that reason, not `AbortError`. That is fine, but the documentation should say so, because the brief says `AbortError`.
- **Measurement gaps:**
  - A second cancel while the spares are still reloading was not measured.
  - Only a pool of 3 was timed on this 4-core machine, never the full 8.
  - The WebKit figures in B's log are not verified here.
- **Plan line:**
  - It should say that spares replace crashed workers too, not only cancelled ones.
  - It cites `B-engineering-log.md`, which exists only on `l1-local-folder`.
  - It has no author note.

### Merging

- **With V1:** merges cleanly. On the merged tree, 34 unit tests pass, and both tsc configs, ESLint and the build are clean.
- **With L1:** clashes in `vite.config.ts` `build.rolldownOptions.input`. Keep both `check-folder` and `check-workers`, which B's log already expects.

## Re-review of B's fixes (2026-12-22, after #32, #33 and #34 merged)

**L1 (`183bef4`) and E3 (`71ed3b0`): all points fixed; approved.**

L1 changes, checked in the code:

- `findBundleRoot` looks at the top of the chosen folder and in its immediate subfolders.
  - It names the bundle's subfolder, or lists them when several hold a bundle.
- `asNotFound` maps only `NotFoundError`, `TypeMismatchError` and `TypeError` to "file not found".
  - Anything else becomes `FolderReadError`, with the path and the original error as its cause.
- The sha256 check now hashes the buffer `readRange` returned when that is the whole file.

E3 changes, checked in the code:

- `dispatch()` marks a slot busy only after `postMessage` succeeds.
- Workers post `ready` once loaded. A worker or spare that crashes before `ready` stops the pool with `WorkerStartError`, instead of being replaced without end.
- `messageerror` is handled like a crash.
- `readyWorkers` is a `WeakSet`, so stopped workers are not kept alive.

**`matlab-behaviour.md` (`6a994bd`): all points fixed, but not on `master`.**

- #34 merged `0e18d33`. The corrections were pushed after the merge, so they need a new PR from `matlab-behaviour`.
- On T1, B is right and the review was wrong: a missing `Bigcellarrayandindex.mat` does print a message (`filleDoesNotexist`, `CellTrackViewer.m:331`, `:401-405`). Loading still carries on, as the review said. The corrected entry says both.

**`master` was broken by a merge of `master` into `e3-worker-pool`.**

- `d01d9d5`, the merge of `master` into `e3-worker-pool`, was made on GitHub through its web conflict editor (committer GitHub, 17:04), not by B. It left both sides of the `build.rolldownOptions.input` conflict in `web/viewer/vite.config.ts`, with the branch names as bare lines. #33 brought this to `master`.
- tsc, ESLint and the build failed on `master`. CI did catch it: the run on `d01d9d5` failed. But #33 was merged while that run was red.
- Repaired on branch `fix-vite-config-merge`. On the repaired tree, the 75 unit tests pass, typecheck and lint are clean, and the build has all three pages.

**Still open:**

- E3: a second cancel while the spares are still reloading, and a pool of 8, are not yet measured.
- WebKit has been checked only on B's machine and in CI.
