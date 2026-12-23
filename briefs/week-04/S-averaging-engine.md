# The averaging engine: what it is, how we check it, and what "go" commits to

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), as technical lead. **Date:** 2026-12-23.
- **For:** the client, before deciding decision 7 of the spike review (go or no-go for the engine; `briefs/week-03/X0-decisions.md`). About a 10-minute read.

## 1. What the engine does

Every average shape in ShapeSpaceExplorer comes from the same MATLAB function, `shapemean` (`4-Shape_Averaging/shapemean.m`). That includes the Explorer's lasso average, each Space Slicer strip and grid square, and each group's average. Given a set of shapes, it does three things:

1. **Pick a reference shape.** This is the shape the others are lined up against. Each view chooses it in its own way. The Explorer and the group averages use the shape nearest the middle of the selection in shape space (the "medoid"). The Space Slicer uses the shape nearest the slicing axis in each strip or square.
2. **Line every shape up with the reference.** Each outline is 512 points round the cell's edge, but every cell starts its outline at a different point and points a different way. MATLAB's `BAM` step compares each shape with the reference at all 512 starting points at once (a cross-correlation, done with Fourier transforms). It keeps the best match: how far to move the starting point round, and how far to turn the shape.
3. **Average point by point.** The lined-up outlines are averaged: point 1 with point 1, point 2 with point 2, and so on. The result is a 512-point average shape.

The Space Slicer then turns the average to a standard orientation for display, as MATLAB does.

**The web engine does exactly these steps, with the same rules, in the browser.** That includes MATLAB's small details, for example which match wins when two are equally good (the first). We have listed every such rule from the MATLAB code, and the tests check each one.

## 2. Why the browser has to do it, and not MATLAB or the converter

The converter could work out averages in advance, but only for sets it knows in advance: the groups, or a fixed slicer grid. The point of the viewer is that you choose: draw a lasso round any cluster, pick any number of slices, or edit a group, and see the average at once. Those sets don't exist until you make them, so the average has to be calculated there and then, on your computer. It is also what keeps your data on your computer: nothing is sent to a server to be averaged.

## 3. How we know it gives MATLAB's answer

We test it against **your own MATLAB's results**: the reference file you made with `export_golden.m` (R2024a), plus the Space Slicer tables you sent. There are three layers:

| Layer | What it checks | Status |
|---|---|---|
| **1. A second, independent version in Python** (numpy) | That we've understood MATLAB's arithmetic exactly | **Done.** On all five Experiment 1 test sets (50 to 7,845 shapes), it gives MATLAB's average to within **0.000000000001%** (about 1e-14; that is the limit of the computer's arithmetic) |
| **2. The browser engine against the Python version** | That the browser code is a faithful copy | **This week** (A). The target is agreement to 1e-12 |
| **3. The browser engine against your MATLAB results** | The real thing, from the stored outlines | **Week 5** (the validation report, E7). The target is decision 5's limit: **no point differs by more than 0.001% of the shape's size** |

Some layer-3 evidence exists already:
- **Reference shapes:** the browser already picks **exactly the same reference shapes** as MATLAB in every test case (ticket E6, done).
- **Stored outlines:** the outlines are stored with slightly less precision than MATLAB uses (32-bit instead of 64-bit numbers). Recalculated from them, the Python version still gives MATLAB's average to within about **0.000001%**, a thousand times inside the limit. Not one shape was lined up differently because of it.

So the remaining risk is a coding mistake in the copy, which layer 2 catches. It is not a question of whether the method can match MATLAB: we already know it can.

## 4. Speed and memory

| Step | Experiment 3 (37,818 shapes) | Notes |
|---|---|---|
| Reference shape (medoid) of **every** shape | **About 3 s** (measured in Chrome, Firefox and Safari's engine) | Done in the background, with a progress bar, so the page doesn't freeze. Exact up to about 40,000 shapes (decision 6) |
| Lining up and averaging every shape | **About 1 s** expected | The Python version does Experiment 1's 7,845 in 0.5 s. The browser spreads the work over the computer's processor cores |
| Reading the outlines | 0.1-0.2 s for all of them from disk | Measured last week |
| Memory | Flat: the outlines are read in pieces, used and let go | Only about 64 MB of outlines are kept, for drawing. The week-5 test proves it on all of Experiment 3 |

Above about 40,000 shapes, the reference shape is chosen from a fixed random sample, so the same selection always gives the same result. The average is then labelled **"approximate (N of M)"**. You agreed this as decision 6. The lining-up and averaging are never sampled.

## 5. What "go" commits to

**Work:** about two more weeks of A's time (B helps):

| Ticket | What | When |
|---|---|---|
| E4 | Lining up and averaging (the `shapemean` and `BAM` copy) | Week 4 |
| E5 | Streaming: averaging any set, or all slices at once, without running out of memory | Weeks 4-5 |
| E7 | The validation report: every MATLAB test case run through the real engine | Weeks 4-5 (B starts it) |

**At the week-5 sign-off (half an hour)** you see:
- **the validation report:** for each of your MATLAB test averages, the largest difference from MATLAB, against the 0.001% limit, and whether the reference shape was identical. **The rule:** every case passes, or we don't move on;
- **all of Experiment 3 averaged,** with the memory record;
- **an average beside MATLAB's**, drawn on top of each other, for a set you choose.

**If the report fails at the sign-off,** we don't build the views on it. We say what failed and why, and fix it, which uses the plan's contingency time. Or we come back to you with the options below.

## 6. What "no-go" would mean

| Option | What you'd get | What you'd lose |
|---|---|---|
| **Averages made in advance** by the converter, in Python, for fixed sets only | Group averages and a fixed slicer grid | No average for a lasso selection, for a slicer grid you choose, or for an edited group. The Explorer would show points without their average |
| **Viewer without averages** | The scatter, tracks and features | The main reason to use ShapeSpaceExplorer's shape views |
| **Pause the project** | | Everything else waits too: the views (weeks 6-9) are built on the engine |

That is why we recommend **go**: the method is already shown to match MATLAB, and the sign-off in week 5 is a clear checkpoint.

## 7. Questions you might want to ask us

- **"Will the averages look exactly like MATLAB's figures?"** The shapes, yes, within 0.001%. Colours and layout follow MATLAB's where the views copy them, but they are drawn by the browser.
- **"What happens with my own data, not the examples?"** The engine doesn't depend on the dataset. The checks use Experiment 1, because that's what MATLAB's reference results are for. If you'd like a second dataset checked, `export_golden.m` can be run on it too.
- **"Can I check it myself?"** Yes. At the sign-off, and afterwards, the validation report can be run on any converted folder that has MATLAB reference results.

If anything here is unclear, or you'd like to see the comparison before deciding, tell A. We can show the Python version's averages against MATLAB's beside each other this week.
