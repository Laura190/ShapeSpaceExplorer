---
layout: default
title: Convert an analysis folder
parent: Web Viewer Converter
permalink: /converter/convert/
nav_order: 2
---

# Convert an analysis folder
{: .no_toc }

One command turns an analysis folder into a bundle, and a second one checks the result. The
examples use Experiment 1 from the ShapeSpaceExplorer example data; change the folders and the
details to your own.

1. TOC
{:toc}

## The command

Open PowerShell (Windows) or Terminal (macOS, Linux) in the folder that holds the converter, as
on the [install page]({{ site.baseurl }}/converter/install/). Then type the command on **one
line**: it is long, so copy it into a text editor first and change the two folders there.

**Windows (PowerShell):**

```powershell
.\sse-convert.exe convert "C:\Users\you\Documents\Experiment1" "C:\Users\you\SSE\Experiment1-bundle" --dataset-id sse-experiment-1 --dataset-revision 1 --title "Experiment 1 (siKif1C and siControl)" --licence CC-BY-4.0 --pixel-size-um 0.322 --frame-interval-min 5 --image-size-px 1024 1024 --groups-mat
```

**macOS and Linux:**

```bash
./sse-convert convert ~/Documents/Experiment1 ~/SSE/Experiment1-bundle --dataset-id sse-experiment-1 --dataset-revision 1 --title "Experiment 1 (siKif1C and siControl)" --licence CC-BY-4.0 --pixel-size-um 0.322 --frame-interval-min 5 --image-size-px 1024 1024 --groups-mat
```

If you installed with pipx, type `sse-convert` in place of `.\sse-convert.exe` or
`./sse-convert`.

### What each part means

| Part | Example | What it is |
|---|---|---|
| first folder | `C:\Users\you\Documents\Experiment1` | your **analysis folder**, where MATLAB saved `CellShapeData_slim.mat` and the other files |
| second folder | `C:\Users\you\SSE\Experiment1-bundle` | the **bundle** to create. It must not exist yet, or be an empty folder, or be a bundle made earlier (which is then replaced). The converter makes the folders above it if needed. Keep it out of a folder that OneDrive or iCloud syncs (often **Documents**): the service would upload it, and on Windows its syncing can hold files open, so a later conversion stops with "cannot clear" |
| `--dataset-id` | `sse-experiment-1` | a short name for the data set, in lower case with hyphens. Keep it the same each time you convert the same data |
| `--dataset-revision` | `1` | the data's own version. Raise it when the data change, for example after you re-run part of the MATLAB analysis |
| `--title` | `"Experiment 1 (siKif1C and siControl)"` | the title the viewer shows. Put it in quotes |
| `--licence` | `CC-BY-4.0` | the licence for the data, as an [SPDX identifier](https://spdx.org/licenses/), for example `CC-BY-4.0` or `CC0-1.0` |
| `--pixel-size-um` | `0.322` | the size of one image pixel, in micrometres |
| `--frame-interval-min` | `5` | the time between frames, in minutes |
| `--image-size-px` | `1024 1024` | the image width and height, in pixels |
| `--groups-mat` | | read the groups from `groups.mat` in the analysis folder ([below](#groups)) |

**Folder paths:** put each one in quotes if it has a space in it. To copy a folder's path: on
Windows, right-click the folder in File Explorer and choose **Copy as path** (on Windows 10, hold
Shift while you right-click); on macOS, drag the folder into the Terminal window, or select it in
Finder and press Option-Command-C.

**Calibration** (pixel size, frame interval, image size) is optional, and the converter never
guesses it. Take the values from your microscope's settings. Leave out any you don't know: the
viewer then shows lengths in pixels and times in frames.

The converter also takes `--description`, `--doi`, `--source-url` and `--citation`, which the
viewer shows with the data set. `.\sse-convert.exe convert --help` lists every option.

### Groups

- `--groups-mat` reads the groups you set up in MATLAB with `Run_GroupSetup`, from `groups.mat`
  in the analysis folder. The groups keep the order and colours they have in MATLAB.
- To read a `groups.mat` from somewhere else, write `--groups-mat="C:\path\to\groups.mat"`, with
  the `=`.
- Keep `--groups-mat` **after the two folders**, as in the examples. Before them, the converter
  would take the analysis folder for the groups file, and it stops with "put --groups-mat after
  the folders".
- To give groups by hand instead, use `--group NAME=STACKS` once for each group, for example
  `--group siKif1C=1-45 --group siControl=46-88`.
- Without groups, leave `--groups-mat` out. You can make groups later in the viewer.

## What you should see

Converting Experiment 1 took **about 70 to 80 seconds** on the development computer (Linux). A
dataset of about 38,000 shapes (Experiment 3) takes **about 5 minutes** with the downloaded
converter, and needs about 600 MB of memory. A laptop may take two or three times as long. With the downloaded
converter, nothing appears for the first few seconds (about 3 on Windows).

The converter then prints what it is doing, one step at a time. A successful run of Experiment 1
looks like this (shortened):

```text
INFO read 2 groups from groups.mat: siKif1C, siControl
INFO model ...
INFO dropped empty BigCellDataStruct entry 16 (no Stack_number, no frames)
...
INFO dropped 17 empty entries of 186
INFO model done in 22.1 s (peak memory 137 MB)
INFO points ...
INFO features ...
INFO 19 features: Area, MajorAxisLength, MinorAxisLength, Eccentricity, Orientation, ...
INFO groups ...
INFO group siKif1C: 5009 shapes
INFO group siControl: 2836 shapes
INFO group siKif1C: stacks 15,18,22-23,40-41,43 have no shapes in this folder
INFO group siControl: stacks 59,64,85 have no shapes in this folder
INFO shapes ...
INFO tracks ...
INFO 169 tracks in 23 blocks
INFO checks (BUNDLE_FORMAT section 11) ...
INFO wrote C:\Users\you\SSE\Experiment1-bundle: points+features+groups+shapes+tracks layers, 54.3 MB, in 68 s
```

The last line, starting `INFO wrote`, means the bundle is complete. Two kinds of line look like
warnings but are normal:

- **"dropped empty BigCellDataStruct entry"**: MATLAB left some entries empty, and the converter
  skips them.
- **"stacks … have no shapes in this folder"**: a group names stack numbers that have no shapes
  in this analysis, for example stacks that were left out of the analysis. Experiment 1 has 10
  of them. It would be worth a look only if the stack numbers are higher than any in your
  experiment.

A line starting `ERROR` means the converter stopped, and the bundle was not written (or the old
one was kept). Look the message up in
[When something goes wrong]({{ site.baseurl }}/converter/problems/).

To stop a conversion, press **Ctrl-C**. The converter prints "Stopped." and removes the
unfinished bundle.

## Check the bundle

```powershell
.\sse-convert.exe check "C:\Users\you\SSE\Experiment1-bundle"
```

On macOS and Linux: `./sse-convert check ~/SSE/Experiment1-bundle`. It takes a second or
two, and prints:

```text
ok   C:\Users\you\SSE\Experiment1-bundle passes every check
```

`check` reads the whole bundle again and makes sure its files are complete and agree with each
other: the same checks the converter ran before it finished. Use it when you are unsure whether a
bundle is complete, for example after copying it to another computer.

## Open the bundle in the viewer

Open the [web viewer]({{ site.baseurl }}/viewer/), preferably in Chrome or Edge, and choose the
bundle folder (or drag the folder onto the page). The bundle stays on your computer. The
[viewer's guide]({{ site.baseurl }}/viewer-guide/) says how to open it and what each view does.

---

*Written by Claude (Opus 5.5, `claude-opus-5-5`), working as developer C, 2026-12-24: first
draft of the converter pages (plan ticket P3). The output above is from a real run of
Experiment 1, with only the folder names changed.*

*Revised 2026-12-24 by Claude (Opus 5.5, `claude-opus-5-5`) as C, after A's review of the
guide on master: the example bundle goes in `SSE`, outside Documents, and why.*

*Updated 2026-12-25 by Claude (Opus 5.5, `claude-opus-5-5`) as A: the last section links to the
viewer's guide (P3).*

*Updated 2026-12-25 by Claude (Opus 5.5, `claude-opus-5-5`) as C: Experiment 3's time and memory
with the downloaded Linux converter (run #30), for P3 and C4.*
