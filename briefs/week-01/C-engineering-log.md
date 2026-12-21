# Engineering log: C, data / Python developer, week 1

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), working as developer C on [the week-1 brief](C-data-developer.md).
- **Started:** 2026-12-21.
- **What this is:** a running record of what was done, measured and decided, newest entries at the bottom of each day. Any change to the brief or the plans is listed under "Changes to the brief and plans", and the documents themselves are edited to match.

## Changes to the brief and plans

| Date | Change | Decided by | Documents edited |
|---|---|---|---|
| 2026-12-21 | **Node.js 24 LTS instead of Node 20 LTS.** Node 20 reached end of life on 2026-04-30; 24 ("Krypton") is the current LTS. | Project owner, on C's recommendation | Implementation plan §3 and F1; briefs A and C; `web/README.md` |
| 2026-12-21 | **Python 3.12 instead of 3.10.** Python 3.10 reached end of life in October 2026, and current numpy (2.3+) and scipy (1.16+) no longer support it. 3.12 is installed per user with [uv](https://docs.astral.sh/uv/), so the system Python 3.10.12 is untouched. CI (F3) and the packaging (F2, P1) should target 3.12. | Project owner | Implementation plan §3 and F1; briefs A and C; `web/README.md` |
| 2026-12-21 | **Node is installed from the official tarball, not with nvm.** The tarball is checked against nodejs.org's `SHASUMS256.txt`, which avoids running nvm's install script. The README lists nvm and the installers as alternatives. | C | Brief C (day 1); `web/README.md` |
| 2026-12-21 | **Experiment 3 now has all six files.** `CellShapeData.mat` (7.3 GB, v7.3) and `CellShapeData_med.mat` (6.4 GB, v7.3) were put into `experiment 3/extracted/` on 2026-12-21 between 11:18 and 11:22. The brief said `CellShapeData.mat` was deleted and `_med` was not extracted. The `_med`/`_slim` check can therefore run on Experiment 3 too. | Project owner supplied the files | Architecture plan §2; implementation plan G8; briefs A and C |
| 2026-12-21 | **Free disk is 9.8 GB** after those files arrived (it was 24 GB at 11:15 the same day; the briefs said 5.9 GB). The rules stay the same: no more extraction and no intermediate copies. | Measured | Architecture plan §2 and §5; implementation plan G8 and §9.3; briefs A and C |

## 2026-12-21 (day 1)

### Starting state
- Branch `web-viewer-plan` at `9eb90ed`; `master` does not yet contain the plans (A's day-1 task). `web/` does not exist, so A's F2 scaffold has not landed.
- Machine: Python 3.10.12 (system), no numpy, h5py, Node or nvm. RAM 7.7 GiB. `curl` and `wget` are present. x86_64.
- Order of work, as the client asked ("do the things A needs first"): F1 (A reviews it on day 1 and builds F2 on it), then the source-field table for the F4 session with A, then C1.

### F1 toolchain (branch `f1-toolchain`)
- **Node:** v24.24.0 (released 2026-12-07, the latest v24), `node-v24.24.0-linux-x64.tar.xz`, sha256 checked against `SHASUMS256.txt` (OK). Unpacked to `~/.local/opt/node-v24.24.0-linux-x64`, with links in `~/.local/bin` for `node`, `npm`, `npx` and `corepack`. npm 11.21.3.
- **uv:** 0.14.0, `python3 -m pip install --user --no-cache-dir uv`.
- **Python:** `uv python install 3.12` gave CPython 3.12.16 in `~/.local/share/uv/python/`.
- **venv:** `uv venv --no-cache --python 3.12 web/converter/.venv`, then the six packages from the brief installed with `uv pip install --no-cache`. Exact versions are in `web/converter/requirements-dev.txt`: h5py 3.16.0 (HDF5 bundled in the wheel), numpy 2.5.5, scipy 1.18.1, scikit-image 0.26.0, pytest 9.2.0, ruff 0.17.8, plus nine transitive packages.
- `.gitignore`: added the list from A's brief (`*.mat`, `bundles/`, `node_modules/`, `.venv/`, `web/viewer/dist/`, `playwright-report/`, `test-results/`), so nothing large can be committed before F2 lands. The lines are identical to A's, so the merge should be clean.
- `web/converter/tests/test_environment.py`: two tests (Python ≥ 3.12, and the scientific stack imports), so that "fresh clone to running tests" has something to run before F2's placeholder tests exist. `pytest`: 2 passed. `ruff check`: clean.
- `web/README.md`: Set-up section for Linux, macOS and Windows.
- Note for whoever repeats this on the dev machine: Claude Code's sandbox blocks writes to `~/.local`, so the Node and uv installs ran outside it. This has no effect on the result.
