# MATLAB behaviour of the Space Slicer and the Cell Track Viewer

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), working as B. **Date:** 2026-12-22.
- **Revised 2026-12-22** by Claude (Opus 5.5, `claude-opus-5-5`), as B, after A's review (`briefs/week-02/A-reviews.md` on branch `v1-scatter`): S9, S27, T1, T6, T7, T8 and T17 corrected; S11, S13, S34 and T13 made precise; the one-group crash (S46), frame pairing (T20) and the dead `resetPopups` call (T2) added. Each was checked against the `.m` files, except S9's `.fig` contents, taken from A's check (SciPy is not installed here now).
- **What this is:** every input, control, rule and output of the two MATLAB views that B ports: the Space Slicer (ticket U3, with the rules E6 ports) and the Cell Track Viewer (U4), plus group selection (U6). File and line references are to this repository at `origin/master` `5787369` (the `.m` files are the same on local `master`). It is the checklist for those tickets. Each item says whether the web version **copies** it, **changes** it on purpose, or **drops** it, with the reason.
- **Builds on:** implementation plan §2 (G1-G7 and "Smaller points") and A's week-1 log, "MATLAB behaviour the web port must copy" (`briefs/week-01/A-engineering-log.md`). Those facts are repeated here, briefly, so that this file is complete; where they say more, they are the reference.
- **Not run in MATLAB:** there is no MATLAB on the development machine. Everything here is read from the code (and the two `.fig` files, read with SciPy). F5's golden file (`golden_exp1.json`) holds MATLAB's own numbers for the rules marked "golden".

Notation: `SCORE` is the N × D diffusion-coordinate matrix; "x" and "y" are its columns 1 and 2 (dimensions 0 and 1 in the bundle). MATLAB indices are 1-based.

## 1. Space Slicer

### 1.1 How it is launched and what it reads

| # | Behaviour | Where | Web |
|---|---|---|---|
| S1 | `Run_SpaceSlicer` opens the options dialog `guiShapeSlicer`, then calls `SpaceSlicer(default, group)`. Closing the dialog (output `-1`) or leaving the folder as `...` stops. | `Run_SpaceSlicer.m:3-11` | Changes: the options are controls in the Slicer view; the data is the opened bundle |
| S2 | Reads `CellShapeData_med.mat` from the analysis folder (not `_slim`). | `Run_SpaceSlicer.m:13-25` | Changes: the bundle's `score` and outlines. Plan §2 asks the spike to check `_med` and `_slim` agree |
| S3 | `SCORE = CellShapeData.set.SCORE`, or row by row from `point(i).SCORE` if `set` has none. | `SpaceSlicer.m:16-22` | Copies: bundle `points/score.f64`, identical to both (BUNDLE_FORMAT §5) |
| S4 | With groups on, reads `groups.mat` (`data.groups`, a cell array of structs with `name` and `tracks`) and `BigCellDataStruct.mat` from the same folder. If `groups.mat` is missing it prints a message and runs **without** groups. | `Run_SpaceSlicer.m:33-41`, `SpaceSlicer.m:98-104` | Changes: groups come from `groups.json` or the in-app editor (U6) |

### 1.2 Options (the dialog)

Read from `UiComponents/guiShapeSlicer.fig` and `guiShapeSlicer.m:90-97`.

| # | Option | Values | Default | Web |
|---|---|---|---|---|
| S5 | Number of slices on x (`popupmenu2`) | 1 to 50; the menu position is the number | **4** | Copies the range; default to be agreed in U3 |
| S6 | Number of slices on y (`popupmenu3`) | 1 to 50 | **2** | Same |
| S7 | "x axis and y axis have the same scale" (`checkbox1`, `axesEqual`) | on or off | **on** | Copies |
| S8 | "Load Groups from Group Analysis" (`checkbox2`, `Group`) | on or off | **off** | Copies, as "colour by group" |
| S9 | Experiment folder (`edit1`, with a "Folder ..." button). It starts from the global `PATH` if one is set. *Corrected after A's review:* there is no second button. `guiShapeSlicer.fig` has no `pushbutton3` or `edit2`; `guiShapeSlicer.m:140-147` is a leftover "Select Group Directory" callback that nothing calls. | text | `...` | Drops: the bundle is the folder; the dead callback is not ported |

### 1.3 Slices (bins) — golden

| # | Behaviour | Where | Web |
|---|---|---|---|
| S10 | **Bin rule** (`compSliceGrouping`). The projection is `proj = SCORE(:,1:2) · v / |v|`, with `v = [1 0]` for x and `[0 1]` for y, so it is plain x or plain y. `bounds = linspace(min(proj), max(proj), n + 1)`. Every shape starts in bin 1; for `i = 2 … n`, shapes with `proj > bounds(i)` move to bin `i`. So a shape exactly on an inner bound goes to the **lower** bin, the minimum is in bin 1 and the maximum in bin n. | `SpaceSlicer.m:501-513` (G6) | Copies exactly, in Float64. Test bin membership against the golden file, including a value on a bound |
| S11 | `linspace` is MATLAB's: `bounds(1)` is exactly the minimum and `bounds(end)` exactly the maximum; the inner bounds are computed by MATLAB's formula, so a shape within rounding of a bound can fall either side. The formula has changed between MATLAB releases: the golden file was made with **R2024a** (implementation plan Q2). | `SpaceSlicer.m:509` | Copies R2024a's `linspace` formula, not `min + i·step`. Check the inner bounds against the golden file bit for bit |
| S12 | Grid squares are the intersection of an x slice and a y slice (`intersect(yInd, xInd)`, so the indices in each square are **sorted ascending**). Square (k, j) is y slice k and x slice j. | `SpaceSlicer.m:431-452` | Copies. The order matters for the reference rule's tie-break (S16) |
| S13 | The slices are computed separately from the same `SCORE`, three times (x strip, y strip, then for the histograms), with the same result each time; **four** times with groups on, since `calculateHistos` computes them again. | `:30`, `:37`, `:435-436`, `:390-391` | Computes once |

### 1.4 Reference shape for each average — golden

| # | Behaviour | Where | Web |
|---|---|---|---|
| S14 | **Slice strips** (x and y): the reference is the shape in the slice **closest to the slicing axis**: `normproj = SCORE(:,1:2) − proj·vᵀ`, `normproj_d = ‖normproj‖`. For x slices that is the smallest \|y\|; for y slices the smallest \|x\|. | `SpaceSlicer.m:465-466`, `:482` (G2) | Copies (E6) |
| S15 | **Grid squares** ("all" averages): the rule uses `vect = [0 1]` for every square, so the reference is the shape in the square with the **smallest \|x\|**, not the one nearest the square's centre. | `SpaceSlicer.m:252-255`, `:270` (A's week-1 log) | Copies (E6) |
| S16 | Ties: `min` returns the **first** minimum, in the slice's or square's index order (ascending shape index). | `:270`, `:482` | Copies |
| S17 | **Group averages**: the reference is the **medoid** in `SCORE(:,1:2)`: the shape with the smallest sum of Euclidean distances to all others in the group (`getCenterCoordinate`, a double loop, strict `<`, so the first minimum wins). O(n²). | `SpaceSlicer.m:166`, `:195-210` (G2) | Copies, in a worker with progress (E6). Beyond about 20,000 shapes, a sampled medoid labelled "approximate" is to be agreed with the client at X0 |
| S18 | An **empty group** leaves `getCenterCoordinate` at `idx = -1`, so `ax(ix)` fails and MATLAB stops with an error. | `:163-168`, `:197` | Changes: an empty group gets no average and a message |
| S19 | An **empty slice** gives an empty strip entry (`avshapes{i} = []`) and nothing is drawn; an empty square draws an invisible point. | `:479-481`, `:281-283` | Copies: empty cells show nothing |
| S19a | **Duplicate (x, y) scores in the Interactive Shape Slicer**: `findSelectedIdx` loops over every shape with no `break`, so with two shapes at the same point it keeps the **last** match, and lists that shape twice among the members. *Added 2026-12-23 by Claude (Opus 5.5, `claude-opus-5-5`) as B, from A's review of #44.* | `InteractiveShapeSlicer.m:345-360` | Changes: selection is by index, so each shape is listed once and the medoid's tie goes to the first (S17). Latent: Experiments 1 and 3 have no duplicate pairs, and the golden file records `explorer_lookup_matches = true` for all five sets (asserted in `golden.test.ts`) |

### 1.5 Averaging and display normalisation — golden

| # | Behaviour | Where | Web |
|---|---|---|---|
| S20 | The average is `shapemean(CSD, members, reference, 0)`: each member outline is aligned to the reference by BAM (rotation `phi` and cyclic shift `R` from the FFT cross-correlation), then the 512 complex points are averaged. | `shapemean.m:12-24` (G4) | Copies (E4, E5) |
| S21 | **Slices and squares take the conjugate transpose** of the mean (`shapemean(...)'`), so the shape drawn is the mirror image (y negated) of the mean. **Group averages do not** (`SpaceSlicer.m:168` has no `'`). | `:271`, `:483` vs `:168` (A's week-1 log) | Copies both, as two separate steps, so neither is "fixed" by accident |
| S22 | **Display normalisation, slices** (`slicey_magoo`): `c = pca([real imag])`, `θ = atan2(c(2), c(1))` (column 1 of the coefficient matrix: the first principal axis); rotate by `−θ`; multiply by `−sign(max(real) + min(real))`; rotate by +45°; scale by `0.5 · step / (1.1 · max|shape|)`, where `step` is the slice width. | `SpaceSlicer.m:484-489` (G3) | Copies (E6). Validate each step against the golden file, which records the angle, the sign and every stage |
| S23 | MATLAB's `pca` centres the data and fixes the sign of each coefficient column so that its largest-magnitude element is positive. θ depends on that convention. | MATLAB `pca` | Copies the sign convention explicitly; test it |
| S24 | If `max(real) + min(real)` is exactly 0, `sign` is 0 and the **shape becomes all zeros**. | `:276`, `:487` | Copies (it is what MATLAB does), but logs it; practically never exact in floating point |
| S25 | **Squares**: the same PCA, sign and 45° steps, but **no scaling**, and each square is drawn in its own axes with `axis square`. | `SpaceSlicer.m:273-279` (A's week-1 log) | Copies |
| S26 | **Group averages**: no normalisation at all; drawn as computed, grey, line width 2, `axis equal`. | `:169-173` | Copies |
| S27 | In the **standalone strip figures** (S28, S29), strip shapes are drawn at the slice centres: `centres = mean of consecutive bounds`, placed along the slicing axis (x strip: at (centre, 0); y strip: at (0, centre)), so each shape fits half a slice width. *Corrected after A's review:* in the **combined figure** (`plotFigureGrid`, `:527-549`) each strip shape sits in its own subplot with `axis equal`, because `avshapes{i}` is stored before the centre is added (`:490`, `:491`). | `:467-471`, `:490-491`, `:527-549` | Copies the combined figure's layout: one shape per slice, beside the scatter, each in its own cell |

### 1.6 Figures

All are saved as `.fig` and `.eps` (`saveas … 'epsc'`) in `<analysis>/Figures/SpaceSlicer/Slicer_<x>x_<y>y/` (`SpaceSlicer.m:26-27`), then closed.

| # | Figure (file name) | Content | Where | Web |
|---|---|---|---|---|
| S28 | `4_ShapeSlicer_x_axis_shapes` | The x strip: one average per x slice, **blue**, side by side | `:28-33` | Copies, as the strip above the scatter |
| S29 | `4_ShapeSlicer_y_axis_shapes` | The y strip, **green** | `:35-40` | Copies, as the strip beside the scatter |
| S30 | `4_ShapeSlicer_content_only` | Scatter of x against y in **orange**, with the inner bounds as **grey** lines; with "same scale", `axis equal; axis tight`, then the limits are set to the outer bounds. Points are drawn twice, before and after the lines, so they sit on top | `:42-62` | Copies the look; draws points once, above the lines |
| S31 | `4_ShapeSlicer_combined` | A grid of `(y+1) × (x+1)` subplots: x strip across the top row, y strip down the right column (highest y at the top), scatter in the rest. Bound lines are **blue** (x) and **green** (y) | `:65-87`, `plotFigureGrid` `:520-554` | Copies: this is the Slicer view's layout |
| S32 | In S31 the scatter's second drawing (`:84`) omits `'MarkerSize'`, so points are drawn at MATLAB's default size 6 on top of the size-`mk` ones. | `:84` | Drops: one marker size |
| S33 | `4_ShapeSlicer_combined_withGroups` (groups on) | As S31, with points coloured by group (S43-S45) and a legend | `:100-143` | Copies: "colour by group" in the Slicer view |
| S34 | `4_Histo_Square_Histograms_square` | One bar chart per square, laid out as the grid (top row = highest y): each shows that square's share of **all** shapes (count / N), y axis 0 to 1. The last subplot alone gets a title, x tick labels and a y limit of 1.2 (a quirk of setting them after the loop). Each bar is drawn at x = its subplot index (`bar(idx, num)`), which only affects how it looks | `write2HistOverview` `:212-245` | Copies the numbers; draws all squares alike |
| S35 | `4_Histo_Group_square` (groups on) | One small bar chart per square with a bar per group: the share of **that group's** shapes in the square (count in square / group total), coloured by group, y 0 to 1, no tick labels | `write2Histo` `:301-335` | Copies |
| S36 | `4_Histo_Groups_AvgShapes_all` | The grid of square averages (S15, S25), grey, line width 2 | `writeAvgShape` `:248-297` | Copies |
| S37 | `4_Histo_Groups_AvgShapes_Group_<name>` (groups on) | One figure per group with its average (S17, S26) | `:158-180` | Copies, as one panel per group |

**Marker size** (`Utilities/getMarkerSize.m`): 7, or 3 when N > 15,000, or 1 when N > 20,000. So Experiment 1 (7,845 shapes) is drawn at 7 and Experiment 3 (37,818) at 1. (`ordered_list.m` has a different local copy, 10/7/3, which the Slicer does not use.) Web: chooses its own size for WebGL; not a fidelity item.

### 1.7 CSV tables

Written by `writeToFile` (`SpaceSlicer.m:342-362`) with `dlmwrite`, line by line.

| # | File | Format | Where | Web |
|---|---|---|---|---|
| S38 | `4_Table_Square_Histograms.csv` (always) | Header ` , Squares` (a space, then `, Squares`). Then one row per square, **y slice outer, x slice inner**: `y_<k>_x_<j>,<count>,`, each row ending in a comma. Counts are of all shapes | `:91-92` | Copies byte for byte (U3 "Done when": "CSV diffs clean") |
| S39 | `4_Table_Group_Histograms.csv` (groups on) | Header ` , <group 1>, <group 2>, …`; rows `y_<k>_x_<j>,<count g1>,<count g2>,…,` | `:148-149` | Copies byte for byte. The client sends MATLAB's own copy (Q11) |
| S40 | Numbers are written with `num2str`, so integer counts have no decimals. Line endings are `dlmwrite`'s: `\n` on Linux and macOS, `\r\n` on Windows. | `:357`, `:359` | Writes `\n`; the U3 diff ignores line endings |
| S41 | `calculateHistos` also builds a per-group index list per square (`scoreIdx`) that nothing uses. | `:411-415` | Drops |

### 1.8 Groups

| # | Behaviour | Where | Web |
|---|---|---|---|
| S42 | A group is a name and a list of **stack numbers** (`item.tracks` holds stacks, despite its name). `getIndicesForGroup` walks `BigCellDataStruct` in order, giving each entry's contours (frames) its `Stack_number`, then marks every shape whose stack is in the list. | `Utilities/getIndicesForGroup.m:2-28` | Copies, using `points/stack.u16` (same shape order, BUNDLE_FORMAT §2) |
| S43 | Colours: `jet(G)` for G groups, **reversed** (`flipud`), then each colour darkened by the factor `1 − 0.25 · green` (row-wise). Group i gets row i. | `SpaceSlicer.m:106-108`, `:304-306` | Copies the formula (U6, U3). The client gave no colour preference |
| S44 | Shapes in no group are drawn in **grey** `[0.5 0.5 0.5]` as "no group", after the groups, and listed last in the legend. | `:121-126` | Copies |
| S45 | Groups are drawn in order, so a shape in two groups shows the later group's colour; it is counted in **both** groups' histograms. A group with no shapes is skipped in the plot and legend (`continue`), but keeps its colour row and its CSV column. | `:111-120`, `:405-408` | Copies the counting; shows overlaps in the later group's colour, as MATLAB does, and warns about overlapping groups in the editor (U6) |
| S46 | *Added after A's review.* **One group crashes the Slicer:** with a single group `matrix` is 2-D, so `s(3)` fails in `write2Histo`. The Group CSV is written, but the group histogram and the group averages are not. | `SpaceSlicer.m:301-305` | Changes: one group works like several. U3's CSV comparison covers the one-group case (the group CSV only, since MATLAB writes nothing else) |

## 2. Cell Track Viewer

`3-ShapeFeatures/CellTrackViewer.m` with `CellTrackViewer.fig`. One window: a stack menu, a cell menu, a slider with a "frame / frames" label, the shape-space plot (`axes4`) and the contour plot (`axes2`), and a toolbar with open, save and three zoom/pan tools.

### 2.1 Opening a folder

| # | Behaviour | Where | Web |
|---|---|---|---|
| T1 | The toolbar's open button asks for an analysis folder and loads `CellShapeData_slim.mat`, `BigCellDataStruct.mat` and `Bigcellarrayandindex.mat` (`cell_indices`, `BigCellArray`). A missing `CellShapeData_slim.mat` or `BigCellDataStruct.mat` prints a message in the command window and stops. *Corrected after A's review:* a missing `Bigcellarrayandindex.mat` prints the same command-window message but **loading carries on** (`:273` does not check), so the viewer runs with `indices = []`, draws no path and labels the track `1/0`. | `:261-294`, `:329-341`, `:401-405` | Changes: the opened bundle (`points`, `tracks` layer); a missing layer is reported in the page |
| T2 | On a load error the code calls `fileHasWrongStructure(cellShapePath)` with an undefined variable, so MATLAB raises a second error instead of the message. Also dead: `getStackNumbers` calls `resetPopups`, which does not exist, on a line that cannot be reached. | `:337`, `:360`, `:396`, `:300` | Drops: the web reports the error |
| T3 | Score: `set.SCORE`, else per point; the fallback loop uses an undefined `N` and would fail. | `:343-350` | Copies `set.SCORE` (bundle `score`) |

### 2.2 Choosing a track

| # | Behaviour | Where | Web |
|---|---|---|---|
| T4 | **Stack menu**: `Image Stack 001` … `Image Stack <max>`, one per number from 1 to the largest `Stack_number`, including numbers with no entries. The menu position is taken as the stack number. | `:298-325`, `:509` | Changes: lists only stacks that have tracks, by their real label |
| T5 | **Cell menu**: for each entry of the chosen stack with contours, `Cell Id <Cell_number>`. An entry with several cell numbers (Experiment 3 has some) gives one label with the format repeated, such as `Cell Id 2Cell Id 5`. | `:378-387` | Changes: one item per track (entry), labelled with all its cell numbers |
| T6 | Choosing a cell takes the **last space-separated word** of the label as the cell id, then opens the **first entry** in the whole struct with that stack whose `Cell_number` contains the id (`getHandlesStruc`, which skips entries with an empty `Stack_number` or `Cell_number` (`:142`), but not entries with empty `Contours`; *corrected after A's review*). For a merged label this is the last cell number. With duplicate (stack, cell) pairs (5 in Experiment 3) the second entry can never be opened. | `:123-128`, `:137-149` (plan §2) | Changes: tracks are picked by track id, so every entry can be opened. Known difference |
| T7 | After opening a folder, or changing stack, the first cell is selected and drawn at frame 1. *Corrected after A's review:* opening a folder always shows stack 1 (`:277`). If stack 1 has no tracks, it shows "No Tracks", disables the cell menu and returns at `:281`, **before** the stack menu is filled and enabled (`:283-284`): the viewer is stuck. Changing to a stack with no tracks shows "No Tracks" and disables the cell menu, but keeps the previous track on screen. | `:277-294`, `:505-522` | Copies the first-track default, starting from the first stack that has tracks; clears the plots for an empty stack |
| T8 | With no folder, the menus read "No Cell Tracks found." and "No cell ids found", and the plots are cleared. *Corrected after A's review:* a failed load does **not** clear the window: it returns at `:269` and `:271` without calling `resetGUI`, so the previous folder stays on screen. Only an empty stack list resets the window (`:276`). | `resetGUI` `:364-371`, `:269-276` | Changes: a failed open clears the window and says why |

### 2.3 Centre of mass — golden

| # | Behaviour | Where | Web |
|---|---|---|---|
| T9 | Computed for every frame when a track is chosen (with a wait bar): `bw = poly2mask(x, y, ymax, xmax)`, where `xmax` and `ymax` are the **running** maxima of the contour coordinates over frames 1 … i (so the mask grows over the track), then the mean of the column and row indices of the pixels inside (1-based). | `:151-170` (G1) | Converter computes it (C3), with `poly2mask` semantics; tested against the golden file's three tracks |
| T10 | A frame whose mask is empty gives `mean([]) = NaN`. | `:163-165` | Copies (NaN in the bundle; the viewer skips it in the path) |

### 2.4 Plots

| # | Behaviour | Where | Web |
|---|---|---|---|
| T11 | **Shape space** (`axes4`): every shape in **grey** `[0.5 0.5 0.5]`, marker size 10; the track's shapes joined by a **light blue** `[156 187 229]/255` line and dots (size 20); the current frame as an **orange** `[237 94 48]/255` dot (20) with a ring (size 10). `axis equal; axis tight`. | `:201-220` | Copies |
| T12 | The track's shapes in shape space are `find(cell_indices == AbsIdx)`. In Experiment 3 `cell_indices` is not the entry number, so this draws the wrong path for **829 of 836** tracks; Experiment 1 is right. | `:206` (plan §2) | Changes: shapes are found by `points/track`. Known difference, already told to the client |
| T13 | The label beside the slider reads `<frame>/<n>`, where `n` is the number of shape-space points found by T12, not the number of contours. | `:194-195` | Shows "frame i of n" with n = the track's frames (BUNDLE_FORMAT §2: frames are not evenly spaced, so no time axis) |
| T14 | **Contours** (`axes2`), in image pixel coordinates: centre-of-mass points (light blue, 20) joined by a light-blue line (width 3); the current centre of mass orange (dot 20, ring 15); **every** frame's contour in grey; the current contour orange, width 3. `axis equal`, with y pointing **up** (MATLAB's default, not the image's downward rows). | `:223-242` | Copies, including y up, so the picture matches MATLAB's (to confirm with the client in U4) |
| T15 | The shape-space plot sets a fixed position `[60 7.5 102 51]` (character units) every time it redraws. | `:192` | Drops: the web layout is responsive |

### 2.5 Slider

| # | Behaviour | Where | Web |
|---|---|---|---|
| T16 | For n > 1 frames: minimum 1, maximum n, value 1, step `1/(n − 1)`, so each click moves one frame. The frame is `floor(value)`. Dragging redraws continuously (a `ContinuousValueChange` listener). | `:61`, `:101-111`, `:173-180` | Copies, plus play/pause and arrow keys (U4) |
| T17 | **One frame**: maximum 1.1, value 1, step 0.5; the minimum is left as it was. *Corrected after A's review:* after an earlier track it is 1, and the slider moves but always gives frame 1. But for the first track after launch it is still the `.fig`'s **0**: a value below 1 gives index 0, so `x(0)` and `track.Contours{0}` fail (`:216`, `:240`). | `:181-183` | Changes: the slider is disabled and shows "frame 1 of 1" |
| T18 | The listener skips redrawing when the frame has not changed, except for frame 1, which always redraws (a comment says the author could not find why). | `:109` | Drops: redraw on change |

### 2.6 Saving movies

| # | Behaviour | Where | Web |
|---|---|---|---|
| T19 | The toolbar's save button asks for a `.tiff` name, **deletes** any existing `<name>_Movies` folder, and writes `ShapeSpace_Only/` and `Shapes_Only/`, each with `frame001.eps` … and a multi-page `_movie.tiff`, plus a combined multi-page TIFF at the chosen path (contours on the left, shape space on the right, 1024 × 1024). | `:420-501` | Not in Release 1 (U4 lists no export). Recorded for later; the web version would never delete a folder |
| T20 | *Added after A's review.* **Frames are paired with SCORE rows by order only.** The slider runs over the contours (`:129-130`), but the dot in shape space is the i-th `SCORE` row matching `cell_indices` (`:206`, `:216`). Nothing checks the frame number; a track with more contours than matching rows makes MATLAB fail. | `:129-130`, `:206`, `:216` | Changes: pairs by the bundle's explicit `points.frame` |

## 3. Deliberate differences (summary)

| What | MATLAB | Web | Ref |
|---|---|---|---|
| Track path in shape space | `cell_indices == AbsIdx`; wrong in Experiment 3 | By track id | T12 |
| Which entry a (stack, cell) opens | First match; duplicates and merged labels unreachable | Every track listed by id | T5, T6 |
| Stack menu | 1 … max, including empty numbers | Stacks that have tracks | T4 |
| Explorer selection | Exact SCORE match (`InteractiveShapeSlicer.m:345-360`); with duplicate points, the last match, listed twice | Indices, each shape once | plan §2, S19a |
| Empty group | Error | Message, no average | S18 |
| One-frame track | Slider moves, shows frame 1 | Slider disabled | T17 |
| Large group medoid | Always exact, O(n²) | Exact, or sampled and labelled "approximate" above about 20,000 shapes, if the client agrees at X0 | S17 |
| Movie export | TIFF and EPS per frame | Not in Release 1 | T19 |
| Cosmetic quirks | Double-drawn points, last-subplot-only labels, fixed axes position, frame-1 redraw | Not copied | S30, S32, S34, T15, T18 |

## 4. Checklists

**E6 (reference and display rules):** S10-S11 bins (golden), S14-S16 slice and square references (golden), S17 medoid with first-minimum ties (golden), S21 conjugate for slices and squares only, S22-S25 PCA (with S23's sign convention), sign (including S24's zero case), 45°, scale for strips only.

**U3 (Space Slicer):** S5-S8 options and defaults; S27-S31 layout, strips and colours (blue `[138 164 208]/255`, green `[167 188 68]/255`, orange `[237 94 48]/255`, grey lines); S33 and S43-S45 group colouring and "no group"; S34-S36 histograms and the square-average grid; S38-S40 both CSVs byte for byte, including one group (S46); S37 group averages.

**U4 (Cell Track Viewer):** T4-T8 choosing a track; T9-T10 centre of mass (golden, via C3); T11-T14 both plots and colours; T16-T17 slider; T12, T6, T20 known differences shown in the user guide.

**U6 (groups):** S42 stacks as the group key; S43 colours; S45 overlapping and empty groups.
