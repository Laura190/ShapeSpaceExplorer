---
layout: default
title: Web Viewer Converter
permalink: /converter/
nav_order: 11
has_children: true
---

# Converting your results for the web viewer

> **Draft.** Written for a first conversion by a user on Windows. **Tested so far:** every
> command on these pages, typed as written, on Windows, macOS and Linux (GitHub's test machines,
> both the download and pipx, since 26 December 2026). **Not yet tested:** what only a person
> sees, such as the warnings Windows and macOS show, dragging a folder into a terminal, OneDrive
> and Windows' controlled folder access. Steps marked *to be confirmed* wait for that run.

The web viewer shows ShapeSpaceExplorer's results in a web browser. It can't read MATLAB's
`.mat` files directly, so a small program, the **converter** (`sse-convert`), turns an analysis
folder into a **bundle**: a folder of files that the viewer opens.

- **Nothing is uploaded.** The converter runs on your computer, and the viewer opens the bundle
  from your own disk. But if your **Documents** folder is synced to OneDrive (common on
  Windows 11) or iCloud, a bundle written there gets uploaded by that service: write it
  somewhere else, as the examples do (`C:\Users\you\SSE`). (*To be confirmed on Windows.*)
- **Your `.mat` files are not changed.** The converter only reads them.
- **Converting again is safe.** If you convert into a bundle that already exists, the old bundle
  stays until the new one is complete.

## What you need

- **Your analysis folder:** the folder where MATLAB saved `CellShapeData_slim.mat`,
  `BigCellDataStruct.mat`, `Bigcellarrayandindex.mat` and `Morphframe.mat`. If you set up groups
  in MATLAB (`Run_GroupSetup`), the same folder also holds `groups.mat`.
- **Disk space** for the bundle: about 55 MB for Experiment 1 (7,845 shapes) and about 210 MB for
  Experiment 3 (37,818 shapes). Allow twice that when you convert into an existing bundle,
  because both are kept until the new one is complete.
- **A terminal.** The converter has no window of its own: you type one command. On Windows that
  is **PowerShell**; on macOS, **Terminal**. The pages give every command in full.

## The steps

1. [Install the converter]({{ site.baseurl }}/converter/install/): download one file, or install
   it with pipx if you already use Python.
2. [Convert your analysis folder]({{ site.baseurl }}/converter/convert/): one command, then a
   check of the result.
3. If a message stops you, look it up in
   [When something goes wrong]({{ site.baseurl }}/converter/problems/), which also says what to
   send when you report a problem.

## For developers

The [Bundle format]({{ site.baseurl }}/converter/format/) page describes what the converter
writes, for anyone writing their own converter or reading a bundle in their own code. It has the
JSON schemas to download and a short Python example.

---

*Written by Claude (Opus 5.5, `claude-opus-5-5`), working as developer C, 2026-12-24: first
draft of the converter pages (plan ticket P3).*

*Revised 2026-12-24 by Claude (Opus 5.5, `claude-opus-5-5`) as C, after A's review of the
guide on master: OneDrive and iCloud upload a bundle written to a synced folder.*

*Updated 2026-12-25 by Claude (Opus 5.5, `claude-opus-5-5`) as C: the "For developers" section,
linking to the bundle format page (P3).*

*Updated 2026-12-26 by Claude (Opus 5.5, `claude-opus-5-5`) as C (week 9, P3): the Draft box says what has been tested, and where.*
