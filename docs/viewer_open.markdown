---
layout: default
title: Open a bundle folder
parent: Web Viewer
permalink: /viewer-guide/open/
nav_order: 1
---

# Open a bundle folder
{: .no_toc }

The viewer opens the folder the converter wrote: the one with `manifest.json` in it. If you choose
the folder above it by mistake, and it holds just one bundle, the viewer finds it.

1. TOC
{:toc}

## Three ways to open it

Open the [web viewer]({{ site.baseurl }}/viewer/). Then use whichever of these your browser offers:

- **Choose bundle folder…** (Chrome and Edge). A folder picker opens; choose the bundle folder
  and allow the browser to view its files when it asks.
- **Open bundle folder** (every browser). A file picker opens in folder mode; choose the bundle
  folder and confirm. Some browsers then ask whether to "upload" the files: they mean let the
  page read them. Nothing leaves your computer.
- **Drag and drop.** Drag the bundle folder from File Explorer or Finder anywhere onto the page.
  Drop the folder itself, not the files in it.

The line under the buttons then says what was opened, for example *"ShapeSpaceExplorer example
data, Experiment 3: 37,818 shapes in 112 stacks, … tracks, read in 85 ms, drawn in 900 ms."*

## Recent folders (Chrome and Edge)

After you open a folder with **Choose bundle folder…**, it is listed under **Recent folders**, with
its number of shapes and the date. Click it to open it again. The browser asks once per visit
whether the page may read the folder again: that is your browser's rule, not an error.

If the folder was moved or deleted, the viewer says so: open it again from its new place, or click
**Forget** to take it off the list. Recent folders are kept in this browser only.

## Your view in the address bar

The page's address keeps what you are looking at: the tab, the colouring, the camera, the Slicer's
counts, the track and frame. Bookmark it, or send it to a colleague who has the same bundle. When
the same bundle is opened from that address, the view comes back. An address made for another
dataset is ignored, with a note saying so.

The selection itself is not in the address. To keep a selection, save it as a CSV from the
Explorer.

## When something goes wrong

| Message | What it means |
|---|---|
| *The folder "…" has no manifest.json. Choose the bundle folder written by sse-convert.* | You chose a folder that isn't a bundle, or one more than one level above it. Choose the folder that holds `manifest.json` |
| *The folder "…" holds several bundles (…). Open one of them.* | You chose a folder with more than one bundle in it. Open one of the folders named |
| *This bundle uses format version 2, but this viewer reads version 1. Open it with a newer version of the viewer.* | The bundle was made by a newer converter than this viewer. Reload the viewer's page; if the message stays, ask for the newer viewer |
| *This bundle uses format version 0, but this viewer reads version 1. Convert the analysis again with the current sse-convert.* | The bundle was made by an old test version of the converter. Convert the analysis folder again |
| *… can no longer be read: it was moved, deleted or changed after the folder was opened, or the browser no longer has permission to read it. Open the bundle folder again …* | The file named was there when you opened the folder, but isn't readable now: you moved or renamed the folder, converted it again, or the browser's permission ran out. **Open the folder again.** The rest of the view keeps working |
| *… is damaged: its contents do not match the checksum in manifest.json. Copy the bundle again from where it came from, or convert it again with sse-convert.* | The file named isn't the one the converter wrote: a copy that went wrong, a disk error, or an edit. Copy or convert the bundle again |
| *… is … bytes but the manifest says …: the file is incomplete or from another bundle.* | A file was cut short (a copy that stopped part-way) or comes from another bundle. Copy or convert the bundle again |
| *The bundle has no file …* | A file the bundle needs is missing. Copy or convert the bundle again |
| *Drop a folder, not single files: the bundle folder written by sse-convert.* | You dropped files. Drop the folder that holds them |
| *"…" is no longer where it was opened from. Open it again from its new place, or forget it.* | (Recent folders) The folder was moved or deleted |
| *The browser did not allow reading "…". Open it again with "Choose bundle folder…", or forget it.* | (Recent folders) You said no when the browser asked, or it didn't ask. Use **Choose bundle folder…** |

A tab that a bundle can't use is greyed out, with the reason when you point at it. For example
*"This bundle has no tracks layer"*. That is not an error: the bundle was converted without that
part.

---

*Written by Claude (Opus 5.5, `claude-opus-5-5`), working as A (technical lead), 2026-12-25:
first draft (plan ticket P3). The messages are the viewer's own, from R3 (#123).*
