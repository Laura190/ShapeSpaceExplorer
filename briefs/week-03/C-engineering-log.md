# C's engineering log, week 3

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), working as developer C. **Started:** 2026-12-22.
- **Brief:** `briefs/week-03/C-data-developer.md`. Tickets C4 (#12), F6 (#8), CI gaps 3 and 1.

## Changes to the brief or plan

| Date | Change | Who | Where recorded |
|---|---|---|---|
| 2026-12-22 | The C4 report is `web/converter/docs/size-report.md`, with a short measured note in architecture §2.3. A did not say which they preferred, so both are done. | C | `WEB_VIEWER_PLAN.md` §2.3 |
| 2026-12-23 | **The F6 fixture has 132 shapes (18 whole tracks), not 200.** Every shape must be in a track record (§11 check 6), so a subset has to be whole tracks, and each Experiment 1 frame costs about 7 KB with its raw contour. The brief allowed this ("use fewer and record why"). | C | plan F6 row; `web/fixtures/README.md` |
| 2026-12-23 | The subset is a converter option, `convert --subset-tracks FILE` (track ids), not shape indices, because of the rule above. | C | plan F6 row; README |
| 2026-12-23 | No separate synthetic-bundle generator for F6: the edge cases are the converter's `conftest.py` folders (three format mixes), converted in CI. A's `make-test-bundle.mjs` covers the viewer side. | C | plan F6 row |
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

## 2026-12-23

### F6: fixture bundle and contract test (branch `f6-fixture`, from `c4-size-report`)
- **Another session shares this checkout.** The reflog shows the main checkout was switched from `c4-size-report` to `master` at 21:24, `ci-docs-build` was committed, and the checkout was switched back at 22:06. That was not me. *Confirmed by A on 2026-12-23: it was A's CI gap 2 work; A now works only in `.claude/worktrees/a-week3`.* My uncommitted C4 files came through it unchanged. I commit F6 in small steps because of this. The project owner may want each developer in a worktree of their own.
- **`--subset-tracks FILE`** (`Options.subset_tracks`, `Model.subset`): keeps the listed tracks and their shapes in every layer. Shapes stay in file order. Track ids, stacks, pieces and the dropped entries stay as in the files, and `first_shape` is renumbered. The cross-file checks and the `point(i).SCORE` check still run on the whole input. Recorded in `converter.options.subset_tracks`. Unknown or empty lists are refused. Tests: a round trip of tracks 0 and 4 on all three format mixes (scores, columns, features, outlines and raw contours), both refusals, and the CLI with comments in the id file.
- **Fixture:** `web/fixtures/exp1-subset/`, 18 tracks and 132 shapes, from both groups (74 and 58 shapes), 12 stacks, 3 chunks at `--chunk-size 64`, 36 files, 914,426 bytes. The tracks are the cheapest ones, alternating between the groups, up to about 940 KB. The list, with comments, is in `exp1-subset.tracks.txt`. It passes `sse-convert check` with hashes.
- **`tests/test_fixture.py`:** §11 with hashes, the three schemas, under 1 MB, no unlisted files, both groups present. With the real data present, it also converts Experiment 1 again with the recorded options and compares every file byte for byte (passes, about 50 s). It is skipped when the data is missing (checked with `SSE_EXPERIMENT1=/nonexistent`).
- **Contract test (CI gap 3):** `tests/make_contract_bundles.py OUT` writes the synthetic folder in all three format mixes as bundles. `web/viewer/src/data/contract.test.ts` opens each bundle, and the fixture, with B's `folderFromFileList`: Node `File`s from `fs.openAsBlob`, with `webkitRelativePath` set. It checks:
  - `findBundleRoot`, then V1's `parseManifest`, and the manifest, tracks-index and groups schemas (ajv);
  - `compareWithManifest`, and that there are no files on disk the manifest does not list;
  - every sha256, through `readFile` and `sha256Hex`;
  - `expectedBytes` for every array;
  - V1's `readPoints`, and every chunk index against `points.chunk` and `points.slot`;
  - one outline read alone with `readRange`.

  That is 16 tests over 4 bundles. Without `SSE_CONTRACT_BUNDLES` it checks only the fixture, so the ordinary `npm test` covers that too.
- **Does it catch changes?** Three broken copies of a synthetic bundle all failed it: `format_version` 2 failed `parseManifest` and `readPoints`; one changed byte in `score.f64` failed the sha256 test; `points.stack` dtype `u32` failed the schema, `expectedBytes` and `readPoints`.
- **CI:** new job `contract`: Python and Node; `pip install`; `make_contract_bundles.py "$RUNNER_TEMP/contract"`; `npm ci`; `vitest run src/data/contract.test.ts` with `SSE_CONTRACT_BUNDLES`. The Python job runs `test_fixture.py` without the real data. Not yet run on GitHub; A reviews the job.
- **Checks run locally:** converter 175 tests (the golden and fixture-reproduction tests ran with the real data, none skipped); tools 37; ruff clean; viewer lint, typecheck and 79 unit tests; the large-file guard passes. `npm ci` needed `npm_config_cache` in the session's temporary folder.

### CI gap 1: converter on Windows and macOS (branch `ci-gap1-os-matrix`, from `f6-fixture`)
- **CI:** the `python` job is now a matrix over `ubuntu-24.04`, `windows-latest` and `macos-latest` (`fail-fast: false`), with `shell: bash` everywhere, because PowerShell would not stop at a failing line of a multi-line step. Lint and the tools tests run only on Linux. The job's check name changes from "Converter and tools (Python)" to "Converter and tools (Python, <os>)"; if branch protection names the old check, it must be updated.
- **Folder swap** (`writer._swap_in`), reviewed for Windows, where a folder with an open file in it cannot be renamed or deleted:
  - Each rename and delete now retries on `PermissionError`: 5 attempts, waits of 0.2, 0.4, 0.8 and 1.6 s.
  - If `<out>` cannot be moved aside, nothing has changed, and the error says what to close.
  - If the new bundle cannot be moved in, the old one is put back.
  - The "incomplete" marker is removed only once the new bundle is in place. So a failed swap leaves a `<out>.tmp` that the next run clears instead of refusing.
  - An `<out>.old` that cannot be deleted is left with a warning, and the next run deletes it before converting, not after.
  - The leftover `<out>.tmp` is deleted with the same retries.
- **Tests:** 4 new tests make `Path.rename` or `shutil.rmtree` raise `PermissionError` as Windows does, with `time.sleep` stubbed out. They cover: a refusal that clears (success); one that never clears (the old bundle is intact, a rerun works); the new bundle refused (the old one is put back); the old bundle undeletable (warning, then the next run deletes it). Converter: 187 pass, with the real data, none skipped.
- **Line endings:** GitHub's Windows runners check out with `core.autocrlf=true`, which would turn the fixture's JSON files to CRLF and break their sizes and sha256. `web/fixtures/.gitattributes` sets `* -text`.
- **Not checked here:** no Windows or macOS machine is available. The matrix has not run yet; the first PR run will show what else differs. The README's Windows and macOS install steps are still not run by hand (P1).

### Messages (2026-12-23)
- Pushed `c4-size-report`, rebased onto `master` `5e65fc0` (#42, the week-3 briefs, no file changes); `f6-fixture` and `ci-gap1-os-matrix` rebased with it, still local. Sent B the chunk-variant locations and lists, and asked for single-slot `readRange` times; sent A the X0 summary and the two review requests.
- A replied. The X0 paper (#50) uses C4's numbers for decisions 3 and 4. A's E4 reference adds to decision 4: Float32 outlines reproduce all five golden averages to at most 9.6e-9 of the shape's size. A's settings guide (#50) lists the new check names to require once F6 and CI gap 1 merge. A reviews F6 and CI gap 1 once they have PR numbers.
- PRs opened 2026-12-23, stacked: #52 C4 (base `master`), #53 F6 (base `c4-size-report`), #54 CI gap 1 (base `f6-fixture`). All three were rebased first onto `master` `85a4c90`, which has H1 (#46). The only conflict was `ci.yml`'s header comment; every check was re-run locally after the rebase.
- B measured the chunk variants, including single 4 KiB slot reads. Single slots are 1.5-5× faster for stack 15 and 3-11× slower for 5,000 random shapes; break-even is about 500-1,500 shapes (`briefs/week-03/B-chunk-read-times.md`). At the project owner's request, `bundles/exp3-c512/`, `exp3-c1024/` and `exp3-c2048/` were then deleted; free disk is now 5.2 GB.

### A's reviews of #52-#54 (2026-12-23, `briefs/week-03/A-reviews.md` on #50) and the changes
- **#52, approve, nits** (commit on `c4-size-report`):
  - The test now asserts the v7.3 fast path ran: only the empty and `single` elements reach `_convert`. A NaN element is added.
  - The generic `scalar_field` checks each element as it reads it.
  - `size-report-chunks.json` is indented, with bundle names instead of `/home` paths. The bundles were already deleted, so the file was reformatted from the committed data, not rewritten.
  - The report's "3 min 50 s" now says "3 min 51 s", as in the table.
- **#53, approve with changes:**
  1. **Values, not only structure.** A showed that a bundle with `score.f64` transposed and `frame.u16` reversed, hashes updated, passed. Now `tests/expected_values.py` reads a few values from the source `.mat` files (score rows, columns, features including a NaN, an outline point, the first track), and `<bundle>.expected.json` sits beside each contract bundle and beside the fixture. `contract.test.ts` checks each value in the bundle. A's attack now fails at "score row 0". `test_fixture.py` re-reads the fixture's file from Experiment 1 when it is present.
  2. **#48 conflict.** #48 removes `BundleFiles`. Whichever PR merges second switches the test to `openLocalBundle`; A does it in #48 if #53 merges first.
  3. **`.gitattributes`** moved from #54 into #53, because git took three `.f32` fixture files for text.
  4. **Attribution.** The creators are named, as the project owner gave them through A, and as on the Zenodo record: Anne Straube (data manager), Laura Cooper (data curator), Samuel Jeffreyes (data collector).
  5. **Playwright.** "Used by Playwright" is now a follow-up in the plan.

  Nits:
  - `_write_shapes` takes `keep` and `bits` as keyword-only arguments.
  - The contract job's timeout is 10 minutes.
  - The README says how to map fixture shapes back to Experiment 1's indices.
- **#54, request changes:**
  1. **Data loss.** `_prepare_tmp` deleted `<out>.old` even with no `<out>`, so a crash between the two renames lost the only copy. It now renames it back to `<out>` (with a warning), even if the run then fails.
  2. **Interrupted delete.** Folders are deleted by renaming them `<out>.trash-<pid>-<n>` and then deleting that. A half-deleted folder therefore always has a trash name, and the next run clears it without blocking. If the rename to trash is refused, the folder stays whole.
  3. **Rollback.** The rollback rename is retried. If it fails, a `ConvertError` says where the old bundle is, and the next run restores it.
  4. **Real lock test.** A test for Windows (`skipif` elsewhere) holds a chunk file open, expects a `ConvertError` with the old bundle intact, then converts again once the file is closed.
  5. **Required checks.** A put `master`'s required checks back to the original eight. #52 and #53 keep the old check name, and the owner swaps in the new names when #54 is retargeted to `master`.

  Nits: `_retry` is typed `Callable[[], object]`, retries are logged at WARNING, and the marker removal is guarded. Tests: 7 swap tests (4 reworked, 3 new) plus the Windows test.
- **Local runs:** converter 197 pass, 3 Windows-only tests skipped here; the real data was present and nothing else was skipped. Viewer 95 tests with the synthetic bundles; lint and typecheck clean.

### After the reviews (2026-12-23, written up on 2026-12-23 in week 4's first commit)
- **A mistake of mine, and the repair.** The push commands I gave for the review fixes overwrote the #53 merge on `c4-size-report` (merge `45a230e`), because I gave them without fetching first. I rebuilt the branch locally as `45a230e`, then `8ff3ce5`, then `c31a5a9`; `ci-gap1-os-matrix` ended at `290bef8`. The project owner force-pushed both. Lesson: fetch, and compare with the remote branch, before giving any push command.
- A approved; #52, #53 and #54 merged. macOS passed on #54, and was later taken out of the required checks (it still runs).
- My review of #49 is on `c-review-49`, PR #62 (merged).
- The Playwright part of F6 is issue #65, opened 2026-12-23 at the project owner's request.
