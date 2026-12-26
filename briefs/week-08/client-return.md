# Message to the client, for when they're back

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), as technical lead. **Date:** 2026-12-25 (week 8).
- **For:** the project owner to send when the client is back. It replaces the week-7 client brief's open tasks, so they get one request, not five.
- **Before sending:**
  - attach the files named in task 1 (from `briefs/week-06/client-selections/`, with `web/validation/matlab/average_selection.m` and `AVERAGE_SELECTION_GUIDE.md`);
  - fill in the week in task 4;
  - check that the viewer link works;
  - attach `briefs/week-09/r4-device-sheet.md` for task 6 (from B's #146; merge that first).
- *Updated 2026-12-26 (week 9) by Claude (Opus 5.5, `claude-opus-5-5`) as technical lead:* task 6 added, the R4 device sheet with the keyboard question (project owner: no keyboard selection for now; ask the client during testing).

---

Welcome back. While you were away, all three views came together in the viewer, and it now says clearly when a bundle is damaged or has been moved. Everything that's left needs you. Below is all of it in one list, in the order that helps us most, with the time each takes. About **1 hour 35 minutes** in all, plus the conversion day in task 4.

## 1. The Explorer against MATLAB, on three selections (about 30 minutes)
This is the check we sent before you left; the files are attached again.
- Run `average_selection.m` once for each of the three CSVs, on your Experiment 1 folder. The one-page guide gives the exact line to type.
- Send us the **JSON and PNG** it writes for each, six files in all.
- Look at each PNG beside our picture of the same selection (the `…-viewer.svg` files). Do the shapes look the same to you?

It's the script's first run outside our machines, so if MATLAB gives an error, send us the whole message.

## 2. The Track Viewer against MATLAB's Cell Track Viewer (about 20 minutes)
At **https://laura190.github.io/ShapeSpaceExplorer/viewer/**, open your Experiment 1 folder and choose the **Track Viewer** tab. Open `CellTrackViewer` in MATLAB beside it.
- Pick two or three tracks in both, by stack and cell. Include one where two cells merged, if you know one.
- Step through the frames: with the arrow keys, the slider, and **Play**.
- Tell us anything that behaves differently from MATLAB: which tracks are listed, the path through shape space, the contours, how stepping and playing work. A few lines is plenty.

## 3. Optional: one more Space Slicer export (about 10 minutes)
Our Space Slicer matches yours exactly at 5 × 5. One more slice count would check the general case. If you have time, run the Space Slicer on Experiment 1 at **3 x-slices × 7 y-slices**, with the siKif1C and siControl groups, and send us:
- `4_Table_Square_Histograms.csv`;
- `4_Table_Group_Histograms.csv`;
- the combined figure (`.eps`).

## 4. A day to convert Experiment 1 on Windows (about 1 hour, on a day you choose)
You'll convert Experiment 1 on your Windows computer using only our written guide, then open the result in the viewer. **Which day in week ___ suits you?** If none does, tell us the first day that does. We'll send the converter and the guide's link the day before.

## 5. A first look at colouring by a shape feature (about 10 minutes)
In the viewer's **Explorer**, use **Colour by** to choose a feature: for example Dist_ratio (min/max ratio), Solidity, Eccentricity and Orientation.
- Do the colours make the differences you expect visible?
- Is anything hard to read: the colour bar, the scale, the shapes left grey because their value is missing?
- **Clamp to percentiles** trims the extreme values from the scale. Is that useful, or confusing?

A few lines is plenty.

## 6. The viewer on your own computer (about 20 minutes)
The attached sheet, *Trying the viewer on your computer*, walks through it step by step: no terminal, nothing to install. Please do it on your laptop, and on an 8 GB machine too if you have one; a copy of the sheet with your answers typed in is perfect. It tells us how the viewer runs on ordinary hardware, which our test machines can't. One step asks whether drawing a loop round the dots selects them in Safari, if you use a Mac: our automated test there can't tell us.

One more question while you're in the viewer. In this release, selecting dots on the plot needs a mouse or trackpad: there is no way to do it with the keyboard alone. Everything else (the Space Slicer, the Track Viewer, the menus) works from the keyboard. **Does anyone who will use the viewer need to select with the keyboard?** If so, we'll plan it for a later release.

---

Thank you. Once these come back, the last step is your acceptance check of the whole viewer, which we'll plan with you.
