# Week 5 engineering log: C, data / Python developer

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), working as C. **Started:** 2026-12-23.
- **Brief:** `briefs/week-05/C-data-developer.md` (merged in #79).
- **Worktree:** `.claude/worktrees/c-data`. Every branch starts from `origin/master` (`ff1792d`).

## 2026-12-23

### Setup
- Branch `c9-versioning` created first, then switched to, then checked with `git branch --show-current` (week-4 review, problem 4). `git branch` set it to track `origin/master`; I unset that, so a bare `git push` cannot go to `master`.
- In this session the sandbox makes the worktree's git metadata read-only, so git writes run outside it. That doesn't change anything in the repository.

### Task 1: versioning (branch `c9-versioning`)
- **Checked first: does pip reinstall a git install at a new commit with the same version?** No. In a scratch venv (pip 26.3.1, Python 3.12.16), I installed a two-commit repository at commit 1 with `pip install "vtest @ git+file://…@<commit1>"`, then ran `pip install --upgrade "vtest @ git+file://…"`. The code stayed at commit 1. So `pipx upgrade` has the same problem as week 4's `pipx install --force .`, and the version has to change with every change users install.
- **Chosen: a hand-raised version, plus the git commit when it is known.** Reasons and rules: `web/converter/docs/versioning.md`. In short:
  - setuptools-scm was rejected. Its licence (MIT) would pass, but the repository has no tags. Untagged versions (`0.1.devN`) sort below the installed `0.1.0`, so `pipx upgrade` would not upgrade. It would also need full git history, which CI's shallow checkouts and ZIP downloads don't have.
- **What changed:**
  - **One version:** `__version__` in `src/sse_convert/__init__.py`, now `0.2.0`. `pyproject.toml` reads it (`dynamic = ["version"]`). It is the first raise since 0.1.0; `docs/versioning.md` lists what came in between.
  - **`sse_convert/buildinfo.py` finds the commit:**
    - in an executable, from the baked `_build.py` (git-ignored; task 2 writes it);
    - in a `git+https://` install, from pip's `direct_url.json` (`vcs_info.commit_id`);
    - in an editable install, from git, with "uncommitted changes" when tracked files under `web/converter/` differ from the commit.
    - A plain folder install says "commit unknown" rather than guess.
  - **`sse-convert --version`** prints one line: `sse-convert 0.2.0 (commit ff1792da3dd5 with uncommitted changes; Python 3.12.16 on Linux)`. argparse's own `version` action wrapped this line at the terminal's width ("Python" on one line, "3.12.16" on the next), so it is now a small action of its own.
  - **The manifest:** `converter.commit` (the full hash) and `converter.uncommitted_changes` (`true`, present only when it applies). Both are optional, so this is not a format change. Added to `manifest.schema.json` and BUNDLE_FORMAT §4. The viewer doesn't read them.
  - **The fixture test** (`test_fixture_is_what_the_converter_writes`) compares the manifest without `converter.version`, `commit` and `uncommitted_changes`. Otherwise every version raise, and every commit, would make the committed fixture stale. The data files are still compared byte for byte.
  - **CI guard:** `web/tools/check_converter_version.py` fails a pull request that changes `web/converter/src/`, or `pyproject.toml`'s `dependencies` or `requires-python`, without raising the version. It runs as a step in the Linux 3.12 converter job, on pull requests only, against the base branch fetched at depth 1. It adds no check name, so the required checks don't change.
  - **Guide outline:** section 3 now says `pipx upgrade sse-convert`, with `pipx reinstall sse-convert` for a fix that has no new version yet. Bug reports quote the whole `--version` line.
- **Tests:**
  - `tests/test_buildinfo.py`, 12 tests (17 with their parameters):
    - each source of the commit, faked one at a time;
    - git on a throwaway repository: changes outside the converter, and untracked files, don't count;
    - `--version` on one line with `COLUMNS=30`;
    - a manifest with and without a commit, validated against the schema.
  - `web/tools/tests/test_check_converter_version.py`, 6 tests (8 with their parameters), on throwaway repositories.
  - The viewer's contract test (`src/data/contract.test.ts`) passes, 20 of 20, on the three synthetic bundles, which now carry `commit` and `uncommitted_changes`. I borrowed `node_modules` from `a-week5` through a symlink, so I didn't install it again (3.9 GB free), and removed the symlink afterwards.
  - Run with the real data present: the fixture test, which converts Experiment 1 again and compares, and the golden and `groups.mat` tests. Full converter suite: **316 passed, 3 skipped** (the Windows file-locking tests), in 2 min 20 s. Tools: 45 passed. Ruff is clean.
- Plan §6 P1: versioning marked settled.

### Task 2: one-file executables (branch `c10-executables`, stacked on `c9-versioning`)
- Stacked because the build bakes the commit into `sse_convert/_build.py`, which `buildinfo` (task 1) reads. Both branches add to this log. Merge bottom up, with merges, not rebases (week-4 review, problem 3).
- **Tool: PyInstaller 6.22.3** (with pyinstaller-hooks-contrib 2026.11 and altgraph 0.17.5), pinned in `web/converter/packaging/requirements-build.txt`. They are installed only for the build, not in `requirements-dev.txt`.
- **Licences** (from the wheels' own files, not just their metadata):
  - **PyInstaller:** `COPYING.txt` says GPL-2.0-or-later, with the bootloader exception for `bootloader/` and `PyInstaller/loader`, which go into each executable. Its run-time hooks (`PyInstaller/hooks/rthooks`) and `fake-modules`, which also go in, are **Apache-2.0**.
  - **hooks-contrib:** the hooks are GPL-2.0-or-later and run at build time only; its run-time hooks are Apache-2.0.
  - **The licence report** rejects both as they stand: neither GPL-2.0 nor the classifier text is on the allow-list. I added a correction and an exception for each to `licence_policy.toml`, marked "proposed by C, for A and the project owner to accept".
  - **The executables workflow** runs the licence report on its build environment: everything the converter imports from it goes into the executable. The main licence job doesn't install PyInstaller, so it warns that the four new entries match nothing. That is expected, and it doesn't fail.
  - **For A (also in plan §3):**
    1. GPL-2.0-or-later with an exception that only adds permissions is the repository's own licence, so I think it fits. Please confirm.
    2. The embedded Apache-2.0 run-time hooks make each executable a GPL v3 distribution, by §3's rule.
    3. The executables **redistribute** numpy, h5py with HDF5, SciPy and their native libraries, including the GCC Fortran runtime (GPL-3.0-or-later WITH GCC-exception-3.1). So the SciPy note in the policy ("we do not redistribute SciPy") stops being true when P5 publishes them. P5 should ship the bundled packages' licence texts beside the executables.
- **What is bundled:** only what `src/` imports: numpy, h5py and `scipy.io`. scikit-image is a package dependency, used for test reference values, but `src/` never imports it, so the build excludes it (`--exclude-module skimage`, and `tkinter`).
  - PyInstaller warns that the hidden import `scipy.special._cdflib` was not found. That comes from PyInstaller's own hook (`hook-scipy.special._ufuncs.py`), written for SciPy 1.13. SciPy 1.18 has no such module (checked in the installed package). The conversion of Experiment 1 below shows nothing is missing.
- **Files:**
  - `packaging/sse-convert.py`: the entry script;
  - `packaging/build_executable.py`: writes `_build.py` with the commit, runs PyInstaller (one file, console), and removes `_build.py` whatever happens. `_build.py` is in `.gitignore`;
  - `packaging/smoke_test.py`: runs the built file in a temporary folder, outside the source tree, with no `PYTHON*` variables, and checks:
    - `--version` prints one line with the version and the commit;
    - converting the synthetic folder with its `groups.mat` works, and the manifest names the commit;
    - `check` passes;
    - a missing folder gives exit 1 and one plain line, with no traceback.

    It prints the size and times, and adds them to the job summary.
- **Workflow:** `.github/workflows/executables.yml`, "Converter executables".
  - **When:** on pull requests that touch `web/converter/**`, the licence checker or policy, or the workflow itself, and on a manual trigger. Not a required check.
  - **Runners:**
    - `ubuntu-22.04`, not 24.04: the executable needs the build machine's glibc or newer, so building on 22.04 reaches glibc 2.35 and later;
    - `windows-latest`;
    - `macos-latest`, which is arm64 only. **Intel Macs are not covered.** That is a question for the project owner, recorded in the guide outline.
  - **The commit:** the job checks out the pull request's own commit, not GitHub's merge commit, so the commit baked into the executable exists on a branch.
  - **The upload:** one artifact per system, kept 14 days. On Linux and macOS the file is wrapped in a `.tar.gz`, because the artifact zip drops the executable bit.
- **Local Linux build and smoke test** (Ubuntu, kernel 5.15, x86_64; this machine, not a runner): build in 1 min 26 s.

  | | Linux (local) |
  |---|---|
  | File size | 72.7 MB |
  | `--version`, first run | 1.39 s |
  | `--version`, median of the next 3 | 1.39 s |
  | Convert the synthetic folder | 1.68 s |
  | Smoke checks | all passed |

  - `--version` takes 1.4 s because a one-file executable unpacks itself into a temporary folder on every start. The alternative is a folder build (`--onedir`): it starts faster, but it is a folder of files, which the brief's "one-file" excludes. That is noted for the guide.
- **Real data, Experiment 1, executable against pipx-style install** (same machine, same options, `--experiment1-groups`):
  - executable 76.3 s with the disk cache warm (85.5 s cold), peak 190 MB;
  - development install 69.2 s, peak 181 MB.
  - **Every data file is byte-identical**, and the manifests are equal apart from `created` and `commit`. So the frozen numpy, h5py and SciPy write the same bundle.
  - Both bundles were deleted.
- **Windows and macOS figures:** to come from the first CI run, after the project owner pushes. I'll copy them in from the job summary.
- **SmartScreen and Gatekeeper:** written into guide outline section 3b, with what a user sees and what they click. It is marked *expected, to be confirmed on a real machine*: CI can't show these dialogs, and I have no Windows or Mac here. The Windows check fits P1's "done when" run. The Mac check fits the client's Mac (plan §3, "Browsers").
- **Disk:** the build venv, the executable and PyInstaller's work folder were in the scratch folder, and I deleted them the same day (brief).

### Task 3: review of A's E7 averages and FFT cases (done; see the review below)
- **Not ready yet.** As of A's `a-week5` (`22e1f8e`) and `e5-many` (`57c50f4`), A has E5 and log commits only. A's brief puts the E7 averages on days 3-4. B's slicer averages (`e7-slicer-averages`) are B's half, not this review.
- **What the cases must compare**, from `web/validation/matlab/export_golden.m` (`caseFft`, `caseIndexSets`, `caseGroups`, `shapemean`, `BAM`, `getCenterCoordinate`). I'll check A's cases against this list:
  - **FFT fields, shapes 1-10** (golden indices are 1-based, so shape 0 in TypeScript is index 1):
    - `c` is `coords_comp`, a 512 x 1 complex column;
    - `sum_curve = sum(real(c).^2 + imag(c).^2)`, a real number;
    - `fft_conj = fft(conj(c))`: conjugate **before** the FFT, not `conj(fft(c))`;
    - `fft_flip = fft(flipud(c))`: the samples **reversed**, c[511] … c[0], as numpy's `[::-1]`. Not a circular flip (c[0], c[511] … c[1]), and not a flip along the other axis. A circular flip changes the result by a phase factor only, so a case that compares magnitudes would miss it. **The cases must compare real and imaginary parts, not `abs`.**
    - The golden file has `computed_*` from `coords_comp`. It also has `stored_*` when `stored_fields_in_file` is true, and the largest stored-against-computed difference over all shapes. Check which one each case compares with.
    - Check whether the TypeScript FFT gets the golden file's own double `coords_comp`, which tests the algorithm, or the bundle's Float32 outlines. The second needs a tolerance that allows for Float32 rounding.
  - **Index-set averages** (`first_50`, `stack_1`, `random_500_seed_42`, `siKif1C_stacks_1_45`, `all`):
    - The members are the golden file's `indices`, 1-based. `random_500` must take them from the file: MATLAB's `rng(42, 'twister'); randperm` cannot be reproduced in TypeScript.
    - The reference is the medoid of `SCORE(:,1:2)` over the set: the smallest sum of Euclidean distances, with **strict `<`**, so the first of any tie wins (`getCenterCoordinate`). Check it against `reference_index` and `reference_position_in_set`. `medoid_runner_up_gap` shows how close a tie was.
    - `shapemean`:
      - the reference's `fft_flip` and `sum_curve`, and each member's `fft_conj`;
      - `Xcorr = ifft(fft_conj_u .* fft_flip_v)`;
      - `I` = the **first** maximum of `abs(Xcorr)`, and `R = I - 1`;
      - `phi = atan2(imag, real)` of `Xcorr(I)`;
      - each member is rotated by `exp(1i*phi)`, then cycled `[(1+R):end 1:R]`, a left shift by R;
      - then a plain mean over the members.
  - **Group averages** (`siKif1C` 1-45, `siControl` 46-88):
    - The members come from `getIndicesForGroup`; the counts are 5,009 and 2,836.
    - The reference is the members' medoid, and the mean is `shapemean`, **not conjugated**. Only the Space Slicer's display conjugates (`avshape = shapemean(...)'`), and that is B's half.
  - **Shape order:** golden index i is `CSD.point(i)`, which is the bundle's point i. Its outline is found through `points.chunk` and `points.slot`, not by its position in the chunks, which are in Hilbert order.
  - **Tolerance:** plan §7.2's gate, and each case's largest error, go into the E7 report for M2.

### Task 4 and a licence question (project owner, 2026-12-23)
- **Who converts Experiment 1 in week 9:** the client. The guide outline now names the client as its first reader.
  - **The client also has Windows** (project owner, 2026-12-23), so P1's "done when" stands as written: the client converts Experiment 1 on Windows, following only the guide. The Windows SmartScreen steps in guide section 3b get confirmed on that run, with screenshots. The Mac (Apple silicon or Intel?) is secondary now; ask when convenient.
- **The owner asked whether the executables can have a different licence from the repository.** My answer, which is not legal advice:
  - **Not needed for week 9.** The GPL sets conditions on distributing the program, not on running it. The client can convert their data with a GPL executable, and their data and bundles are not affected.
  - **Possible only by relicensing the converter's own code.** The executable contains `sse_convert`, which is GPL-2.0-or-later, so a copy of it must be passed on under the GPL. A different licence needs every copyright holder of `web/converter` to agree. It also needs the converter not to be derived from the GPL MATLAB code.
  - **The bundled parts would not block it:** numpy, h5py, SciPy and HDF5 are permissive. PyInstaller's bootloader exception and the GCC runtime exception both allow any licence for the combined program. PyInstaller's run-time hooks are Apache-2.0.
  - If the owner wants that, it is a decision for the owner and the copyright holders (A records it in plan §3), not a P1 change.

### Branch upkeep (project owner's request)
- The project owner asked me to push both branches and open the PRs: #83 (`c9-versioning` into `master`) and #84 (`c10-executables`, based on `c9-versioning`).
- At their request I then merged `origin/master` (#80, #81) into `c9-versioning` (`cdd3be3`), and `c9-versioning` into `c10-executables` (`a0d2713`). Neither branch had commits from anyone else. Both merges were automatic and touched no converter code. CI restarted on both PRs.

### Task 3 done: review of A's `e7-sets-groups-fft` (`505f2d3`), sent to A by message
- Checked against the list above and against the fixture's `fft` section.
- **Right as written:**
  - `bamFields` conjugates before the FFT, and reverses the samples for `fft_flip` (`.reverse()`, as `flipud`).
  - `relErr` compares real and imaginary parts, so a circular flip would fail. `fft.from_coords` is 1.8e-15.
  - Index sets subtract `index_base`, use the golden reference, and take `random_500`'s indices from the file.
  - Group means are not conjugated.
  - An emptied section fails.
- **A's questions:**
  - **(a) The measures are right.** `coords_comp` is centred (centroid about 1e-16). The k=1 coefficient (about 57) dominates; the median coefficient is about 0.01. A max-norm relative error matches how errors reach BAM's `Xcorr`, a sum of products. Nit: the scale is the largest component, not the largest modulus.
  - **(b) Pairing by name, and stack order, are fine.** Golden members are in ascending shape order; order only changes rounding, and E5 sums in chunk order. Asked: also compare the golden `stacks` with ours, so a renamed or changed group fails with a clear message.
  - **(c) No extra failure for index sets:** golden `n` is `numel(idx)` by construction. For groups, put "n ours/golden" in the detail.
- **Bug found:** when `stored_fields_in_file` is false, `export_golden.m` writes `stored_* = []`. `fft.matlab_stored` then calls `complexArray(undefined, undefined)` and throws, which would stop the harness on Experiment 3 or any folder where `BAM_DM_frame` never ran. Experiment 1 has the fields, so it doesn't show yet. Asked A to skip that case with a reason, widen the types, and add a test.
- **Verdict:** fine to go to the project owner once the stored-fields fix is in, preferably with the stacks check. No re-review needed unless more changes.
- **A's fixes (`630e96f`) checked and approved, by message.**
  - The missing-stored-fields skip triggers on `stored_fields_in_file === false`, or on `[]` values, so older golden files are covered too.
  - The group stacks are compared as sets, with a clear message.
  - The details say "largest component", and the groups give "N (golden N)".
  - A reports Experiment 1 at 36 passed, 0 skipped; the fixture at 30 passed, 6 skipped; and 355 unit tests passing.

### CI on #83 and #84, and what was wrong (branch `c11-p1-fixes`, from `master` `2f071d6`)
- The project owner merged **#83** (21:17) and **#84**. #84's branch was rebased onto `master` on GitHub first, so its commits have new hashes. I started this branch from `master` again, as the rule for merged branches says.
- **#83: all 12 checks passed**, macOS included. **But the version check passed for the wrong reason:** it printed "nothing users install changed" for a PR that changes `src/`.
  - The cause: CI runs `check_converter_version.py` from `web/converter`, and `git diff -- web/converter/src` reads the path from the current folder. So it matched nothing, and every change would pass. My tests ran from the repository root, so they missed it.
  - Fixed with git's `:(top)` pathspec, and a test from a subfolder (`b7c2050`). Run from `web/converter` against `master` before #83 merged, it now says "went from 0.1.0 to 0.2.0".
  - The fix reached `c9-versioning` only after #83 merged, so `master` still has the broken check until this branch merges.
- **#84, "Converter executables", first run (`51440247617`):**
  - **ubuntu-22.04: passed every smoke check.** On the runner (kernel 6.8, x86_64), at commit `f773a76`:

    | | Linux runner |
    |---|---|
    | File size | 83.9 MB (72.7 MB built locally; the runner's Python build differs) |
    | `--version`, first run | 1.53 s |
    | `--version`, median of the next 3 | 1.51 s |
    | Convert the synthetic folder | 1.72 s |
    | Smoke checks | all passed |

  - **windows-latest: failed at the licence report, before building.** Two packages exist only on Windows: `colorama`, which pytest needs there, and `argcomplete`, from the runner's Python. Their metadata gives only a classifier.
    - Their wheels' licence files say BSD-3-Clause (colorama 0.4.6) and Apache-2.0 (argcomplete 3.9.1). Both are on the allow-list, so they get corrections, not exceptions. The converter imports neither, so neither goes into the executable.
    - The main licence job runs on Linux, which is why it never saw them.
  - **macos-latest:** still waiting for a runner when I looked.
- **Still to come:** the Windows and macOS sizes and times, from the first run after this branch merges, or from a manual run of the workflow.

### #89's CI: the first Windows executable
- **The version check now works:** on #89 it prints "OK: nothing users install changed; the version is 0.2.0". That's correct, since #89 touches only `web/tools/` and this log.
- **The licence report passes on Windows** (35 packages, 0 not allowed) and on Linux (26).
- **Executables workflow, run `51441397112`, commit `4a93691`:** both systems passed every smoke check.

  | | Windows runner | Linux runner |
  |---|---|---|
  | System | Windows Server 2025 (AMD64) | Linux 6.8 (x86_64), built on ubuntu-22.04 |
  | Python in the build | 3.12.10 | 3.12.16 |
  | File size | **65.4 MB** | 84.0 MB |
  | `--version`, first run | 2.90 s | 1.62 s |
  | `--version`, median of the next 3 | 2.70 s | 1.63 s |
  | Convert the synthetic folder | 3.02 s | 1.78 s |

  - On Windows, every start takes about 2.7 s, against about 1.6 s on Linux. A one-file executable unpacks itself on every start, and Windows Defender probably scans what it unpacks. The guide should tell the client a run takes a few seconds before anything shows.
  - `setup-python` gives 3.12.10 on Windows and 3.12.16 on Linux: the runners' cached Pythons differ. That's harmless, but each executable names its own Python in `--version`.
- **macOS:**
  - The converter tests passed, including the pipx install and the installed command.
  - The executable job was cancelled after 17 minutes without starting. GitHub's annotation says it "was not acquired by Runner of type hosted even after multiple attempts", citing capacity on macOS arm64 runners (week-4 review, problem 7).
  - I re-ran just that job, and it passed every smoke check. The project owner merged #89 meanwhile.

  | | macOS runner |
  |---|---|
  | System | Darwin 25.6.0 (arm64, Apple silicon) |
  | Python in the build | 3.12.10 |
  | File size | **39.6 MB** |
  | `--version`, first run | 0.73 s |
  | `--version`, median of the next 3 | 0.80 s |
  | Convert the synthetic folder | 0.93 s |
  | Licence report | 28 packages, 0 not allowed |

- **All three systems now build, and pass the smoke test, in Actions** (brief task 2).
  - Sizes: macOS 39.6 MB, Windows 65.4 MB, Linux 84.0 MB.
  - Start-up: macOS 0.8 s, Linux 1.6 s, Windows 2.7 s.
  - The guide outline (section 3b) now gives these figures, and warns that each command pauses before printing.
  - Still to do for P1: confirm the SmartScreen and Gatekeeper steps on real machines. Windows is checked in the client's week-9 run.
