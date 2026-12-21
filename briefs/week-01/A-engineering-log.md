# Engineering log: A, tech lead / front-end, week 1

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), working as A on [the week-1 brief](A-tech-lead.md).
- **Started:** 2026-12-21.
- **What this is:** a running record of what was done, measured and decided. Any change to the brief or the plans is listed under "Changes to the brief and plans", and the documents themselves are edited to match. C's log is [C-engineering-log.md](C-engineering-log.md) (on branch `f1-toolchain` until F1 is merged).

## Changes to the brief and plans

| Date | Change | Decided by | Documents edited |
|---|---|---|---|
| 2026-12-21 | **The project owner does all pushing and opens the PRs.** A (Claude) prepares local commits and branches only. | Project owner | This log |
| 2026-12-21 | **The `.gitignore` additions moved from F2 to F1.** C's F1 added exactly the seven lines the brief gives for F2. F2 adds only `__pycache__/` (see the F1 review). | C did it; A agrees | Brief A (where-things-are table, day 2) |
| 2026-12-21 | **The team's data folder is the local folder `/home/camdu/Documents/sse_example_data/` on the development machine**, not a shared drive. The client cannot reach it, so they send `golden_exp1.json` to A, who puts it in `golden/` there with its sha256. B and C use the data on the development machine. | Project owner | Brief A (day 1 status), brief S (F5 hand-back), implementation plan F5 "Done when" and header, `A-client-checkin-day5.md` |
| 2026-12-21 | **Issues turned on in the fork** (GitHub leaves them off on forks) so the M0/M1 issues could be created (#3-#16). | Project owner | This log; `A-issues-M0-M1.md` |
| 2026-12-21 | **F5 adds the 5×5 grid-square averages** (`writeAvgShape`, `SpaceSlicer.m:248-290`) and **does not compare `_med` with `_slim`**. | Project owner | Recorded here; brief A, F5 and implementation plan F5 are edited when F5 is written |

## 2026-12-21 (day 1)

### Starting state
- `master` = `origin/master` = `5a01eef` (no plans yet). `web-viewer-plan` at `9eb90ed` (3 commits ahead). C's `f1-toolchain` at `5c98d06` on top of it.
- C's Claude session is working in the main checkout (`/home/camdu/Documents/ShapeSpaceExplorer`), which it has switched to its own branch `c1-readers`.
- Free disk 9.8 GB. `gh` 2.108.0 is installed, not logged in.

### Working copy
- So as not to switch branches under C's session, A works in a separate git worktree: `.claude/worktrees/a-tech-lead`, branch `a-week1` from `master`. `git worktree add` had to run outside Claude Code's sandbox, which makes `.git/worktrees` read-only. Nothing else ran outside it.

### Merge the plans into `master`
- `git fetch . web-viewer-plan:master`: a fast-forward of local `master` to `9eb90ed`, without checking it out. **Not pushed**; ready for the project owner to push (`git push origin master`).

### Review of C's F1 (`f1-toolchain`, `5c98d06`)
- **Acceptance test passes.** On a fresh `git clone --branch f1-toolchain` into a scratch folder, README steps 4-5 (`uv venv --no-cache --python 3.12 .venv`, `uv pip install --no-cache ... -r requirements-dev.txt`) built a 272 MB environment, then `pytest` gave 2 passed and `ruff check .` was clean. Scratch clone deleted afterwards.
- Node v24.24.0 and npm 11.21.3 run from `~/.local/bin`.
- The plan and brief edits are consistent with the log's reasons (Node 20 and Python 3.10 end of life).
- **Comments (none blocking):**
  1. `.gitignore` has no `__pycache__/`. Python writes `tests/__pycache__/` in a normal terminal, so it would show as untracked. A adds it in F2.
  2. `requirements-dev.txt` pins versions without hashes. Fine for now; F2 moves the direct dependencies into `pyproject.toml`, and a lock file can come with P1.
  3. Brief A's "Current `.gitignore`" row was left saying three entries; fixed on this branch.
- Verdict: approve. The project owner pushes `f1-toolchain` and opens its PR; these comments can go on it.

### GitHub issues for M0 and M1
- Generated from the ticket tables in implementation plan §6 (the `f1-toolchain` version, with Node 24 and Python 3.12) by a script, so each "Done when" is copied exactly. Fourteen issues: F1-F6 (label `M0 Foundations`) and C1-C4, V1, H1, L1, X0 (label `M1 Spike`). Text in [A-issues-M0-M1.md](A-issues-M0-M1.md).
- A creation script (labels with `--force`, then the issues, skipping titles that already exist) is ready. A dry run passed. **Blocked:** `gh` is not logged in. Also, GitHub turns Issues off by default on forks; the script checks `has_issues` first and stops with a message if they are off.
- **Later the same day: created.** The project owner logged in to `gh`. Inside Claude Code's sandbox `gh` cannot reach the system keyring where the token is kept (it reports "token invalid"), so the `gh` commands ran outside the sandbox. Issues were off on the fork (`has_issues: false`); with the project owner's OK they were turned on (`gh api -X PATCH repos/Laura190/ShapeSpaceExplorer -F has_issues=true`). Labels `M0 Foundations` and `M1 Spike` created, then issues **#3-#16**: F1 #3, F2 #4, F3 #5, F4 #6, F5 #7, F6 #8, C1 #9, C2 #10, C3 #11, C4 #12, V1 #13, H1 #14, L1 #15, X0 #16. (#1 and #2 are old closed PRs.)

### Client check-in (day 5) and shared folder
- Invitation text and agenda: [A-client-checkin-day5.md](A-client-checkin-day5.md). Booking the call is for the project owner (Claude sends no messages).
- The shared data folder is also for the project owner to create, on whatever storage the team uses (not git). It needs: access for B, C and the client; a subfolder `golden/` for `golden_exp1.json`, with its sha256 in a text file next to it. That checksum is F5's "Done when".

### End of day 1: F1 merged, day 1 closed
- The project owner pushed `master` (plans) and `f1-toolchain`, opened PR #17 for F1 and merged it (`6feae28`). The PR did not reference #3, so A closed #3 by hand with a comment linking #17 and the reproduced acceptance test.
- With the project owner's OK, the remote `f1-toolchain` branch was deleted (`gh api -X DELETE .../git/refs/heads/f1-toolchain`; GitHub can restore it from PR #17). The **local** `f1-toolchain` branch is still there: it is checked out in the main folder, where C's session is working, so it can only be deleted once that folder is on another branch (`git branch -d f1-toolchain`).
- `a-week1` rebased onto `origin/master` (`6feae28`) with no conflicts.
- Day-5 client check-in: booked by the project owner.
- Shared data folder: the project owner named it `sse-example-data`, then confirmed they meant the **local folder `/home/camdu/Documents/sse_example_data/`** on the development machine. See the correction below.
- Pushing `a-week1`: it is checked out in A's worktree, so it cannot be checked out in the main folder too, but it can be pushed without checking it out: `git push origin a-week1`.
- **Correction (same day):** the project owner meant the local data folder `/home/camdu/Documents/sse_example_data/`, not separate shared storage. The client cannot reach a folder on the development machine, so F5's hand-back changes: the client sends `golden_exp1.json` to A, and A saves it as `sse_example_data/golden/golden_exp1.json` with `golden_exp1.json.sha256` next to it. Brief S, the implementation plan's F5 "Done when" and the invitation text are updated. Issue #7 on GitHub still says "shared drive"; read that as this folder.
