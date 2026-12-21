# Running `export_golden.m`: a guide for the person running it

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), working as developer A. **Date:** 2026-12-21 (ticket F5).
- **Time needed:** about 5 minutes of your time, plus waiting while MATLAB works (under 30 minutes).

## What this is for

We are building a web version of the ShapeSpaceExplorer viewers. To check that its average shapes, slices and tracks match MATLAB, we need MATLAB's own results for a few fixed cases on Experiment 1. `export_golden.m` computes them with the ShapeSpaceExplorer code and saves them in one file, `golden_exp1.json`. It only reads your data; it changes nothing.

## What you need

| | |
|---|---|
| MATLAB | Any recent release. The script has not been run yet (we have no MATLAB here), but it uses only long-established functions, so R2016b or later should work. |
| Toolboxes | **Statistics and Machine Learning Toolbox** and **Image Processing Toolbox**. To check, type `ver` in the MATLAB Command Window and look for both names. The script also checks and stops with a clear message if one is missing. |
| Data | Your **Experiment 1** analysis folder: the unzipped `experiment1_SSEresults.zip` from Zenodo (<https://zenodo.org/records/14999396>). The script uses two files in it: `CellShapeData_med.mat` and `BigCellDataStruct.mat`. |
| Memory | About 2 GB of free memory. Close other large programs if your computer has 8 GB or less. |
| Disk | About 10 MB for the output file. |

You do **not** need ShapeSpaceExplorer installed or on the MATLAB path: the script contains everything it uses.

## Steps

1. **Save the script.** Put `export_golden.m` in a folder of its own, for example `Documents\sse_golden` (Windows) or `Documents/sse_golden` (Mac).
2. **Open MATLAB** and go to that folder: in the *Current Folder* panel, browse to it, or type for example
   ```matlab
   cd('C:\Users\you\Documents\sse_golden')
   ```
3. **Run it**, giving your Experiment 1 folder and the output file name. On Windows, for example:
   ```matlab
   export_golden('D:\data\experiment1', 'golden_exp1.json')
   ```
   On a Mac:
   ```matlab
   export_golden('/Users/you/data/experiment1', 'golden_exp1.json')
   ```
   The output file is written into the current folder (step 2), unless you give a full path.
4. **Wait.** The script prints a line for each step with the time, for example:
   ```
   [10:02:11] export_golden 1.0.0 started.
   [10:02:12] MATLAB 2024a. Required toolboxes found.
   [10:02:12] Checksum of CellShapeData_med.mat (442 MB) ...
   [10:02:20] Loading D:\data\experiment1\CellShapeData_med.mat (this can take several minutes) ...
   ...
   [10:09:40] Case 1 of 5: fixed index sets ...
   ...
   [10:14:02] Done in 11.9 minutes. Wrote golden_exp1.json (4.1 MB).
   [10:14:02] All 5 cases succeeded. Please send golden_exp1.json to A.
   ```
   Loading the data is the slowest part. You can keep using the computer for other light work meanwhile.
5. **Send `golden_exp1.json` to A**, by email or however you usually send A files. It is a few MB.

## If something goes wrong

| What you see | What to do |
|---|---|
| `This script needs the Statistics and Machine Learning Toolbox ...` (or the Image Processing Toolbox) | Run it on a MATLAB that has the toolbox, or tell A. |
| `Folder not found: ...` or `Neither CellShapeData_med.mat nor CellShapeData_slim.mat is in ...` | Check the folder path in step 3: it must be the folder that contains the `.mat` files. Paths go in single quotes. |
| `Undefined function or variable 'export_golden'` | MATLAB is not in the folder where you saved the script: repeat step 2. |
| `Out of memory` | Close other programs and run it again. If it happens again, tell A. |
| `... of the 5 cases FAILED` at the end | The file is still written with everything that worked. Send it to A **together with** the red error lines printed above. |
| Any other red error text | Copy all of the red text into an email to A. A can also talk you through it on a call. |

Running it twice is safe: it overwrites the output file.

## What the output file contains

Only numbers computed from Experiment 1 (indices of shapes, outline coordinates, counts and centres of mass), plus a record of how they were made: the script version, the date, your MATLAB release and installed toolboxes, the computer type (for example `PCWIN64`), where MATLAB keeps `pca` and `poly2mask` (paths inside the MATLAB installation), the analysis folder path, and the size and MD5 checksum of the two input files. It contains no other information from your computer.
