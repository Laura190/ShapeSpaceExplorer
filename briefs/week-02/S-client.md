# Week 2 brief: client

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), as technical lead. **Date:** 2026-12-21. **Updated 2026-12-22:** task 1 now asks for both Slicer tables, not one.

Thank you for running the MATLAB reference script so quickly last week: every case worked first time, and the team now has MATLAB's own results to test against. This week we need about **30 minutes** of your time.

## What changed since last week
- **No storage to set up for now.** We decided the first release will open data from the user's own computer only. If you received a request to set up a Cloudflare storage bucket, you can ignore it; we'll come back to online datasets once the viewer works.
- **Something we found in the MATLAB Cell Track Viewer.** For Experiment 3, the Track Viewer draws a cell's path through shape space using the wrong shapes for 829 of its 836 tracks. The contours it shows are right, but the path beside them belongs to other frames. Experiment 1 is not affected. It's a display problem in the viewer only and doesn't change any saved results. The web viewer will show the right path. Details: implementation plan §2, "Smaller points".

## Your tasks

### 1. One more MATLAB export (about 10 minutes, any time before week 6)
To check our Space Slicer against yours, please run the MATLAB Space Slicer once on **Experiment 1** with:
- 5 slices along x and 5 along y, and
- groups on: **siKif1C = stacks 1-45**, **siControl = stacks 46-88**. The Slicer reads these from a `groups.mat` file in the analysis folder, made with the group set-up tool, as you would normally.

It writes its tables into `Figures/SpaceSlicer/Slicer_5x_5y/` inside the analysis folder. Please send **all the `.csv` files in that folder** to the tech lead (A), and the `groups.mat` you used, so we know exactly which groups produced them. We need at least `4_Table_Square_Histograms.csv` (counts for all shapes) and `4_Table_Group_Histograms.csv` (counts per group, written only when groups are on).

### 2. Put two meetings in the diary (5 minutes)
- **Spike review, end of week 3** (half an hour to an hour): you'll see Experiment 3's 37,818 shapes in a web browser, opened from a folder on a computer, and we'll ask for your go-ahead for the next stage.
- **Engine sign-off, week 5** (half an hour): we show that the web version's average shapes match MATLAB's.

Please tell A which dates work.

### 3. Two questions to think about before the spike review
1. **How close is close enough?** We plan to treat the web average shape as matching MATLAB's when no point differs by more than 0.001% of the shape's size. Is that acceptable, or would you rather judge by overlaying the shapes?
2. **Very large selections.** Choosing the reference shape for an average gets slow beyond about 20,000 selected shapes. For those, we'd like to choose it from a random sample and label the result "approximate". Would that be acceptable for your work?

## What you can expect from us
- During the week: a first scatter plot of Experiment 3 drawn in the browser.
- End of week 3: the spike review.
