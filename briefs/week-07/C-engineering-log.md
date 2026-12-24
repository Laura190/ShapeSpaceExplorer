# Week 7 engineering log: C, data / Python developer

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), working as C. **Started:** 2026-12-24.
- **Brief:** `briefs/week-07/C-data-developer.md`. Branches: `c18-archive-check` (task 2, this log).

## Day 1, 2026-12-24

### Start
- **#106 (guide fixes) was already merged** (2026-12-24 14:14), with no review comments left to answer. There were no open PRs, so A's CI change and U5 were not up for review yet.
- Worked in `.claude/worktrees/c-data`, on `c18-archive-check` from `origin/master` `5c74bc6`. As week 6's problem 4 says, `git switch -c` and pushes ran outside the sandbox.
- PyInstaller 6.22.3 (the pin) went into the dev `.venv` for local builds, with `uv pip` (this `.venv` has no pip). `UV_CACHE_DIR` had to point to `$TMPDIR`, because `~/.cache/uv` is read-only in the sandbox.

### Task 2: the build fails if an excluded module comes back
- **Change:** `packaging/build_executable.py`:
  - **After building**, it lists the archive with PyInstaller's `CArchiveReader`. That covers the outer entries (native libraries, extension modules, data), each module in the embedded `PYZ`, and each file in `base_library.zip`.
  - It **exits 1** and prints every entry that belongs to `FORBIDDEN`.
  - `FORBIDDEN` is `EXCLUDED` (`PIL`, `readline`, `setuptools`, `pkg_resources`, `_distutils_hack`, `pluggy`), plus `skimage`, `scikit_image`, `tkinter`, `_tkinter`, `pillow` (for `pillow.libs` and its dist-info), `libreadline` and `libtinfo`.
  - An entry matches when any part of its path (split at `/` and `\`) is one of those names, or starts with one followed by `.` or `-`, ignoring case. A dotted module name counts as one part, so `scipy.io.readline` would not match, and neither does `pilot`.
  - `EXCLUDED` is part of `FORBIDDEN`, so a new exclusion is checked without a second list to keep up to date (a test holds this).
  - `--check-only EXE` checks an executable that is already built, such as a downloaded artifact, without building.
  - The module docstring now lists what a build does, in order, and the check is part of that list.
- **No workflow change:** the Build step runs `build_executable.py`, so the check runs on all three systems, and a failure stops the job before the upload.
- **Tests:** `tests/test_build_executable.py`, 25 tests that need no PyInstaller. They check the matching on entry names from each system and on near-misses, `check_archive`'s exit code and message, and `--check-only`. One more test reads a real executable when `SSE_EXECUTABLE` is set (it passed on the local build below).
- **Local Linux build, unchanged exclusions:** 64.0 MB, 1735 archive entries checked, nothing forbidden, exit 0.
- **Made to fail on purpose, twice** (as in the week-5 review, problem 3), with real builds. Each time one module was taken out of `EXCLUDED` and `FORBIDDEN` was left as it was:
  - **without `readline`:** 64.3 MB, **exit 1**, one entry: `python3.12/lib-dynload/readline.cpython-312-x86_64-linux-gnu.so`. This machine's Python links readline statically, so no `libreadline` appeared. CI's runners had `libreadline` and `libtinfo` in week 6;
  - **without `PIL`:** 71.3 MB, **exit 1**, 104 entries: 79 `PIL.*` modules, 5 `PIL/*.so` extension modules and Pillow's 18 native libraries in `pillow.libs/`. The local `.venv` still has Pillow, as the dev environment does; CI uninstalls it first.
  - Both builds were deleted afterwards.
- **Found on the way: pytest is in the executable.** The Linux build carries `pytest`, `_pytest`, `pygments`, `iniconfig`, `packaging` and `py`: 438 of the PYZ's 1351 modules.
  - PyInstaller's cross-reference shows how it gets in: through `scipy._lib._array_api`, `scipy._lib._testutils` and `scipy._external.array_api_extra.testing`. `packaging` comes in through `_pytest`.
  - SciPy imports pytest only **inside functions** (for example `_array_api.py` line 217), which the converter never calls. So leaving pytest out should be safe at run time. It can't be uninstalled from the build environment, because `smoke_test.py` uses it.
  - `docs/executable-licences.md` doesn't list these packages. I added a note there: pytest (MIT), Pygments (BSD-2-Clause), iniconfig (MIT) and packaging (Apache-2.0 OR BSD-2-Clause) belong in the table until they are left out.
  - **Proposed to the project owner:** exclude `pytest`, `_pytest`, `pygments`, `iniconfig` and `py`, and add them to `FORBIDDEN`. That needs a smoke test and a conversion of Experiment 1 with the executable, as for #101.
- **Checks:** with `SSE_EXAMPLE_DATA` set, the converter tests give **349 passed, 4 skipped** (3 Windows-only, and the `SSE_EXECUTABLE` test). Ruff check and format are clean. `check_converter_version.py origin/master` says no version change is needed: only `packaging/`, `tests/` and `docs/` changed.
