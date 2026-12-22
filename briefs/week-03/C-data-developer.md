# Week 3 brief: C, data / Python developer (half-time)

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), as technical lead. **Date:** 2026-12-22.
- **Your week in one line:** produce the numbers X0 needs (C4), commit the fixture bundle with a converter-to-viewer contract test in CI (F6), and, if time allows, start testing the converter on Windows and macOS (CI gap 1).

Tickets: **C4** (#12), **F6** (#8), CI gap 3 (part of F6), CI gap 1 if time allows, and X0 (attend). About 2.5 days.

## Where things are

| What | Location |
|---|---|
| Repo | `https://github.com/Laura190/ShapeSpaceExplorer`, `master` at `b4496ff` or later. One branch per ticket, PR to `master`. The project owner pushes and opens PRs |
| Week-2 review | `briefs/week-03/week-02-review.md`. Point 6 concerns you: after each pull, run `uv pip install -r requirements-dev.txt -e .` in `web/converter`. The main checkout's `.venv` lacks `jsonschema` |
| Plan rows | `WEB_VIEWER_IMPLEMENTATION_PLAN.md` §6: C4, F6, X0. §7.3: CI gaps 1 and 3. §3: outline precision. Architecture §2.3 in `WEB_VIEWER_PLAN.md` (where C4's numbers go) |
| Your code | `web/converter/src/sse_convert/` (`convert --chunk-size`, `--layers`, `check`), tests in `web/converter/tests/` |
| A's test-bundle generator | `web/viewer/scripts/make-test-bundle.mjs` |
| Viewer reader for the contract test | `web/viewer/src/data/local-folder.ts`, `folder-check.ts` (B), `src/data/bundle.ts` (V1) |
| Data | Experiment 1: `/home/camdu/Documents/sse_example_data/experiment1/extracted/`. Experiment 3: `/home/camdu/Documents/sse_example_data/experiment 3/extracted/` |
| Bundles | `/home/camdu/Documents/sse_example_data/bundles/` |
| Your log | `briefs/week-03/C-engineering-log.md` (create it) |

Disk is 5.9 GB free. Each Experiment 3 outline-only bundle is about 155 MB. Write them one at a time, and delete them once B has measured.

## Tasks

### 1. C4: size and time report (1 day, data by day 2)
Write `web/converter/docs/size-report.md` (or a section in architecture §2.3, as A prefers):
- **Bytes per layer and conversion time per step,** for Experiments 1 and 3. Your C3 log has most of this. Run it again on `master` so the numbers match the merged code.
- **Chunk size:** write Experiment 3 with `--layers shapes` (and the points, if the shapes layer needs them) at chunk sizes **512, 1,024 and 2,048** into `bundles/exp3-c512/`, `exp3-c1024/` and `exp3-c2048/`. Tell B when they are there (by day 2). For each size, count in Python the number of chunks (and bytes) that these selections touch:
  - one stack (the median-sized one);
  - one slicer slice: x slice 3 of 5 on `SCORE(:,1)`;
  - 5,000 random shapes, seed 42;
  - all shapes.

  Give B the chunk lists. Both counts go in the report.
- **Int16 estimate:** the outline bytes at Int16 (half of Float32), and the largest rounding error that quantising each chunk to its `bbox` would give, as a fraction of the shape size. Compare it with the §7.2 gate. This is an estimate only; nothing is written in Int16.
- **Optional:** reading each feature field in one go (features take 68% of Experiment 3's time). Measure only. Change the code only if it is simple and the tests still pass.
- Send A the summary for `X0-decisions.md` by day 3. `Closes #12`.

### 2. F6: fixture bundle and contract test (1 day)
- **Fixture:** a subset of Experiment 1 under `web/fixtures/`, **under 1 MB in total**, CC BY 4.0, attributed in `web/fixtures/README.md` (DOI 10.5281/zenodo.14999396). Choose the subset to fit the budget:
  - 200 outlines take 800 KiB at Float32;
  - pick a few short tracks, so the raw-tracks layer stays small;
  - use a small `--chunk-size` (for example 64), so the fixture has several chunks;
  - include both groups.

  If 200 shapes won't fit with tracks, use fewer and record why. The converter needs a way to write a subset: an option such as `--subset <file of shape indices>`, or a test helper. Your choice; document it.
- **Round trip:** the fixture converts and passes `sse-convert check` in CI. This is C3's last "done when".
- **Contract test (CI gap 3):** a CI job that:
  1. converts the synthetic analysis folder from `conftest.py`;
  2. opens the result with the viewer's reader in Node (B's `LocalFolder`, or A's `FsSource` from E1 if it has landed) and checks the manifest, sizes and sha256.

  A format change on either side then fails CI. A reviews the job. `Closes #8`.

### 3. CI gap 1: converter on Windows and macOS (half a day, if time; otherwise week 4)
Add `windows-latest` and `macos-latest` to the converter's test job. Look carefully at the folder swap in the writer, which renames `<out>.tmp` to `<out>`: Windows won't rename a folder with an open file in it. This must be done before P1 starts (week 5).

### 4. X0 (attend, end of week)
Present the bundle numbers and your chunk and Int16 findings.

## End of week 3, you should have
- [ ] Chunk-size variants written for B (day 2), then deleted
- [ ] C4 report merged; summary sent to A for X0
- [ ] F6 merged: fixture under 1 MB, round trip and contract test in CI
- [ ] CI gap 1 started, or planned for week 4
- [ ] X0 attended
- [ ] Your log written. Converter PRs say which tests ran with the real data (§7.3, item 6)
