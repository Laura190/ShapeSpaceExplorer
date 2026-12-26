# Release notes draft: Release 1

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), working as A (technical lead). **Date:** 2026-12-26 (week 9, P5 preparation).
- **What this is:** the text of the GitHub release for `viewer-v1.0.0`. At P5, everything from the line below down is copied into `release-files/notes.md` (`web/RELEASING.md`, step 5), with the date filled in and the links checked.
- **Sources:** `web/CHANGELOG.md` for what's in it; `docs/viewer_browsers.markdown` for the browsers and limits. If those change before P5, change this too.

---

# ShapeSpaceExplorer web viewer, Release 1

*Viewer 1.0.0 and converter (`sse-convert`) 1.0.0, released YYYY-MM-DD.*

The **web viewer** shows ShapeSpaceExplorer's results in a web browser: the shape space, average
shapes, the Space Slicer and the Cell Track Viewer, as in the MATLAB tools. It reads your data from
your own disk. **Nothing is uploaded and nothing is installed.**

The viewer can't read MATLAB's `.mat` files directly. The **converter**, a small program you run
once per analysis, turns your analysis folder into a **bundle**, a folder the viewer opens.

## How to start

1. **Download the converter** for your computer, from the files below:

   | Your computer | File |
   |---|---|
   | Windows | `sse-convert-Windows-X64.zip` |
   | Mac with Apple silicon (2021 or later) | `sse-convert-macOS-ARM64.zip` |
   | Linux (Ubuntu 22.04, Debian 12, Fedora 36 or newer) | `sse-convert-Linux-X64.zip` |

   On an Intel Mac, or if you use Python, install it with pipx instead. The
   [install page](https://laura190.github.io/ShapeSpaceExplorer/converter/install/) covers both,
   and the warnings Windows and macOS show for a downloaded program.
2. **Convert your analysis folder** (the folder where MATLAB saved `CellShapeData_slim.mat`): one
   command, given in full on the
   [convert page](https://laura190.github.io/ShapeSpaceExplorer/converter/convert/).
3. **Open the viewer** at <https://laura190.github.io/ShapeSpaceExplorer/viewer/> and choose the
   bundle folder.

The [user guide](https://laura190.github.io/ShapeSpaceExplorer/viewer-guide/) explains each view.

## What you can do

- **Explorer:** select shapes in the shape space with a lasso or a rectangle and see their exact
  average shape, its reference shape and the selected outlines. Colour the points by stack, group
  or any shape feature. Save the average as SVG or PNG and the selection as CSV.
- **Space Slicer:** cut the shape space into slices, with each slice's average shape and a
  histogram per grid square, by group. The CSV tables match MATLAB's.
- **Track Viewer:** follow one cell through the shape space, frame by frame, with its raw contour.
- **Groups** from your MATLAB `groups.mat`, or made in the viewer.
- Before a long computation, the viewer says how long it expects and offers a quicker, labelled
  sample.
- The page's address keeps your view, so a bookmark brings it back.

The full list is in the [changelog](https://github.com/Laura190/ShapeSpaceExplorer/blob/viewer-v1.0.0/web/CHANGELOG.md).

## Browsers

Current desktop **Chrome**, **Edge**, **Firefox** and **Safari**. For large data sets, Chrome or
Edge: they open the folder with a folder picker and remember it. The viewer needs WebGL, which every
current desktop browser has. Phones and tablets aren't covered.

*To settle before release (RELEASING.md step 0):* whether selecting works in Safari. If R4's real
Mac doesn't confirm it, add: "In Safari, selecting shapes on the plot doesn't work yet: use Chrome,
Edge or Firefox to select." 

## Known limits

- Bundles open from your own disk only; opening one from a web address comes later.
- One bundle at a time.
- The selection isn't saved with the page's address: save it as CSV.
- Groups you save are kept in that browser on that computer; export them to move them.
- The overlay draws at most 1,000 of the selected outlines. Above 40,000 selected shapes the
  reference shape comes from a fixed sample, and says so. The average itself is always exact.
- Memory: opening Experiment 3 (37,818 shapes) takes about 450 MB in the browser, and averaging all
  its shapes about 1 GB for a while. **8 GB of memory is the smallest we tested;** smaller computers
  are untested.

## Files

| File | What it is |
|---|---|
| `sse-convert-Windows-X64.zip` | `sse-convert.exe`, and `THIRD-PARTY-LICENCES.txt` |
| `sse-convert-macOS-ARM64.zip` | `sse-convert.tar.gz` (holds `sse-convert`), and `THIRD-PARTY-LICENCES.txt` |
| `sse-convert-Linux-X64.zip` | `sse-convert.tar.gz` (holds `sse-convert`), and `THIRD-PARTY-LICENCES.txt` |
| `SHA256SUMS.txt` | the SHA-256 of each zip, to check a download |

Each `THIRD-PARTY-LICENCES.txt` gives the licences of everything inside that program (Python,
NumPy, SciPy, h5py and the rest). The viewer's are linked from its page.

## Problems and questions

Please open an issue on [GitHub](https://github.com/Laura190/ShapeSpaceExplorer/issues). For the
converter, include the whole line `sse-convert --version` prints; for the viewer, your browser
and the line at the foot of the page. Please don't attach your data unless asked.
