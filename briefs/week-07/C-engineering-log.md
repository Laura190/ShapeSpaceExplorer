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

### #111 on GitHub: the check runs on all three systems
- **PR #111** (`c18-archive-check`). All 15 checks passed on the first run, macOS included (it got a runner at once).
- The "Converter executables" run 51628775830 shows the check after each build. None of the forbidden entries were found:

  | System | Size | Entries checked |
  |---|---|---|
  | Windows | 56.9 MB | 1744 |
  | macOS | 33.4 MB | 1729 |
  | Linux | 75.3 MB | 1742 |

  The sizes are the same as #101's.

### Task 1: the week-9 hand-over: PR #114 (`c19-week9-handover`)
- **The project owner chose** (2026-12-24, asked by me) the **university file share**. A GitHub pre-release and the workflow artifact itself were not chosen. The client converts on **day 5 of week 9**, so the fresh executables run is on day 4.
- `web/converter/docs/week9-handover.md` holds the three options and what each commits us to, the day-4 build, what to send, what to ask back, and what counts as done. Plan P1 records the decision. The guide's address is the fork's Pages site, `https://laura190.github.io/ShapeSpaceExplorer/converter/`: it answered 200, and the upstream site has no converter pages yet (404).
- This log is created in #111, so #114 carries no log change; this entry rides in #111.

### Executables: no builds for a Markdown-only change (in #111)
- #114 changes one Markdown file under `web/converter/docs/`, and it built all three executables, because `executables.yml`'s `web/converter/**` filter has no exception for Markdown.
- Fixed: `"!web/converter/**/*.md"` follows that pattern, so such a PR builds nothing. A PR that also changes anything else still builds.

### Review of A's CI change, #109 (merged before I read it; converter side)
Checked against the brief:
- **The macOS converter job runs whenever `web/converter/` changes: yes.** The `changes` job keeps macOS when a path matches `^(web/converter/|\.github/workflows/ci\.yml$)`. #111 got it.
- **A converter PR still gets the Windows job and the Python 3.14 job: yes.** `windows-latest` is in both lists. The 3.14 entry comes from `include`, and an include whose `python` differs from the base value becomes a new combination. #111 and #114 both got it.
- **Safe when it breaks: yes.** An empty `python-os` falls back to all three systems, and an empty `code` counts as code.

Two points to fix, and one note:
1. **A Markdown-only converter PR still asks for a macOS runner.** On #114, `code` was false, but the converter path matched, so the matrix kept macOS. The job then waited in the macOS queue only to skip every step. Week 6's review problem 5 is exactly that queue. Suggestion: test the path only when `code=true`, for example by setting `os` to the two-system list whenever `code=false`.
2. **`docs/*.markdown` counts as code.** The guide's pages end in `.markdown`, not `.md`, so a PR that changes only the guide runs everything. Week 6's review included `docs/` pages in what should skip. Suggestion: `grep -qvE '\.(md|markdown)$'`.
3. *Note, no change needed:* the converter tests also read `web/schema/` and `web/fixtures/` (`parents[2]` in `test_writer.py`, `test_buildinfo.py`, `test_fixture.py` and `test_u5_features.py`). A PR that changes only those gets no macOS job. That's acceptable: those files are platform-neutral JSON, and Linux and Windows still run the tests.
- Posted on #109 as a comment (#109 is merged, so it's for A's follow-up).

### Review of A's U5, #113 (head `cf026b8`): no blocking points; comment on the PR
- **It reads `features/` as BUNDLE_FORMAT §8 says.**
  - Names come from the manifest, never hard-coded.
  - An item is offered only with an `f32` file of shape `[counts.shapes]`, at the manifest's path.
  - NaN means missing, and it's left out of the percentiles.
  - `period` gives the cyclic map.
- **The comparison is fair, and it's the same rounding.**
  - The converter casts float64 with `astype(np.float32)` (`writer.py:706`).
  - `Math.fround` and numpy both round to nearest, ties to even. I checked all 300 reference values in Node against numpy: **0 differ**. The tie `1 + 2⁻²⁴` goes to 1.0 in both.
  - The JSON's doubles are Python's shortest round-trip form, so `JSON.parse` gets the same double.
  - The test uses exact `toBe`, so a truncating converter would fail.
  - The reference's limit (the same file read with the same library, h5py) is the one already recorded on #100.
  - I read the code but didn't rerun A's Experiment 3 test.
- **Small points sent to A:**
  1. The manifest's `min` and `max` are unused, though §8 says they set the scale before the column loads. Either use them, or change §8 to "may".
  2. The item's `missing` isn't compared with the counted NaNs.
  3. The column is read in the machine's byte order, an assumption `outline-cache.ts` documents and `features.ts` doesn't.
  4. I first said my fixture's wording named only four features. That was wrong: the README already says six values per shape. I corrected the comment.

### pytest left out of the executables (project owner: yes, 2026-12-24) — in #111
- `EXCLUDED` gains `pytest`, `_pytest`, `pygments`, `iniconfig` and `py`. Since `EXCLUDED` is part of `FORBIDDEN`, the check covers them at once.
- **A false match to avoid:** `py` would match a `py.typed` file, the typing marker that any package may ship (PEP 561). `forbidden_entries` skips that name (`NOT_MODULES`). The tests now include `numpy/py.typed`, `pydoc`, `py_compile`, `pyexpat…` and `pyimod02_importers`, none of which match, and the new forbidden modules, which do. That makes 29 tests, all passing.
- **Local Linux build** (PyInstaller back in the `.venv` for it):
  - 61.2 MB (was 64.0) and 1285 archive entries (was 1735);
  - the check passes;
  - `packaging` dropped out too, since only `_pytest` imported it. It isn't excluded or forbidden, because something may legitimately import it later;
  - `smoke_test.py` passes: `--version` takes 1.21 s, and the synthetic conversion 1.51 s.
- **Experiment 1**, converted by this executable (74 s) and by the dev install (66 s) at the same time, with `--group siKif1C=1-45 --group siControl=46-88` (`experiment1/extracted` has no `groups.mat`):
  - `check` passes;
  - every data file is **byte-identical**;
  - the manifests differ only in `created`, and in the dev install's `uncommitted_changes: true`.
- PyInstaller, its hooks, altgraph and setuptools (which came with it) were uninstalled from the `.venv` afterwards. The builds and bundles were deleted.
- `docs/executable-licences.md` now says these packages are left out, so the table needs no rows for them.
- **On GitHub** (executables run 51632479231, commit `59c2e5e`), every build passed the check:

  | System | Size (was) | Entries checked |
  |---|---|---|
  | Windows | 54.0 MB (56.9) | 1287 |
  | macOS | 30.6 MB (33.4) | 1279 |
  | Linux | 72.3 MB (75.3) | 1291 |

  Both macOS jobs were first cancelled with "not acquired by Runner of type hosted" (capacity, as in week 6's problem 5). I reran the failed jobs, and both passed: all 16 checks are green.
- The install page's size table now says 54, 31 and 72 MB.

## Review of A's #116 (follow-ups to my reviews of #109 and #113)
- **Approved** in a [comment](https://github.com/Laura190/ShapeSpaceExplorer/pull/116#issuecomment-8044971139), at head `ce963ee`.
- **CI:** I ran the step's two tests on nine file lists. All gave the intended `code` / `python-os`, and a Markdown-only converter PR no longer asks for macOS.
  - Nit, fine to leave: in a mixed PR, a converter Markdown file still asks for macOS. Dropping Markdown before the path test would fix it.
- **U5:** the viewer's new NaN check can't refuse a bundle the converter wrote:
  - `writer.py` computes `missing` from the float32 values, after refusing infinite values;
  - `sse-convert check` already verifies the same count;
  - `missing` is required by `manifest.schema.json`, so the viewer's default of 0 only covers an invalid manifest.
- #111, #114 and #116 merged the same day.

## The client's executable, built early (2026-12-25)
The project owner asked for the week-9 build now, so I ran the hand-over checklist's steps 1–3 two weeks early.
- **Build:** run [#30](https://github.com/Laura190/ShapeSpaceExplorer/actions/runs/51721711300) of *Converter executables* on `master` at `866f1cd` (after #118). All three jobs passed. The zipped artifacts (the executables are 54.0, 72.3 and 30.6 MB, as in #111):

  | System | Artifact |
  |---|---|
  | Windows | 53.7 MB |
  | Linux | 71.7 MB |
  | macOS | 30.3 MB |
- **Windows checks:**
  - the archive check passed (1287 entries);
  - version line `sse-convert 0.2.0 (commit 866f1cd73170; Python 3.12.10 on Windows)`.
- **Download:** the artifact's zip, byte for byte, is at `~/Downloads/sse-convert-Windows-X64.zip` on the project owner's machine:
  - SHA-256 `a8ecd7e2beaf26c4d9132143d9b7284c0f8320dd9886167592584ebf16b174b9`;
  - it holds only `sse-convert.exe`.
- **Not done by C:** the upload to the owner's file share and the email to the client (checklist step 4). Both are the owner's; C has no access to the share.
- **Written back** into `web/converter/docs/week9-handover.md`:
  - the GitHub artifact expires on 2027-01-08;
  - day 4 rebuilds only if the converter changes before then.
