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
- **Pushed and PR opened** on 2026-12-23, at the project owner's request: [#66](https://github.com/Laura190/ShapeSpaceExplorer/pull/66). A has been told and will review after starting the E4 port.
- **A's review of #66 (2026-12-23): approve after two changes.**
  - **Four commits were added on GitHub after my push** (`b398b27`, `4cdb43e`, `90a22d3`, `9e8038b`, by the project owner with Copilot Autofix, plus the merge `b388311`). I pulled them (fast-forward) before changing anything, so no force-push was needed.
  - *Point 2:* the slot and chunk checks moved from `planReads` to `openOutlineCache`, run once over every shape: table lengths, `chunkOf[i] < chunks.length` and `slotOf[i] < count`. They now throw `BundleError`, naming the file and the shape. Before, `get()` could start reads for some chunks and then throw for a later one, and a bad table is the bundle's fault, not a caller's `RangeError`.
  - *Nit 4:* `NotReadableError` (a folder-input or dropped `File` whose file changed on disk) is now mapped in `LocalFolder`, whose reads go through `asNotFound` (new `readBytes`). So the check-folder page gets it too. With that, `LocalDirSource.readRange` keeps only the shorter-file case. *Nit 3:* its no-op abort line is gone. *Nit 5:* there is now a comment on `FsSource` keeping the first of two racing stats.
  - *Point 1, tests:* the bad tables (one short, an unknown chunk, a slot past the end) and `NotReadableError` from `readFile` and `readRange`. Each fails on the code as pushed to GitHub. The `NotReadableError` test also fails on `a88abed`.
  - Checks: 183 tests pass, 1 skipped; typecheck and lint clean. Fixes in `918e3aa`.
- **#66 merged** on 2026-12-23. Its macOS converter job was cancelled before running any step (runner capacity; not a required check). Every other check passed.

## 2. U6 data layer (branch `u6-groups`, from `master` `36cbfe1`)

- **Where:** `web/viewer/src/data/groups.ts`. A pointed out that `src/state.ts` exists, so a `src/state/` folder would make `./state` ambiguous; `groups.json` is a bundle layer, so `src/data/` fits.
- **Ranges:** `parseRanges` follows the converter's `parse_ranges`: comma-separated `N` or `N-M`, spaces around the dash, empty parts skipped, sorted, no repeats; it refuses the same input. Two differences:
  - It also refuses labels above 65,535 (the converter's writer refuses these later), without listing a huge range first.
  - JavaScript's `\d` is ASCII only, where Python's also takes other scripts' digits. Nobody types those.
  - `formatRanges` writes labels back as `1-45`, for the editor.
- **Checks (`checkGroups`):** the converter's `check_groups` (increasing without repeats; a stack in two groups is named with both groups), plus: empty or repeated names, labels that aren't integers from 0 to 65,535, an empty list, and a colour that isn't `#rrggbb`. **The converter doesn't refuse two groups with the same name.** The viewer does, because the legend and the CSV header would be ambiguous. *For C (P1): worth adding to the converter.*
- **Membership:** a shape is in a group when its stack is listed, as `getIndicesForGroup.m` decides. MATLAB matches each entry's `Stack_number`, so entries that share a stack label are all in. A listed stack with no shapes counts 0. Merged labels (`Cell Id 2Cell Id 5`, my week-2 inventory) are cell labels in the Track Viewer, so they don't affect groups. `groupMembership` also works on drafts that overlap, and counts "no group" and "in more than one", as the golden file does.
- **Sources:** `readBundleGroups` (when the manifest lists the `groups` layer), `EXPERIMENT1_GROUPS` (used when the Experiment 1 dataset has no `groups.json`), and `localStorage` save/load/forget under `sse-viewer.groups.v1.<dataset id>`, stored as `groups.json` text. `groupsToJson` and `parseGroupsJson` handle export and import, in the same format the converter reads. `initialGroups` picks, in order: saved, bundle, Experiment 1 defaults, none.
- **Slicer group counts:** `squareGroupCounts` follows `calculateHistos` (`matrix(k, j, i) = sum(gIds(ind))`; a shape in two groups counts in both). `groupHistogramsCsv` writes `4_Table_Group_Histograms.csv` as MATLAB's `writeToFile` does: header ` , siKif1C, siControl`, rows `y_k_x_j,a,b,`, `\n` endings.
- **Fixture:** A's `make_golden_fixture.py` now also copies the client's `4_Table_Group_Histograms.csv` (403 bytes) into `web/fixtures/golden-exp1/`. Re-running it left the other three files byte-identical, and the copy's sha256 equals the client's `SHA256SUMS`. A test checks the copy against the client's file when the example data is present.
- **Done when, met:** on the fixture (so in CI), the group counts are 5,009 and 2,836, with 0 in no group and 0 in two, as in the golden file. The per-square counts, through E6's `sliceAxis` and `gridSquares` at 5 × 5, produce the client's CSV **byte for byte**. With siKif1C cut to stacks 1-44 on purpose, 5 tests failed, the CSV test among them.
- `groups.mat` is MATLAB v7.3 (HDF5), so SciPy can't read it. Reading it is C's P1 task; Q11 already found the re-run matches the golden counts.
- **Not done here (U1, weeks 5-6):** the editor, the legend and the colour palette.
- **A slip of mine:** `git switch -c u6-groups origin/master` failed halfway when it tried to set the upstream. The files and index moved to `master`, but HEAD stayed on `e2-outline-cache`, so `git status` showed E2's files as staged deletions. Nothing was committed or lost: E2 was already pushed at `a88abed`. I checked that the index equalled `master`'s tree, then ran `git symbolic-ref HEAD refs/heads/u6-groups`. From now on I create branches with `git branch` and then switch, and check `git branch --show-current` afterwards.
- Checks: 178 tests pass, 1 skipped (the full-golden comparison). Typecheck and lint are clean. Ruff is clean on my lines of the fixture script (line 66 was already too long and is outside CI's ruff).
- **A's review of #68 (2026-12-23): approved.** Merge after #66, bottom up, and rebase for the log conflict. I made the one change and two of the nits at once:
  - *Point 1:* `savedGroupsOrNull` returns the groups or a problem, never throws. A bad `localStorage` entry (older format, hand edit, value cut short) or a refused storage won't stop a bundle opening; the viewer can fall back to the bundle's groups or the defaults and offer "forget them". Tested with a cut-short entry, an old-shape entry and a storage that throws.
  - *Nit 2:* `checkGroups` now keys stacks by group index, so two groups with the same name still get an overlap message.
  - *Nit 3:* names are compared trimmed, so `siKif1C` and ` siKif1C ` count as a repeat.
  - *Nit 4:* the converter doesn't refuse repeated group names. That goes to C, with the `groups.mat` reader work.

## 3. E7 scaffold (branch `e7-validate`, on `u6-groups`)

- **Stacked on U6:** the harness runs the U6 group cases, so it needs `groups.ts`. Merge order: #66, #68, then E7. I made the branch from `master` first, then moved it onto `u6-groups` (`git reset --keep`) before its first commit.
- **Files:**
  - `web/viewer/src/validate/cases.ts` computes, with no Node imports.
  - `src/validate/cli.node.ts` reads either `--bundle <dir> --golden <json[.gz]> [--group-csv <csv>]` through A's `FsSource` and `readPoints`, or `--fixture <dir>` (the committed fixture, for CI).
  - `scripts/validate.mjs` is the launcher, run by `npm run validate`.
- **Running TypeScript in Node without a new package:** Node 24 strips types, but not A's constructor parameter properties, and it needs `.ts` import extensions. Vite 8 (already a dependency) exports `runnerImport`, which loads a TypeScript module through Vite's module runner. That works, and starts in about 0.5 s. No `tsx`.
- **Cases (20, plus 1 skipped):**
  - Slicer bins: bounds bit for bit, each shape's slice, counts, step, centres, per axis; plus the square counts. Exact: the error is the number of values that differ.
  - References: x and y slices, squares, each of the 5 index sets (with the medoid distance sum to 1e-12 relative), and the 2 groups' medoids.
  - Display: per axis and for the squares, "strict" (`afterSign`, `normalised`, `display`) and "up to sign" (`signTerm`, θ mod π, `afterRotation` up to −1), as plan E7 says; tolerance 1e-12 relative.
  - Groups: names, counts, no group, overlaps; the client's CSV, compared both on its counts and byte for byte.
  - `averages`: skipped, with a comment in `cases.ts` marking where A's E4 cases go.
- **Results:**
  - Fixture: 20 passed, 1 skipped, exit 0, 0.4 s of work.
  - `bundles/exp1` with the full `golden_exp1.json` and the client's CSV: the same 20 pass. Without the CSV, 19 pass and 2 are skipped.
  - Largest display errors: 2.2e-15 (squares, `normalised`) and 1.2e-15 (x strips).
  - `bundles/exp3` against the Experiment 1 golden file: exit 2 with "is it the golden file's dataset?". The first version crashed there with a stack trace and exit 1; fixed.
- **Tests (`cases.test.ts`, 7):**
  - every case passes on the fixture;
  - ten kinds of damage each fail exactly the cases expected (one bound one bit off, a wrong slice, set or group reference, a display stage 1e-9 off, `afterSign` negated, a wrong square angle, a shape moved to another stack, one CSV count changed);
  - a full PCA sign flip of the x slices (θ ± π, `afterRotation` negated, `signTerm` negated) still passes;
  - a CSV with `\r\n` line endings fails as "not byte-identical", with 0 differing counts;
  - exit codes 0 and 2 (missing, conflicting and unknown options, an unreadable fixture).
  - *My mistake in a first draft:* I expected moving one shape to another stack to fail `references.groups` too. It doesn't: neither group's medoid moves, so the harness was right and the test was wrong.
- **CI:** a step in the viewer job, `npm run validate -- --fixture ../fixtures/golden-exp1`. It is a new step in an existing job, so the required check names are unchanged.
- **Plan:** added to the E7 row: B owns the scaffold, where it lives, how it runs, and where A's averages go.
- Checks: 187 tests pass, 1 skipped; typecheck, lint and build clean.
- **Pushed** on 2026-12-23 at the project owner's request: `u6-groups` (`9a1319a`, `master` merged in after #66 for the log conflict; a merge, not a rebase, so nothing pushed was rewritten) and `e7-validate` (`f301a0d`), with PR [#73](https://github.com/Laura190/ShapeSpaceExplorer/pull/73). #73 is stacked on #68.
- **Handed on:**
  - The converter accepted two groups with the same name. I sent this to C, from A's review of #68. C fixed `check_groups` (trimmed names, overlaps tracked by group index) and added the rule to BUNDLE_FORMAT §9, on `c6-groups-mat` / `c7-pipx`. C found that MATLAB's `GroupMaking.m` doesn't check for repeated names either.
  - **A's plan for the averages:** A will add `averages.*` on top of #73 after #68 and #73 merge. Bundle mode runs all five index sets through `openOutlineCache`. Fixture mode runs `first_50`, `stack_1` and `random_500_seed_42` from E4's committed `web/fixtures/bam-exp1/outlines.f32` (2.3 MB) and skips the two larger sets with the reason. Averages get their own `AVERAGE_TOLERANCE = 1e-5` (plan §7.2), since `within()` uses the display tolerance.
- **A's review of #73 (2026-12-23): approve after five changes.** A found that the harness could pass when it shouldn't:
  - *Point 1:* with the golden file's `slices`, `squares.cells` and `index_sets.sets` emptied, it gave 14 passed, exit 0. Now every slice and square of the grid must appear exactly once; a missing, repeated or out-of-range one counts as differing; and no index sets is a failure. A slice numbered 99 used to crash with a `TypeError`; now it counts as differing.
  - *Point 2:* the sign-free check forgave a flip of θ, `afterRotation` or `signTerm` each on its own (and `signTerm` is ±1, so `min(|a−b|, |a+b|)` was always 0). Now the three flip together or not at all: the error is taken with no flip and with one full flip, the smaller wins, and the report says how many slices flipped (0 on Experiment 1).
  - *Point 3:* a crash exited 1, like a fidelity failure, and any `RangeError` was reported as the wrong dataset. Now `DatasetMismatchError` gives exit 2, any other error in a run gives **exit 3** ("the harness crashed"), and `validate.mjs` catches loading errors with exit 3.
  - *Point 4:* there's now a test for exit 1, on a damaged copy of the fixture. *Point 5:* fixed the README command (`../fixtures/golden-exp1`, from `web/viewer`).
  - *Nits:* (a) the docs say the M2 sign-off passes `--group-csv`; (b) a different index-set medoid is reported as an infinite error, with both indices; (c) exact cases print `differ N`; (d) a zero distance sum is compared absolutely; (e) commented: the CSV's counts compare NaN as equal, which is harmless with the byte check; (f) see the count below.
  - **`348409a` on #68** (added on GitHub with Copilot Autofix): a `groups.json` whose size differs from the manifest gives `GroupError`. I merged `origin/u6-groups` into `e7-validate` and added its test here, as A asked.
  - New tests: 6 of them fail on the harness before these fixes. The exit-1 test passes before and after: that path already worked and only lacked a test.
  - Checks: **220 tests pass**, 1 skipped (the log said 187 at the first E7 commit; 213 after merging U6). Typecheck, lint and build clean. `validate` gives 20 passed and 1 skipped on `bundles/exp1` with the CSV and on the fixture; exit 2 for `bundles/exp3`.

## After the week: merges, and notes from A (added 2026-12-23, in B's first week-5 commit)

*Added by Claude (Opus 5.5, `claude-opus-5-5`) as B. The project owner chose not to open a log-only PR at the end of week 4, so these go in with week 5's first commit.*

1. **Merges:** #68 (U6) merged as `d9939e7` and #73 (E7) as `92471a4`, both by the project owner after A approved. #68's macOS job was cancelled before it ran a step (runner capacity). #73's macOS job ran and passed, and #73 holds all of #68's code. The week-4 checklist is complete.
2. **From A (E5, branch `e5-reducer`, stacked on #74):** `openOutlineCache`'s layout part is now the exported `readOutlineLayout(source, manifest, signal)`; the checks, messages and tests are unchanged. E5 streams averages from the source with X0 decision 3's slot-or-chunk rule (32 per 1,024).
3. **For U3:** A's `RestartCoalescer` (`src/engine/restarts.ts`) keeps cancels on a pool at least 100 ms apart, and runs only the latest request. If the Slicer and the Explorer share a pool, the Slicer's coalescers must use the same `CancelSpacing` as the Explorer's.
