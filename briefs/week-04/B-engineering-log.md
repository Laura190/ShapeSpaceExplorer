# Week 4 engineering log: B, front-end developer

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), working as B. **Started:** 2026-12-23.
- **Brief:** `briefs/week-04/B-frontend-developer.md` (on `week-04-briefs` until it merges).
- **Worktree:** `.claude/worktrees/b-frontend`. The project owner pushes and opens PRs.

## 0. Disk

- Deleted my week-3 scratch Playwright browsers (`/tmp/claude-1001/s/474672643313/scratchpad/ms-playwright`, 1.3 GB). Free space went from 3.5 GB to 4.8 GB.
- Left alone: another 1.4 GB of Playwright browsers in `/tmp/claude-1001/s/971560540771/scratchpad/pw`, next to C's size-report files, so probably C's. The npm caches in `/tmp/claude-1001/` are small (120 MB) and may be in use by other sessions.

## 1. E2: finish (branch `e2-outline-cache`)

- Merged `origin/master` (`36cbfe1`) into the branch. One conflict, in the plan's E3 row: `master` had a longer version of the same row, so I took it.
- **E1 review, finding 1 (a file that got shorter after opening).** The review said `LocalDirSource` gave `RangeError` where `FsSource` gave `FolderReadError`. Writing the test showed that `FsSource` gave `RangeError` too: it measured the file again at each call, so it only noticed a change that happened *during* a read. The test failed on all four sources before the fix.
  - **Rule now, in `DataSource`'s doc:** a source measures each file once and keeps that size. A range is checked against it (`RangeError`, the caller's mistake), and a file shorter than that when read gives `FolderReadError` (the file changed).
  - `LocalDirSource` (`source.ts`): both reads check the listed size, and a `RangeError` from the browser's file for a range that fits the listed size becomes `FolderReadError`. `readFile` reads `[0, listed size)`, so a file that grew reads as `FsSource` reads it.
  - `FsSource` (A's code): keeps the size from its first `stat` of each path.
  - Test: in the shared suite in `source.test.ts`, on every source. The browser fakes now read the disk at each call, as a directory handle's `getFile()` does, so a file can be truncated after opening. The test's bundles go in their own temp folder: in `tmp` they made `openLocalBundle`'s "parent folder" test see several bundles.
  - Two `bundle.test.ts` tests rewrote `manifest.json` under an open `FsSource` and read it again. Under the new rule that is a changed file, so they now open the bundle again after the rewrite.
- Checks: 181 tests pass, including the 20 cache tests on the real Experiment 3 bundle. 1 skipped: the E6 golden fixture compared with the full golden file, which is gated on its own data path. Typecheck and lint clean.
- **A's review of #66 (2026-12-23): approve after two changes.**
  - **Four commits were added on GitHub after my push** (`b398b27`, `4cdb43e`, `90a22d3`, `9e8038b`, by the project owner with Copilot Autofix, plus the merge `b388311`). I pulled them (fast-forward) before changing anything, so no force-push was needed.
  - *Point 2:* the slot and chunk checks moved from `planReads` to `openOutlineCache`, run once over every shape: table lengths, `chunkOf[i] < chunks.length` and `slotOf[i] < count`. They now throw `BundleError`, naming the file and the shape. Before, `get()` could start reads for some chunks and then throw for a later one, and a bad table is the bundle's fault, not a caller's `RangeError`.
  - *Nit 4:* `NotReadableError` (a folder-input or dropped `File` whose file changed on disk) is now mapped in `LocalFolder`, whose reads go through `asNotFound` (new `readBytes`). So the check-folder page gets it too. With that, `LocalDirSource.readRange` keeps only the shorter-file case. *Nit 3:* its no-op abort line is gone. *Nit 5:* there is now a comment on `FsSource` keeping the first of two racing stats.
  - *Point 1, tests:* the bad tables (one short, an unknown chunk, a slot past the end) and `NotReadableError` from `readFile` and `readRange`. Each fails on the code as pushed to GitHub. The `NotReadableError` test also fails on `a88abed`.
  - Checks: 183 tests pass, 1 skipped; typecheck and lint clean. Fixes in `918e3aa`.
