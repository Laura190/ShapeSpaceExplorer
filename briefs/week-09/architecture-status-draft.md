# Architecture plan status: draft for P5

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), working as A (technical lead). **Date:** 2026-12-26 (week 9, P5 preparation).
- **What this is:** the text P5 puts into `WEB_VIEWER_PLAN.md` when Release 1 is tagged (`web/RELEASING.md`, step 7). It replaces the plan's **Status** line, and goes in as a new section **"Status at Release 1"** after §0. `WEB_VIEWER_PLAN.md` itself is not changed until then.
- **Sources:** `WEB_VIEWER_IMPLEMENTATION_PLAN.md` (§2 for G1-G8, §3 for the defaults, §6 for the tickets, §10.1 for the edits already made to this plan), and the weekly reviews in `briefs/`. At P5, fill in the release commit and date, and check each line against the plan as it then stands. Two lines describe week-9 work that wasn't finished when this was written: Experiment 3 "opened from the Pages deployment" (A's `npm run perf -- --url`) and "on Experiment 3 against the numpy port" (C's fidelity check). Strike either that doesn't hold at P5.

---

**Status line** (replaces the current one):

- **Status:** Release 1 built and released as `viewer-v1.0.0` (YYYY-MM-DD, commit `xxxxxxxxxxxx`).
  Phase 0 and Phase 1 (§4) are done. This plan is kept as the record of the design and its reasons;
  what was built, and where it differs from this plan, is in "Status at Release 1" below. The work
  itself is tracked in `WEB_VIEWER_IMPLEMENTATION_PLAN.md`.

**New section, after §0:**

## Status at Release 1

### What Release 1 is

- **A converter**, `sse-convert` (Python, `web/converter/`), that reads a MATLAB analysis folder and
  writes a bundle (format version 1, `web/schema/BUNDLE_FORMAT.md`). Released as one-file
  executables for Windows, macOS (Apple silicon) and Linux, and installable with pipx (D1, D2, D3).
- **A static viewer** (TypeScript, Preact, `web/viewer/`), served by GitHub Pages at `/viewer/`
  beside the Jekyll docs, that opens a bundle **from the user's disk** and never sends its data
  anywhere (R4, D9). Three views, one per MATLAB tool, sharing one selection and one set of groups
  (D8, D10): the Explorer, the Space Slicer and the Cell Track Viewer, plus feature colouring and
  groups.
- **Averages computed in the browser** by a JavaScript port of `shapemean` (BAM and the alignment),
  streamed through a pool of Web Workers. Exact over any selection, Experiment 3's 37,818 shapes
  included (D6, G4).
- **Proved on Experiment 3** (D11): opened from the Pages deployment, every view used, the outline
  memory within its budget, and no request made after the app loads (§8 of the implementation
  plan, and `briefs/week-08/exp3-performance.md`).
- **Validated against MATLAB** on Experiment 1 by golden outputs (implementation plan §7.2), and on
  Experiment 3 against the numpy port of `shapemean`.

### What changed from this plan (v5), and why

Each line points at where the decision is recorded.

| Plan (v5) said | Release 1 does | Why, and where |
|---|---|---|
| Release 1 opens hosted and local bundles (D13, D15) | **Local bundles only.** Hosted datasets are Phase 2b | Project owner, 2026-12-21: first make the viewer work locally. §0, implementation plan §10.3 |
| A cap on exact averages (3.5) | **Exact always**, with a projected-time and memory warning before a long one, and an optional fixed-seed sample, labelled "approximate (N of M)" | Averaging streams (G4), so the limit is time, not memory. Implementation plan R1 |
| The Track Viewer shows the normalised 512-point outlines | **Raw image-space contours** and a centre-of-mass path, as MATLAB draws them | G1. The bundle's `tracks` layer |
| One reference shape rule for every view | **Each view's own rule**, as in MATLAB; the Slicer's display normalisation ported | G2, G3 |
| Groups: open question | **A bundle layer**, `groups.json`, from MATLAB's `groups.mat` or made in the viewer's editor | G7. Implementation plan U6 |
| The FFT fields in the bundle | **Recomputed in the browser** from the outlines by our own FFT | G5. Implementation plan E4 |
| Framework and scatter library open (3.3, D7) | **Preact with signals; regl-scatterplot**, lasso and rectangle selection | V1 bake-off against deck.gl (week 2). The rectangle selection was added in week 8 (project owner) |
| SCORE as Float32 | **Float64** in the point table; Float32 only for the GPU | Experiment 1's scores are about 1e-6; the medoid and the slices must match MATLAB's doubles. Implementation plan §3 |
| Outline memory: a fixed budget (D16) | A **64 MiB** budget by default, larger with `navigator.deviceMemory` (Chrome and Edge); a display cache only, since averages stream | Implementation plan E2, R1 |
| Every file trusted once opened | **Each file checked against the manifest's sha256** at its first read, with a plain message for a file moved, changed or damaged after opening | Implementation plan R3 |
| The converter run with Python | Also **one-file executables** (PyInstaller), each with the licences of what it holds; Apple-silicon Macs only, Intel Macs use pipx; built with Python 3.13 | Project owner, 2026-12-24 to 2026-12-26. Implementation plan P1, P5; `web/converter/docs/licence-decision.md` |
| Python 3.10, Node 20 | **Python 3.12 or later** (executables on 3.13); **Node 24** | 3.10 and Node 20 reached end of life. Implementation plan §3 |
| Tested on a 4 GB machine | **8 GB is the smallest tested;** smaller is untested | Project owner, 2026-12-26: no 4 GB machine is available. Implementation plan R4 |
| Developed upstream | Developed in the fork `Laura190/ShapeSpaceExplorer`; upstreamed to `cmcb-warwick` in one pull request after the release | Implementation plan §3, P6 |

### What's next

- **Upstream** (implementation plan P6): one pull request to `cmcb-warwick/ShapeSpaceExplorer`, then
  the viewer at `cmcb-warwick.github.io/ShapeSpaceExplorer/viewer/`.
- **Phase 2b, hosted datasets** (§4; implementation plan §10.3): an HTTP source behind the viewer's
  `DataSource`, a dataset list kept in the storage, download-size warnings, and object storage owned
  by the client (Cloudflare R2 recommended, with a custom domain). The first decision is the domain.
- **Phase 2, clusters, groups and dynamics** (§4): needs cluster and dynamics files from MATLAB, or
  ports of the stages that make them.
- **Phase 3, leave MATLAB** (§4): port pipeline stages behind the same bundle contract.
