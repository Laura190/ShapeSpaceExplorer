# Week 9 engineering log: C, data / Python developer

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), working as C. **Started:** 2026-12-26.
- **Brief:** `briefs/week-09/C-data-developer.md`. Worktree `.claude/worktrees/c-data`, one branch per task, each from `origin/master`.

## 2026-12-26: Experiment 3 fidelity (branch `c25-exp3-fidelity`, merged as #137)

**Result: on all five selections, the viewer picks the same reference shape as the numpy port of `average_selection.m`, and its mean is within 5.0e-9** (gate 1e-5, plan §7.2).
- **Of `validate`'s four cases, two are the evidence:** `selection.reference` and `selection.mean`. `selection.indices` and `selection.dataset` only confirm the files were paired correctly, because the script writes both sides of each (A's review of #137).
- **The 5.0e-9 includes Float32 storage.** The reference averages the `.mat` file's doubles; the viewer averages the bundle's Float32 outlines. That is the intended end-to-end check, and it is why the smallest selection, track 244 (181 shapes), shows the largest difference: less averaging-out of the rounding.

| Selection | Shapes | Reference (1-based) | Medoid runner-up gap (relative) | Smallest BAM gap | `npm run validate` | Largest difference |
|---|---|---|---|---|---|---|
| `all` | 37,818 | 18014 | 2.6e-5 | 5.9e-10 | 4 passed | 3.4e-10 |
| `stacks_58_67` | 3,484 | 21183 | 9.2e-7 | 1.1e-9 | 4 passed | 1.7e-9 |
| `random_500_seed_42` | 500 | 13966 | 4.7e-4 | 3.7e-8 | 4 passed | 2.7e-9 |
| `track_244` (the longest) | 181 | 10393 | 2.5e-4 | 2.8e-7 | 4 passed | 5.0e-9 |
| `chunk_36` (the last chunk) | 954 | 11858 | 7.2e-4 | 9.1e-8 | 4 passed | 1.8e-9 |

- **What it proves:** the viewer and our numpy port agree on Experiment 3. The port matches MATLAB on Experiment 1 only (E4). So this checks the data path at Experiment 3's scale, not MATLAB's semantics again:
  - the MATLAB 5 readers;
  - the chunking (the last chunk was found by `hilbert_order` from `set.SCORE`, and matches the bundle's `chunk.u16`);
  - the medoid at 37,818 shapes (computed in blocks of 256 rows; the exact sum over all 37,818² pairs).
- **`web/converter/scripts/exp3_reference.py`** reads `CellShapeData_slim.mat` (outlines, `point(i).SCORE` as `getScoreFrom` does) and `BigCellDataStruct.mat` (stacks, tracks) with the converter's readers. It reads the bundle only for three cross-checks, all true:
  - `score.f64` equals `set.SCORE`;
  - `stack.u16` equals the model's stacks;
  - `chunk.u16` equals the Hilbert chunks.

  Also `point(i).SCORE` equals `set.SCORE` (all 37,818 rows), and each reference shape's outline in the bundle is the `.mat`'s rounded to Float32. *After A's review:* both count as failures (exit 1), not only printed. Run again: the same results, every check true.
- **The outputs** are on the development machine, not in git: `$SSE_EXAMPLE_DATA/golden/exp3_reference/`, a CSV (the viewer's `selectionCsv` format, 1-based) and a JSON (`average_selection.m`'s format, `meta.script` naming this script) per selection. 1.2 MB in all.
- **Run time:** 58 s and 1.1 GB peak memory for all five (load average 0.8 at the start), of which 36 s is reading the `.mat` files and 21 s the all-shape medoid and average. No timing here goes into a doc.
- **The two gaps.** The smallest medoid gap (9.2e-7 relative, stacks 58-67) is far above what summation order can change (about 1e-13: numpy sums each row pairwise, MATLAB in order). The smallest BAM gap (5.9e-10 in `all`) is a near-tie between two shifts of one shape. The viewer, on Float32 outlines, picked the same shift: one shift wrong by one step of a 512-point outline would move the mean by about 3e-7 relative (one step / 37,818; A's figure), about 1,000 times the 3.4e-10 measured. The viewer's `validate` prints its runner-up gap **absolute**, in SCORE units (`medoid.ts`), mine is relative; they are the same gaps. B's review noted chunk_36's 1.21e-7 (absolute): relative to its distance sum it is 7.2e-4, comfortable. The nearest is stacks 58-67 (9.2e-7 relative, 8.6e-10 absolute). If `selection.reference` ever fails on another machine, that gap is where to look first; the data test's comment says so.
- **Tests:**
  - `web/converter/tests/test_exp3_reference.py`: the block average equals `bam_reference.shapemean` to 1e-12; the block medoid equals `getCenterCoordinate`'s double loop, first of a tie; with `SSE_EXAMPLE_DATA`, the script on `random_500_seed_42` passes its cross-checks (37 s).
  - `web/viewer/src/validate/selection.node.test.ts`: with `SSE_EXAMPLE_DATA` and the outputs present, `validate --selection` passes on each of the five, named in the test (after B's and A's reviews; at first it read the folder and named three). 11 tests passed with the data.
- **Plan:** §7.2 and §8 line 8 now record this.
- `node_modules` in this worktree is a link to A's `a-week8` worktree (same `package-lock.json`): 2.7 GB of disk free, so no second copy.

## 2026-12-26: P3, the converter guide on runners (branch `c24-guide-on-runners`, merged as #138)

- `web/converter/packaging/guide_check.py` reads the commands from `docs/converter_install.markdown` and `converter_convert.markdown`. It runs them in Windows PowerShell 5.1, zsh (macOS) or bash (Linux).
  - It replaces only the example folders, with paths that have a space.
  - The "Download one file" route runs on the build's own output, zipped again under the guide's name.
  - The "Install with pipx" route is pinned to the commit.
- First design: a separate `guide` job after the build matrix. Run 51925133733: the macOS build waited for a runner, and the guide job would have waited for all three. **Moved into the build job** as two steps after the upload: no extra runners, and Windows and Linux don't wait for macOS.

## 2026-12-26: P3, the guide on runners: results (#138)

- **Runs:** 51925133733 (cancelled, first design), 51925547554, 51926062116, 51926485558, then #138's own.
- **Download route: passes on all three systems,** the commands as written into folders with spaces:
  - Windows: Windows PowerShell 5.1, `Expand-Archive` standing in for Extract All. A file still carrying the "downloaded" mark (Zone.Identifier, zone 3) ran from PowerShell with no dialog. That is a Windows Server runner, so the SmartScreen note stays.
  - macOS: Gatekeeper says "assessments enabled", yet a quarantined `sse-convert` ran from the runner's terminal. The guide's `xattr` command removes the mark, and on an unmarked file prints exactly the guide's `No such xattr: com.apple.quarantine`. The dialog stays person-only.
  - Linux: the guide's three-line block, as written.
  - Zip sizes against the guide's table (run 51929612412, decimal MB, rounded by the checker): Windows 54, macOS 30, Linux 72; the table says 54 / 31 / 72, within the 15% allowed. My first check used MiB and printed 51 / 29 / 68; fixed.
  - `--version` first-run times on the runners: Windows 2.5 s, macOS 0.6 s, Linux 1.1 s. Runner timings, not for the guide.
- **Pipx route:**
  - Windows passes. `py` on the runner is **Python 3.15.3**; pipx 1.22.0 ran on it and installed the converter with **Python 3.14.11 by itself** ("This package needs Python <3.15,>=3.12, so pipx used …"). The guide now says a recent pipx does this. `pipx list` shows the folder on its "apps are exposed on your $PATH at …" line.
  - macOS passes after the runner fix below. Homebrew's pipx 1.21.3 picked `/usr/local/bin/python3.14` the same way.
  - Linux: the build runs on **Ubuntu 22.04, whose Python is 3.10**, and pipx stops: "none of the interpreters on this system" matches `>=3.12`. **The guide didn't say so.** Now it says Ubuntu 22.04 and Debian 12 need the download, and the check runs the guide's `python3 --version` first, expecting the failure below 3.12. So the Linux pipx route is checked as far as the guide takes a 22.04 user. `ci.yml`'s pipx step still covers a full Linux install on 24.04.
  - `pipx install` took 43-44 s on the runners; the guide says "about 15 seconds". Left as it is, because runners aren't a quiet machine; to be timed on one.
- **Faults in my check, fixed:**
  1. The "new terminal" kept setup-python's folder on `PATH`, so on macOS `sse-convert --version` ran the **development** install (Python 3.12.10, not pipx's 3.14). Now setup-python's folders are dropped, and a check asserts the `sse-convert` found is in pipx's bin folder.
  2. pipx's emoji couldn't be printed to Windows' cp1252 console (`UnicodeEncodeError`). stdout is now UTF-8.
  3. The runner images preinstall pipx with `PIPX_HOME` and `PIPX_BIN_DIR` set; a user's computer has neither. They are dropped. The runner's own pipx stays on `PATH`, so "is `pipx` found in a new terminal on a clean Windows" stays person-only.
- **macOS runner condition:** `pipx upgrade` refused: "cannot trust the Python interpreter at /Library/Frameworks/Python.framework/Versions. The mode includes g+w (group ID 0)". pipx 1.21.3's `_interpreter_path_problem` (read from the wheel) allows a group-writable folder only for macOS's `admin` group, which a python.org install on a user's Mac has. The runner's belongs to wheel (0). A workflow step runs `chmod -R g-w` on the framework first. Not a user problem, so nothing in the guide.
- **First design changed:** the guide checks began as a separate job after the build matrix. The macOS build waited for a runner, and the guide job would have waited too. They are now two steps in each build job, after the upload (brief: "where it costs least").
- **The notes, one by one:**

| Note | Result |
|---|---|
| Install, "Get pipx" on Windows | **Confirmed**; note removed |
| Install, `py -m pipx list` shows the folder | **Confirmed**; note removed, the line to look for added |
| Install, macOS `xattr` step | **Confirmed**; the note moved to the dialog route only |
| Install, Unblock / the download mark | Person-only: P1 checklist |
| Install, dragging a folder into PowerShell | Person-only: P1 checklist |
| Install, "If Windows blocks the program" (SmartScreen, Smart App Control) | Person-only: P1 checklist (screenshots) |
| Install, macOS "could not verify" dialog | Person-only: the client's Mac (R4) |
| Overview, OneDrive uploading a bundle in Documents | Person-only: P1 checklist |
| Problems, controlled folder access | Person-only: P1 checklist |

  The person-only items are in `week9-handover.md` ("What to ask back", plus a new section saying what the runners confirmed). The Draft box now says what has been tested and where.

## 2026-12-26: P5, executables on Python 3.13 (#139)

- **3.13.17, not 3.13.18.** `actions/python-versions`' manifest has 3.13.18 for Linux only; 3.13.17 is the newest patch on Linux, Windows and macOS. Asking for "3.13" would split them, as "3.12" did in run #30 (3.12.16 against 3.12.10). The pin lives in `executables.yml` (`EXECUTABLE_PYTHON`). `.python-version` stays 3.12, so `ci.yml` still tests 3.12, and no check is renamed.
- **The same patch on all three:** the smoke test's new `--python` fails unless each `--version` names 3.13.17. That is one check per job against one pin, not a job comparing all three, which would wait for macOS's runner.
- **Run 51926415239 (branch):** Windows and Linux built and passed. Linux: `sse-convert 0.2.0 (commit fc9c9ee79663; Python 3.13.17 on Linux)`, and the artifact holds `sse-convert.tar.gz` and `THIRD-PARTY-LICENCES.txt` (6,717 lines). macOS: see #139's checks.
- **The contract test on the executable:** `make_contract_bundles.py --exe` (new). The 3.13 Linux executable wrote all three format mixes, and the viewer's `contract.test.ts` passed: 20 tests.
- **Licence file:** written by `gather_licences.py` after the build, into the artifact. `--release` (new, tested) refuses the Microsoft runtime's "TO BE CHECKED" note; the artifacts are built without it. `python-3.13.17-license.rst` (CPython `v3.13.17`'s `Doc/license.rst`, 58,181 bytes) replaces the two 3.12 texts. `licence-drafts/` is deleted.
- **Moved to week 10:** listing the 3.13 executables' native libraries again for `executable-licences.md`'s table (OpenSSL and the rest may have changed with Python). The hand-over says to rebuild on day 4: the zip now holds two files, and its size and hash change.

## 2026-12-26: small items

- **Pillow: not raised, because there is nothing to raise it to.** Dependabot alert 29 (GHSA-rr9w-vmjp-9cg9, medium; `ImageMath` integer divide by -1) covers `<= 13.0.0`, has no patched version, and 13.0.0 is PyPI's newest. Our code never imports Pillow: it comes in through scikit-image and imageio in `requirements-dev.txt` only, and is kept out of the executables (`build_executable.py`'s `FORBIDDEN`). Left at 13.0.0. **For the project owner:** dismiss the alert as "vulnerable code not used", or wait for a release; I raise it when one exists.
- **`golden/README.md`** written on the development machine (`$SSE_EXAMPLE_DATA/golden/`). It says the 23 December `4_Table_Group_Histograms.csv` is the reference, with the sums checked today: 5,009 + 2,836 = 7,845. The 22 December one sums to 382 + 546 = 928. It also lists `golden_exp1.json` and `exp3_reference/` (the numpy port, not MATLAB).
- **Reviews of #137:** A (two wording fixes, four nits) and B (approved; three points). All done in `a71a3d4`; B approved it again.

## 2026-12-26: #138: the last fix and the final run
- Run 51927492260 failed on Windows only at "`sse-convert` is pipx's": the runner image saves its default Python's folders in the registry PATH, and setup-python's Python is that one, so the new terminal found the development install. Fixed in 12e1904 (CI's Python dropped from the new terminal's PATH on every system). Its macOS Executable job, and CI's macOS converter job (run 51927492265, at the same commit), were cancelled for want of an Apple-silicon runner (GitHub's capacity), not failed.
- Run 51929612412 (12e1904): all three Executable jobs and the macOS converter job passed, and no step of either guide route failed. macOS: Gatekeeper "assessments enabled", a quarantined file ran from Terminal, `xattr` removed the mark and gave "No such xattr" the second time; pipx's `sse-convert` (Python 3.14.11) was the one found. Windows: `py` 3.15.3, pipx's `sse-convert.EXE` found. pipx install took 39 s (macOS) and 56 s (Windows) on runners, against "about 15 s" in the guide; runner times, not for the docs.

## 2026-12-26: Reviews of A's PRs
- **#142** (changelog, RELEASING, release notes): four points. `--release` had no run to happen in, so I added a `release` input to #139's executables.yml (`-f release=true`). Python 3.13.17 named exactly. `sse-convert check` and pipx's Python range added to the changelog. The 15% size check noted. A did all four, and I approved by comment: the shared account can't approve formally. Later I confirmed A's step-0 edit for Microsoft's terms (536db55).
- **#143** (Gemfile only): the Windows-only `tzinfo "~> 1.2"` held every platform at activesupport 6.0, because Bundler resolves one graph for all `PLATFORMS`. After the owner's decision to re-lock now: activesupport 8.1.4.1, tzinfo 2.0.6 at f96f683. Docs job in run 51941450173: Bundle complete, Jekyll built. Approved.
- **#147** (A's records): checked against every PR it names. Two fixes, both made: #137's ending, and Microsoft's terms had no owner. Approved. Confirmed A's later log edit (e15308c).

## 2026-12-26: #139 rebased after #138's merge
- #138 merged at c82463f, and #139 then conflicted on the two updated-by lines at the end of `docs/converter_install.markdown`. I kept both. Rebased head 547ba3d. pytest gave 18 passed (guide_check, gather_licences) and ruff was clean. A re-read it, and #139 merged at 15:33. Its macOS Executable job was still waiting for a runner, and was cancelled without running a step. The 3.13.17 macOS build had already passed before the rebase (run 51928237839 at 306461b: `Python 3.13.17 on Darwin`).
- Run 51968247455, Linux and Windows: the download's `--version` names Python 3.13.17, the same as the guide's example. So the 3.12.16 note is gone. One note was left on Windows' pipx route (Python 3.12.10, pipx's choice). **#149** notes the pipx route's Python as pipx's, and no longer compares it with the example: 9 tests passed. A approved at c4249cc.

## 2026-12-26: Microsoft's runtime terms (#148), given to C by the project owner
- Read: the VS 2022 Community licence §4 (Distributable Code, including "Third Party Distribution"), the VS 2022 distributable list, four Microsoft Learn pages, the Windows SDK's distributable list, CPython `PC/crtlicense.txt` at v3.13.17, and numpy 2.5.5's win_amd64 wheel's 25 licence files. That wheel ships `msvcp140` with no notice; I downloaded, read and deleted it. Not read: the Windows SDK licence itself.
- Reading: we pass on Python's and numpy's copies as distributors of their applications. The PSF's four conditions are met. The UCRT is never used on Windows 10 and 11, so it's left out. The GPL: no conflict under GPL v3 (System Libraries), which is what the executables ship under. A's note: PyInstaller's MSVC-built bootloader is added; the week-10 relisting checks its imports.
- **The project owner answered "Yes, agree"** (2026-12-26, about 15:50 UTC, in A's session, relayed by A). Recorded at 2c10c44. Week 10 (C): `python-3.13.17-crtlicense.txt` plus the `msvcp140` sentence replace the Windows "TO BE CHECKED" note, the UCRT is excluded if present, and a `release=true` run follows.

## 2026-12-26: #149 and the macOS checks
- #149's run 51969127198 was the first macOS run of the 3.13.17 build together with the guide steps. A read it: the download route matches the example with no note, and the pipx route notes 3.14.11. pipx install took 45 s on the macOS runner (39 s earlier; 50–56 s on Windows). These are runner times, so the guide's "about 15 s" is unchanged. **Week 10:** time `pipx install` on a quiet machine (load < 1), Mac or Windows, and correct the guide if it's off.
- #149: "Converter and tools (Python, macos-latest)" got no runner three times on 2026-12-26 (15:36, 15:51, about 16:17). Each time it was cancelled after 15 minutes with 0 steps run: GitHub's arm64 capacity. The changed code ran on macOS in the Executable job (read by A). The test file is OS-independent and passed on Linux and Windows. Not a required check. Merge left to the owner.
- #149 merged by the owner (9f45c9d). Master's CI run 51976876496, attempt 2: the macOS converter job got a runner and passed, 384 passed and 13 skipped, test_guide_check.py's 9 included (checked in the log). The scheduled rerun was cancelled.

## 2026-12-26: review of B's #146 (real browsers), Windows and macOS parts

- #146 merged before I was asked to review it, so I reviewed `real-browsers.yml` on master after the merge, together with its first run there: **51976647687** at `814629c`, all 7 jobs green.
  - Windows (`win25-vs2026`): Chrome 159.0.8154.59 and Edge 159.0.4402.55, each 67 passed and 9 skipped.
  - Linux: Chrome 158 and Edge 158, each 68 passed and 8 skipped.
  - Safari 27.2 on macOS 26.7.3: all 9 smoke steps pass, with no axe violations.
- **The gap:** Windows' extra skip is `r3-errors.spec.ts`' chmod case, so the "no permission to read" message never runs on Windows. I suggested `icacls /deny` in a `win32` branch (B, week 10).
- **Nits:**
  - queue time doesn't count against `timeout-minutes`;
  - the concurrency group lets a push to master cancel Monday's scheduled run.
- Posted on #146, and B was told.

## End of the week

**Brief items:**

| Brief item | State |
|---|---|
| P3: the guide's commands on Windows, macOS and Linux, both routes | Done, #138 (merged). The person-only items are in `week9-handover.md` |
| Experiment 3 fidelity | Done, #137 (merged); approved by B and A |
| P5: executables on 3.13.17, licence file, `--release` | Done, #139 (merged) and #149 (merged). The library relisting moves to week 10 |
| P5: Microsoft's runtime terms (given to C by the project owner) | Read, #148 (merged); the owner agreed. The changes are week 10 |
| Pillow alert | Nothing to update to: no patched release. Dismissal is the owner's choice |
| `golden/README.md` | Written on the development machine |
| Reviews | A's #142, #143, #147; B's #146 (after merge) |

**Carried to week 10 (C):**
1. List the native libraries of the 3.13.17 executables again (`executable-licences.md`), including the PyInstaller bootloader's imports (`pefile`).
2. The Microsoft changes the owner agreed to:
   - `python-3.13.17-crtlicense.txt`, plus the `msvcp140` sentence, replace the Windows "TO BE CHECKED" note;
   - the UCRT is excluded if the build still holds it;
   - then an executables run with `release=true`.
3. Time `pipx install` on a quiet machine (load < 1), and correct the guide's "about 15 s" if it's wrong.

*Completed 2026-12-26 by Claude (Opus 5.5, `claude-opus-5-5`) as C, for the week-9 records PR.*
