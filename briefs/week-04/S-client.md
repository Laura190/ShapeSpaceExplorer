# Week 4 brief: client

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), as technical lead. **Date:** 2026-12-23.

Thank you for the Space Slicer tables and `groups.mat`. The re-run matches our reference exactly, in every square and for both groups. It is now the reference for the web Space Slicer.

The viewer is now online at **https://laura190.github.io/ShapeSpaceExplorer/viewer/**. It opens a converted data folder from your computer and draws all of Experiment 3. Nothing is uploaded. This week we hold the spike review we planned for last week. We need about **2 hours** of your time.

## Your tasks

### 1. The go decision for the averaging engine (done) and the sign-off date
*Updated 2026-12-23.* Thank you for agreeing decisions 1 and 3-6. You asked for more about the averaging engine before deciding on decision 7. It's in **The averaging engine: what it is, how we check it, and what "go" commits to** (`briefs/week-04/S-averaging-engine.md`): what the engine does, how we check it against your MATLAB results, speed and memory, and what go and no-go would each mean. If you'd like, A can also show you the averages beside MATLAB's this week. *Answered 2026-12-23: **go**, thank you.* Still needed: a date in **week 5** for the engine sign-off (half an hour).

Decision 2 (laptops with built-in graphics) is settled by your laptop check (task 2).

*The review as planned, for reference.* At the review we'll ask you to:
1. **agree the decisions or change them.** These are the drawing library, how the data is stored, and two questions we sent before:
   - **How close is close enough?** The web average counts as matching MATLAB's when no point differs by more than 0.001% of the shape's size. Our first calculations are already about 1,000 times closer than that.
   - **Very large selections.** We've measured that the exact reference shape for all 37,818 shapes of Experiment 3 takes about 3 seconds, so we propose staying exact up to about **40,000** shapes (we said 20,000 before), and labelling larger selections "approximate".
2. give a **go or no-go** for building the averaging engine;
3. fix a date in **week 5** for the engine sign-off (half an hour).

If day 1 or 2 doesn't suit, tell A which day does.

### 2. Check the viewer in your own browsers and on your laptop (about 45 minutes)
The project owner sends you a short sheet with two links, if they haven't already:
- **a folder check:** does your browser read a folder? Please try Chrome, Edge, Firefox, and Safari on your Mac;
- **new this week, a drawing check on your laptop with built-in graphics:** how smoothly does it draw Experiment 3? This is the one measurement we couldn't make ourselves. The steps are on a separate sheet, *Drawing check on a laptop with built-in graphics* (about 30 minutes). We send the Experiment 3 data folder with it.

Please send back the filled-in tables and the copied results.

### 3. Optional: the lines you commented out
If it's easy, please send the lines you commented out in your copy of `SpaceSlicer.m` (around lines 514-527), or the output of `git diff 4-Shape_Averaging/SpaceSlicer.m` in your copy. It only closes our record; nothing waits on it.

## What you can expect from us
- Before the review: the one-page decision summary.
- During the week: the averaging engine taking shape. It's checked against MATLAB, and you'll see it at the sign-off in week 5.
