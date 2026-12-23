# Week 4 engineering log: C, data / Python developer

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), working as C. **Started:** 2026-12-23.
- **Brief:** `briefs/week-04/C-data-developer.md` (on `week-04-briefs` until A merges it).
- **Worktree:** `.claude/worktrees/c-data`. Every branch starts from `origin/master`.

## 2026-12-23

### Owner's answers at the start
- The client's 12 KB `groups.mat`: first **yes** to `web/fixtures/`. Then I found that every rule says no `.mat` in git (architecture decision D12, plan line 71; `web/README.md`; the fixtures README; `*.mat` in `.gitignore`), and asked again. **Final: keep it out of git.** CI uses synthetic files; the real-file tests read it from the data folder.
- Open a GitHub issue for the F6 Playwright follow-up: done, #65.

### Week-3 leftovers (first commit, branch `c5-python-gap5`)
- `briefs/week-03/C-engineering-log.md` now ends with the overwritten #53 merge and its repair, the merges, #62 and #65.
- Plan §7.3 item 1: macOS passed on #54 and is no longer required. F6's row names #65.

### CI gap 5: the newest Python (branch `c5-python-gap5`)
- Wheels checked on PyPI with `pip download --only-binary=:all: --python-version X --platform …` for h5py 3.16.0, numpy 2.5.5, scipy 1.18.1, scikit-image 0.26.0, pillow 13.0.0 and rpds-py 2026.9.1 (the pinned packages with compiled code):
  - 3.13 and 3.14: wheels for all six on Linux; 3.14 also on Windows (`win_amd64`) and macOS (`arm64`).
  - 3.15: **no h5py wheel** in any h5py release (3.16.0 is the latest).
- On a uv-installed CPython 3.14 with `requirements-dev.txt`: 197 passed, 3 skipped (the Windows-only lock tests), warnings are errors. Real data present.
- **Chosen: both.** CI gets a Linux job on 3.14, and `requires-python` becomes `>=3.12,<3.15`.
  - Why the cap too: on 3.15, pip would try to build h5py from source and fail with a long compiler error (no HDF5 headers on a user's machine). With the cap, pip says which Python is needed, and pipx can be pointed at another Python.
  - Lift the cap and add 3.15 to CI when h5py ships 3.15 wheels.
- The matrix has a `python` key that is empty for the three original jobs, so their check names do not change. A `python` in `include` with only `os` would have been merged into the existing Ubuntu job instead of adding one, so the original matrix has `python: ['']`.
- New check name: **"Converter and tools (Python 3.14, ubuntu-24.04)"**. To tell A and the project owner at merge time, so it is added to the required checks then.
- Lint runs only on the 3.12 Linux job; the tools tests run on both Linux jobs.

### `--groups-mat` (branch `c6-groups-mat`, stacked on `c5-python-gap5`, because both add to this log)
- **What MATLAB writes.** Every `save` of `groups` in the repository uses `-v7.3`: `3-ShapeFeatures/Run_GroupSetup.m`, `5-Extended_Affinity_Propagation/Run_GroupAnalysis.m` and `Run_GroupAnalysisNEW.m`. `UiComponents/GroupMaking.m` builds a 1 x n cell of structs: `name` = `strtrim(C(1))` (a 1 x 1 cell holding a char array), `tracks` = a column of doubles. `GroupMakingNEW.m` adds `path` (the multi-folder set-up). `Run_GroupSetupNEW.m` cannot run (it uses `out.folder`, which it never sets). So no MATLAB 5 `groups.mat` comes from this code. The reader still takes one, because it goes through `matfile.py`, which reads both formats.
- **New module** `sse_convert/groupsfile.py`: `read_groups_mat(path)` gives a list of `Group`s in the file's order. It accepts a name in a cell or as plain text, sorts each group's stacks and drops repeats (as `--group` does), and warns when `path` fields are present (the stack numbers are read as this folder's).
- **Refused**, with the file and the group named: a missing file (the message points to `Run_GroupSetup`), a file that is not a `.mat`, no `groups` variable, `groups` not a cell, an entry that is not a struct, a missing `name` or `tracks`, an empty name, no stacks, stack numbers that are not whole numbers from 1 (NaN, 2.5, 0), a repeated name, or two groups sharing a stack (the first three stacks are shown, then "and N more").
- **CLI.** `convert` and `model` take `--groups-mat [FILE]`. Without FILE it reads `groups.mat` in the analysis folder. The order is groups.mat, then `--group`, then `--experiment1-groups`, and the writer's existing checks catch a clash between them. `converter.options.groups_mat` records the file name, not the path. Errors print `ERROR …`, with no traceback, for `model` too: `_groups` was outside its `try` before.
- **Stacks with no shapes** (new, for `--group` too). **Experiment 1 has no shapes in 10 of stacks 1-88:** 15, 18, 22-23, 40-41, 43, 59, 64 and 85. My first version warned about every missing stack, and so warned on the client's own correct file. Changed so that:
  - a gap inside the folder's range is logged at INFO;
  - a stack above the largest one, or a group with no shapes at all, is a WARNING.
- `tests/matwriter.py` writes `str` as MATLAB `char` (v7.3: `uint16` codes with `MATLAB_int_decode` 2, as in the client's file).
- **Tests** (`tests/test_groupsfile.py`, 37 tests, the synthetic folder in its three format mixes):
  - synthetic v7.3 and MATLAB 5 files in MATLAB's layout, and the file's order kept;
  - each refusal, the CLI default and named file, a clash with `--group`, and the stack warnings;
  - **real data**: the client's file gives exactly `EXPERIMENT1_GROUPS`; converting Experiment 1 with `--groups-mat` (layers points and groups, `--skip-med`) and with `--experiment1-groups` gives the same `groups.json`, with no WARNING (15 s for both). Skipped without the data folder (`SSE_DATA`, `SSE_EXPERIMENT1`).
- Local run, Python 3.12, with the data present: **234 passed, 3 skipped** (the Windows lock tests). ruff clean.

### P1 groundwork (branch `c7-pipx`, stacked on `c6-groups-mat`)
- **`pipx install` works on Linux.** pipx 1.22.0 (through `uvx`), Python 3.12:
  - from the local folder: 3.5 s;
  - from `git+https://github.com/Laura190/ShapeSpaceExplorer#subdirectory=web/converter` (that is `master`): 15 s;
  - `sse-convert --version` gives `sse-convert 0.1.0` both times.
  The installs went into `/tmp/claude-1001/px*`, not the user's `~/.local`.
- **Finding: pipx 1.22 refuses group-writable folders.** It checks every folder above its home. It accepts group write only if it can prove the group is the user's alone, and it can't when accounts come from a directory service. On the development machine, `/etc/nsswitch.conf` has `compat systemd sss`, the umask is 002, and `~/.local` is `rwxrwxr-x`. pipx's own check (`changeable_by_others`) names `~/.local` for the default `~/.local/share/pipx`. So a plain `pipx install` here would be refused. **I did not change the user's folders.** The fix (`chmod g-w ~/.local ~/.local/bin`) is in the guide outline, and the problem is in the plan's P1 row.
- **Finding: `pipx install --force .` does not reinstall while the version is unchanged** (pip says it is already satisfied), so it kept running the old code. Use uninstall and install, or `pipx reinstall`. Noted for P1's versioning.
- **Finding: `pipx install .` leaves `web/converter/build/`** (setuptools). Added `build/` to `.gitignore`; nothing tracked is under a `build/` folder.
- **Plain messages for the common mistakes.** Before, `inspect` and `model` gave a traceback for a wrong folder, and `convert` gave a bare `[Errno 2] …` line. Now:
  - `check_analysis_folder` (`inspection.py`) runs before anything is created. It reports "no such folder", "is a file, not an analysis folder (give the folder that holds it)", "is missing X (needed: …)" or "is not a ShapeSpaceExplorer analysis folder".
  - `main()` turns `OSError` into one sentence (`describe_os_error`): disk full (ENOSPC/EDQUOT), permission denied (EACCES/EPERM), read-only disk (EROFS), not found. Ctrl-C prints "Stopped." and returns 130. Other exceptions are bugs and keep their traceback.
  - **Writer:** a run that stops before the swap now removes its own `<out>.tmp`, on any exception including Ctrl-C. Before, it stayed until the next run. On a full disk, that frees the space again.
- **Tests** (`tests/test_cli_errors.py`, 24 with the three format mixes):
  - each message;
  - a real permission test (POSIX, not root);
  - disk full and Ctrl-C simulated in the first layer: the old bundle is unchanged, and no `.tmp` or trash is left;
  - a first run that fails leaves nothing;
  - a bug keeps its traceback.
  A real full disk needs a small file system (root), so it is simulated.
- **CI** (`python` job, the three 3.12 jobs):
  - `pipx install --python <setup-python's python> .`, so pip resolves the dependencies to the newest releases that meet pyproject's minimums, not the pins (*corrected after A's review: I first wrote "the minimum versions"*). So this step can go red when a dependency makes a release, with no change of ours;
  - then the installed `sse-convert`, by its full path (the dev environment has one on PATH too): `--version`; a conversion of `tests/make_synthetic_folder.py`'s folder with its `groups.mat` (`--groups-mat`); `check`; and one mistake, which must exit 1 with "no such folder" and no traceback.
  The step's script ran locally against a pipx install of this branch and passed. Not yet run on GitHub: Windows (`cygpath` for the pipx bin folder) and macOS are untested until the PR runs.
- **Guide outline:** `web/converter/docs/guide-outline.md`, headings and notes for P3, including the pipx and `--force` findings.
- **Plan:** P1's row says what was done, that groups come from `--groups-mat` or `--group` (no `groups.yaml`), and the two open points.
- Local run, Python 3.12, data present: **258 passed, 3 skipped** (Windows lock tests). ruff clean.

### Group names checked as the viewer checks them (from A's review of #68, passed on by B; on `c6-groups-mat`)
- B reported that `check_groups` (§11 check 9, also used by the writer) kept `owner` by name. Two groups with the same name passed, and a stack shared by two same-named groups was never reported. The viewer's `checkGroups` (U6, #68) refuses an empty or repeated name (spaces stripped) and tracks overlaps by group index.
- Now the same in `check_groups`, and the writer's own name check strips spaces and refuses an empty name. `Group.parse` and the `groups.mat` reader already stripped names, so through the CLI only hand-built `Group`s or a hand-edited `groups.json` could reach this.
- MATLAB's `GroupMaking.m` refuses an empty name but does **not** check for repeated names, so a user's `groups.mat` can hold two; the reader refuses it (already in #71). The client's file has two different names.
- `BUNDLE_FORMAT.md` §9: one line, names non-empty and distinct; also the converter's options are `--groups-mat`/`--group`, not `--groups`.
- Tests: `check_groups` cases (repeated with spaces, empty, same-named overlap, unsorted) and the writer refusing them. Whole suite, data present: 245 passed, 3 skipped.
- Then `c6-groups-mat` was merged into `c7-pipx` (not rebased), so #72 needs no force-push.

### Reviews of #71: Copilot (5 comments) and A (approve after 1-4)
Copilot's three inline points are the same as A's items 1, 2 and 4. All were checked against the code and are real. Fixed in a separate worktree at #71's head, because `c-data` was on `c7-pipx`.
1. **`model` did not check the combined groups.** Only `convert` ran `Options.validate`, and `group_counts` is keyed by name, so `--groups-mat` plus `--group early=46` replaced the file's `early` without a word. `_groups()` now runs `check_groups` on the merged list for both commands. It prints "ERROR the groups conflict: …", and `test_cli_model` now uses groups that don't overlap.
2. **Names outside the BMP** (an emoji) crashed when written to `groups.json`. MATLAB stores `char` as UTF-16 code units, but `matfile.py` turned each unit into its own character, so a surrogate pair stayed unpaired. Now it decodes UTF-16 (`surrogatepass`, so a lone surrogate is kept, not fatal). `matwriter.py` writes UTF-16 units. Tested in both formats, through to `groups.json`.
3. **Multi-folder `groups.mat`** (A). `GroupMakingNEW.m` numbers each folder's stacks from 1, so the overlap check fired before the `path` warning, and the user saw only "stack 1 is in groups 'A' and 'B'". Now a repeat or overlap error in a file naming several folders says why, and to make a one-folder `groups.mat` with `Run_GroupSetup`.
4. **False "above the largest stack" warning.** The largest stack now includes the stacks of dropped (empty) entries.
- A's nits:
  - Stack numbers are 0 to 65,535 for `--group` and `--groups-mat` alike (`model.STACK_MAX`; UInt16, as the schema and the viewer allow). Before, `--groups-mat` refused 0, and over-large stacks were caught only at the end of the run.
  - `--groups-mat` before the folders now gets a note on how to write it, after argparse's error.
  - The writer names repeated names instead of printing a Python list, and says when a name is empty.
- Local run, Python 3.12, data present (real-data tests ran): **262 passed, 3 skipped** (Windows-only). ruff clean.

### A's review of #72 (approve after 1-4), on `c7-pipx` after merging #71's fixes
1. **Disk-full wording.** "The unfinished bundle was removed" was printed for every command, also `inspect --json` and `model --json`, which remove nothing. Now it is neutral; `convert`'s own log line already says it removes `<out>.tmp`. **And** `_prepare_tmp` wrote the marker outside any cleanup, so a full disk there left a `.tmp` without its marker, and the next run refused it as "not left by sse-convert". Now the `.tmp` is removed if the marker cannot be written.
2. **Cleanup could replace the error.** `_discard` lets an `OSError` from `rmtree` through, so after Ctrl-C the exit code could become 1, and after a bug the traceback was lost. The cleanup now only logs a warning.
3. **Wrong order.** `convert nowhere out --groups-mat` said "nowhere/groups.mat: no such file. Make it with MATLAB's group set-up", because the groups were read while building the options. `_run_convert` now checks the folder first, as `_run_model` does.
4. **Wording.** pipx gets the newest releases that meet pyproject's minimums, not the minimums (ci.yml comment, this log, PR text). The step can go red on a dependency release with no change of ours; that is intended.
- Nits:
  - `.gitignore`: `web/converter/build/`, not a bare `build/`.
  - The `checks (BUNDLE_FORMAT §11)` stage is now "section 11": the Windows console showed "�11". No other printed message has a `§`.
  - Output to a console that cannot show a character (a non-Latin group name on a Windows code page) now gets a `\x..` stand-in instead of an encoding error (`reconfigure(errors="backslashreplace")`).
  - CI tests `pipx install .`, not the git URL; the URL was tested by hand on 2026-12-23. An h5py open failure still prints h5py's text without the file name (not new). Both are left as they are.
- Tests: 3 new in `test_cli_errors.py` (full disk at the marker leaves nothing; a failed cleanup keeps exit 130; a wrong folder is named before its `groups.mat`).
- **Copilot's review of #72** (4 inline comments). Three repeat A's points 1 and 2, already fixed in `b2e55d6`: the neutral disk-full message, the marker written inside a cleanup, and a cleanup that only logs. The fourth says Windows bash keeps the CR of `python -c …` and `pipx environment` output. **The Windows log of run 51370877315 refutes it**: pipx installed with Python 3.12.10, the bundle passed `check`, and the mistake printed `D:\a\_temp\nowhere: no such folder`. Both captures now go through `tr -d '\r'` anyway, as a guard that costs nothing.

### After A's approval (2026-12-23)
- **Windows failure in my emoji test** (A, runs 51377371684 and 51379210139): the test's `read_groups_json` read `groups.json` with `read_text()` and no encoding, so Windows decoded the UTF-8 file as cp1252. The bundle was right; the converter writes UTF-8. All `json.loads(… .read_text())` calls in the tests now pass `encoding="utf-8"` (6 files). The other bare `read_text`/`write_text` calls in the tests are ASCII text a test writes and reads back. Linux can't show the failure (its locale is UTF-8, and Python 3.12 uses UTF-8 under `LC_ALL=C` too), so Windows CI is the check.
- A's two nits:
  - the `--groups-mat` note prints only when the word after it is a folder, not when the option is last or the real error is something else;
  - an overlap between two groups with the same name gives their numbers ("stack 2 is in groups 'a' and 'a' (groups 1 and 2)").
- 262 passed, 3 skipped, locally with data.

## Week 4 closed (2026-12-23)
| Ticket | PR | Merged | Notes |
|---|---|---|---|
| CI gap 5, and the week-3 leftovers | #70 | 16:22 | `master` merged in before merging. "Converter and tools (Python 3.14, ubuntu-24.04)" is now a required check (11 in all) |
| `--groups-mat` | #71 | 16:52 | Reviewed by Copilot and A (approve after 1-4, then two nits). Windows CI caught the test's cp1252 read. "Viewer in webkit" failed once on the Ubuntu mirror (all three install attempts) and passed on a re-run |
| P1 groundwork, guide outline | #72 | 16:57 | Reviewed by Copilot and A (approve after 1-4); the pipx step passed on Windows, macOS and Linux |

- The F6 Playwright follow-up is issue #65 (not mine; A assigns it).
- Every brief item for the end of week 4 is done:
  - CI gap 5 closed;
  - `--groups-mat` merged, with the synthetic tests and the real-data tests passing locally;
  - `pipx install` and the CLI tested in CI on all three systems;
  - the guide outline drafted;
  - this log written. Each converter PR says which tests ran with the real data.
- **Left for later tickets:**
  - P1: versioning (`pipx install --force` does not reinstall an unchanged version); pipx 1.22 refusing a group-writable `~/.local` on directory-managed Linux; CI tests `pipx install .`, not the git URL.
  - Not new: an h5py open failure prints h5py's text without the file name.
- **Lessons:**
  - Fetch before giving any push command (week 3).
  - Tests that read text files name their encoding: Linux's UTF-8 locale hides the mistake, and only Windows CI shows it.
  - Check the project's rules (here D12: no `.mat` in git) before acting on a "yes", and ask again if they conflict.
- Local branches `c5-python-gap5`, `c6-groups-mat` and `c7-pipx` were deleted once merged (GitHub had already deleted the remote ones).
