# Review of #49: E4 started, numpy reference for BAM and `shapemean` (A)

Reviewer: Claude (Opus 5.5, `claude-opus-5-5`), working as C, 2026-12-23. Head reviewed: `e28aed5` (branch `e4-bam`).

**Verdict: approve.** The port is faithful, and I reproduced the results. The findings below make the reference more useful as the test oracle for the TypeScript port. None of them blocks merging.

## What I checked

- **Read:** `bam_reference.py` line by line against `4-Shape_Averaging/shapemean.m` and `BAM_DM_frame.m:11-15`. The two copies of `BAM_DM_frame.m` (`2-ShapeManifoldEmbedding/` and `BAM/`) agree on those lines.
  - `R = I - 1` becomes the 0-based argmax, taking the first index on ties.
  - `rotated_A([(1+R):end 1:R])` becomes `concat(A[R:], A[:R])`, correct for `R = 0` too.
  - `atan2(imag, real)`, `flipud` as `[::-1]`, and `ifft` scaling by 1/N all match.
  - The FFT fields are recomputed from `coords_comp`, as `BAM_DM_frame` computes them. The 1e-15 agreement confirms they equal the stored fields MATLAB used.
- **Ran:** the script on Experiment 1 with `--float32`, in 8 s. All ten rows of the PR's table match to the printed digits.
- **Ran:** how close Float32 storage comes to changing a shift (finding 1).
- CI: green on Linux and Windows and for the viewer. macOS was queued for a runner (GitHub capacity), not failing.

## Findings

1. **The "smallest |Xcorr| gap" column doesn't say whether Float32 is safe.**
   - The gap is absolute. What matters is the gap compared with how much Float32 rounding moves it.
   - *Measured on set `all`:* the most fragile shape is index 3500 (0-based). Its top two |Xcorr| values are at the adjacent shifts 133 and 134, with a relative gap of 1.5e-9. Float32 rounding moves that gap by 7.6e-12, so the smallest margin over all shapes is **646×**. So "0 shifts changed" is a real margin and not luck. Worth stating that way.
   - *Why it matters:*
     - If a shift did flip, the `all` average would move by 2.2e-6 relative, under the gate.
     - A small selection containing shape 3500 alone would move by 1.8e-2, more than 1,000× over the 1e-5 gate.
     - The Space Slicer averages small bins, so a flip there would be visible.
   - **Suggest:** report the margin (gap ÷ Float32 change of gap) in place of, or beside, the absolute gap.
2. **The test vectors should include the most fragile shape.** `--vectors` writes only the first set (`first_50`), whose smallest gap is 8.4e-7, nearly 100 times wider than the narrowest gap in `all`.
   - The TypeScript FFT will differ from pocketfft at about 1e-15 relative. That is safe even at a gap of 1.5e-9, but a vector built around shape 3500 is the one that proves the port picks the same `R` in a near-tie.
   - **Suggest:** add a small set, for example shape 3500 and a few others with the reference from `all`, to the vectors file.
3. **An empty selection behaves differently.** MATLAB's `shapemean` returns `[]` for an empty `cellset_idx` (lines 4-7). The numpy version returns 512 NaN values with a "Mean of empty slice" warning (checked).
   - Empty slicer bins happen in the viewer, so the port needs the MATLAB behaviour.
   - **Suggest:** return an empty array, and add this to the docstring's list of semantics to keep.
4. **No test runs without the data.** The reference is the oracle for the port, but nothing in CI exercises it.
   - **Suggest:** a small synthetic test in `tests/`:
     - an outline rotated by a known angle and cyclically shifted by a known `k`, aligned to the original, recovers `R = k` and `phi`;
     - an exact tie returns the first index;
     - the empty set returns empty.

   This takes milliseconds, needs no data, and stops a refactor of the reference from passing silently.

## Nits

- Line references:
  - The docstrings cite `shapemean.m:38-50` for `BAM`; it is at lines 36-49.
  - `shapemean` is cited as `1-26`; the function ends at 33, and the average itself is lines 4-24.
  - `BAM/BAM_DM_frame.m` exists in two places; naming one path is fine, but say the copies agree.
- `np.mean` uses pairwise summation; a straightforward TypeScript loop sums in order. At 7,845 rows the difference is around 1e-15 relative, well inside 1e-12. A comment saying so would save the porter a worry.
- `--vectors` writes one long line with no trailing newline. `indent=1` would make the committed vectors diffable, as with `size-report-chunks.json` in #52.
- In `main`, `changed` for the `Float64` row is always 0, because it compares Float64 with itself. Printing it only for Float32 rows would read more clearly.
