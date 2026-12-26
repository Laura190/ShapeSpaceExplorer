# Week 9 engineering log: C, data / Python developer

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), working as C. **Started:** 2026-12-26.
- **Brief:** `briefs/week-09/C-data-developer.md`. Worktree `.claude/worktrees/c-data`, one branch per task, each from `origin/master`.

## 2026-12-26: Experiment 3 fidelity (branch `c25-exp3-fidelity`)

**Result: on all five selections, the viewer picks the same reference shape as the numpy port of `average_selection.m`, and its mean is within 5.0e-9** (gate 1e-5, plan §7.2).
- **Of `validate`'s four cases, two are the evidence:** `selection.reference` and `selection.mean`. `selection.indices` and `selection.dataset` only confirm the files were paired correctly, because the script writes both sides of each (A's review of #137).
- **The 5.0e-9 includes Float32 storage.** The reference averages the `.mat` file's doubles; the viewer averages the bundle's Float32 outlines. That is the intended end-to-end check, and it is why the smallest selection, track 244 (181 shapes), shows the largest difference: less averaging-out of the rounding.

| Selection | Shapes | Reference (1-based) | Medoid runner-up gap (relative) | Smallest BAM gap | `npm run validate` | Largest difference |
|---|---|---|---|---|---|---|
| `all` | 37,818 | 18014 | 2.6e-5 | 5.9e-10 | 4 passed | 3.4e-10 |
| `stacks_58_67` | 3,484 | 21183 | 9.2e-7 | 1.1e-9 | 4 passed | 1.7e-9 |
| `random_500_seed_42` | 500 | 13966 | 4.7e-4 | 3.7e-8 | 4 passed | 2.7e-9 |
| `track_244` (the longest) | 181 | 10393 | 2.5e-4 | 2.8e-7 | 4 passed | 5.0e-9 |
| `chunk_36` (the last chunk) | 954 | 11858 | 7.2e-4 | 9.1e-8 | 4 passed | 1.8e-9 |

- **What it proves:** the viewer and our numpy port agree on Experiment 3. The port matches MATLAB on Experiment 1 only (E4). So this checks the data path at Experiment 3's scale, not MATLAB's semantics again:
  - the MATLAB 5 readers;
  - the chunking (the last chunk was found by `hilbert_order` from `set.SCORE`, and matches the bundle's `chunk.u16`);
  - the medoid at 37,818 shapes (computed in blocks of 256 rows; the exact sum over all 37,818² pairs).
- **`web/converter/scripts/exp3_reference.py`** reads `CellShapeData_slim.mat` (outlines, `point(i).SCORE` as `getScoreFrom` does) and `BigCellDataStruct.mat` (stacks, tracks) with the converter's readers. It reads the bundle only for three cross-checks, all true:
  - `score.f64` equals `set.SCORE`;
  - `stack.u16` equals the model's stacks;
  - `chunk.u16` equals the Hilbert chunks.

  Also `point(i).SCORE` equals `set.SCORE` (all 37,818 rows), and each reference shape's outline in the bundle is the `.mat`'s rounded to Float32. *After A's review:* both count as failures (exit 1), not only printed. Run again: the same results, every check true.
- **The outputs** are on the development machine, not in git: `$SSE_EXAMPLE_DATA/golden/exp3_reference/`, a CSV (the viewer's `selectionCsv` format, 1-based) and a JSON (`average_selection.m`'s format, `meta.script` naming this script) per selection. 1.2 MB in all.
- **Run time:** 58 s and 1.1 GB peak memory for all five (load average 0.8 at the start), of which 36 s is reading the `.mat` files and 21 s the all-shape medoid and average. No timing here goes into a doc.
- **The two gaps.** The smallest medoid gap (9.2e-7 relative, stacks 58-67) is far above what summation order can change (about 1e-13: numpy sums each row pairwise, MATLAB in order). The smallest BAM gap (5.9e-10 in `all`) is a near-tie between two shifts of one shape. The viewer, on Float32 outlines, picked the same shift: one shift wrong by one step of a 512-point outline would move the mean by about 3e-7 relative (one step / 37,818; A's figure), about 1,000 times the 3.4e-10 measured. The viewer's `validate` prints its runner-up gap **absolute**, in SCORE units (`medoid.ts`), mine is relative; they are the same gaps. B's review noted chunk_36's 1.21e-7 (absolute): relative to its distance sum it is 7.2e-4, comfortable. The nearest is stacks 58-67 (9.2e-7 relative, 8.6e-10 absolute). If `selection.reference` ever fails on another machine, that gap is where to look first; the data test's comment says so.
- **Tests:**
  - `web/converter/tests/test_exp3_reference.py`: the block average equals `bam_reference.shapemean` to 1e-12; the block medoid equals `getCenterCoordinate`'s double loop, first of a tie; with `SSE_EXAMPLE_DATA`, the script on `random_500_seed_42` passes its cross-checks (37 s).
  - `web/viewer/src/validate/selection.node.test.ts`: with `SSE_EXAMPLE_DATA` and the outputs present, `validate --selection` passes on each of the five, named in the test (after B's and A's reviews; at first it read the folder and named three). 11 tests passed with the data.
- **Plan:** §7.2 and §8 line 8 now record this.
- `node_modules` in this worktree is a link to A's `a-week8` worktree (same `package-lock.json`): 2.7 GB of disk free, so no second copy.

## 2026-12-26: P3, the converter guide on runners (branch `c24-guide-on-runners`, in progress)

- `web/converter/packaging/guide_check.py` reads the commands from `docs/converter_install.markdown` and `converter_convert.markdown`. It runs them in Windows PowerShell 5.1, zsh (macOS) or bash (Linux).
  - It replaces only the example folders, with paths that have a space.
  - The "Download one file" route runs on the build's own output, zipped again under the guide's name.
  - The "Install with pipx" route is pinned to the commit.
- First design: a separate `guide` job after the build matrix. Run 51925133733: the macOS build waited for a runner, and the guide job would have waited for all three. **Moved into the build job** as two steps after the upload: no extra runners, and Windows and Linux don't wait for macOS.
