# Running `average_selection.m`: checking the web Explorer against MATLAB

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), working as developer A. **Date:** 2026-12-24 (ticket U2).
- **Time needed:** a few minutes per selection, mostly MATLAB loading the data.

## What this is for

The web viewer's Explorer averages the shapes you select, as MATLAB's Interactive Shape Slicer does. To check it, MATLAB computes the same average for the same shapes. The viewer saves a selection as a CSV file; `average_selection.m` reads that file and writes MATLAB's result.

## What you need

- **MATLAB**, any recent release. No toolbox is needed.
- **Your Experiment 1 analysis folder**, the one with `CellShapeData_med.mat` (or `CellShapeData_slim.mat`).
- **The selection CSVs:** ones you saved in the viewer with **Save selection CSV**, or the three we propose (`1-small-region.csv`, `2-stack-46.csv`, `3-large-region.csv`).

## Steps

1. Put `average_selection.m` and the CSV files in one folder, then go to that folder in MATLAB (the *Current Folder* panel, or `cd('C:\Users\you\Documents\sse_check')`).
2. Run it once for each CSV. On Windows, for example:
   ```matlab
   average_selection('D:\data\experiment1', '1-small-region.csv', '1-small-region-matlab.json')
   ```
   On a Mac, use a path such as `'/Users/you/data/experiment1'`.
3. Each run writes two files: the JSON, and a figure with the same name ending `.png` (the average in orange and the reference shape dashed). The last line it prints is `Done in … Please send both to A.`
4. **Send the JSON and PNG files to A.** If you like, compare each PNG with the viewer's figure for the same selection (the `…-viewer.svg` file, or the viewer itself).

A then runs `npm run validate -- --bundle <Experiment 1 bundle> --selection <csv> --matlab <json>` for each one, which checks that the shapes, the reference shape and the average all agree.

## If something goes wrong

| What you see | What to do |
|---|---|
| `Undefined function or variable 'average_selection'` | MATLAB isn't in the folder where you saved the script: repeat step 1. |
| `Folder not found` or `Neither CellShapeData_med.mat nor CellShapeData_slim.mat is in …` | Check the first path: it must be the folder that holds the `.mat` files. Paths go in single quotes. |
| `The CSV has indices outside 1 to …` | The CSV was saved from another dataset's bundle. Use the Experiment 1 folder, or tell A. |
| `The header row of … has no "index" column` | That file isn't a selection saved by the viewer. |
