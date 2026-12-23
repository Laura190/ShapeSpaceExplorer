# ShapeSpaceExplorer web viewer: architecture plan

- **Author:** Claude, model Claude Sonnet 5.5 (`claude-sonnet-5-5`), acting as software architect for the project team.
- **Date:** first drafted 2026-12-17; this version (v4) 2026-12-18. **Updated 2026-12-21** by Claude (Opus 5.5, `claude-opus-5-5`) as developer C: Experiment 3 files on disk and free disk (§2, §5); later the same day, corrections from opening the files: the empty entries, `Cell_number` lists, and where the FFT fields are (§2, §2.1); then the client's answers on tracks, calibration and frame timing (§2.2). Reasons are in `briefs/week-01/C-engineering-log.md`. Also 2026-12-21, by Claude (Opus 5.5, `claude-opus-5-5`), working as C: the client's answers on browsers, groups, hosting and future datasets (§6, D13). Also 2026-12-21, by Claude (Opus 5.5, `claude-opus-5-5`) as technical lead: **Release 1 is local data only** (project owner's decision); hosted datasets move to a new Phase 2b after the viewer works (§0, §3, §3.4-3.6, §4, §6, D13, D15).
- **Status:** draft for review. Nothing in this plan has been implemented. Statements about third-party limits (GitHub, Cloudflare, Zenodo, browser APIs) come from general knowledge, not from checking current documentation, and are marked "verify" where it matters.

Goal: let the client explore ShapeSpaceExplorer results in a web browser, shared remotely, without running MATLAB, with the option of using only data on the user's own computer. Longer term: move the whole pipeline out of MATLAB.

## 0. Client decisions so far

| Question | Answer | Consequence |
|---|---|---|
| One-off converter acceptable? | Yes | Python converter (D2) |
| Local only, or shared remotely? | Shared remotely, **and** users must be able to use local data without uploading it | Static hosting (D9, D13) plus a local-data mode (D15). *Changed 2026-12-21 (project owner):* **Release 1 is local data only**; the app is on Pages, data is opened from the user's disk. Hosted datasets come in Phase 2b, once the viewer works (§4) |
| Release 1 views | Scatter with brushing, Space Slicer, Cell Track Viewer: all most important | Track viewer is in Phase 1 |
| Scale | Experiment 3 has 37,818 shapes (measured) and must work; Experiment 1 (7,845 shapes) is the test set | Scale is a design constraint from day one |
| Point table | Must always be loadable whole | Design rule R1 below |
| Outlines | Need not all be loadable; only a subset is needed at a time. Warn or limit if a user tries to load too many | Outline memory budget and limits (3.5, D16) |
| Server | Avoid if possible | Static app plus static data |
| Stack numbering | Use stack labels as they are in the files (1-88 in Experiment 1, 1-114 in Experiment 3) | No remapping; placeholder entries with no shapes are dropped (2.1) |

**Design rules that follow from these answers**

- **R1.** The point table is always loaded whole. It is small (see 2.3) and drives the scatter.
- **R2.** Outlines are always loaded as a bounded, evictable subset, never "all".
- **R3.** Every limit is stated to the user in the unit that matters (network, RAM, GPU memory, disk), not as a bare "size".
- **R4.** A user's data never has to leave their computer.

## 1. Scope

**In scope (first releases):** the visualisation tools only, reading the outputs of the existing MATLAB pipeline, at Experiment 3 scale (37,818 shapes).

**Out of scope for now:** segmentation, shape-manifold embedding, out-of-sample extension, affinity propagation. These stay in MATLAB (Phase 3 ports them).

| MATLAB tool | Web view | Release |
|---|---|---|
| `4-Shape_Averaging/InteractiveShapeSlicer` | Shape-space scatter, lasso/brush selection, average shape of selection | 1 |
| `4-Shape_Averaging/SpaceSlicer` | x/y slices with average shape per slice, group colouring, per-slice histograms | 1 |
| `3-ShapeFeatures/CellTrackViewer` | One cell's track through shape space, time slider, shape plot | 1 |
| `3-ShapeFeatures/generateShapeFeature`, `Prop_display` | Scatter coloured by Area, Circularity, etc. | 1 (cheap once features are exported) |
| `5-Extended_Affinity_Propagation` (inspect, dendrogram, constrained clustering) | Cluster colouring, exemplars, dendrogram | later |
| `5-.../Run_GroupAnalysis*` | Group cluster membership, bar plots, directionality | later |
| `7-ShapeSpaceDynamics` | Coloured tracks, speed/angle, rose plots | later |

## 2. Example data (verified on Experiment 1)

Source: https://zenodo.org/records/14999396 (CC BY 4.0). `experiment1_SSEresults.zip` (1.9 GB, md5 `fc039a4b47539447d47140d90a62da62`) is the dev dataset: siKif1C stacks 1-45, siControl stacks 46-88. `experiment3_SSEresults.zip` (19.2 GB, md5 `eb9a5a165166c0ec05fd6c01d9e26430`, checked against the local copy, untreated RPE) is the scale target: 37,818 shapes in 842 track entries across stacks 1-114 (measured from its two small files; the large files are not yet opened). Experiment 3 is untreated RPE cells, so it has no siKif1C/siControl split.

Local copies (outside the repo; must not be committed): Experiment 1 extracted in `/home/camdu/Documents/sse_example_data/experiment1/extracted/`; Experiment 3 zip in `/home/camdu/Documents/sse_example_data/experiment 3/`, with `Bigcellarrayandindex.mat`, `BigCellDataStruct.mat`, `CellShapeData_slim.mat` (5.7 GB) and `Morphframe.mat` (1.7 GB, 29 fields, v7.3, 37,818 entries) extracted to its `extracted/` folder (sizes match the zip listing). The zip itself has since been deleted. *Updated 2026-12-21:* `CellShapeData.mat` (7.3 GB) and `CellShapeData_med.mat` (6.4 GB), both v7.3, have been added to that folder, so Experiment 3 now has all six files. Free disk on the development machine is about 9.8 GB (measured 2026-12-21).

**The two experiments use different MATLAB file formats.**

- **Experiment 1:** all files are MATLAB v7.3 (HDF5), readable with `h5py`.
- **Experiment 3:** the two small files (`Bigcellarrayandindex.mat`, `BigCellDataStruct.mat`, 14 MB each) are older MATLAB 5-format files from 2015 that `h5py` cannot open; `scipy.io.loadmat` reads them fine. The large files (`CellShapeData.mat`, `CellShapeData_slim.mat`) are v7.3 (HDF5), the same layout as Experiment 1: `point.SCORE` and `point.coords_comp` per shape (slim has no FFT fields), `set.SCORE` 5 x 37,818, and `set.Long_D` with 715,081,653 values (exactly 37,818 x 37,817 / 2), stored gzip-chunked so `h5py` reads only what it asks for and RAM is not a problem. The converter therefore needs two readers: `h5py` and `scipy.io.loadmat` (D2).

Inside both zips every file is **Deflate-compressed** (checked with `unzip -v`), which matters for streaming (3.6).

| File | Contents (Experiment 1) |
|---|---|
| `CellShapeData_slim.mat` | 7,845 shapes. `set.SCORE` 5 x 7845 diffusion coords (values about 1e-6). Per point: `SCORE`, `coords_comp` (512-point complex outline). *Corrected 2026-12-21:* the BAM FFT fields are not in the slim file; they are in `_med` and the full file, in both experiments. `set.Long_D`: condensed pairwise distances (30,768,090 values) |
| `BigCellDataStruct.mat` | 186 track entries: `Stack_number`, `Cell_number`, `Contours` (per frame), `BadFrames` |
| `Bigcellarrayandindex.mat` | `BigCellArray` (7845 contours), `cell_indices` (shape -> track entry) |
| `Morphframe.mat` | 30 region properties per shape (scalars plus image/pixel fields to skip) |

Not in the dataset: cluster, dendrogram, dynamics and group files. Those layers need the MATLAB steps run on this data, or a later port.

### 2.1 Stack numbering

Stack labels are used **as they are in the files**: 1-88 in Experiment 1 and 1-114 in Experiment 3 (112 distinct values; the viewer must not assume 88). No offset or remapping is applied. Checked on `BigCellDataStruct.mat`. Experiment 3 has no placeholder entries (842 entries, 37,818 frames, which equals its 37,818 shapes). For Experiment 1:

- 169 of the 186 track entries carry `Stack_number` 1-88 (78 distinct values; ten numbers such as 15, 18 and 22 simply have no tracks. *Corrected 2026-12-21* from 79, which counted the misread "0" of the empty entries).
- The other 17 entries are **empty placeholders**: their `Stack_number`, `Cell_number`, `Contours` and `BadFrames` are all empty (`[]`), and none of the 7,845 shapes belongs to them. The 169 non-empty entries hold all 7,845 frames. The converter drops entries with no shapes and counts them in its log. *Corrected 2026-12-21:* earlier versions said these entries had `Stack_number` 0, `Cell_number` 0 and 2 frames each (7,879 frames in total). That came from reading v7.3's encoding of an empty array (a `[0 0]` dimension vector flagged `MATLAB_empty`) as data.
- *Added 2026-12-21:* `Cell_number` is a **list** when cell ids were merged during inspection (`Inspect_Shapes.m`): 46 of 186 entries in Experiment 1 and 165 of 842 in Experiment 3. Experiment 3's 6 entries with no frames have a `Stack_number` but no contours, and are also dropped. Details: `web/schema/SOURCE_FIELDS.md`.
- Using the labels unchanged reproduces the published groups: 5,009 shapes in stacks 1-45 (siKif1C) and 2,836 in stacks 46-88 (siControl).

### 2.2 Mapping shapes to stacks and tracks

Checked on Experiment 3 (and consistent with Experiment 1).

- **Shape order is consistent across files.** Concatenating the `Contours` of all `BigCellDataStruct` entries in order reproduces `BigCellArray` exactly: all 37,818 contours are identical in the same positions. So shape *i* in `CellShapeData`, `Morphframe` and the contours is the same shape.
- **Stack per shape** comes from `BigCellDataStruct`: walk the entries in order and give each shape the `Stack_number` of the entry that owns it (cumulative frame counts). This is exactly what the MATLAB code does in `Utilities/getIndicesForGroup.m`, so it reproduces MATLAB's group selection.
- **Track per shape** comes from `cell_indices`. In Experiment 3 it has **880** distinct values while `BigCellDataStruct` has **842** entries (6 of them with no frames). The two files were saved on different dates (April and July 2015). Every `BigCellDataStruct` entry boundary is also a `cell_indices` boundary, but `cell_indices` splits some entries further (44 extra boundaries), so each `cell_indices` track lies inside one stack. The converter therefore treats `cell_indices` as the track id and takes the stack from the owning `BigCellDataStruct` entry. For Experiment 1 the counts per `cell_indices` value match the frame counts of the 169 non-empty entries one to one.
- **Frame order within a track** is the order of shapes in the arrays (`cell_indices` is non-decreasing). This is chronological order (confirmed by the project team, 2026-12-18), which is what the MATLAB track viewer relies on.
- *Added 2026-12-21 (client's answers):* the Track Viewer offers whole `BigCellDataStruct` entries, so a track is an entry, and `cell_indices` is kept only as a finer "piece" id. A merged `Cell_number` list is one cell. Imaging was every 5 minutes, at 0.322 µm/px on 1024 × 1024 px images, for both experiments. Frames within a track are in order but not evenly spaced: frames removed during inspection (listed in `BadFrames`: 29 tracks in Experiment 1, 269 in Experiment 3) leave gaps, and a track's start time point is not stored. So frame position is not time, and the client agreed the Track Viewer shows "frame 12 of 41" with no time axis. Details: `web/schema/SOURCE_FIELDS.md`.

### 2.3 Sizes at Experiment 3 scale (37,818 shapes)

Shape and track counts are measured; byte sizes are computed from them and to be confirmed by the converter's report.

*Measured 2026-12-22 by Claude (Opus 5.5, `claude-opus-5-5`) as C (ticket C4, `web/converter/docs/size-report.md`):* the Experiment 3 bundle is **215.6 MB**: outlines 154.9 MB (plus 0.3 MB of chunk indexes and `chunk`/`slot` columns), raw track contours 55.8 MB, features 2.9 MB, and the point table **1.7 MB** (46 B per shape for `score`, `stack` and `piece`; 58 B with `track`, `frame`, `chunk` and `slot`). Experiment 1 is 54.3 MB. Int16 outlines would bring Experiment 3 to 138.2 MB, but every shape's rounding error would exceed the §7.2 gate (1.5e-5 at best, per-shape box), so the report recommends Float32 for Release 1. It converts in under 4 minutes with a peak memory of 561 MB.

| Item | Per shape | At 37,818 shapes |
|---|---|---|
| Point record (x, y, stack, track, frame and a few columns) | about 40-80 B | **about 1.5-3 MB** (always loaded whole, R1) |
| Outline, 512 points, Float32 | 4 KB | 152 MB |
| Outline, 512 points, Int16 (quantised) | 2 KB | 76 MB |
| Outline, 256 points, Int16 | 1 KB | 38 MB |
| `Long_D` (excluded, D4) | 8 B per pair | about 5.7 GB (37,818 x 37,817 / 2 x 8 B), consistent with the 5.7 GB zipped slim file |

Two consequences: the whole point table is tiny, and even all outlines would be only about 150 MB. The real constraint is not "can all outlines be held" but keeping memory and download use predictable on weak machines, which is what the outline budget (3.5) is for. `Long_D` is the thing that makes the raw files huge, and it never reaches the browser.

## 3. Architecture

```
MATLAB analysis folder (.mat: mostly v7.3 HDF5, small index files in older MATLAB 5 format)
  -> converter (Python, one-off; runs on a user's PC or ours)
  -> dataset bundle: manifest.json + binary files (point table whole, outlines in chunks)
  -> served from: (a) a CDN / object store [Phase 2b], or (b) the user's own disk [Release 1]
  -> static web app on GitHub Pages (code only) reads the bundle from (a) or (b)
```

### 3.1 Dataset bundle (the data contract)

Versioned and documented. `manifest.json` lists which layers exist, their sizes, and conversion settings (outline precision). All layers except `points` are optional.

- `points`: x, y (first two diffusion coords, optionally all 5), stack, track id, frame index, plus group/feature columns. Typed binary columns, loaded whole.
- `shapes`: outlines in **chunks** of about 500-2,000 shapes (about 2-8 MB each at Float32), ordered along a Hilbert/Morton curve over shape-space x,y so a brush, slice or lasso touches only a few chunks. The manifest holds a chunk index (shape range -> file) and each chunk's decoded size.
- `tracks`: per-track shape indices, stack, cell number. Track-viewer outlines are fetched per track (tens to hundreds of frames).
- `features`: scalar region properties only, one file per column, so colouring by Area fetches only Area.
- `clusters`, `dynamics`, `groups`: reserved for later phases.

Outline precision (Float32 vs Int16, 512 vs fewer points) is a converter option. Default is full fidelity; any reduction must be validated against MATLAB first.

### 3.2 Average shape (port of `shapemean.m`)

Align each selected shape to a reference by BAM (FFT cross-correlation), rotate and cyclically shift, then add to a running sum. The **running sum means working memory does not grow with selection size**: only the shapes' stored outlines occupy RAM, plus a few scratch arrays. Runs in a Web Worker pool (D6), with sampling for very large selections and visible progress (3.5).

### 3.3 Frontend

Static single-page app, TypeScript plus Vite.

- Scatter: WebGL (deck.gl or regl-scatterplot), 37,818 points is comfortable on GPUs including integrated ones.
- Shapes, histograms, bar charts, rose plots, dendrogram: D3/SVG.
- One tab per MATLAB tool, with shared selection and filter state (group, stack, cluster).

### 3.4 Hosting (see D13)

*Changed 2026-12-21:* Release 1 uses only the first and last bullets. Published datasets on object storage are Phase 2b (implementation plan §10.3).

- **App (HTML/JS/CSS):** GitHub Pages.
- **Published datasets (converted bundles):** object storage + CDN with CORS, recommended Cloudflare R2. Option to test in Phase 0: serving bundles directly from a new Zenodo record (verify CORS, range requests and rate limits before relying on it).
- **User's own data:** read from local disk by the app in the browser; never uploaded (3.6).

### 3.5 Size warnings, limits and performance feedback

#### What "size" means: four different quantities

Warnings always name which one, because they behave differently.

| Quantity | What it is | Where it limits | Example for 5,000 outlines at Float32 |
|---|---|---|---|
| **Network transfer** | Bytes downloaded for chunks not yet cached | Slow or metered connections; time to wait | Up to 20 MB, but whole chunks are fetched, so the real figure is the sum of the chunks the outlines fall in (more than 20 MB if they are scattered) |
| **Browser RAM** | Decoded outlines held in typed arrays: 512 points x 2 coords x 4 B = **4 KB per outline** (Int16 on disk is expanded to Float32 for computing, so RAM is 4 KB either way) | Weak laptops, many open tabs; browser may kill the tab | 5,000 x 4 KB = **20 MB** |
| **GPU memory** | Vertex/colour buffers for the scatter: about 16 B per point (position 8 B, colour 4 B, size/flags 4 B) | Almost never at this scale | 37,818 points = **about 0.6 MB**. Drawn outlines cost about 4 KB each on the GPU; drawing is capped (below), so this stays at a few MB |
| **Disk (browser cache)** | Fetched chunks may be kept by the HTTP cache so repeat visits are fast | Cache quota only; evicted automatically | Same as network transfer; not a user-facing limit |

So at Experiment 3 scale the GPU is not the constraint: the scatter needs under 1 MB. **RAM and network are the ones to warn about**, and both come from outlines.

#### Limits (initial defaults; to be tuned on real devices in Phase 1)

| Limit | Default | Behaviour |
|---|---|---|
| Outline RAM budget | 100 MB (about 25,000 outlines), 50 MB if `navigator.deviceMemory` reports 4 GB or less | Chunks are cached with least-recently-used eviction, so memory stays bounded however long the session runs |
| Warn before fetching | *Release 1 (local data only, 2026-12-21): a request whose projected time is long, or that would use more than half the remaining RAM budget; the network figure returns in Phase 2b.* More than 50 MB of new network transfer, or a request that would use more than half the remaining RAM budget | Dialog: "This selection needs about **X MB to download** and **Y MB of browser memory** (you have about Z MB budget). Continue / use a sample / cancel" |
| Block (needs sampling) | A single request larger than the whole RAM budget | Offer an approximate result on a fixed-seed sample instead; no way to proceed with the full set unless the user raises the budget in settings, with a warning that the tab may become unstable |
| Exact average-shape cap | 10,000 shapes | Larger selections are sampled; result labelled "approximate (N of M shapes)" with an "exact (slow)" option below the block limit |
| Outlines drawn at once | 1,000 | Beyond this, show a random subset and say so |
| Slicer per-slice sample cap | 2,000 shapes per slice | Same labelling as above |

The numbers are reasoned, not measured. A selection of **all 37,818 shapes** needs about 152 MB of RAM at Float32, over the default budget, so it would trigger the sampling offer, which is the behaviour the client asked for.

#### Telling users what the app is doing, and when their device struggles

All rendering and computation run on the user's hardware, and browsers expose little about it, so the app **measures behaviour** rather than trusting hardware reports.

- **On load:** check WebGL2, maximum texture size, `hardwareConcurrency`, `deviceMemory` (Chromium only, coarse, capped), and the GPU renderer string where exposed. Show a one-line notice if below a documented minimum and choose defaults (worker count, outline budget).
- **Progress:** determinate progress bars with cancel for loads (chunks fetched of needed) and worker jobs (shapes aligned of total), with elapsed time. Never a bare spinner beyond about a second. Only the newest request is kept while brushing.
- **Status strip:** idle / loading / computing, the current task, and a frame-rate readout.
- **Struggling detection:** frame-time monitor (`requestAnimationFrame` intervals; sustained frames above about 50 ms raise a "slow rendering" indicator), `PerformanceObserver` for `longtask`, and projected-time checks on worker jobs (offer sampling when the projection exceeds a threshold).
- **Failure handling:** handle `webglcontextlost`, failed or aborted fetches, and worker errors with a plain message and a recovery action.
- **Degradation is always visible:** smaller or fewer points while panning, sampling labelled as approximate, drawn-outline caps announced. Nothing is silently downgraded.
- **Documented minimum spec:** written after measuring on real devices (for example a laptop with integrated graphics). Until then, targets are unverified.

### 3.6 Data sources: Zenodo links, streaming, and fully local use

The app offers three ways to open a dataset. The user's data never has to be uploaded (R4): the app is static, makes no upload requests, and reads local files in the browser.

**A. Hosted bundle (streamed).** *Phase 2b, not Release 1 (2026-12-21).* A dataset catalogue in the app lists known datasets with a link to the Zenodo record (citation, licence, raw zips) and, where we host one, a converted bundle. The app streams the bundle: it fetches `manifest.json` and the point table first, then outline chunks on demand. Nothing is downloaded as a whole.

**B. Local bundle (no upload, no server).** The user picks a bundle folder on their own computer. The browser reads files from disk lazily, so large folders do not have to fit in memory. Mechanism: the File System Access API (`showDirectoryPicker`; Chromium browsers, requires HTTPS or localhost, which GitHub Pages is) with a fallback of a folder `<input webkitdirectory>` plus drag-and-drop for Firefox and Safari (verify current browser support). Reading a chosen local file needs no network, so this also works offline once the app is cached (optional service worker).

**C. Raw Zenodo `.mat` files.** These are what users actually get from Zenodo, but they cannot be streamed directly:
- **Zip entries are Deflate-compressed** (verified on Experiment 1), so you cannot jump into the middle of a `.mat` inside the zip without decompressing from the start of that entry.
- **The `.mat` internals** hold per-shape data as many small HDF5 objects referenced by pointers (7,845 x several in Experiment 1), so random reads would be thousands of tiny requests, and the files also contain `Long_D`, which dwarfs everything else.
- **The data must be reorganised anyway** (spatial ordering, dropping `Long_D`, scalar features only).
- Zenodo itself blocked our command-line requests (HTTP 403), so we should not assume it works as a browser-facing CDN; its CORS and rate-limit behaviour must be tested before depending on it.

So the supported route for raw Zenodo data is **download, convert on the user's PC, open locally (B)**: the user downloads the zip from Zenodo (an ordinary resumable browser download), runs the converter locally (a documented one-command Python tool, and ideally a packaged executable), and opens the resulting bundle folder in the viewer. Nothing is uploaded. For published datasets we add route A so most users never need to convert anything.

**Stretch goal (later phase, unverified):** convert in the browser so Python is not needed. This would use a WebAssembly HDF5 reader (for example `h5wasm`) mounted on the local `File`, plus a streaming unzip that reads the zip's central directory by byte ranges and inflates only the one entry needed to the browser's private origin file system. Open risks: the reorganisation work in the browser, memory for a roughly 300 MB-and-up entry, and the temporary disk space. Needs a prototype before we commit.

## 4. Phases

0. **Spike.** Run the converter on Experiments 1 and 3 and print a size report for each (counts are already measured; byte sizes are not). Experiment 3's shape features need `Morphframe.mat` extracted, which needs disk space. Render the scatter in the browser. ~~Put a test bundle on R2 and load it through GitHub Pages (and test Zenodo-as-CDN) to prove the hosting path.~~ *Changed 2026-12-21:* deploy the app to GitHub Pages and open a bundle from a local folder; the hosting test moves to Phase 2b. Prove local-folder opening in Chromium and one other browser.
1. **Release 1.** Lasso selection plus average shape; Space Slicer with groups; cell track viewer; feature colouring; the size-warning and performance layer from 3.5; local-bundle mode. Validate average shapes against MATLAB. Not finished until it runs against Experiment 3.
2b. **Hosted datasets** (*added 2026-12-21*). After the viewer works locally: object storage for published bundles, a dataset list, streaming over the network and download-size warnings (route A in 3.6, D13). Details and what is already worked out: implementation plan §10.3.
2. **Clusters, groups, dynamics.** Needs cluster/dynamics files (generate in MATLAB or port).
3. **Leave MATLAB.** Port pipeline stages behind the same bundle contract. In-browser conversion (3.6 stretch) is evaluated here.

## 5. Risks

- **Mixed file formats and limited disk.** Experiment 3's index files are MATLAB 5-format and its large files are HDF5; the converter must handle both. The development machine has about 9.8 GB of free disk (2026-12-21) and 7 GB of RAM, which is enough to read the HDF5 files lazily but not to extract more of Experiment 3 or to write large intermediate outputs. Mitigation: have the converter read straight from the extracted files and write only the compact bundle; free disk or use an external drive for the remaining files.
- **Hosting limits** of GitHub Pages rule out the data (D13).
- **Data confidentiality:** a public bucket is readable by anyone with the URL. Local mode (R4) mitigates this for sensitive data.
- **Fidelity:** the average-shape port must match MATLAB, and especially so if outlines are quantised or reduced.
- **Weak hardware:** mitigated by 3.5, but thresholds are unmeasured.
- **Browser support:** Chrome, Edge, Firefox and Safari are required (agreed 2026-12-18). The File System Access API is only in Chrome and Edge; Firefox and Safari use the `webkitdirectory` and drag-and-drop fallback, which is less convenient for folders.
- **Data variants** (`CellShapeData` vs `_med`/`_slim`, old vs new group files): pin one canonical input set.
- **Licence:** the repo is GPL v2 or later (confirmed 2026-12-18). Libraries must be GPL-compatible; MIT, BSD and ISC are preferred, and Apache-2.0 is allowed (a release that bundles it is distributed under GPL v3 terms).

## 6. Open questions

- ~~Are future datasets always public, or are some restricted (D13)?~~ Resolved 2026-12-21: some public, some kept on the user's own computer (local mode, D15). No access control is needed.
- ~~Who owns and pays for the data hosting account?~~ Resolved 2026-12-21: the client. Deferred to Phase 2b the same day: Release 1 needs no hosting account.
- ~~Is the shape -> frame ordering inside tracks as assumed?~~ Resolved 2026-12-18: yes, frames within a track are in time order.
- ~~Which browsers must be supported?~~ Resolved 2026-12-18: Chrome, Edge, Firefox and Safari.

## 7. Decision rationale

Each decision lists the choice, why, alternatives rejected, and what would make us revisit it.

### D1. Two stages: convert once, then a static viewer
- **Why:** the end goal is leaving MATLAB. A fixed bundle format separates the viewer from MATLAB, and later pipeline ports only have to write the same format. It also keeps hosting simple.
- **Rejected:** reading `.mat` directly in the browser (HDF5 with nested references, too heavy); a live MATLAB backend (keeps the licence dependency, costly to host).
- **Revisit if:** the viewer must update live as MATLAB runs.

### D2. Python converter (h5py for v7.3 files, scipy for older small files)
- **Why:** anyone can convert data with no MATLAB licence; Python is the likely home of the ported pipeline. The client has accepted a one-off converter. `h5py` reads the v7.3 files lazily, so even the 5.7-7.3 GB Experiment 3 files need little RAM; `scipy.io.loadmat` handles the two small MATLAB 5-format index files.
- **Rejected:** a MATLAB export script (needs MATLAB at export time; kept only as a fallback for older files).
- **Revisit if:** other datasets turn up with large files in the older format. Then a streaming reader or re-saving from MATLAB as v7.3 would be needed.

### D3. Bundle: JSON manifest, typed binary arrays, whole point table, chunked spatially ordered outlines
- **Why:** self-describing and versioned; typed arrays load straight into WebGL buffers; optional layers allow partial datasets. The point table is about 2-3 MB at Experiment 3 scale, so it is simply loaded whole (R1). Outlines are only needed for a subset at a time, so chunking them in spatial order means a brush or slice fetches only nearby chunks, with plain static hosting and no query server.
- **Precision:** Int16 or fewer points per outline halve or quarter the outline size but change results versus MATLAB, so the default is full fidelity and reductions need validation.
- **Rejected:** one big JSON; CSV; a single monolithic outline file; Parquet/Arrow for now (extra decoder dependency).
- **Revisit if:** the measured Experiment 3 bundle shows the chunk count or point table is unwieldy, or columns multiply (then consider Arrow).

### D4. Exclude `Long_D` and the FFT fields from the bundle
- **Why:** `Long_D` is quadratic: about 5.7 GB at 37,818 shapes, and the viewer needs it only for clustering (later). The FFT fields can be recomputed from outlines in the browser.
- **Revisit if:** clustering or neighbour search moves into the viewer (then a precomputed neighbour list, not the matrix).

### D5. Export only scalar region properties from `Morphframe.mat`
- **Why:** most of its 495 MB is per-shape images, pixel lists and hulls. Colouring needs only scalars, one file per feature.

### D6. Port `shapemean` to JavaScript, in a Web Worker pool, with sampling
- **Why:** average shape of a brushed selection is the core interaction; it is cheap per shape and runs fast enough in the browser. A running sum keeps working memory flat. Workers keep the UI responsive; pool size comes from `hardwareConcurrency`. Large selections are sampled and labelled approximate, which also bounds outline fetching. *Corrected 2026-12-23 by Claude (Opus 5.5, `claude-opus-5-5`) as A (E5, week 5):* on local data it does not bound reads. A random sample still touches most chunks, densely enough that each is read whole (2,000 of Experiment 3's 37,818 shapes read 143 of 148 MiB). It bounds the alignment work and the time instead (191 ms against 2.3 s in Node). For Phase 2b's network reads, sampling would have to draw whole chunks or slot runs to bound the download.
- **Rejected:** precomputed averages only (no arbitrary lassos); a Python server (fallback only, and the client wants no server).
- **Revisit if:** the port does not match MATLAB closely, or typical selections are too slow even when sampled. The sample cap must be checked against exact results on the example data.

### D7. WebGL scatter, D3/SVG for everything else
- **Why:** lasso/brush on 38k-plus points wants the GPU; the rest is small and benefits from SVG styling and export.
- **Rejected:** Plotly (harder to link across views, weaker at scale); plain canvas (own hit-testing).
- **Revisit if:** library licences or size are a problem. Final choice in the spike.

### D8. One tab per MATLAB tool, shared selection state
- **Why:** mirrors the tools the client knows; shared filters across views are the main gain over separate MATLAB figures.

### D9. No application server
- **Why:** the client wants none, and release 1 does not need one: everything computes in the browser on static files.
- **Rejected for now:** a FastAPI-style query server (only useful for server-side compute such as clustering).
- **Revisit if:** a needed feature cannot run client-side at this scale, or access control is required (D13).

### D10. Release 1 is scatter/brushing, slicer and track viewer
- **Why:** the client's priority, and all three depend only on verified data. Cluster, dendrogram and dynamics files are not in the example set.

### D11. Develop on Experiment 1, prove on Experiment 3
- **Why:** Experiment 1 keeps iteration quick; Experiment 3 is the real target, so Phase 1 is not done until it works there.

### D12. Keep example data outside the repository
- **Why:** gigabytes of non-source data would permanently bloat git history. The dataset is public with a DOI, so the plan documents how to fetch it.

### D13. Hosting: app on GitHub Pages; published data on object storage (recommended Cloudflare R2)
*Changed 2026-12-21:* Release 1 uses only the app-on-Pages part. Published data on object storage is Phase 2b. Two things learnt since: R2's `r2.dev` address is rate-limited and for testing only, so production needs a custom domain on the same Cloudflare account; and Experiment 3's bundle is about 215 MB, not about 160 MB.
Re-check limits and prices against current provider pages.
- **App on Pages:** free, deployed from this repo by GitHub Actions, HTTPS, CDN; the app is only a few MB.
- **Why not data on Pages:** Pages is for websites, with roughly a 1 GB site limit, 100 MB per file and a soft bandwidth guideline; Git LFS files are not served usefully. At 37,818 shapes the bundle may fit, but remote users repeatedly pulling chunks, multiple datasets and growth make it a poor fit.
- **Why not GitHub Releases:** not a CDN; browser CORS support is unreliable.
- **Zenodo:** best for the archival copy and DOI. As a live source for the app it is unproven (our own requests were blocked with 403), so test before relying on it.
- **R2 (recommended):** S3-compatible, no egress fees, configurable CORS, range and caching support, no server to run, storage-only cost.
- **Alternatives:** S3 + CloudFront; Backblaze B2 + CDN; an institutional host (check CORS and range support). The bundle format is host-agnostic.
- **Revisit if:** data must be access-controlled (signed URLs, a login-gated CDN, or institutional auth; possibly a small managed service). *Checked with the client 2026-12-21: not needed. Private datasets stay on the user's computer and use local mode (D15).*

### D14. Client-side performance monitoring and visible degradation
- **Why:** computation and rendering run on users' hardware; users cannot tell "working" from "stuck". Browsers expose little hardware detail, so the app measures real frame times, long tasks and job progress, and says what it is doing.
- **Rejected:** assuming a minimum spec; silent downsampling (approximate results would look exact).
- **Revisit if:** device testing shows thresholds need tuning (they are configuration, not architecture).

### D15. Three ways to open data: hosted bundle, local bundle, local convert-then-open
*Changed 2026-12-21:* Release 1 offers the local bundle and local convert-then-open only; the hosted bundle is Phase 2b.
- **Why:** the client wants remote sharing and the ability to use local data without uploading it. A static app that reads user-selected local files satisfies both with no server and no data leaving the machine. Streaming applies to our converted bundles, where chunking makes it efficient; it does not apply to raw Zenodo `.mat` zips (Deflate-compressed, pointer-heavy, `Long_D`-dominated).
- **Rejected:** streaming raw `.mat` from Zenodo (impractical, 3.6); uploading user data for conversion (violates R4, needs a server).
- **Stretch:** browser-side conversion with WebAssembly HDF5 and streaming unzip; prototype first.
- **Revisit if:** a prototype shows in-browser conversion is robust enough to replace the Python step.

### D16. Bounded outline memory with LRU eviction and explicit limits
- **Why:** it is the direct answer to "only a subset is needed at a time". Whole point table plus a capped, evictable outline cache keeps RAM predictable on any device, and the limits give users a clear choice (download size, RAM, sample) before they hit trouble.
- **Rejected:** loading all outlines on start (about 150 MB at Experiment 3, wasteful for most sessions); no limits (tab crashes on weak machines).
- **Revisit if:** real-device measurements move the budget or thresholds.
