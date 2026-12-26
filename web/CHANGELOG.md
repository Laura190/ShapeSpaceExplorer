# Changelog: the web viewer and its converter

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), working as A (technical lead). **Date:** 2026-12-26 (week 9, P5 preparation).

This file lists what changed for the people who use the **web viewer** (`web/viewer/`, served at
`/viewer/` on the project's GitHub Pages site) and the **converter**, `sse-convert`
(`web/converter/`), which turns a MATLAB analysis folder into a bundle the viewer opens. The MATLAB
toolbox itself is not covered here.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/). The viewer and the
converter are released together, under one tag, `viewer-vX.Y.Z`, and with the same version number (project owner, 2026-12-26).
The bundle format has its own number (`format_version`, `web/schema/BUNDLE_FORMAT.md` §10), which
changes only when the files a bundle holds change.

## [Unreleased]: Release 1 (viewer 1.0.0, converter 1.0.0, bundle format 1)

The first release. It shows ShapeSpaceExplorer's results in a web browser, as the MATLAB tools do,
for one data set at a time, from your own disk. *The date and the tag are written at P5, the day
the client signs off (`web/RELEASING.md`).*

### Added: the viewer

**Opening a data set**
- Open a bundle folder with **Choose bundle folder…** (Chrome and Edge), **Open bundle folder**
  (every browser) or by dragging the folder onto the page. Chrome and Edge list it under **Recent
  folders** next time.
- Nothing is uploaded and nothing is installed: the page reads the bundle from your disk, in the
  browser. Your bundle is never changed.
- Experiment 3 (37,818 shapes) opens in under a second on a 2012 desktop.
- The page's address keeps the view (the tab, the colouring, the camera, the Slicer's counts, the
  track and frame), so a bookmark or a link sent to a colleague with the same bundle brings it back.
  It never holds data, and never the selection.
- A plain message for each thing that can go wrong: a folder that isn't a bundle, a bundle from a
  newer or older converter, a file that was moved, changed, damaged or cut short after the folder
  was opened (every file is checked against its checksum the first time it is read).

**Explorer** (MATLAB's Interactive Shape Slicer)
- The shape space, one point per shape. Pan, zoom, and select shapes with a lasso (Shift-drag) or
  a rectangle.
- The **average shape** of the selection, always exact, with its reference shape (the medoid, as in
  MATLAB), and up to 1,000 of the selected outlines drawn behind it.
- Before an average that would take more than about 3 seconds, the viewer says how long it expects
  and how much memory it needs, and offers to run it, to use a fixed sample of about 1 second's
  worth (labelled "approximate (N of M)" everywhere it appears), or to cancel.
- **Colour by** stack, group, or any shape feature in the bundle, with its unit, a colour bar and a
  percentile clamp. Orientation uses a colour scale that wraps round.
- **Groups:** the groups from MATLAB's `groups.mat`, or your own, made in the group editor (a name
  and stack ranges such as `1-45`). Saved in the browser, or exported to and imported from
  `groups.json`.
- **Save** the average as SVG or PNG, and the selection as a CSV of shape numbers with their stack,
  track and frame.
- **Open its track:** from one selected shape to its track in the Track Viewer, at that frame.

**Space Slicer**
- The shape space cut into 1 to 50 slices on each axis, with the average shape of each slice along
  the edges (blue along x, green along y, as in MATLAB).
- A histogram per grid square, by group when groups are set.
- The same CSV tables as MATLAB's `Square_Histograms` and `Group_Histograms`; the figure and the
  histograms as SVG or PNG.

**Track Viewer** (MATLAB's Cell Track Viewer)
- One cell's track: its path through the shape space and its raw contour, frame by frame, with the
  path of its centre of mass.
- Step with the buttons, the slider or the arrow keys, or play to the end. Stack labels are those in
  your files, gaps and merged cells (such as `6+7`) included.

**Everywhere**
- Works with the keyboard, except for the plot itself: selecting shapes (by drawing on the plot),
  panning and zooming need a mouse or trackpad. The Space Slicer and the Track Viewer need no selection. A
  colour-blind-safe palette (Okabe-Ito) for groups. No accessibility violations found by axe-core in
  the engines of Chrome, Firefox and Safari.
- A status line saying what the viewer is doing, its frame rate, and what it found out about your
  computer.
- The licences of the code the viewer is built from, linked from the page.

### Added: the converter (`sse-convert`)

- `sse-convert convert <analysis-folder> <bundle-folder>` reads the MATLAB analysis files
  (`CellShapeData_slim.mat`, `BigCellDataStruct.mat`, `Bigcellarrayandindex.mat`,
  `Morphframe.mat`) and writes a bundle. Your `.mat` files are never changed.
- Groups from MATLAB's `groups.mat` (`--groups-mat`), in MATLAB's order and colours, or given by
  hand (`--group NAME=STACKS`).
- Optional calibration (pixel size, frame interval, image size), never guessed; without it the
  viewer shows pixels and frames.
- `sse-convert check <bundle-folder>` reads a bundle again and makes sure its files are complete and
  agree with each other: for example after copying it to another computer.
- Converting into an existing bundle is safe: the old bundle stays until the new one is complete,
  and an interrupted run leaves it as it was.
- One plain line for each user mistake (a wrong folder, a missing file, no permission, a full disk,
  Ctrl-C) instead of a Python traceback.
- `sse-convert --version` names the version, the git commit it was built from, and the Python it
  runs on. The bundle records the same.
- **Install:** a one-file program for Windows, macOS (Apple silicon) and Linux, downloaded from the
  release, with the licences of everything inside it (`THIRD-PARTY-LICENCES.txt`); or
  `pipx install` from the repository, which needs Python 3.12, 3.13 or 3.14 on the computer
  (Ubuntu 22.04 and Debian 12 come with older ones: use the download there). Intel Macs use pipx.

### Added: documentation
- The user guide on the project's docs site: *Web Viewer Converter* (install, convert, when
  something goes wrong) and *Web Viewer* (open a bundle, the views, browsers and limits).
- The bundle format, published as the docs page *Bundle format* with its JSON schemas and a Python
  example, for anyone reading bundles in their own code.

### Known limits
See *Browsers and limits* in the user guide. In short: local bundles only (opening one from a web
address comes later); one bundle at a time; desktop browsers only; the selection is not saved with
the page's address.

<!-- At P5: replace "[Unreleased]" with "[1.0.0] - YYYY-MM-DD" and add the link below.
[1.0.0]: https://github.com/Laura190/ShapeSpaceExplorer/releases/tag/viewer-v1.0.0
-->

## Converter versions before Release 1

Development versions, never released. Details in `web/converter/docs/versioning.md`.

- **0.2.0** (2026-12-23): `--groups-mat`, plain one-line messages, Python below 3.15, the commit in
  `--version` and in the bundle. This is the version the client's week-9 test uses.
- **0.1.0** (2026-12-21): first version.
