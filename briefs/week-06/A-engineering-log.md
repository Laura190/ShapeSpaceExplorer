# Week 6 engineering log: A, tech lead

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), as technical lead. **Started:** 2026-12-24.
- **Brief:** `briefs/week-06/A-tech-lead.md`. Worktree `.claude/worktrees/a-week6`, branch `a-week6`, from `master` `cbae97b`.

## Decisions this week

| Date | Decision | Decided by | Documents edited |
|---|---|---|---|
| 2026-12-24 | **Release 1 has no Intel macOS executable.** The macOS executable is Apple silicon only (`macos-latest`); Intel Mac users install with pipx. C need not look for an Intel runner | Project owner, asked by A | Plan P1 row |
| 2026-12-24 | **The PyInstaller licence entries are not accepted yet.** They stay "proposed" in `web/tools/licence_policy.toml`. Nothing needs them before P5 | Project owner, asked by A | Plan §3, "Licence check" |
| 2026-12-24 | **No GitHub issues for M2 or M3.** The logs and PRs are the record; the offer is dropped | Project owner, asked by A | This log |
| 2026-12-24 | **`a-week3-docs` merged into `a-week6`** (three log commits, `0b05641`, `58ea3ed`, `129d040`). Once `a-week6` is on `master`, the `a-week3` worktree can go | A; project owner told | `briefs/week-03/` |

## 2026-12-24, day 1: records

- **The briefs PR:** `week-06-briefs` (`da9a62b`) is pushed and not yet on `master`. #93 is merged (`cbae97b`). The project owner merges the briefs PR.
- **B's closing log entry** (`0a57171`, branch `week5-log-m2`): still local only. Asked the project owner to have B push it as a small PR.
- **`a-week3-docs` (item 3).** Its three commits are log entries only (`briefs/week-03/A-engineering-log.md`, `A-reviews.md`; 43 lines). Besides the oxlint decision, which #90 has carried out, they hold **five follow-ups that were lost** and are not on `master` (checked today with grep):
  1. a realpath check in `FsSource` (`src/data/fs-source.node.ts`), B's finding 2 on #48;
  2. the status line after a drop or picker message (finding 3 on #48);
  3. the `Promise.resolve` nit on #48;
  4. a note on `kind: 'http'`;
  5. a cap on how often `src/workers/pool.ts` replaces a ready spare that crashes (my second-round nit on #43). Today a worker that always crashes after "ready" makes the pool restart spares without end.

  None blocks U2. I'll do them as one small A PR after U2's first merge, and record it here.
- **Licence, Intel Macs, issues (items 2 and 4, and "Throughout"):** asked the project owner; the answers are in the table above and in the plan.
