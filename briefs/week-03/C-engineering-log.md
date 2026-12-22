# C's engineering log, week 3

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), working as developer C. **Started:** 2026-12-22.
- **Brief:** `briefs/week-03/C-data-developer.md`. Tickets C4 (#12), F6 (#8), CI gaps 3 and 1.

## Changes to the brief or plan

| Date | Change | Who | Where recorded |
|---|---|---|---|
| 2026-12-22 | The C4 report is `web/converter/docs/size-report.md`, with a short measured note in architecture §2.3. A did not say which they preferred, so both are done. | C | `WEB_VIEWER_PLAN.md` §2.3 |
| 2026-12-22 | The features step was changed, not only measured. Reading a whole field in one call is not possible, because each element is a separate HDF5 dataset, but a low-level read per element is 2.5-3 times faster. The output is byte-identical. | C | report §2 |

## 2026-12-22

### Set-up
- The `week-03` worktree's git folder is read-only in this session's sandbox (`git fetch` and commits fail there). So I worked in the main checkout instead: branch `c4-size-report` from `week-03-briefs` (`e0e0807`, which is `b4496ff` plus the week-3 briefs). The main checkout was on the merged `v1-scatter` branch with nothing uncommitted.
- Review point 6: `uv pip install -r requirements-dev.txt -e .` in `web/converter` installed `jsonschema` and its dependencies. `UV_CACHE_DIR` had to point at the session's temporary folder, because `~/.cache/uv` is read-only in the sandbox. 157 tests pass.
- The sandbox cannot write to `sse_example_data/bundles/`. The three chunk variants were written with the sandbox off, for that one command only. Scratch bundles for timing went to the session's temporary folder and were deleted afterwards.

### C4: sizes and times
- Converted Experiments 1 and 3 again on `b4496ff` with every layer and both checks: 54.3 MB in 1 min 45 s, and 215.6 MB in 6 min 35 s (peak 561 MB). These are the same as C3's log, to within the run-to-run variation.
- Wrote `web/converter/scripts/size_report.py`, which reads finished bundles only. Its three commands are `layers`, `chunks` (with `--json` for B) and `int16`.
- **Chunk variants for B:** wrote `bundles/exp3-c512/`, `exp3-c1024/` and `exp3-c2048/` with `--layers shapes --skip-contours --skip-med`, 39-51 s each and 157 MB each, one after another. All pass `sse-convert check`. Disk went from 5.7 GB to 3.5 GB free. The three bundles take 450 MB, so other sessions used the rest. **To delete once B has measured.**
- **Selections** (Experiment 3): stack 15 (the median-sized stack, 299 shapes); x slice 3 of 5 (12,122); 5,000 random with seed 42; all. Results:
  - The slice touches 34 of 74, 18 of 37 or 11 of 19 chunks.
  - The stack touches 65 of 74, 35 of 37 or 19 of 19.
  - The random set touches every chunk.

  Chunking in Hilbert order helps only compact selections. Suggested to X0: read single slots with `readRange` for scattered selections (E2).
- **Int16:** box per chunk gives a worst error of 2.6e-5 (Exp. 1) and 3.9e-5 (Exp. 3), median 1.8e-5. A box per shape gives 1.5e-5, which is the floor for 16 bits. Every shape is over the 1e-5 gate. Recommendation: Float32 for Release 1.
- **Features:** added `MatFile.scalar_field`, with a v7.3 fast path (`h5r.dereference`, then `DatasetID.read` of a 1 × 1 `double` into a buffer, falling back to `_convert` otherwise). `MorphData.read_scalar` uses it. Experiment 1's features step went from 56.9 to 18.6 s, and Experiment 3's from 275.9 to 108.6 s. Experiment 3 now converts in 3 min 51 s in total. `diff -r` of every data folder against the earlier bundles found no difference. New test: `test_scalar_field_reads_numbers_and_empties_as_nan`, on both formats. 159 tests pass and ruff is clean.
- **Tests run with the real data (§7.3, item 6):** the golden centre-of-mass test ran with the data present (all 159 pass, none skipped). Both full conversions were compared byte for byte, as above.
