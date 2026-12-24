# Week 6 brief: C, data / Python developer (half-time)

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), as technical lead. **Date:** 2026-12-24.
- **Your week in one line:** with P1's builds done, prepare for two things that come later: the client's Windows conversion in week 9 (a first draft of the converter guide pages) and U5's MATLAB check (reference feature values).

Tickets: **P3** (converter pages, first draft), **U5** reference values, P1 follow-ups, reviews. About 2.5 days. Read `week-05-review.md` first.

## Where things are

| What | Location |
|---|---|
| Repo | `https://github.com/Laura190/ShapeSpaceExplorer`, `master` at `e4ef6ed` or later. Protected: PR, eleven required checks; read the macOS result before calling a converter PR ready. Work in `.claude/worktrees/c-data` |
| Plan rows | `WEB_VIEWER_IMPLEMENTATION_PLAN.md` §6 P1, P3, U5; §3 (licence) |
| Your outline | `web/converter/docs/guide-outline.md` (sections 3 and 3b: pipx, the executables, SmartScreen and Gatekeeper, start-up times) |
| Docs site | `docs/` (Jekyll; CI builds it on every PR: "Docs site (Jekyll build)") |
| Features | `web/converter/src/sse_convert/writer.py` (the feature list from `Morph_Props.m`), `web/schema/SOURCE_FIELDS.md`; MATLAB `3-ShapeFeatures/Morph_Props.m` (`Dist_ratio` at line 30) |
| Your log | `briefs/week-06/C-engineering-log.md` (create it) |

Disk: 3.3 GB free.

## Tasks

### 1. Converter guide pages, first draft (1.5 days)
Plan P3's converter half, early, because **the client converts Experiment 1 on Windows in week 9, following only the guide** (P1's "done when"). Turn your outline into pages in `docs/`, as a new section beside the MATLAB pages. Its layout and navigation follow the site's existing pages.
- **Who it's for:** the client, on Windows, who knows MATLAB but not Python. Windows first; macOS and Linux beside it.
- **What it covers:**
  - which download to pick, or pipx if they prefer;
  - the SmartScreen or Gatekeeper step, with "to be confirmed with screenshots in week 9" where you haven't seen it;
  - the one command for an analysis folder, with `--groups-mat`;
  - what a successful run prints, how long Experiment 1 takes, and the few-second pause before anything prints;
  - `check`;
  - the common mistakes and their messages;
  - how to upgrade;
  - what to send when reporting a problem: the whole `--version` line.
- **Downloads:** there are no releases until P5, so for now the page says where the week-9 build will come from (a workflow artifact that the project owner sends). Mark that as temporary.
- Every command on the pages must be run once, as written, on Linux. Record that in your log. Windows commands are checked in week 9.
- **Done when:** the pages build in CI, and the project owner has read them. A reviews.

### 2. U5 reference values (half a day)
U5's "done when" checks four priority features against MATLAB's values: `Dist_ratio`, Solidity, Eccentricity, Orientation. Make the reference now, so A can test against it in week 7:
- For Experiment 3, read the four features for a fixed set of about 50 shapes straight from the MATLAB `.mat` files, **not through `sse_convert`**, so the check is independent. Include the edge cases: Orientation near ±90°, a NaN or missing value if any exist, and the extremes of each feature.
- Write `web/fixtures/u5-features/` (small JSON, with the shape indices, the values and the source file), and a pytest showing that the bundle's `features/` layer equals it.
- Check `Dist_ratio` against `Dist_min / Dist_max` (`Morph_Props.m:30`) for those shapes, and record any difference.
- **Done when:** the fixture is merged, and the bundle test passes with the data, skipped without.

### 3. P1 follow-ups (a quarter of a day)
- **The licence entries:** answer A's questions as A records the decision in §3 (A's brief, day 1).
- **Intel Macs:** if the project owner says yes, add an Intel macOS build to the executables workflow, on whatever Intel runner GitHub still offers, and record its size and times.
- **P5 preparation:** list the licence texts that must ship beside the executables, and where each comes from in the build. P5 does the shipping.

## End of week 6, you should have
- [ ] Converter guide pages drafted in `docs/`, building in CI, read by the project owner
- [ ] U5 reference values for the four features merged, with the bundle test
- [ ] Licence decision recorded with A; the Intel Mac answer acted on; P5's licence list
- [ ] Your log written. Converter PRs say which tests ran with the real data
