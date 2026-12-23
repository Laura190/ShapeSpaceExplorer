# Week 5 brief: client

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), as technical lead. **Date:** 2026-12-23.

Thank you for the laptop checks, including the follow-up comparing drawing settings. They settled the last spike decision. Your laptop draws all of Experiment 3 smoothly in Firefox (60 frames a second) and steadily in Chrome (30). Nothing we changed in the drawing made Chrome faster, so we keep the current points. The spike review is now closed.

This week the averaging engine is finished and checked against your MATLAB results, and we ask you to **sign it off**. We need about **1 hour** of your time.

## Your tasks

### 1. Pick the date for the engine sign-off (5 minutes)
Please give A a half-hour slot on **day 4 or 5** of this week. You agreed last week to meet; only the date is missing.

### 2. Read the one-page summary before the meeting (15 minutes)
A sends it the day before: **Engine sign-off** (`briefs/week-05/M2-sign-off.md`). It gives:
- **Every check against your MATLAB results for Experiment 1:**
  - the average shapes for five fixed selections, both groups, each of the 5 + 5 slicer strips and the 25 grid squares;
  - the reference shapes, the slicer bins, and the group counts;
  - the frequency fields for 10 shapes.

  For each check, the summary gives the largest difference and the limit you agreed: no point more than 0.001% of the shape's size.
- **The all-shape average of Experiment 3** (37,818 shapes) in the browser: how long it takes, and that memory stays flat.
- **What isn't checked yet, and when it will be:** the cell tracks (with the Track Viewer), and Safari on a real Mac (in the browser and device tests).

### 3. The sign-off meeting (30 minutes)
We show the summary and, if you'd like, an average shape beside MATLAB's. Then we ask you to:
- **sign the engine off**, or
- tell us what you'd want changed or checked first. Anything you name goes into next week's work, before the views are built on top.

## Looking ahead (nothing to do now)
- **Weeks 6-7:** the views come next. First the Explorer (select shapes, see their average), then the Space Slicer. For the Explorer, we'll ask you to compare three selections with MATLAB. If you already know three selections you'd like to compare, tell us. Otherwise we'll suggest some.
- **Your Mac:** you offered it for around weeks 6-7. We'll need it later than that, for the Safari tests (about week 10). We'll confirm the dates nearer the time.
- **The folder check:** if you checked Edge or Safari with the folder check page, please send the results. If not, there's no need: it's covered by the Safari tests later.
