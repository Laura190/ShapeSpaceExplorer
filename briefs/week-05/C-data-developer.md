# Week 5 brief: C, data / Python developer (half-time)

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), as technical lead. **Date:** 2026-12-23.
- **Your week in one line:** start P1 properly: give the converter a version that pipx and users can trust, and build one-file executables for Windows, macOS and Linux in Actions.

Tickets: **P1** (versioning, executables), a review of A's E7 averages and FFT cases. About 2.5 days. Read `week-04-review.md` first.

## Where things are

| What | Location |
|---|---|
| Repo | `https://github.com/Laura190/ShapeSpaceExplorer`, `master` at `b7186b4` or later. Protected: PR, eleven required checks; macOS runs but isn't required, and its result is read before a converter PR is called ready. Work in `.claude/worktrees/c-data` |
| Plan rows | `WEB_VIEWER_IMPLEMENTATION_PLAN.md` §6 P1 (with the two open points you wrote), P3; §3 (licence allow-list) |
| Converter | `web/converter/` (`pyproject.toml`, `src/sse_convert/cli.py`; version `0.1.0`) |
| CI | `.github/workflows/ci.yml`: your pipx step in the `python` job; the licence report job |
| Guide outline | `web/converter/docs/guide-outline.md` |
| Your log | `briefs/week-05/C-engineering-log.md` (create it) |

Disk: 4.1 GB free. Executables with numpy, scipy and h5py can be 100-200 MB each: build them in your scratch folder and delete them the same day.

## Tasks

### 1. Versioning (half a day)
Your week-4 finding: `pipx install --force .` doesn't reinstall while the version is unchanged, so it kept the old code.
- Choose a scheme and record why. One option is a single version in `pyproject.toml`, raised by hand on every change a user would notice, plus the git commit in `sse-convert --version` when it is known. Another is a tool such as `setuptools-scm`, which must pass the licence report.
- `manifest.json` already records the converter's version. Check that a bundle says which converter build wrote it.
- Write the upgrade command into the guide outline (`pipx upgrade`, or `pipx reinstall`).

### 2. One-file executables built by Actions (1.5 days)
Plan P1: "one-file executables for Windows, macOS and Linux built by Actions".
- **Tool:** PyInstaller is the likely choice. Check its licence against the §3 allow-list before adding it. It is GPL-2.0 with an exception for the bootloader that goes into the executable: record that in the plan's §3 if it fits. Name anything that doesn't fit, and ask A.
- **Workflow:** a separate job or workflow, run on PRs that touch `web/converter/` and on a manual trigger. It must not be a required check yet. It uploads each system's executable as a workflow artifact (no releases yet; that's P5).
- **Smoke test** on each system, with the built file and not the dev environment:
  - `--version`;
  - converting the synthetic folder with its `groups.mat`;
  - `check`;
  - one user mistake (plain message, exit 1).
- **Record** in your log, for each system: the file size, the time `--version` takes to start, and the time to convert the synthetic folder. These feed the minimum spec (R4) and the guide.
- **Windows and macOS warnings:** unsigned executables trigger SmartScreen and Gatekeeper. Write down what a user sees and what they click, for the guide. Signing is out of scope for Release 1 unless the project owner says otherwise.

### 3. Review (a quarter of a day)
A's E7 averages and FFT-field cases (A's brief, days 3-4). You wrote the review of the numpy reference (`briefs/week-03/C-review-49.md`), so check that the cases compare what the golden file means. For example: `fft_flip` is `fft(flipud(c))`, not `fft(flip(c))` in another axis.

### 4. Ask the project owner
Who will be the **non-developer who converts Experiment 1 on Windows** (P1's "done when", week 9)? The guide (P3) is written for that person, so knowing who it is helps now.

## Leave for later
- Lifting the `<3.15` cap: when h5py ships 3.15 wheels.
- The group-writable `~/.local` pipx refusal: it is in the guide outline and the P1 row already, so there's nothing more to do this week.

## End of week 5, you should have
- [ ] A versioning scheme merged, with the upgrade command in the guide outline
- [ ] Executables built by Actions on three systems, smoke-tested, with size and times in your log
- [ ] PyInstaller's licence (or the chosen tool's) recorded in plan §3
- [ ] A's E7 averages and FFT cases reviewed
- [ ] Your log written. Converter PRs say which tests ran with the real data
