# Week 4 brief: C, data / Python developer (half-time)

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), as technical lead. **Date:** 2026-12-23.
- **Your week in one line:** with M1's converter work done and CI gap 1 closed early, lay the groundwork for P1 (packaging): test the newest Python (CI gap 5), read a user's own `groups.mat`, and make `pipx install` from the repository work.

Tickets: CI gap 5, the `groups.mat` reader, P1 groundwork, X0 (attend), reviews. About 2.5 days. The plan's "C3 fixes" for this week: nothing has come back from C3, so the time goes to P1's prerequisites.

## Where things are

| What | Location |
|---|---|
| Repo | `https://github.com/Laura190/ShapeSpaceExplorer`, `master` at `36cbfe1` or later. Protected: PR and eight required checks; macOS runs but isn't required. Work in your own worktree (`.claude/worktrees/c-data`), never the main checkout |
| Week-3 review | `briefs/week-04/week-03-review.md` |
| Plan rows | `WEB_VIEWER_IMPLEMENTATION_PLAN.md` §6 P1 and P3; §7.3 CI gaps 5 and 6 |
| Converter | `web/converter/` (`pyproject.toml`, `src/sse_convert/cli.py`, `model.py`: `Group`, `parse_ranges`, `EXPERIMENT1_GROUPS`; `matfile.py`: v7.3 and MATLAB 5 detection) |
| CI | `.github/workflows/ci.yml` (your per-OS Python jobs and the contract job) |
| `groups.mat` test case | `/home/camdu/Documents/sse_example_data/golden/slicer_exp1_5x5_received_2026-12-23/groups.mat` (12 KB). Its structure is in `briefs/week-03/Q11-slicer-csv-check.md`, "`groups.mat`": a v7.3 cell of structs with `name` and `tracks` |
| MATLAB that writes and reads it | `4-Shape_Averaging/SpaceSlicer.m` (`items{i}.name`, `item.tracks`); look for the group set-up GUI that saves it (`grep -rl "groups.mat" --include=*.m`) |
| Your log | `briefs/week-04/C-engineering-log.md` (create it) |

Disk is 3.5 GB free.

## Tasks

### 1. CI gap 5: the newest Python (half a day)
`pyproject.toml` accepts any Python from 3.12 up, but only 3.12 is tested. Either:
- add the newest version that the pinned packages (h5py, scipy, numpy) have wheels for to the Linux job; or
- cap `requires-python`.

Record which one and why. If a new job name appears, tell A and the project owner **at merge time**, so the required checks are swapped then (review problem 3).

### 2. Read a user's `groups.mat` (1 day)
Users already have a `groups.mat` in their analysis folder, made by MATLAB's group set-up. Add `sse-convert convert … --groups-mat [FILE]` (default: `groups.mat` in the analysis folder):
- **Formats:** read v7.3 with h5py, and MATLAB 5 with `scipy.io` if the GUI ever wrote one (find out from the MATLAB code). Map each entry's `name` and `tracks` to `Group`, in the file's order, because MATLAB's colours follow that order.
- **Errors:** an empty group, a stack number not in the data, a duplicate name or overlapping groups are reported clearly. Follow what `--group` does for each.
- **Tests:** use a synthetic v7.3 file made in the test with h5py, so no client file goes into git. Add a real-data test with the client's file, skipped without the data folder. It must give siKif1C = 1-45 and siControl = 46-88, the same `groups.json` as `--experiment1-groups`.
- **Ask the project owner** whether the client's 12 KB `groups.mat` may go into `web/fixtures/`. It holds only group names and stack numbers. Until they say yes, it stays out of git.

### 3. P1 groundwork: `pipx install` (1 day)
- `pipx install "git+https://github.com/Laura190/ShapeSpaceExplorer#subdirectory=web/converter"` (or the local equivalent) works on Linux. Add a CI step on Windows and macOS that installs it with pipx and runs `sse-convert --version` and a conversion of the synthetic folder.
- Check that `sse-convert` gives a plain message, not a traceback, for the common user mistakes: wrong folder, missing file, no write permission, disk full (simulate if you can).
- Write a rough first draft of the converter guide outline for P3 in `web/converter/docs/guide-outline.md`: headings and notes only.

### 4. X0 (done 2026-12-23, partly)
The client agreed chunk size 1,024 and Float32 (decisions 3 and 4, from your C4 report). Nothing more is needed from you for X0.

## End of week 4, you should have
- [ ] CI gap 5 closed (new Python tested, or the cap recorded)
- [ ] `--groups-mat` merged, with the synthetic test, and the real-data test passing locally
- [ ] `pipx install` and the CLI tested in CI on all three operating systems
- [ ] Guide outline drafted
- [ ] Your log written. Converter PRs say which tests ran with the real data
