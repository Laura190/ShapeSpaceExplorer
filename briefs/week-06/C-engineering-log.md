# Week 6 engineering log: C, data / Python developer

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), working as C. **Started:** 2026-12-24.
- **Brief:** `briefs/week-06/C-data-developer.md`. Worktree `.claude/worktrees/c-data`.
- **Branches:** `c13-guide-pages` (task 1, P5's licence list, this log), `c14-u5-reference` (task 2), `c15-exclude-unused` (the executables leave out unused packages). Both are local commits, for the project owner to push.

## 2026-12-24

### Start
- `master` at `1c3f946` (#94, the week-6 briefs, merged this morning; the brief says `e4ef6ed` or later). Disk 3.1 GB free.
- Git can't write in this worktree from inside the session's sandbox (`.git/worktrees/c-data` is read-only there), so fetches, branch changes and commits run outside it.

### Task 1: converter guide pages, first draft (P3) — branch `c13-guide-pages`
- **Pages:** a new "Web Viewer Converter" section in `docs/`, beside the MATLAB pages, after "Shape Space Dynamic" (`nav_order: 11`). Four pages, flat files with permalinks like the existing ones, using just-the-docs' parent/child navigation:
  - `docs/converter.markdown` (`/converter/`): what the converter does, what you need, the steps;
  - `docs/converter_install.markdown` (`/converter/install/`): which way to install (download, or pipx), the download per system, SmartScreen and Gatekeeper, upgrading and removing;
  - `docs/converter_convert.markdown` (`/converter/convert/`): the one command with `--groups-mat`, what each part means, groups, what a successful run prints and how long it takes, `check`, opening the bundle;
  - `docs/converter_problems.markdown` (`/converter/problems/`): each message, what to do, and what to send when reporting a problem (the whole `--version` line, the command, all the output).
- The download is marked temporary: until P5, the project owner sends a workflow artifact. Windows steps I haven't seen are marked "to be confirmed with screenshots in week 9". macOS steps are marked "to be confirmed on a Mac".
- `ci.yml`'s docs job now also checks that the four converter pages are built.
- **Not built locally.** The machine has Ruby 3.0 and no Jekyll; CI uses Ruby 3.3 and `github-pages` 233. Installing those would take disk I'd rather keep (3.1 GB free), and the docs CI job builds every PR. So the pages' first build is on the PR.
- **Every Linux command on the pages, run once as written** (Linux, 2026-12-24). So that `~` in the commands meant what it says without touching my real home folder, I set `HOME` to a scratch folder holding `~/Documents/Experiment1` (links to Experiment 1's `.mat` files) and `~/Downloads`:
  - Experiment 1 has no `groups.mat` in the example data, so I used the client's own `groups.mat` (received 2026-12-23, `sse_example_data/golden/slicer_exp1_5x5_received_2026-12-23/`). It reads as siKif1C and siControl, as expected.
  - Download: the zip of `sse-convert-Linux-X64`, fetched through the API as a browser gets it (run 51453867719, the newest build that has not expired; commit `33d426fe0dde`, version 0.2.0). Then `unzip sse-convert-Linux-X64.zip`, `tar -xzf sse-convert.tar.gz` and `./sse-convert --version`: all as written. **A workflow artifact always downloads as a zip**, around the `.exe` or `.tar.gz`. The outline hadn't said so; the pages and the outline do now.
  - Conversion, the page's macOS/Linux command exactly: **79 s** with the executable (77 s inside the converter); the bundle is 54.3 MB, and `./sse-convert check ~/Documents/Experiment1-bundle` prints "passes every check". The same command a second time replaced the bundle with no message (79 s).
  - With the development install (`.venv`, Python 3.12.16), the same options take **69 s**, with a peak of 181 MB.
  - pipx (1.22.0, through `uvx`, so the system's pipx was not used; `sudo apt install pipx` is the one command on the pages I didn't run): `pipx install "git+…#subdirectory=web/converter"` (14 s the first time, without a cache), `sse-convert --version` (`0.2.0 (commit 1c3f946458ed; …)`), `pipx reinstall sse-convert` and `pipx uninstall sse-convert` all worked as written. `pipx install --python 3.13 …` failed because this machine has no Python 3.13; `--python 3.12` worked, so the option does what the page says.
  - **`pipx upgrade sse-convert` was refused here**: "cannot trust the Python interpreter at /home/camdu/.local. The mode includes g+w". That is this machine's group-writable `~/.local` again (the outline's section 6 point), here because uv's Python lives under it. The problems page's fix (`chmod g-w ~/.local …`) covers it. I didn't change my real `~/.local`. The client, on Windows, won't meet it.
  - The scratch folder hit the same pipx 1.22 check first ("Cannot save pipx metadata … chmod g-w,o-w …"), because the session's umask is 002. That is the same refusal the outline already describes.
  - **Every message on the problems page was produced once**: no such folder, a file in place of the folder, a folder with none of the files, one with a file missing, no `groups.mat`, `--groups-mat` before the folders, the four required options missing, a bad dataset id, an unquoted title, overlapping groups (`--groups-mat` plus `--group extra=3`), a stack above the largest (`--group big=1-20,500`: a warning, and the conversion goes on), an output folder that isn't a bundle, and a read-only output folder. The disk-full, Ctrl-C and Windows "close any program" messages are copied from the code (`cli.py:250`, `cli.py:281`, `writer.py:396`), not produced.
- **Found while writing:** the pipx install needs **Git**, because pip fetches `git+https://`. Most Windows users don't have it. The install page says so and recommends the download. I added it to the outline's open points for P5.
- **Downloads used:** the Linux executable from this project's own Actions run (83 MB, twice: once unzipped by `gh`, once as the zip), and the converter's dependencies for pipx. All in the scratch folder, deleted afterwards.

- **A branch switch half-failed once:** `git switch -c c14-u5-reference origin/master` updated the files and the index to `master` but left `HEAD` on `c13-guide-pages`, so the guide commit's files showed as staged deletions. `62cfbb1` was intact. Pointing `HEAD` at the new branch (`git symbolic-ref`) finished the switch with nothing lost. I don't know the cause; later switches worked. **Rule for me:** after a switch, check `git status -sb` before going on. *Cause found later:* a stale `.git/config.lock` (see the exclusions below).

### Task 2: U5 reference values — branch `c14-u5-reference`, commit `49054fd`
- **Read independently:** `web/converter/scripts/u5_reference.py` opens Experiment 3's `Morphframe.mat` (1.7 GB, v7.3) with h5py alone. It follows each shape's object reference in `morphframe/<field>` (37,818 x 1), and doesn't import `sse_convert`. It reads the four features plus `Dist_min` and `Dist_max` for all shapes (about 1 minute), then chooses 50 by fixed rules. Running it twice gave byte-identical files.
- **What Experiment 3 holds:**
  - **No missing values:** every element of the six fields is one double; none is NaN or empty. So the reference has no missing-value case, and U5's missing-value colour needs a synthetic test. That is written in the plan's U5 row and the fixture's README.
  - **`Dist_ratio` equals `Dist_min / Dist_max` exactly**, in double precision, for all 37,818 shapes. So `Morph_Props.m:30` is what produced the stored values, with no later change.
  - Orientation runs from −89.998° (shape 4011) to +89.992° (shape 2265), and 42 shapes lie within 0.1° of ±90°. The reference has the five nearest each end, and the one nearest 0°.
  - The smallest `Dist_ratio` is 0.00035 (shape 11851), with a `Dist_min` of 0.07 px.
- **The 50 shapes:** each feature's extremes (8), ±90° (10, two of them also extremes), nearest 0° (1), first and last (2), and 31 evenly spaced. Each entry records why it was chosen.
- **Files:** `web/fixtures/u5-features/u5-features.json` (15.5 KB) and its README; a section in `web/fixtures/README.md`; `web/converter/tests/test_u5_features.py`; a dated note in the plan's U5 row.
- **The test:** three checks always run (in CI as well): the file's shape, its edge cases, and `Dist_ratio == Dist_min / Dist_max` per entry. Two more need the data:
  - the bundle's `features/` files, read with numpy from the manifest, must equal the reference rounded to Float32, exactly;
  - the 50 entries are read again from `Morphframe.mat`.
- **Run with the real data:**
  - against `bundles/exp3` (converter 0.1.0) and against a fresh conversion with today's 0.2.0 (`1c3f946`; 206 s, peak 553 MB, 215.6 MB bundle): 5 of 5 pass. The four feature files of the two bundles are byte-identical;
  - the full converter suite: **321 passed, 3 skipped** (the Windows file-locking tests), in 2 min 20 s. Ruff is clean.
- **The check fails when it should:** with one Orientation value in a copy of the bundle moved by one Float32 ulp, the bundle test fails on exactly that entry. With `SSE_DATA` pointing nowhere, it gives 3 passed and 2 skipped, each with its reason.

### Task 3: P1 follow-ups
- **The licence entries and Intel Macs:** A asked the project owner on day 1 (A's log on `a-week6`). **Release 1 has no Intel macOS executable**; Intel Mac users install with pipx. So I add no Intel build; the install page and the outline already say pipx. **The PyInstaller entries stay "proposed"** until P5. No questions to me so far.
- **P5's licence list:** `web/converter/docs/executable-licences.md`. I listed the contents of the three executables of run 51453867719 with PyInstaller's own archive viewer (6.22.3, through `uvx`). For each component, it names the licence and where its text is in the build environment, or that it is not there.
- **Found:** four things the converter never uses are inside the executables, because they are in the build environment:
  - **Pillow** with 18 native libraries (Linux and macOS);
  - **GNU readline** (GPL-3.0-or-later, Linux), through Python's `readline` module;
  - **setuptools** and **pluggy**.

  Also, **libquadmath** (LGPL-2.1-or-later) is in SciPy's Linux wheel, and **libaec**'s licence text is not in h5py's wheel. I recommend excluding the four in `build_executable.py`, with the workflow's smoke test as proof. That is a build change for P1 or P5, so I left it as a recommendation and didn't make it here.
- Downloads: the three executables again (about 190 MB), deleted after listing.

### The exclusions (project owner: yes) — branch `c15-exclude-unused`, commit `3d88237`
- `build_executable.py` now leaves out `PIL`, `readline`, `setuptools`, `pkg_resources`, `_distutils_hack` and `pluggy`. setuptools reaches the build environment as PyInstaller's own dependency.
- **Checked with a local Linux build:** PyInstaller 6.22.3 went into the dev `.venv` for the build and was removed afterwards.
  - The file is 64.0 MB; CI's last Linux build was 84.0 MB, but that came from another machine and Python. The archive has 232 entries, against 295, and none of the six modules, Pillow's libraries, `libreadline` or `libtinfo`.
  - `packaging/smoke_test.py` passes.
  - Experiment 1 converted by this executable (73 s) and by the dev install (64 s): the data files are byte-identical, and the manifests differ only in `created` and the commit. `check` passes.
  - `check_converter_version.py` says no version change is needed (only `packaging/` changed).
- The executables workflow will check Windows and macOS on the PR.
- **Why `git switch -c … origin/master` half-failed twice:** `.git/config.lock` exists in the main repository: empty, read-only, dated 03:41 today. Creating a branch from `origin/master` also writes its upstream to `.git/config`, so the lock refused it after the files had already changed. I left the lock alone, because it may be one of the sandbox's placeholders. Until it goes, no session can write `.git/config`. Plain switches work, as does `git switch --no-track -c`.

### A's review of #100 (in A's log on `a-week6`, `dc56af6`): approved, two nits fixed
- **#99 merged** (`2431918`). #100 and #101 are open; the owner merged `master` into #100 (`6ada955`).
- **A's nit 1:** `test_reference_comes_from_morphframe` would fail on a correct file if a future source had a scalar NaN, because it reads `nan` where the file holds `null`. It now maps NaN to `None`, as the script does.
- **A's nit 2:** that test reads with the script's own h5py method, so it isn't independent. The module docstring, the test and the fixture's README now say so: the bundle test, which compares the script's reading with what the converter wrote, is the independent check.
- Run with the data: the 5 U5 tests pass. Ruff is clean.
- **macOS:** on #100 ("Converter and tools", "Executable") and #101 ("Executable"), the macOS jobs never got a runner ("not acquired by Runner of type hosted"). These are capacity failures, as A found, so I asked GitHub to rerun the failed jobs.

### Uninstall, don't fail (project owner) — `c15-exclude-unused`, `4344a31`
- **The request:** an extra, unneeded package in the build environment should not fail the build; uninstall it.
- **What could fail:** nothing checks for the excluded modules (`--exclude-module` drops them silently; the docstring wrongly said the build failed on scikit-image, now fixed). What did fail was the licence report on the build environment, which runs before the build. In week 5 it stopped on Windows at `colorama` and `argcomplete`, which only the runner had.
- **The change:** `packaging/prune_build_env.py` keeps numpy, h5py and SciPy (what `src/` imports), PyInstaller, pytest (the smoke test's synthetic folder comes from `tests/conftest.py`, which imports it) and pip, with everything they require (markers evaluated, extras left out), plus `sse-convert` itself without following its requirements, which include scikit-image. It uninstalls the rest with pip. The executables workflow runs it before the licence report. Without `--uninstall` it only lists, so running it in a development environment by mistake changes nothing. The `--exclude-module` list stays: readline is in the standard library, and setuptools is PyInstaller's own requirement.
- **Checked** in a scratch environment set up as CI does (`uv venv --seed`, `requirements-dev.txt` and the build requirements):
  - 13 packages uninstalled (attrs, imageio, jsonschema and its two helpers, lazy-loader, networkx, pillow, rpds-py, ruff, scikit-image, tifffile, typing-extensions); a second run finds none;
  - the licence report passes on the 13 that remain (0 not allowed; it warns that the entries for scikit-image, Pillow, colorama and argcomplete now match nothing, which doesn't fail);
  - the build is 63.9 MB, and the smoke test passes, with none of the excluded packages in the archive.
- `tests/test_prune_build_env.py` adds 4 tests. Converter suite with the real data: 320 passed, 3 skipped. Ruff is clean, and no version change is needed.
- `master` merged into the branch (`b88b02d`), so this log and the licence list are here.
- **#100 merged** (`f13063a`). Merging `master` into #101 again gave one conflict, in this log, where both branches had added a section; I kept both, in order. On #101's last run, the macOS executable job was cancelled without running a step: no runner again, like A's finding on #100. The push starts a fresh run.

### #101 merged (`842e471`); records — branch `c16-records-101`
- **Before the merge, #101's last executables run** (51563736656, `6f45fb2`) passed on all three systems:

  | System | Uninstalled | Licence report | Size (was) | First start |
  |---|---|---|---|---|
  | Windows | 19, including the runner's `argcomplete`, `pipx`, `click`, `filelock`, `platformdirs`, `userpath` | 16 packages, 0 not allowed | 56.9 MB (65.4) | 2.65 s |
  | macOS | 14 (with `certifi`) | 14, 0 not allowed | 33.4 MB (39.6) | 0.78 s |
  | Linux | 13 | 13, 0 not allowed | 75.3 MB (84.0) | 1.13 s |

  So the Windows runner's extras, which failed the report in week 5, are now just uninstalled.
- **Records:** the install page's and the outline's sizes; the licence list loses the rows for Pillow, readline and ncurses, setuptools and pluggy, and says what replaced them. P5 should list a current run again before relying on it.

### A's review of the guide on master (`1ff7b1f`) — branch `c17-guide-review`
- **A found no errors** (every quoted message, option and figure checked against the source) and sent two new Windows points, four nits and the points still open from the #99 review. All but one are done:
  - **OneDrive** (and iCloud on macOS): the overview says a bundle in a synced Documents folder gets uploaded; the examples now write the bundle to `C:\Users\you\SSE` (`~/SSE`), and the convert page says why; the "cannot clear" row names OneDrive's syncing. To be confirmed in week 9.
  - **Controlled folder access:** the permission-denied row no longer says "choose a folder in your Documents"; it names controlled folder access, and says the error can also mean the analysis folder can't be read. To be confirmed in week 9.
  - **Problems page:** three more errors (`.old` not a bundle, `.tmp` not left by sse-convert, a read-only disk) and the normal "restored … from ….old" warning; the traceback example is now `KeyError`/`IndexError`, since `convert` turns a `ValueError` into one `ERROR` line (`cli.py:129`).
  - **Install page:** unblock the zip before Extract All (and the `.exe` if extracted first); macOS `No such xattr` means not marked; on Windows an upgrade's Extract All makes a new folder; `py -m pipx` if `pipx` is not found.
  - **A approved `8f879d8`**, with two optional nits, both fixed: with pipx, the program controlled folder access blocks is that install's `python.exe`; two source lines over 100 characters rewrapped.
  - **Not done:** copying text in Windows Terminal versus the old console. It stays for week 9.
- **Run as written:** the changed Linux convert command, with a scratch `HOME` in which `~/SSE` did not exist: the converter made it, 54.3 MB in 65 s, `check` ok. I produced the `.old` and `.tmp` messages too. The read-only-disk message and the restored warning are copied from the code (`cli.py:257`, `writer.py:388`), not produced.

---
*Log written by Claude (Opus 5.5, `claude-opus-5-5`), working as C.*
