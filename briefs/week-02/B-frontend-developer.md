# Week 2 brief: B, front-end developer

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), as technical lead. **Date:** 2026-12-21.
- **Updated 2026-12-22** by Claude (Opus 5.5, `claude-opus-5-5`), as technical lead, after reviewing this brief: B works on the development machine; Chrome and Edge are covered by Chromium in Playwright, and the client checks the real browsers (project owner's decisions); the test-bundle script: first given to B, then (project owner, same day) **A writes it and B uses it**; E3's tests and cancellation design; L1's interface details and what "opens" means; which task gives way. Also 2026-12-22, by Claude as B: E3's warm spare workers and the definition of its 100 ms target (project owner's decision; `B-engineering-log.md` on branch `l1-local-folder`).
- **Your week in one line:** your first full week. Get set up, prove local-folder reading in every browser engine (L1), build the worker pool (E3), and write down how the MATLAB Slicer and Track Viewer behave.

Tickets: **L1** (#15) and **E3** (no GitHub issue yet; M2's issues aren't created), plus the behaviour inventory carried over from the week-1 brief (it wasn't started). About 5.25 days of work in 5 (L1 grew from 1.5 to about 1.75 days with the check page and the client's sheet; A writes the test-bundle script): if you run over, the **inventory gives way** (finish it early in week 3; U3 and U4 don't start until M3). Release 1 is **local data only** (decided 2026-12-21), so L1 is now the only way data gets into the viewer: it matters more than before.

## Where things are

You work on the **CAMDU development machine** (project owner, 2026-12-22): the bundles and data below are only there.

| What | Location |
|---|---|
| Repo | `https://github.com/Laura190/ShapeSpaceExplorer`, `master` at `7a38547` or later. Branch per ticket, PR to `master`; the project owner pushes and opens PRs. Put `Closes #15` in L1's PR |
| Plans | `WEB_VIEWER_IMPLEMENTATION_PLAN.md` §3 (Browsers row), §6 (L1, E1, E3, E6, U3, U4, U6), §9.3 (browser risks); `WEB_VIEWER_PLAN.md` §3.5-3.6 |
| Week-1 brief (background and the inventory task) | `briefs/week-01/B-frontend-developer.md` |
| Set-up | `web/README.md` (Node 24, `npm ci` in `web/viewer`, Playwright browsers) |
| Viewer code | `web/viewer/` (Vite, TypeScript strict, Vitest with `environment: 'node'`, Playwright with Chromium, Firefox and WebKit against the production build) |
| Bundle format | `web/schema/BUNDLE_FORMAT.md` §1 and §3 (what a bundle folder looks like; a file's size must match its manifest entry) |
| MATLAB sources for the inventory | `4-Shape_Averaging/SpaceSlicer.m`, `4-Shape_Averaging/Run_SpaceSlicer.m`, `UiComponents/guiShapeSlicer.m`; `3-ShapeFeatures/CellTrackViewer.m`; `Utilities/getIndicesForGroup.m` |
| Facts already found (read before the inventory) | Implementation plan §2 (G1-G7 and "Smaller points": the Explorer's SCORE-match lookup, the Track Viewer's wrong paths in Experiment 3, duplicate stack/cell labels); A's week-1 log `briefs/week-01/A-engineering-log.md`, "MATLAB behaviour the web port must copy" (the Slicer conjugates its average; grid-square reference rule) |
| Real bundles (from about day 2-3) | `/home/camdu/Documents/sse_example_data/bundles/exp1/` and `.../exp3/`, written by C (the folder doesn't exist until then) |
| Your log | `briefs/week-02/B-engineering-log.md` (create it; record decisions, measurements and surprises as you go) |

**Browsers (project owner, 2026-12-22).** The development machine has Firefox but no Chrome or Edge, and no Mac (Q10). So:
- **Chrome and Edge** are covered by **Chromium in Playwright**, labelled "Chromium (Playwright)", in the same way as Safari.
- **Safari** is covered by **WebKit in Playwright**, labelled as such.
- **Firefox:** Playwright's Firefox, plus the installed Firefox for the manual checks.
- **The real browsers are checked by the client** on their own computers (Chrome, Edge, Firefox, and Safari on their Mac), using a check page and a short instruction sheet you prepare (task 2). Real Safari is also part of R4 (weeks 6-7).

**Disk:** about 8.4 GB free. The Playwright browsers take about 1.4 GB, the generated test bundle about 160 MB and C's Experiment 3 bundle about 215 MB. Don't copy the raw `.mat` files.

## Tasks

### 1. Set-up (half a day)
Follow `web/README.md`; run `npm test`, `npm run lint`, `npm run typecheck` and the Playwright tests in all three engines. The Playwright browsers aren't installed on the machine at the moment (they were deleted after F2): install them with `npx playwright install chromium firefox webkit`. WebKit's system library (`libavif13`) is already installed.

### 2. L1: local-folder reading (about 2 days, from day 1)
Module `web/viewer/src/data/local-folder.ts`, as described in the week-1 brief, task 3:
- Chrome and Edge: `showDirectoryPicker()`, lazy reads with `getFile()` and `File.slice()`.
- Firefox and Safari: `<input type="file" webkitdirectory>` and drag-and-drop (`webkitGetAsEntry()`).
- **One interface** for both paths, which A reviews and builds E1's `LocalDirSource` on in week 4. Settle these in the module and its doc comment:
  - `listFiles(signal)` returns every file's path (relative to the folder root, with `/`) **and its size in bytes**: E1 checks sizes against the manifest (BUNDLE_FORMAT §1).
  - `readFile(path, signal)` and `readRange(path, start, end, signal)` return an `ArrayBuffer`; `end` is **exclusive**, like `File.slice()`.
  - On abort, every method rejects with the signal's reason (a `DOMException` named `AbortError` by default), and a missing path rejects with a clear error naming the path.
- **Test bundle: A writes the generator, you use it** (project owner, 2026-12-22). `web/viewer/scripts/make-test-bundle.mjs` replaces the `make-dummy-bundle.mjs` from your week-1 brief; A has it ready by the end of day 1, while you do your set-up. It writes a **valid** bundle under git-ignored `bundles/` (never commit its output): `--points 40960 --shapes` gives a manifest plus 40 outline chunks of 4 MiB each (the real chunk size: 1,024 shapes × 512 points × 2 × 4 bytes), with sizes and sha256 in the manifest, so the "opens" check below works on it too. It can also be imported by your Playwright tests to make a bundle in a temporary folder. If you need an option it lacks, ask A rather than writing a second generator. Use it first, then C's real Experiment 3 bundle once it exists.
- **Check page:** a small page in the viewer (for example `check-folder.html`, a second Vite entry so it is in the production build) that opens a folder by each method the browser supports, lists it, reads one 4 MB range, and shows the timings and the browser's name and version. The Playwright tests use it, and so does the client (below).
- **What is automated and what is by hand:**
  - *Playwright (all three engines):* the `webkitdirectory` path with `setInputFiles` on the input, given a folder path; listing and reading times; and **no network request** after the page has loaded, asserted with `page.on('request')`.
  - *Unit tests (Vitest):* the `showDirectoryPicker` walk, with fake directory and file handles, since Playwright can't drive the system folder picker; the same for the drag-and-drop walk with fake `FileSystemDirectoryEntry` objects.
  - *By hand:* `showDirectoryPicker` in Playwright's Chromium in headed mode; drag-and-drop and memory in the installed Firefox (Task Manager, `about:memory`) and in Chromium's DevTools. WebKit on Linux has no usable memory tools: write "not measurable" in its memory column.
- **Measure per engine:** list time, time to read one 4 MB file, that reading one file doesn't load the others, and that no network request is made.
- **What "the Experiment 3 bundle opens" means** before E1 and V1 exist: `listFiles()` returns every file in its `manifest.json`, each with the size the manifest gives; the manifest parses; and a `readRange` of one whole shape chunk returns bytes whose sha256 matches the manifest.
- **For the client:** write `briefs/week-02/B-client-browser-check.md`: one page in plain language on how to run the check page in Chrome, Edge, Firefox and Safari on a folder they already have (their Experiment 3 analysis folder works: the page only lists it and reads one 4 MB piece), with a table for them to fill in. The check page reaches the client through A's H1 deployment in week 3: tell A it must be in the build. The project owner sends the sheet; aim for the client's results before the spike review (X0, end of week 3).
- **Done when (L1):** the Experiment 3 bundle opens from disk, as defined above, in Chromium, Firefox and WebKit (Playwright), with no network requests (asserted in the tests), and the capability table (engine, version, method, list time, read time, memory behaviour, quirks) is in the PR, with Chrome, Edge and Safari labelled by the engine that stood in for them. The client's sheet is written. If the full Experiment 3 bundle isn't ready by Friday, use its points layer and finish the check early in week 3. The client's real-browser results are added to the table when they come back.

### 3. E3: worker pool (about 2 days)
- `web/viewer/src/workers/pool.ts`: `hardwareConcurrency − 1` workers, capped at 8 (at least 1); a job API that returns a promise, reports progress and can be cancelled; transferable `ArrayBuffer`s so chunks aren't copied (the sender's buffer is detached afterwards: say so in the API's doc comment).
- **Cancelling must not wait for the worker.** A worker busy in a long loop (E6's medoid, for example) never reads a "cancel" message. So cancel by `terminate()` and start a fresh worker in its place; reject the job's promise with an `AbortError`.
- **Tests:** Vitest runs in Node here, which has no `Worker`. Give the pool a worker factory, so unit tests can pass a fake worker and test the queue, progress, cancellation and transfer lists without a new dependency. (If you want `@vitest/web-worker` instead, it must pass `web/tools/check_licences.py`; note it in your log.) The real check is **one Playwright test per engine** that runs a job on a test page in the build (for example `check-workers.html`) and measures cancellation there.
- Workers are module workers loaded the Vite way: `new Worker(new URL('./x.worker.ts', import.meta.url), { type: 'module' })`.
- **Warm spares** (*added 2026-12-22, project owner*): starting a fresh worker takes 15-60 ms on the development machine, and Firefox sometimes took 200-290 ms to have a replacement ready. So the pool keeps started workers in reserve, one per slot by default, and swaps one in when a worker is cancelled or crashes.
- **Done when (E3):** cancelling a running job frees its workers within 100 ms, measured in the Playwright test in all three engines. *Defined 2026-12-22 (project owner):* every cancelled job rejects within 100 ms, and the median of five measurements of "the replacement workers finish a new job" is under 100 ms.

### 4. Behaviour inventory (about 1 day, time-boxed; gives way if the week runs over)
`web/viewer/docs/matlab-behaviour.md`, exactly as the week-1 brief's task 2 describes (Slicer options, bin rule, reference and display rules, outputs and colours, group colouring; Track Viewer picking, plots, slider, centre of mass). Start from the facts already found (above) rather than rediscovering them. This becomes your checklist for U3 and U4.

## End of week 2, you should have
- [ ] Environment working; all three Playwright engines pass
- [ ] L1 PR with the capability table (Experiment 3 check may finish early in week 3), and `B-client-browser-check.md` ready for the project owner to send
- [ ] E3 PR with the cancellation test
- [ ] `matlab-behaviour.md` PR, reviewed by A (or started, if it gave way)
- [ ] Your log written
