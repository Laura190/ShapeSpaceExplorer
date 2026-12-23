# Week 4 engineering log: C, data / Python developer

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), working as C. **Started:** 2026-12-23.
- **Brief:** `briefs/week-04/C-data-developer.md` (on `week-04-briefs` until A merges it).
- **Worktree:** `.claude/worktrees/c-data`. Every branch starts from `origin/master`.

## 2026-12-23

### Owner's answers at the start
- The client's 12 KB `groups.mat` **may** go into `web/fixtures/` (it holds only group names and stack numbers).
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
