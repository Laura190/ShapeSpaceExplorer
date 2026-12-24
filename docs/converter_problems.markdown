---
layout: default
title: When something goes wrong
parent: Web Viewer Converter
permalink: /converter/problems/
nav_order: 3
---

# When something goes wrong
{: .no_toc }

When the converter can't go on, it prints one line starting `ERROR`, saying what is wrong, and
stops. It keeps your `.mat` files and any bundle you made earlier as they were. Find the message
below, put it right, and run the same command again.

1. TOC
{:toc}

## The wrong folder

These all mean the first folder in the command is not an analysis folder. Copy the folder's path
again ([how]({{ site.baseurl }}/converter/convert/#what-each-part-means)): it must be the folder
where MATLAB saved `CellShapeData_slim.mat`.

| Message | What it means |
|---|---|
| `ERROR …: no such folder` | there is no folder at that path: check its spelling, and put it in quotes if it has a space in it |
| `ERROR … is a file, not an analysis folder (give the folder that holds it)` | you gave one of the files: give the folder it is in |
| `ERROR … is not a ShapeSpaceExplorer analysis folder: it has none of CellShapeData_slim.mat, …` | the folder exists, but MATLAB's results are not in it: perhaps you gave the folder above or below it |
| `ERROR … is missing Morphframe.mat (needed: …)` | some of MATLAB's files are there, but not all: finish the MATLAB analysis for this folder, or copy the missing file in |

## Groups

| Message | What it means |
|---|---|
| `ERROR …groups.mat: no such file. Make it with MATLAB's group set-up (Run_GroupSetup), or give its path with --groups-mat FILE` | `--groups-mat` found no `groups.mat` in the analysis folder. Set up the groups in MATLAB, give the file's path as `--groups-mat="…"`, or leave `--groups-mat` out |
| `error: the following arguments are required: out` and `note: put --groups-mat after the folders, or write --groups-mat=FILE` | `--groups-mat` came before the folders: move it to the end of the command |
| `ERROR …groups.mat: group names repeat: …` | two groups have the same name: rename one in MATLAB's group set-up |
| `ERROR …groups.mat: groups overlap: …` | a stack is in two groups: each stack can be in one group only |
| `ERROR the groups conflict: stack 3 is in groups 'siKif1C' and 'extra'` | the same, between `groups.mat` and a `--group` you added by hand, or between two `--group` options |
| `ERROR …groups.mat: group … has no stacks` | a group is empty: remove it, or give it stacks |
| `INFO group …: stacks … have no shapes in this folder` | **normal**, not an error: those stack numbers have no shapes in this analysis |
| `WARNING group …: stacks … are above this folder's largest stack` | probably a typing mistake in a stack number, or a `groups.mat` from another experiment's folder. The conversion goes on, but check the groups |

## Writing the bundle

| Message | What it means |
|---|---|
| `ERROR … exists and is not a bundle; choose another output folder` | the second folder already holds other files. The converter only replaces a bundle, or fills an empty folder, so it never deletes your files: give a new folder name |
| `ERROR permission denied (….tmp). Choose an output folder you can write to, …` | you can't write in that place, for example in `Program Files` or a read-only network share: choose a folder in your Documents |
| `ERROR the disk is full (…). Free some space, or write to another disk, and run again` | the unfinished bundle has been removed: free some space, or write to another disk |
| `ERROR cannot clear …; close any program using it and try again` | (Windows) a program has a file of the old bundle open: for example the viewer, or File Explorer's preview. Close it and run again. The old bundle is kept |
| `Stopped.` | you pressed Ctrl-C. The unfinished bundle has been removed |

## Typing mistakes in the command

| Message | What it means |
|---|---|
| `error: the following arguments are required: --dataset-id, --dataset-revision, --title, --licence` | these four are always needed: copy the whole command from the [convert page]({{ site.baseurl }}/converter/convert/) |
| `ERROR dataset id '…': use lowercase letters, digits and '-'` | for example `sse-experiment-1`, not `Experiment 1` |
| `error: unrecognized arguments: …` | a word in the command is not an option: often a title or folder with a space in it but no quotes |

## Installing

- **Windows blocks the downloaded program:** see the warnings under
  [Windows]({{ site.baseurl }}/converter/install/#windows) on the install page.
- **pip stops with "requires a different Python":** your Python is too new (3.15) or too old
  (before 3.12). Install Python 3.13 and run `pipx install --python 3.13 …`.
- **pipx says "Cannot save pipx metadata … another account can change …"** (seen on Linux):
  pipx refuses to use a folder that other accounts may write to. On Linux, run
  `chmod g-w ~/.local ~/.local/bin` and install again. pipx's message names the folder.
- **After `pipx ensurepath`, `sse-convert` is not found:** close the terminal and open a new
  one.

## Anything else: please report it

Any other message, and above all a long message ending in a line such as `ValueError: …` (a
"traceback"), is a fault in the converter. Please report it to the person who gave you the
converter, or open an issue on
[GitHub](https://github.com/Laura190/ShapeSpaceExplorer/issues). Send:

1. **The whole line that `--version` prints**, for example
   `sse-convert 0.2.0 (commit 1c3f946458ed; Python 3.12.16 on Windows)`. It says exactly which
   build you have, so please copy all of it, not only the version number.
2. The command you typed.
3. Everything the converter printed, from the first line to the last. Copy it as text rather than
   a screenshot if you can: in PowerShell, select the text and press Enter (or right-click) to
   copy it.

Please don't send your `.mat` files unless asked: they can be large, and they are your data.

---

*Written by Claude (Opus 5.5, `claude-opus-5-5`), working as developer C, 2026-12-24: first
draft of the converter pages (plan ticket P3). The messages are copied from the converter,
version 0.2.0.*
