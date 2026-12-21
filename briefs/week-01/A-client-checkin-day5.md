# Week 1 client check-in (day 5): invitation and agenda

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), working as A. **Date:** 2026-12-21.
- **Meeting:** 30 minutes, video call, on day 5 of week 1. Attendees: client (S), A; B and C optional.
- Answers go into §9.2 of `WEB_VIEWER_IMPLEMENTATION_PLAN.md` the same day.
- **Status:** booked by the project owner on 2026-12-21. *Update 2026-12-21 (Claude (Opus 5.5, `claude-opus-5-5`), working as C):* the client answered the questions in writing (S-brief task 4), so the notes below are filled in from that. The call can be short.

## Invitation text (for A to send)

> **Subject:** ShapeSpaceExplorer web viewer: 30-minute check-in on [day 5 date]
>
> Hi [name],
>
> Could we have a 30-minute call on [day 5 date] at [time]? I'd like to:
>
> 1. agree a date in week 2 for you to run the MATLAB reference script (`export_golden.m`). I'll send it with a one-page run guide on [day 4 date]. It needs MATLAB with the Statistics and Machine Learning Toolbox and the Image Processing Toolbox, about 2 GB of free memory, and under 30 minutes on a normal laptop;
> 2. go through a few questions about browsers, groups and hosting (listed below), so you can think about them beforehand.
>
> When the script has finished, please send me its output file, `golden_exp1.json` (a few MB), by email or however you usually send me files. I'll keep it with the team's data.
>
> Thanks,
> [A]

## Agenda

| # | Item | What we need to leave with | Plan reference |
|---|---|---|---|
| 1 | F5 run date, and any questions about the script or run guide | A date in week 2; who A calls if it fails | Q2, F5 |
| 2 | Who has a Mac for real Safari testing | A name and when the team can use it (needed from M3) | Q4, R4 |
| 3 | Browser version window: we assume the current and previous major desktop versions of Chrome, Edge, Firefox and Safari | Confirmed or corrected | Q4, §3 "Browsers" |
| 4 | Experiment 1 group definitions: siKif1C = stacks 1-45, siControl = stacks 46-88 | Confirmed, plus the colours or names the client wants | G7, U6 |
| 5 | Do any `groups.mat` files exist for Experiment 3? | Yes (and where) or no | G7, U6 |
| 6 | Who to ask about the hosting account (R2 or an institutional host) | A name; that person is contacted before week 9 | Q3, P2 |

## Notes (fill in during the call)

| # | Answer | Follow-up and owner |
|---|---|---|
| 1 | Done early: the client ran the script and sent `golden_exp1.json` (2026-12-21) | A: stored in the data folder (A's branch `f3-ci`) |
| 2 | The client has a Mac we can use for Safari testing | B: book it for R4 (M3/M4), and for L1's capability table if possible |
| 3 | Confirmed: current and previous major desktop versions | None (Q4 closed) |
| 4 | Names confirmed (siKif1C 1-45, siControl 46-88); no colour preference | B: choose a colour-blind-safe palette in U6 |
| 5 | No groups for Experiment 3 | Experiment 3 ships with no `groups.json`; users make groups in the U6 editor |
| 6 | The client owns the hosting account | C/A: contact the client before week 9 to set it up (Q3 closed) |
| Extra | Features to test first: min/max ratio (read as `Dist_ratio`), solidity, eccentricity, orientation. Future datasets: some public, some local only | A: U5 tests these first; orientation needs a cyclic colour map. Q5 closed: no access control |
