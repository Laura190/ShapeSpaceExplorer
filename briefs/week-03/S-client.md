# Week 3 brief: client

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), as technical lead. **Date:** 2026-12-22.

Week 2 went well. Experiments 1 and 3 now convert into the web format: Experiment 3 takes under 7 minutes and comes to about 215 MB. On the development computer, the web viewer reads Experiment 3's 37,818 shapes from a folder and draws them in under half a second. This week the viewer goes online, and we hold the spike review. We need about **1½ hours** of your time.

## Your tasks

### 1. Check the viewer in your own browsers (about 15 minutes, once we send the link)
Mid-week, the project owner will send you a short sheet and a link to a check page on the project's website. The page opens a folder from your computer and reports whether your browser can read it. **Nothing is uploaded.** Please try it in each browser you have: Chrome, Edge, Firefox, and Safari on your Mac. Then send back the filled-in table. This is the first test in real browsers on your computers. So far we have only tested on our development machine.

### 2. The spike review (half an hour to an hour, end of the week)
At the review we will:
- show Experiment 3 in the browser, opened from a folder on a computer;
- explain the choices made so far, with a one-page summary sent the day before;
- ask for your go-ahead to build the averaging engine, which is checked against MATLAB at the sign-off in week 5.

If the date isn't fixed yet, please tell A which days work. Please also confirm a date in **week 5** for the engine sign-off (half an hour).

### 3. Two decisions we'll ask for at the review
We sent these last week. Please come with an answer, or questions:
1. **How close is close enough?** The web average shape counts as matching MATLAB's when no point differs by more than 0.001% of the shape's size.
2. **Very large selections.** Beyond about 20,000 selected shapes, the reference shape for an average would be chosen from a random sample, and the result labelled "approximate".

### 4. The MATLAB Space Slicer tables: done
*Updated 2026-12-23.* Thank you for finding the problem and re-running: the new tables match our reference in every square and group. They are now the reference for our Space Slicer. *Both answered 2026-12-23, thank you.* `groups.mat` matches. In every published copy, lines 514-527 are the end of `compSliceGrouping` and the start of the next function, so your clone must have had a local edit there. The published code gives the right counts. Optional: if you can send the lines you commented out, or the output of `git diff 4-Shape_Averaging/SpaceSlicer.m` in your clone, it closes the record.

*Asked earlier:*
1. **What you changed in `compSliceGrouping`:** a diff, or the file before and after, and where that copy came from. The copy in the project repository already gives the right counts, so we'd like to know where the faulty copy came from.
2. ~~The `groups.mat` you used.~~ Received.

*Earlier request, 2026-12-22, now answered:* Thank you for the two tables. They count only **928 of Experiment 1's 7,845 shapes**: the bottom two rows are all zeros, and the middle row is low. The 928 are exactly the shapes in the lower half of the y range. MATLAB's own reference run last week counted all 7,845, so something differed in this run. Could you:
1. send the figure `4_ShapeSlicer_combined` (`.fig` or `.eps`) from the same folder, and say whether it shows points above the middle horizontal line;
2. tell us which copy of ShapeSpaceExplorer ran (folder and version or download date), whether anything in it was changed, and which MATLAB version;
3. send the `groups.mat` you used;
4. run it once more with the same settings and send both tables again.

Details: `briefs/week-03/Q11-slicer-csv-check.md`. We need them by **week 6**.

## What you can expect from us
- Mid-week: the browser check link.
- The day before the review: a one-page summary of the decisions.
- Week 4: work on the averaging engine; nothing needed from you.
