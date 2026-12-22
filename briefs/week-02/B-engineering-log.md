# Engineering log: B, front-end developer, week 2

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), working as B on [the week-2 brief](B-frontend-developer.md). **Started:** 2026-12-22.
- **What this is:** a running record of what was done, measured and decided. Any change to the brief or the plans is listed under "Changes to the brief and plans".

## Changes to the brief and plans

| Date | Change | Decided by | Documents edited |
|---|---|---|---|
| 2026-12-22 | **L1's Experiment 3 check is done in week 2**, not "early in week 3": C's Experiment 1 and 3 bundles were on disk on day 1. | Happened | This log |
| 2026-12-22 | **E3's "frees its workers within 100 ms" needs a definition: open, for A and the project owner.** Every cancelled job rejects, and its worker is terminated and replaced, in under 35 ms in all three engines. A *fresh* worker answering a new job takes longer, because a browser needs 15-60 ms to start a worker on this machine. The median is under 100 ms in every engine, but some single runs are slower (Chromium up to 103 ms, Firefox about 1 run in 5 at 200-260 ms). The test now requires every rejection under 100 ms and the median of five "fresh worker answers" under 100 ms. Options: accept this definition, or keep warm spare workers so a replacement is ready at once (more memory: one idle worker per slot). | Open | `e2e/check-workers.spec.ts` (comment); brief and plan E3 unchanged until decided |
| 2026-12-22 | **L1 uses A's `make-test-bundle.mjs` from A's branch `test-bundle-generator`** (commit `3d28c43`, not merged yet), unchanged, for the 40-chunk measurements. Nothing of it is copied into B's branches. | B | This log |

## Set-up (2026-12-22)

- Work in a separate worktree, `.claude/worktrees/b-frontend`, so as not to switch branches under the other sessions. `git worktree add`, and later commits and branch switches, had to run outside Claude Code's sandbox, which makes `.git/worktrees` read-only.
- Node v24.24.0, npm 11.21.3 (already installed). `npm ci` failed in the sandbox with "tarball seems to be corrupted" because the sandbox cannot write to `~/.npm`; with `--cache "$TMPDIR/npm-cache"` it worked.
- Playwright browsers (1.66.1: Chromium 161, Firefox 162, WebKit 27.2) downloaded into the session scratchpad with `PLAYWRIGHT_BROWSERS_PATH`, since the sandbox cannot write `~/.cache/ms-playwright`. They are lost when the scratchpad is cleared; outside the sandbox, use `npx playwright install` as `web/README.md` says.
- `npm test`, `npm run lint`, `npm run typecheck` and the smoke test in all three engines pass on `master` `5787369`.
- The machine has 4 logical processors, so the pool's default size is 3.

## L1: local-folder reading (branch `l1-local-folder`)

### What was built
- `src/data/local-folder.ts`: `LocalFolder` with `listFiles(signal)` (path and size, sorted), `readFile(path, signal)` and `readRange(path, start, end, signal)` (end exclusive; `RangeError` outside the file; `FileNotFoundError`, named `NotFoundError`, for a missing path; paths with `..`, `.`, empty parts or a leading `/` are refused). Three ways in: `folderFromHandle` / `pickFolder` (`showDirectoryPicker`), `folderFromFileList` (`<input webkitdirectory>`), `folderFromDrop` / `folderFromEntry` (drag and drop). On abort every method rejects with the signal's reason.
- `src/data/folder-check.ts`: lists a folder, compares it with `manifest.json` (every file reference at any depth: sizes), times a `readRange` of up to 4 MiB of the first outline chunk (or the largest file, for a folder that is not a bundle), and checks that chunk's sha256 against the manifest.
- `check-folder.html` (second Vite entry, so H1 deploys it) and `src/check/check-folder.ts`: the check page for the Playwright tests and the client.
- `briefs/week-02/B-client-browser-check.md`: the client's instruction sheet.

### Decisions
- **One reading implementation, three listing back-ends.** Each way in supplies only "list" and "find the `File` at a path"; slicing, range checks, aborts and path checks are shared, so the three cannot drift apart.
- **The drop path looks files up by path** (`FileSystemDirectoryEntry.getFile(path)`) instead of keeping a list, so reading does not need a listing first. `readEntries()` is called until it returns an empty batch (Chrome returns 100 at a time; tested with 250 entries).
- **`listFiles` calls `getFile()` per file in the picker path**, to get sizes. That returns a reference, not the contents (unit test: no file's `arrayBuffer`, `slice`, `stream` or `text` is called while listing).
- **The page counts network requests that start after a folder is opened**, from Resource Timing. The first version counted from the `load` event and failed in Firefox: Firefox records its favicon request after `load`. The page also gets an empty inline icon (`data:,`), so no browser asks for a favicon.

### Measurements (2026-12-22, development machine, Playwright, headless)

Folder input (`setInputFiles` with a folder path), 3 runs each. "List" is `listFiles()` after the browser has handed over the files; the browser's own enumeration before the `change` event is not included (in the input path the browser lists the folder before the page sees it). "Read" is `readRange` of the first 4 MiB chunk.

| Engine (standing in for) | Version | Folder | Files | List (ms) | Read 4 MiB (ms) | sha256 | Network requests |
|---|---|---|---|---|---|---|---|
| Chromium (Chrome, Edge) | 161.0.8219.4 | test bundle, 40 chunks | 85 | 14-19 | 7-9 | match | 0 |
| Firefox | 162.0.1 | test bundle | 85 | 0-2 | 14-38 | match | 0 |
| WebKit (Safari) | 27.2 | test bundle | 85 | 10-11 | 21-39 | match | 0 |
| Chromium | 161.0.8219.4 | **Experiment 3** (C) | 159 | 23-32 | 8-12 | match | 0 |
| Firefox | 162.0.1 | **Experiment 3** | 159 | 0-1 | 15-40 | match | 0 |
| WebKit | 27.2 | **Experiment 3** | 159 | 16-19 | 17-43 | match | 0 |
| Chromium | 161.0.8219.4 | Experiment 1 (C) | 68 | 12-15 | 9-48 | match | 0 |
| Firefox | 162.0.1 | Experiment 1 | 68 | 0-1 | 30-43 | match | 0 |
| WebKit | 27.2 | Experiment 1 | 68 | 8-23 | 13-46 | match | 0 |

Every run also found all of the manifest's files (158 for Experiment 3, 67 for Experiment 1, 84 for the test bundle) with the right sizes. The test bundle is `make-test-bundle.mjs --points 40960 --shapes` (162 MiB), generated in the scratchpad in 2.5 s.

**Memory behaviour:** shown by the unit tests (listing reads no contents; reading one file reads no other), not yet measured in a browser's task manager. Folder picker and drag and drop are unit-tested with fakes only; Playwright cannot drive the system picker or a desktop drag.

### Still to do for L1
- **By hand, in a visible browser window** (needs someone at the machine): the folder picker in Playwright's Chromium (`npx playwright test --headed`, or `npm run dev` and open `check-folder.html`), drag and drop in the installed Firefox, and memory in Firefox's `about:memory` and Chromium's task manager while reading. Add the results to the table.
- The client's real Chrome, Edge, Firefox and Safari, after H1 deploys the page (week 3).

## E3: worker pool (branch `e3-worker-pool`)

### What was built
- `src/workers/pool.ts`: `WorkerPool` with `run<R>(job, {signal, onProgress})`, FIFO queue, `transfer` lists, `terminate()`; `defaultPoolSize()` = `hardwareConcurrency − 1`, 1 to 8. `src/workers/worker-runtime.ts`: `serveTasks(handlers)` for the worker side, with `progress()` and `transfer()` for results. `src/workers/protocol.ts`: the messages.
- `check-workers.html` with `src/check/test.worker.ts` (`ping`, `sum`, and `spin`, a loop that never yields) and `src/check/check-workers.ts` (`measureCancel`, `measureStartup`, `checkTransfer`, on `window.workerCheck` for Playwright).

### Decisions
- **Cancel by `terminate()` and replace**, as the brief says: a worker in a loop never reads a message. A crashed worker (`error` event) is replaced the same way and only its job fails.
- **A late reply from a cancelled job is ignored** (it carries the old job id; the slot has moved on).
- **The pool takes a worker factory** (`createWorker`), so the unit tests use a same-thread fake (Vitest runs in Node, with no `Worker`) and no new npm dependency is needed. The fake moves transferred buffers with `structuredClone(…, {transfer})`, so detaching is tested too.
- `Worker` is assignable to the pool's `WorkerLike` type with no cast.

### Measurements (2026-12-22, Playwright, headless; pool of 3, every worker stuck in `spin`)

| Engine | Version | Cancelled jobs rejected (ms) | Fresh workers answer a new job (ms) | Fresh workers alone, nothing else running (ms) |
|---|---|---|---|---|
| Chromium | 161.0.8219.4 | 0.3-13.6 | 41-103 (medians 64-76) | 27-33 |
| Firefox | 162.0.1 | 2-39 | 22-262 (medians 34-51) | 34-63 |
| WebKit | 27.2 | 0-21 | 8-42 (medians 13-23) | 13-20 |

From six runs of five measurements each. See "Changes" above for what the 100 ms target should mean.

## Behaviour inventory (branch `matlab-behaviour`)

`web/viewer/docs/matlab-behaviour.md`. Found beyond the week-1 facts:
- The options dialog offers **1 to 50** slices on each axis; defaults **x 4, y 2**, "same scale" on, groups off (read from `guiShapeSlicer.fig` with SciPy). Its "Select Group Directory" button does nothing.
- **Group averages are not conjugated and not normalised**; slice and square averages are (`SpaceSlicer.m:168` vs `:271`, `:483`).
- **An empty group stops MATLAB with an error** (`getCenterCoordinate` returns −1).
- **`sign(0)` would turn a normalised shape into zeros** (`:276`, `:487`); harmless in practice.
- **`getMarkerSize` has two versions**; the Slicer uses `Utilities/getMarkerSize.m` (7, 3, 1).
- **Track Viewer:** the stack menu lists 1 to the largest stack number, including empty numbers; an entry with several cell numbers gets one merged label (`Cell Id 2Cell Id 5`), and choosing it opens by the *last* number; the one-frame slider still moves; the save button deletes an existing `<name>_Movies` folder.

## Branches (local only; the project owner pushes)

| Branch | From | Commits | For |
|---|---|---|---|
| `l1-local-folder` | `master` `5787369` | L1 code and tests; client sheet; this log | PR "L1", `Closes #15` |
| `e3-worker-pool` | `master` `5787369` | E3 | PR "E3" |
| `matlab-behaviour` | `master` `5787369` | the inventory | PR, reviewed by A |

**Merge note:** `l1-local-folder` and `e3-worker-pool` each add their page to `build.rolldownOptions.input` in `vite.config.ts`. Whichever merges second gets a one-line conflict: keep both `check-folder` and `check-workers`.
