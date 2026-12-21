# Week 1 brief: client

Thank you for working with us on the ShapeSpaceExplorer web viewer. This week the developers set up the project and start reading the data. We need about **1 to 2 hours of your time** this week, spread over four small tasks. None of them needs any programming.

## Why we need you this week
The web viewer must give the same results as the MATLAB tools you already use. To prove that, we ask you to run a short MATLAB script on Experiment 1. It saves MATLAB's own results (average shapes, slices, cell-track positions) to one file, and we test the web version against that file. You run the script next week. This week we only need your computer to be ready for it, and a date.

## Your tasks

### 1. Check your MATLAB set-up (5 minutes, any time before day 4)
In MATLAB, type `ver` and press Enter. Please send the tech lead (A):
- your MATLAB release (for example R2023b), and
- whether these two toolboxes are in the list: **Statistics and Machine Learning Toolbox** and **Image Processing Toolbox**. The script needs both, because the MATLAB tools use them.

If either is missing, tell us. We will find a way round it.

### 2. Make sure you have the Experiment 1 analysis folder (10 minutes)
The script needs these two files from the Experiment 1 results, in one folder:
- `CellShapeData_med.mat`
- `BigCellDataStruct.mat`

*(Updated 2026-12-21 by Claude (Opus 5.5, `claude-opus-5-5`), working as A: `CellShapeData_med.mat` replaces `CellShapeData_slim.mat`, because only `_med` has the stored values the script checks against, and `Bigcellarrayandindex.mat` is not needed. Both files are in the Zenodo zip.)*

If you don't already have them, they are in `experiment1_SSEresults.zip` on Zenodo: `https://zenodo.org/records/14999396` (1.9 GB download). Unzip it and note where the folder is. You don't need Experiment 3 for this.

### 3. Agree a date to run the script (2 minutes)
On **day 4** the tech lead sends you two files:
- `export_golden.m`, the script, and
- `RUN_GUIDE.md`, a one-page guide.

The script is run with one command, `export_golden('<your Experiment 1 folder>', '<output file name>.json')`, and should take under 30 minutes. Please choose a day **next week (week 2)** to run it, and tell A the date. When it has finished, send the output `.json` file to A, by email or however you usually send A files (it is small, a few MB at most). A stores it with the team's data. *(Updated 2026-12-21 by Claude (Opus 5.5, `claude-opus-5-5`), working as A: the team's data folder is on the development machine, so there is no shared-folder link.)* If anything goes wrong, send A the error message: A can talk you through it on a call.

### 4. Day 5 check-in with the tech lead (30 minutes)
Please come with your answers to these questions, or tell us who would know:

1. **Safari testing:** do you or your group have a Mac we could use for an hour or two later in the project? The viewer must work in Safari, and Safari only runs on Macs.
2. **Browser versions:** we plan to support the current and previous major versions of Chrome, Edge, Firefox and Safari on desktop computers. Is that enough for your users?
3. **Experiment 1 groups:** we will colour Experiment 1 as **siKif1C = stacks 1-45** and **siControl = stacks 46-88**. Are those the right names, and do you have preferred colours?
4. **Experiment 3 groups:** do you have any `groups.mat` files, or other group definitions, for Experiment 3 or other analyses? If so, please share them.
5. **Shape features:** which measurements (for example Area or Circularity) do you most want to colour the plots by? We will include them all, but this tells us which to test first.
6. **Hosting:** to share datasets online, someone needs to own a small cloud storage account (needed around week 9). Who in your institution could own and pay for it? A name is enough for now.
7. **Future datasets** (no rush): will all future datasets be public, or will some need restricted access?

**Your answers (received in writing 2026-12-21; recorded by Claude (Opus 5.5, `claude-opus-5-5`), working as C).** Thank you. The plans are updated to match.

| # | Your answer | What we do with it |
|---|---|---|
| 1 | Yes, you have a Mac we can use for Safari testing | We will ask to book it for the Safari checks (R4, around week 6-7) and for a first look before then |
| 2 | Yes, current and previous major versions are enough | That is now our supported list |
| 3 | The names siKif1C and siControl are correct; no colour preference | We choose colours that are easy to tell apart, including for colour-blind users |
| 4 | No group definitions for Experiment 3 | Experiment 3 opens with no groups; you can make your own in the viewer (name plus stack ranges) |
| 5 | Most wanted: min/max ratio, solidity, eccentricity, orientation | We test these four first. We read "min/max ratio" as `Dist_ratio` (shortest over longest distance from the cell's centre to its edge); please tell us if you meant something else |
| 6 | Hosting: the client | You will own the storage account. We will contact you before week 9 to set it up |
| 7 | Some future datasets will be public, some will stay on the user's own computer | Public data goes online; private data is opened from the user's own folder and never uploaded. No login system is needed |

## What you can expect from us
- Day 4: the script and run guide.
- Day 5: the check-in, with notes sent to you afterwards.
- Week 3: a first look at your data in a web browser (Experiment 3, all 37,818 shapes), and the end-of-spike review, where we ask for your go-ahead.
