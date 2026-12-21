# Engineering log: A, tech lead / front-end, week 1

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), working as A on [the week-1 brief](A-tech-lead.md).
- **Started:** 2026-12-21.
- **What this is:** a running record of what was done, measured and decided. Any change to the brief or the plans is listed under "Changes to the brief and plans", and the documents themselves are edited to match. C's log is [C-engineering-log.md](C-engineering-log.md) (on branch `f1-toolchain` until F1 is merged).

## Changes to the brief and plans

| Date | Change | Decided by | Documents edited |
|---|---|---|---|
| 2026-12-21 | **The project owner does all pushing and opens the PRs.** A (Claude) prepares local commits and branches only. | Project owner | This log |
| 2026-12-21 | **The `.gitignore` additions moved from F2 to F1.** C's F1 added exactly the seven lines the brief gives for F2. F2 adds only `__pycache__/` (see the F1 review). | C did it; A agrees | Brief A (where-things-are table, day 2) |
| 2026-12-21 | **The team's data folder is the local folder `/home/camdu/Documents/sse_example_data/` on the development machine**, not a shared drive. The client cannot reach it, so they send `golden_exp1.json` to A, who puts it in `golden/` there with its sha256. B and C use the data on the development machine. | Project owner | Brief A (day 1 status), brief S (F5 hand-back), implementation plan F5 "Done when" and header, `A-client-checkin-day5.md` |
| 2026-12-21 | **F5 reads `CellShapeData_med.mat`, not `_slim`.** Experiment 1's slim file has no FFT fields (the brief said it had); `_med` has them and is what the Space Slicer loads. The script falls back to `_slim`, computing the fields, if `_med` is missing. `Bigcellarrayandindex.mat` is not needed. | A (the project owner had asked not to *compare* `_med` with `_slim`; this only changes which file is read) | Brief A (F5 interface), brief S (file list), implementation plan F5 |
| 2026-12-21 | **F5 adds the 5×5 grid-square averages** (`writeAvgShape`) and each group's medoid reference and mean (`plotAverageShapePerGroup`), and exports stored and recomputed FFT fields side by side. | Project owner (squares); A (groups, FFT) | Brief A (F5 cases), implementation plan F5 |
| 2026-12-21 | **Issues turned on in the fork** (GitHub leaves them off on forks) so the M0/M1 issues could be created (#3-#16). | Project owner | This log; `A-issues-M0-M1.md` |
| 2026-12-21 | **F5 adds the 5×5 grid-square averages** (`writeAvgShape`, `SpaceSlicer.m:248-290`) and **does not compare `_med` with `_slim`**. | Project owner | Recorded here; brief A, F5 and implementation plan F5 are edited when F5 is written |
| 2026-12-21 | **F2: the exact dependency versions stay in `requirements-dev.txt`; `pyproject.toml` gets minimums.** The plan said F2 "moves the pins" into `pyproject.toml`. Exact pins in package metadata stop the converter installing next to anything else, and developers and CI still need one exact, tested set. `requirements-dev.txt` now also installs the converter (`-e .`), which the F1 README step had left out (C1's tests import `sse_convert`). | A | Brief A (day 2 status, F3 converter job), `web/README.md` step 4, the header comments of both files |
| 2026-12-21 | **F2: `.gitignore` unchanged.** C1 had already added `__pycache__/` (and `*.egg-info/`). | C did it | Brief A (day 2) |
| 2026-12-21 | **F3's viewer job runs `npm run typecheck`, not a bare `tsc --noEmit`.** The viewer has two tsconfig files: browser code (`src/`) and the Node-side config files and Playwright tests, so that Node's types cannot leak into browser code. | A | Brief A (F3 viewer job) |
| 2026-12-21 | **F3 must settle BlueOak-1.0.0.** Two of the viewer's development tools use this permissive licence, which is not on the allow-list. | Open (A, in F3) | Brief A (F3 licence report) |
| 2026-12-21 | **`golden_exp1.json` moved out of git.** The client uploaded it to `web/validation/matlab/` on `master` (commit `c36ae67`, "Add files via upload"); the plan puts it in the data folder, not git. Moved to `/home/camdu/Documents/sse_example_data/golden/` with its sha256, removed from git, and ignored by `.gitignore`. | Project owner | Brief A (F5 day 4 status, end-of-week list), `.gitignore` |
| 2026-12-21 | **BlueOak settled, and three more licences found (F3).** The allow-list stays as in the brief. `web/tools/licence_policy.toml` adds per-package exceptions, each with its reason: numpy (Zlib, CC0-1.0), pillow (MIT-CMU), minimatch and `@isaacs/nonrecursive-glob-match` (BlueOak-1.0.0, development only). scipy and scikit-image only say "BSD License" in their metadata, so they get corrections taken from their licence files. Per package rather than widening the list, so the next unusual licence is still reviewed. | A; accepted by the project owner on 2026-12-21 | Brief A (F3 status), implementation plan §3 licence row and header |
| 2026-12-21 | **The large-file guard exempts `Utilities/imreadBF/loci_tools.jar` by name** (9.7 MB, the original MATLAB tool's Bio-Formats reader), which would otherwise fail on every PR. The limit is 5,000,000 bytes. | A | Brief A (F3 status) |
| 2026-12-21 | **Browser tests run as one CI job per browser** (a matrix), so each browser shows its own red or green and installs only its own engine. | A | Brief A (F3 status) |
| 2026-12-21 | **Open client questions added to plan §9.2 as Q9-Q12** after the check-in: the temporary R2 bucket for H1, Mac timing for L1, a MATLAB `Square_Histograms` CSV for U3, and items to confirm at X0 (the fidelity gate, an approximate medoid for large selections, dates for X0 and M2). Q2 is closed. | A | Implementation plan §9.2 and header, brief A end-of-week list |
| 2026-12-21 | **Q10: no Mac for now; L1 uses WebKit in Playwright for Safari.** Real Safari is checked in R4 (the client offered the Mac for around weeks 6-7). | Project owner | Plan Q10, L1 "Done when", §9.3 Safari risk; brief B (L1) |
| 2026-12-21 | **Q9: the client creates the temporary R2 bucket for H1.** A drafted the request (`A-message-client-storage-bucket.md`) for the project owner to send. | Project owner | Plan Q9 |
| 2026-12-21 | **Release 1 is local data only; hosted datasets move to Phase 2b.** Decided after the week-1 review. H1 becomes the Pages deployment of the app (2 d to 1 d, owner A); E1 drops `HttpSource` (1.5 d to 1 d); P2 is removed (1 d); U1, R1 and R3 now deal with local folders, memory and reading time instead of URLs, downloads and fetch retries. Total 80 d to 77.5 d (about 93 d with contingency). Q3 deferred, Q9 withdrawn, and the bucket request marked "do not send". The hosting work done so far (CORS settings, sizes worked out from the contours: Exp. 1 about 54 MB, Exp. 3 about 215 MB; R2's `r2.dev` is for testing only, so production needs a custom domain) is kept in plan §10.3. Issue #14 (H1) on GitHub was then updated to match (new title, owner A, 1 d, new "Done when"). | Project owner | Implementation plan (header, §1, G4, §3, §4, §5, H1, X0, E1, U1, R1, R3, P2, P3, P6, totals, §8, §9, §10); architecture plan (header, §0, §3, §3.4-3.6, §4, §6, D13, D15); BUNDLE_FORMAT §10 note; the bucket request |

## 2026-12-21 (day 1)

### Starting state
- `master` = `origin/master` = `5a01eef` (no plans yet). `web-viewer-plan` at `9eb90ed` (3 commits ahead). C's `f1-toolchain` at `5c98d06` on top of it.
- C's Claude session is working in the main checkout (`/home/camdu/Documents/ShapeSpaceExplorer`), which it has switched to its own branch `c1-readers`.
- Free disk 9.8 GB. `gh` 2.108.0 is installed, not logged in.

### Working copy
- So as not to switch branches under C's session, A works in a separate git worktree: `.claude/worktrees/a-tech-lead`, branch `a-week1` from `master`. `git worktree add` had to run outside Claude Code's sandbox, which makes `.git/worktrees` read-only. Nothing else ran outside it.

### Merge the plans into `master`
- `git fetch . web-viewer-plan:master`: a fast-forward of local `master` to `9eb90ed`, without checking it out. **Not pushed**; ready for the project owner to push (`git push origin master`).

### Review of C's F1 (`f1-toolchain`, `5c98d06`)
- **Acceptance test passes.** On a fresh `git clone --branch f1-toolchain` into a scratch folder, README steps 4-5 (`uv venv --no-cache --python 3.12 .venv`, `uv pip install --no-cache ... -r requirements-dev.txt`) built a 272 MB environment, then `pytest` gave 2 passed and `ruff check .` was clean. Scratch clone deleted afterwards.
- Node v24.24.0 and npm 11.21.3 run from `~/.local/bin`.
- The plan and brief edits are consistent with the log's reasons (Node 20 and Python 3.10 end of life).
- **Comments (none blocking):**
  1. `.gitignore` has no `__pycache__/`. Python writes `tests/__pycache__/` in a normal terminal, so it would show as untracked. A adds it in F2.
  2. `requirements-dev.txt` pins versions without hashes. Fine for now; F2 moves the direct dependencies into `pyproject.toml`, and a lock file can come with P1.
  3. Brief A's "Current `.gitignore`" row was left saying three entries; fixed on this branch.
- Verdict: approve. The project owner pushes `f1-toolchain` and opens its PR; these comments can go on it.

### GitHub issues for M0 and M1
- Generated from the ticket tables in implementation plan §6 (the `f1-toolchain` version, with Node 24 and Python 3.12) by a script, so each "Done when" is copied exactly. Fourteen issues: F1-F6 (label `M0 Foundations`) and C1-C4, V1, H1, L1, X0 (label `M1 Spike`). Text in [A-issues-M0-M1.md](A-issues-M0-M1.md).
- A creation script (labels with `--force`, then the issues, skipping titles that already exist) is ready. A dry run passed. **Blocked:** `gh` is not logged in. Also, GitHub turns Issues off by default on forks; the script checks `has_issues` first and stops with a message if they are off.
- **Later the same day: created.** The project owner logged in to `gh`. Inside Claude Code's sandbox `gh` cannot reach the system keyring where the token is kept (it reports "token invalid"), so the `gh` commands ran outside the sandbox. Issues were off on the fork (`has_issues: false`); with the project owner's OK they were turned on (`gh api -X PATCH repos/Laura190/ShapeSpaceExplorer -F has_issues=true`). Labels `M0 Foundations` and `M1 Spike` created, then issues **#3-#16**: F1 #3, F2 #4, F3 #5, F4 #6, F5 #7, F6 #8, C1 #9, C2 #10, C3 #11, C4 #12, V1 #13, H1 #14, L1 #15, X0 #16. (#1 and #2 are old closed PRs.)

### Client check-in (day 5) and shared folder
- Invitation text and agenda: [A-client-checkin-day5.md](A-client-checkin-day5.md). Booking the call is for the project owner (Claude sends no messages).
- The shared data folder is also for the project owner to create, on whatever storage the team uses (not git). It needs: access for B, C and the client; a subfolder `golden/` for `golden_exp1.json`, with its sha256 in a text file next to it. That checksum is F5's "Done when".

### End of day 1: F1 merged, day 1 closed
- The project owner pushed `master` (plans) and `f1-toolchain`, opened PR #17 for F1 and merged it (`6feae28`). The PR did not reference #3, so A closed #3 by hand with a comment linking #17 and the reproduced acceptance test.
- With the project owner's OK, the remote `f1-toolchain` branch was deleted (`gh api -X DELETE .../git/refs/heads/f1-toolchain`; GitHub can restore it from PR #17). The **local** `f1-toolchain` branch is still there: it is checked out in the main folder, where C's session is working, so it can only be deleted once that folder is on another branch (`git branch -d f1-toolchain`).
- `a-week1` rebased onto `origin/master` (`6feae28`) with no conflicts.
- Day-5 client check-in: booked by the project owner.
- Shared data folder: the project owner named it `sse-example-data`, then confirmed they meant the **local folder `/home/camdu/Documents/sse_example_data/`** on the development machine. See the correction below.
- Pushing `a-week1`: it is checked out in A's worktree, so it cannot be checked out in the main folder too, but it can be pushed without checking it out: `git push origin a-week1`.
- **Correction (same day):** the project owner meant the local data folder `/home/camdu/Documents/sse_example_data/`, not separate shared storage. The client cannot reach a folder on the development machine, so F5's hand-back changes: the client sends `golden_exp1.json` to A, and A saves it as `sse_example_data/golden/golden_exp1.json` with `golden_exp1.json.sha256` next to it. Brief S, the implementation plan's F5 "Done when" and the invitation text are updated. Issue #7 on GitHub still says "shared drive"; read that as this folder.

## 2026-12-21 (day 1, continued): F5

### Branch
- `f5-golden-script` from `origin/master` at `f36b7e2` (after PR #18 merged `a-week1`); upstream unset so a bare `git push` cannot target `master`. The merged local `a-week1` branch was deleted.

### What the data looks like (read-only, h5py from C's environment)
- **Experiment 1's `CellShapeData_slim.mat` has only `SCORE` and `coords_comp` per shape.** The FFT fields are in `CellShapeData_med.mat` and `CellShapeData.mat`. (C found the same on `c1-readers` and corrected the plans there.)
- In MATLAB terms: `coords_comp` is 512×1 (a column, so `flipud` really reverses it), `point(i).SCORE` is 1×5, `set.SCORE` is 7845×5, `BigCellDataStruct` is 1×186 with `Contours` 1×F cells of P×2 integer pixel coordinates (maximum 1021).
- **The formulas in `BAM_DM_frame.m` reproduce the stored fields:** numpy on shapes 1-10 and every 97th shape gives relative differences of at most 1.6e-15 (`sum_curve`), 3.9e-16 (`fft_conj`) and 4.4e-16 (`fft_flip`). Had `flipud` been a no-op the `fft_flip` difference would be 0.62.
- **The 17 "placeholder" entries are entirely empty** (no stack, cell or frames), and the 169 others hold exactly 7,845 frames, so MATLAB's `getStackIndices` lines up with the shapes. Stack 1 has 68 shapes; stacks 1-45 have 5,009 and 46-88 have 2,836. (C corrected the plans for this too.)
- **The three tools read three different files:** the Explorer `CellShapeData.mat`, the Slicer `_med`, the Track Viewer `_slim`. The script reads `_med`; `SCORE` and `coords_comp` are the same in all of them (C2 checks this).
- The track entries for case 4: first non-empty is entry 1 (stack 1, 30 frames), the middle (85th of 169) is entry 90 (stack 51, 5 frames), the last is entry 186 (stack 88, 71 frames).

### MATLAB behaviour the web port must copy (found while writing F5)
- **The Space Slicer conjugates the average before display:** `avshape = shapemean(...)'` uses `'`, the conjugate transpose, so the displayed shape is the mirror image of `shapemean`'s output before the PCA rotation. The golden file records the raw mean and every display step (rotation angle, sign term, normalised, displayed). Matters for E6.
- **The grid-square reference rule is not the slice rule:** `writeAvgShape` uses `vect = [0,1]` for every square, so the reference is the shape with the smallest |x| in the square, and its display has no scaling step.
- **The Slicer's helper functions are nested inside `SpaceSlicer`**, so they share its workspace. Each assigns every variable it reads, so copying them out as local functions does not change what they compute. (`plotAverageShapePerGroup` relies on this to see `CellShapeData`.)
- **The Explorer finds brushed shapes again by exact SCORE equality** (`findSelectedIdx`); the last matching shape wins. The script reproduces this lookup (vectorised) and records whether it gives back the same indices and reference.

### What the script does beyond the brief
- Every case runs in `try`/`catch`: a failing case is recorded with its error and the others still run, so one bad step does not waste the client's run.
- It checks `slicey_magoo`'s own output against the recorded steps (`check_display_max_abs_diff_vs_slicey_magoo`, expected 0) and records the medoid's margin over the runner-up, so a fragile medoid choice is visible.
- Its own JSON writer (`%.17g`, complex as `{re, im}`, NaN as `null`) instead of `jsonencode`, whose number formatting could not be checked here without MATLAB.
- Reports `which('pca')` and `which('poly2mask')`, in case another toolbox on the client's path shadows them (none in this repo does).

### Checks (no MATLAB or Octave on this machine)
- `web/validation/matlab/check_copied_functions.py` (new; run from the repo root): all 11 copied functions are identical to their sources once the allowed differences are removed (a source-comment line, an added closing `end`, the removed waitbar lines). It first caught wrong line ranges in my comments (`compSliceGrouping` is 501-514; `getIndicesForGroup.m` functions are at 2-6, 8-19, 22-28) and a comment line I had moved inside `getIndicesForGroup`; fixed.
- MISS_HIT 0.9.44 `mh_lint` (in a scratch venv): parses the whole file; its only notes are the `cd` variable in the copied `getCenterCoordinate`, left unchanged.
- The other cited line ranges were checked against the sources and corrected where they were off.
- **Mistake, recovered:** I ran `mh_metric --text <script>`, not knowing that `--text` names the *output* file; it overwrote the uncommitted `export_golden.m` with a 26-byte report. I rewrote it from the text I had just written, committed it at once, and the checks above ran on the rewritten file.
- **Not checked:** the script has never run. Most likely to need a fix on first run: `getScoreFrom`'s `SCORE = CellShapeData.point.SCORE` on a struct array (works in the GUI today), and the run time of loading the v7.3 `_med` file.

### Merge with C's work
- C's `c1-readers` (not merged) also edits brief A's F5 "Self-contained" bullet, G5, C2 and architecture §2 and §2.1. This branch leaves those lines alone and edits only the F5 interface and case lines, so the two should merge without conflicts.

## 2026-12-21 (day 1, continued): F2 scaffold

### Branch and starting point
- `f2-scaffold`, from `origin/master` at `548620e`, after C's `c1-readers` was merged (PR #20). C1 had already added `pyproject.toml` (marked "A's F2 replaces this file"), `src/sse_convert/` and 40 tests, so F2 extends C's files rather than creating them.
- Before starting, the merged branches were deleted with the project owner's OK: locally `f1-toolchain`, `f5-golden-script` and `web-viewer-plan`; on the fork `add_newd_checks`, `add_nn_option` and `remove_unnecessary_files` (each checked to be an ancestor of `origin/master` first). The main folder moved from `f1-toolchain` to `master`.

### Converter (`web/converter`)
- `pyproject.toml`: dependencies as minimums (the F1-tested versions: h5py 3.16, numpy 2.5, scikit-image 0.26, scipy 1.18); a `dev` extra (pytest, ruff); pytest with `--strict-markers --strict-config`, `xfail_strict` and warnings as errors (C's tests pass with that); ruff adds the `NPY` and `RUF` rules. I tried `SIM`: its only hits were `for k in group.keys()` on h5py groups in C's code, idiomatic for h5py, so I dropped the rule. I also tried ruff's `src` setting: it would reorder C's test imports, so I left it out.
- `requirements-dev.txt`: unchanged versions, plus `-e .` at the end (see the change table).
- `.python-version` (`3.12`), which uv reads.
- `tests/test_package.py`: the installed version matches `sse_convert.__version__`, and the `sse-convert` entry point is registered.
- **Check:** a fresh `.venv` in my worktree, built by following README step 4 (with `--no-cache`, because the sandbox makes uv's cache read-only): 272 MB; `pytest` 42 passed; `ruff check` and `ruff format --check` clean; `sse-convert --help` works.

### Viewer (`web/viewer`)
- Installed with `npm install -D` at the current versions: Vite 8.4.5, TypeScript 6.0.3, Vitest 5.1.2, ESLint 10.17.0, typescript-eslint 8.76.0, Playwright 1.66.1 and `@types/node` 24. `package-lock.json` is committed; `node_modules` is 114 MB (132 packages, `npm audit` 0 vulnerabilities).
- `package.json` scripts: `dev`, `build`, `preview`, `typecheck`, `lint`, `test` (Vitest), `test:watch`, `test:e2e` (Playwright). `engines.node >= 24`, plus `.nvmrc` (`24`) for nvm and for `actions/setup-node` in F3. No runtime dependencies yet.
- TypeScript is strict, plus no unused locals or parameters, no implicit returns or overrides, and `verbatimModuleSyntax`. I did not turn on `noUncheckedIndexedAccess`: it makes every typed-array read `number | undefined`, which would clutter the numeric code (E4, the scatter plot). Reconsider if it proves useful.
- `vite.config.ts`: `base: './'`, so one build works both under the Pages sub-path (H1) and from a local folder (L1). The build's `index.html` references `./assets/…`.
- ESLint: the recommended rules plus typescript-eslint's `recommendedTypeChecked`, using both tsconfig files.
- `src/app.ts` (placeholder heading), `src/main.ts`, `src/app.test.ts` (the placeholder unit test), and `e2e/smoke.spec.ts`: the production build loads in each browser with the right heading and no page or console errors.
- **Checks:** `npm test` passes (1 test). `npm run lint`, `npm run typecheck` and `npm run build` pass. A deliberately bad file in `src/` and in `e2e/` made both lint (exit 1) and typecheck (exit 2) fail; the files were then deleted.
- **Playwright:** the browsers were downloaded into the scratch folder, 1.4 GB in all (Chromium, its headless shell, Firefox, WebKit and ffmpeg), and deleted afterwards. Chromium and Firefox pass. WebKit at first could not start: it was missing `libavif13`. The project owner installed it (`sudo apt-get install libavif13`, version 0.9.3-3); WebKit alone was then downloaded again (321 MB; the first mirror returned HTTP 502 and Playwright fell back to the next), passed, and was deleted. So the smoke test has passed in all three browsers on this machine. CI installs the libraries with `--with-deps`.
- **Licences (all 132 npm packages, from `package-lock.json`):** MIT 114, Apache-2.0 18, MPL-2.0 12, ISC 6, BSD-2-Clause 5, BSD-3-Clause 2, BlueOak-1.0.0 2 (`minimatch`, `@isaacs/nonrecursive-glob-match`; development only). Every entry is counted once per installed copy.

### Docs
- `web/README.md`: step 4 explains the editable install; new step 6 (`npm ci`) and step 7 (a table of the viewer commands and the Playwright browser install).
- `web/fixtures/README.md`: what goes there (F6) and that it is the only folder where files over 5 MB are allowed.

### Not done or not checked
- The macOS and Windows steps of the README are still untested.
- `npm ci` checked on a clean copy of the committed viewer files (scratch folder, deleted afterwards): installs from the lockfile with 0 vulnerabilities; test, lint, typecheck and build pass.

## 2026-12-21 (day 1, continued): F5 output arrived, F3 started

### Golden output from the client
- The client ran `export_golden.m` 1.0.0 the same day and uploaded `golden_exp1.json` (3,535,888 bytes) to `web/validation/matlab/` on `master` (`c36ae67`). Environment from its `meta`: MATLAB 24.1 (R2024a) on PCWIN64; analysis folder `experiment1_SSEresults`; total 20.95 s.
- All five cases report `status: ok`: index sets 3.03 s, slicer 8.48 s, groups 0.83 s, tracks 0.41 s, FFT 0.38 s. So the script ran first time; none of the likely first-run problems listed under F5 happened. The values themselves are checked when the web port reaches them (E4 and later).
- Moved on branch `f3-ci`, at the project owner's request, to `/home/camdu/Documents/sse_example_data/golden/golden_exp1.json`. Checksum file `golden_exp1.json.sha256`: `c93691baebfcc4cffd923d18c609398fbdea28e5d494b9da7a65d51cfd40d685`. `cmp` confirmed the copy is identical to the file in git before it was removed. The file stays in git history (3.5 MB); rewriting history is not worth it.
- `.gitignore` gains `golden_*.json`. This does not stop uploads through GitHub's web page, which ignore `.gitignore`.
- This meets F5's "Done when", so the commit closes #7.

### F3: CI (branch `f3-ci`)
- **Workflow** `.github/workflows/ci.yml`: runs on pull requests, on pushes to `master`, and by hand. Read-only token; in-progress runs of a PR are cancelled when it is pushed again; every action is pinned to a full commit SHA with its release in a comment (checkout v7.0.1, setup-python v7.1.0, setup-node v7.2.0, upload-artifact v7.0.2; looked up with `gh api` on 2026-12-21). Runners `ubuntu-24.04`, each job with a time limit.
- **Jobs:**
  - *Converter and tools:* pip installs `requirements-dev.txt`, then ruff (check and format) on `converter/` and `tools/`, then pytest for each.
  - *Viewer:* `npm ci`, lint, typecheck, unit tests, build.
  - *Viewer in chromium / firefox / webkit:* one job each; `playwright install --with-deps <browser>`; on failure the Playwright report is kept for 7 days.
  - *Large-file guard:* `web/tools/check_file_sizes.py`.
  - *Licence report:* `web/tools/check_licences.py`, once for the converter's environment (a clean venv, so only its packages are checked) and once for `package-lock.json`. Both steps run even if the first fails. The report also goes to the run's summary page.
- **`web/tools/check_file_sizes.py`** (standard library only): reads the sizes git stores (`git ls-tree -r -l`, works on git 2.34), so only committed content counts. The limit is 5,000,000 bytes; `web/fixtures/` and one listed file are exempt.
- **`web/tools/check_licences.py`** (standard library, Python 3.11 or later for `tomllib`):
  - Evaluates SPDX expressions (`AND` binds before `OR`; `WITH` must be allowed whole; anything malformed fails).
  - Python licences come from `License-Expression`, then exact classifiers, then a one-word `License` field.
  - npm licences come from the lockfile, which has a licence for all 159 entries, including 29 builds for other platforms, so the result is the same on any machine and needs no `npm ci`.
  - Warns about policy entries that match nothing.
- **Licence findings, from the metadata and the wheels' licence files:**
  - numpy: `BSD-3-Clause AND 0BSD AND MIT AND Zlib AND CC0-1.0`.
  - pillow: `MIT-CMU`.
  - scipy: "BSD License" classifier only. Its code is BSD-3-Clause, but the Linux wheel bundles the GCC Fortran runtime (GPL-3.0-or-later WITH GCC-exception-3.1), libquadmath (LGPL-2.1-or-later) and OpenBLAS (BSD-3-Clause-Open-MPI). Recorded in the policy; we do not redistribute SciPy.
  - scikit-image: "BSD License" classifier only; its licence file lists BSD-3-Clause, BSD-2-Clause and MIT.
  - tifffile gives `BSD-3-Clause` in its `License` field; pluggy gives only an MIT classifier.
  - Current result: Python 15 packages and npm 159, all allowed (the exceptions listed above apply). A plain venv's pip is MIT.
- **Checks run:**
  - Converter tests: 57 passed (C2's model tests reached `master` with F2). Tools tests: 37 passed, including a development-only npm package under GPL-3.0-only making the report fail, which is the plan's "Done when" for the licence part.
  - ruff check and format: clean.
  - actionlint (via `actionlint-py`, run once through uv, nothing installed): 0 errors. shellcheck was not available, so the shell lines were not checked by it; they are one-line commands.
  - Every job's commands were run locally: converter, tools, viewer (unchanged since F2), guard, and both licence reports.
  - The guard was shown failing on real input: `origin/master` with a 3 MB limit names `golden_exp1.json`.
- **On GitHub (2026-12-21):** PR #24 run 50830946952: all 7 jobs green (python 30 s, guard 7 s, licences 27 s, viewer 19 s, chromium 42 s, firefox 39 s, webkit 41 s). Red demo PR #26 (base `f3-ci`) run 50831145468: converter (1 failed, 57 passed), viewer typecheck (TS2322 in `red_demo.ts`), guard (`web/red-demo-large.bin`, 6,000,000 bytes) and licence (npm step: `@types/node 24.19.5: GPL-3.0-only`) red, the Python licence step and the three browser jobs green. F3's "Done when" is met, including "a test dependency with a disallowed licence fails the build".
- **Mistake:** my first licence run used the system `python3`, which is 3.10, so `tomllib` was missing. The scripts' usage notes now name the converter's 3.12 environment, and CI sets up 3.12.
- **PR #24 conflicts (2026-12-21):** C's PR #23 (the client's check-in answers) reached `master` after F3 was pushed. It touched two places next to F3's edits in the implementation plan: the header's update note and §3's Browsers row, next to the Licence row. GitHub runs no `pull_request` checks while a PR has conflicts, so `gh pr checks 24` reported none. I merged `master` into `f3-ci` instead of rebasing, so no force-push was needed, and kept both sides: C's header note plus F3's, C's Browsers row and F3's Licence row. Afterwards all local checks passed again (converter 57, tools 37, guard, both licence reports, viewer lint, typecheck, test and build).
- **Red demo branch `f3-ci-red-demo`** (`23dbe68`, on top of `f3-ci`; never to be merged). Each of four jobs is broken in one way: a converter test asserting `1 + 1 == 3`; a type error in `web/viewer/src/red_demo.ts`; a 6,000,000-byte file of zeros, `web/red-demo-large.bin`, which compresses to a few KB; and `package-lock.json` marking the development-only `@types/node` as GPL-3.0-only. All four were confirmed failing locally. Lint stays green, and so should the three browser jobs. Meant to be opened as a draft PR against `f3-ci` and closed after the checks are seen.

## 2026-12-21 (day 1, continued): F4 review and check-in follow-up

### F3 merged
- PR #24 merged (`00d694e`). The red demo PR #26 was closed by the project owner. Local `f3-ci` deleted.

### Review of C's F4 draft (PR #25)
- Full review: [A-review-F4.md](A-review-F4.md). Verdict: approve after six small changes. All ten of C's choices accepted, with notes on 4, 7 and 9.
- Requested changes:
  - make the Hilbert ordering rule exact (curve variant, quantisation formula, the `max == min` case) or drop the "any writer gives the same chunks" claim;
  - six more cross-file checks in §11;
  - EulerNumber is a count, not a ratio;
  - state in §5 that the Explorer's `point.SCORE` and the Slicer's `set.SCORE` are identical in Experiment 1, and check Experiment 3;
  - a note that the example's placeholder hashes don't validate;
  - merge `master` and push, so CI runs.
- **Checks:**
  - ajv 6.15 (the copy in the viewer's `node_modules`) on the example and 7 variants. Unknown keys are accepted, as the version rule requires. A shapes layer without `points.chunk` is rejected. Feature kind `count` is rejected (today's enum). Mismatched `score_dims`, `counts.chunks` and outline shape all pass, so they belong in §11.
  - The golden file: `score_explorer_vs_slicer_max_abs_diff` = 0.
  - `CellTrackViewer.m:151-170`: the running max includes the current frame, so the mask never clips.
  - The example's byte sizes and the raw-record alignment are right.
- The PR has no CI checks, because it was opened before F3 merged, and it is one merge behind `master`.
- Posted to PR #25 as a comment, at the project owner's request (2026-12-21): https://github.com/Laura190/ShapeSpaceExplorer/pull/25#issuecomment-7917331902. It is a comment, not a formal review, because GitHub does not let an account approve or request changes on its own PR, and C's PRs come from the same account.

### Check-in follow-up
- The client answered the agenda in writing; C recorded the answers in plan §9.2 and brief S (PR #23). All six agenda items are answered.
- "Min/max ratio" is settled by the code: `Dist_ratio = Dist_min / Dist_max` (`Morph_Props.m:30`), so the plan no longer calls it "our reading".
- Still open, checked against what weeks 2-6 need (added as Q9-Q12):
  - **H1 in week 3 needs a temporary R2 bucket.** Q3 only covers the production account in week 9.
  - **L1 needs real Safari in weeks 2-3.** The plan assumed the Mac from M3.
  - **U3 needs MATLAB's `Square_Histograms` CSV**, which F5 does not produce.
  - **To agree with S:** the fidelity gate (§7.2), the approximate medoid for large selections (§9.3), and dates for X0 and M2.

### F4 merged; Q9 and Q10 decided; tidy-up
- **F4:** C made all six requested changes (`6ef9f28`) and merged `master` (`46ee6ec`); PR #25 passed all 7 CI checks and was merged (`f3dd61f`), closing #6. I ran the spec's Hilbert pseudocode exactly as written: it reproduces C's `bits` = 2 test vector, is a true Hilbert curve (every cell used once; consecutive cells are neighbours on an 8 × 8 grid), and its largest index at `bits` = 16 is 2^32 − 1, as the spec says. **All of brief A's tickets are now done.**
- **Q10 (project owner):** no Mac access for now. L1's Safari column comes from WebKit in Playwright, labelled as such; real Safari stays in R4. Recorded in plan Q10, L1 and §9.3, and in brief B's L1 "Done when".
- **Q9 (project owner):** the client creates the temporary bucket. I drafted `A-message-client-storage-bucket.md` for the project owner to send. It asks for a Cloudflare R2 bucket `sse-viewer-test` with public `r2.dev` read, a CORS policy (the fork's and upstream's Pages origins, plus localhost 5173 and 4173; GET and HEAD; the `Range` header; exposed `Content-Range`, `Accept-Ranges`, `ETag` and `Content-Length`), and an upload token limited to that bucket. The secret is to be shared through a password manager or by phone, never by email. The pricing claims in it are hedged: the client is asked to check Cloudflare's current pricing page.
- **Tidy-up:** I deleted my local branches `a-week1-close`, `f2-scaffold` and `f3-ci-red-demo`, all merged or closed. My worktree is on `a-week1-decisions`. I left `f4-bundle-spec`, which C's worktree has checked out, and the main folder's `master`, which is at `548620e` and is not mine to move.
