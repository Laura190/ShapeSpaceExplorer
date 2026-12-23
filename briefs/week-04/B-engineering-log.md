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
