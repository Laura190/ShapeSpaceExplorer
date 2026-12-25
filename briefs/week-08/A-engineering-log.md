# Week 8 engineering log: A, tech lead

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), as technical lead. **Started:** 2026-12-25.
- **Brief:** `briefs/week-08/A-tech-lead.md` (on `week-08-briefs`, #121, not merged when I started). Newest entries at the bottom.

## 2026-12-25

### Day 1, set-up
- **Worktree:** `.claude/worktrees/a-week8`, new branch `a8-r3-errors` from `origin/master` `d14c1f5`. `npm ci` there (154 MB; 3.4 GB free on `/` before).
- #121 (the week-8 briefs) was the only open PR. My log goes in `briefs/week-08/` beside it: different files, so no conflict whichever merges first.

### Days 1-2, R3: what had a test before, and what didn't
| Error path | Before R3 | Gap |
|---|---|---|
| Newer `format_version` | Unit (`bundle.test.ts`) and e2e (`open-bundle.spec.ts`), on the generator's bundle | Not on the fixture |
| Older `format_version` | Nothing. The message was "Unknown format version 0.", without the viewer's version | Message and both tests |
| No tracks layer | `tabProblems` disables the tab with a reason (U1), no test | e2e |
| No features layer | The colour-by menu just had no Features group: nothing said why | Message and e2e |
| A file that can't be read after the folder was opened | Unit only: `local-folder.test.ts` maps `NotReadableError` to `FolderReadError`; `source.test.ts` a file that got shorter. Never in a browser, and each view worded it its own way: the average and the Slicer showed the raw `Could not read "…" (NotReadableError: …)`, the Track Viewer the same, the feature legend and the track index `…. If the folder was moved or changed, open it again.` | One wording; e2e for each layer read after open |
| A file gone from a directory handle or a dropped folder | `NotFoundError` at read time became "The bundle is missing a file: No file … in the opened folder." | It was listed at open, so it is "can no longer be read" |
| A damaged file (sha256) | Never checked by the viewer. The contract test (Node) and the L1 check page (one chunk) check hashes | The check, its placement, timing, tests |
| A recent folder gone or refused (Chrome, Edge) | Messages in `app.tsx`, unit test of `requestRead` | Not e2e: Playwright's Chromium can't drive `showDirectoryPicker` without a real gesture and a real folder handle. Left as unit-tested |

### Days 1-2, R3 built (branch `a8-r3-errors`)
- **`src/data/errors.ts`:** one wording for read problems, used by the store and every view (average panel and its overlay, the Slicer's strips, the Track Viewer's contours, the feature legend, the track index, the CSV export). A file that can't be read: "`<path>` can no longer be read: it was moved, deleted or changed after the folder was opened, or the browser no longer has permission to read it. Open the bundle folder again (with "Open bundle folder" or by dropping it on the page)."
- **`LocalDirSource`:** a `NotFoundError` from reading a file that was in the folder's listing at open becomes `FolderReadError` ("the file is no longer in the folder"). A path never listed is still `NotFoundError`.
- **Older format version:** "This bundle uses format version 0, but this viewer reads version 1. Convert the analysis again with the current sse-convert." (The newer case already named both.)
- **No features layer:** the colour-by menu shows a disabled "Features: none in this bundle", tooltip "This bundle has no features layer: it was converted without shape features." No tracks layer: the existing disabled tab and tooltip, now tested.
- **sha256: `src/data/checked-source.ts`,** a `DataSource` wrapping the folder's. **Decision: once per file, at its first read.**
  - A whole-file read hashes what it read (no extra I/O).
  - The first range read of a file (outline slots and chunks) reads the whole file, hashes it, and serves the range from those bytes; concurrent first reads share one read. Later reads are plain.
  - A pass is remembered while the bundle is open; a mismatch fails every later read of that file with "`<path>` is damaged: its contents do not match the checksum in manifest.json. Copy the bundle again from where it came from, or convert it again with sse-convert." A failed read (not a mismatch) is not remembered.
  - Not chosen: hashing at open (all 148 MB of Experiment 3's outlines read before anything shows); hashing every read (a 4 KiB slot can't be checked against a whole-file hash without reading the file each time).
  - Without `crypto.subtle` (not a secure context) nothing is checked; the viewer runs on `https:` and `localhost`, so this doesn't happen in use.
- **Cost on Experiment 3** (WebKit, `npm run perf`, this machine; see `exp3-performance.md`): the first whole-selection average hashes all 37 outline chunks, **147.7 MiB in about 1.5 s of hashing**, overlapped with the reading and averaging. The first all-shape average took 5.5 s against 5.1 s for the second in the same run (4.6 s against 3.7 s in another run): **about 0.4-0.9 s once per open**, nothing after. Points (2.1 MB) and a feature column (151 KB) cost a few ms. Drawing one shape from an unchecked chunk reads 4 MiB instead of 4 KiB, once per chunk.
- **Tests:**
  - `e2e/r3-errors.spec.ts`, 10 tests, each on a copy of `web/fixtures/exp1-subset` broken in the test (nothing broken is committed): a deleted feature column, a feature column with its permission removed (`chmod 000`), deleted outline chunks (the average panel names one, draws no figure, and another feature still colours the plot), a deleted tracks block; `format_version` 2 and 0; no tracks layer; no features layer; a damaged feature column and a damaged outline chunk (byte 200,000 flipped, far from the first slot). **WebKit here: 10 of 10 passed on the first run**, and the whole WebKit suite 50 passed, 7 skipped.
  - Unit: `checked-source.test.ts` (8: whole read once, damaged points and chunk, shared first read, bad range not read, abort, no manifest, unlisted file); `source.test.ts` (a listed file gone at read time); `bundle.test.ts` (older version).
- **Browsers:** in WebKit, a deleted or `chmod 000` file read through the folder input gives `NotReadableError`, so `FolderReadError`. Chromium and Firefox are left to CI.
- **CI's Firefox failed 2 of the 10 on #123's first run,** the two feature-column tests (deleted, and `chmod 000`): the legend said "Could not read the bundle: The operation was aborted." Firefox rejects the read of a file that's gone or unreadable since the folder was opened with a `DOMException` named **`AbortError`**, though nothing was cancelled, and `asNotFound` (`local-folder.ts`) passed every `AbortError` through as a cancel. Now only an `AbortError` while the caller's signal is aborted counts as a cancel; any other is `FolderReadError`. New unit test in `local-folder.test.ts`. Not a flaky test: it failed on all three of CI's retries.
  - Chromium and WebKit passed all 10 on CI's first run.
