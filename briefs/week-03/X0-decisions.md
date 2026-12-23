# Spike review (X0): the decisions

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), as technical lead. **Date:** 2026-12-22, updated 2026-12-23 with B's read times and medoid timing. Ready to send.
- **For:** the client and the team, the day before the review. Ticket X0 (#16). One page; the evidence is linked.

At the review we show Experiment 3 (37,818 shapes) opened from a folder on a computer, from the deployed site. **Nothing is uploaded**: the site sends the app to the browser, and the data stays on the computer. For each decision below there is a recommendation. We ask you to agree it or to say what you'd change.

| # | Decision | Options | Evidence | Recommendation |
|---|---|---|---|---|
| 1 | **Drawing library** for the scatter plot | regl-scatterplot; deck.gl | [Bake-off](../week-02/A-v1-bakeoff.md): equally smooth on a real graphics card (60 frames a second when panning). Without graphics acceleration, regl-scatterplot stays usable (20 frames a second) where deck.gl does not (2). regl-scatterplot has a built-in lasso, and is a third of the size | **regl-scatterplot** (chosen in V1; confirm) |
| 2 | **Laptops without a separate graphics card** | — | Not measured: all numbers come from one desktop with a 2009 graphics card. No laptop with integrated graphics was available on 2026-12-22. *To do before the review:* run the bake-off page once on any such laptop (a team member's, or the client's Mac) | Changes nothing unless panning drops **below 30 frames a second**; then we look again at point size and drawing settings, not the library |
| 3 | **Chunk size**: how many outlines are stored per file | 512; 1,024; 2,048 | [C4 size report](../../web/converter/docs/size-report.md) §3: chunk size changes how much a slicer slice reads by about 20% (71, 75 or 88 MB), and nothing else. A stack, a group or a random sample touches almost every chunk at any size. B's browser read times ([B-chunk-read-times.md](B-chunk-read-times.md); Chrome, Firefox and Safari's engine on the development machine, files already in memory): reading all of Experiment 3's outlines takes **0.1-0.2 s at any chunk size**; 512 is the slowest because it needs the most reads. Reading only the outlines a selection needs is faster for small selections (a 299-shape stack: 26-111 ms, against 98-165 ms for whole chunks) and slower for large ones (5,000 shapes: 0.4-1.8 s, against 0.1-0.2 s) | **Keep 1,024.** The reader (tickets E2 and E5) decides per chunk: single outlines when few of a chunk's shapes are needed, the whole chunk otherwise (break-even about 500-1,500 shapes). No change to the file format. Not yet measured: reading from disk rather than memory, and the client's computers |
| 4 | **Outline precision**: 16-bit integers or 32-bit floats | Int16; Float32 | C4 §4: Int16 makes Experiment 3 36% smaller (216 → 138 MB). But rounding to 16 bits moves **every** shape by more than decision 5's limit (at best 1.5e-5 of the shape's size, against 1e-5). Float32 is ample: the MATLAB test averages, recomputed from Float32 outlines, differ from MATLAB's by at most 1e-8 of the shape's size (E4 reference, 2026-12-23) | **Float32.** Release 1 opens files from the user's own disk, where 77 MB costs little. Look again for hosted datasets (Phase 2b), when download size matters |
| 5 | **How close is close enough** to MATLAB (plan §7.2) | — | Outlines are stored in 32-bit floats; MATLAB averages in 64-bit. Our reference calculation already meets it with a wide margin on all five Experiment 1 test sets (50 to 7,845 shapes): at most 0.000001% from Float32 outlines, and no shape aligned differently | For every test average, **no point differs from MATLAB's by more than 0.001% of the shape's size** (1e-5 × its largest coordinate), and the reference shape and the bin memberships are **identical**. Checked at the week-5 sign-off |
| 6 | **Very large selections** (plan §9.3, Q12) | Exact always; sampled above a limit | The reference shape (the medoid) compares every selected shape with every other, so its time grows with the square of the selection. Measured by B (2026-12-23): the exact medoid of **all 37,818 shapes of Experiment 3 takes 2.8-3.1 s** in a background worker, in all three browser engines; 20,000 shapes would take about 0.8 s | **Changed from the plan (which proposed sampling above about 20,000):** always exact for selections up to the size of Experiment 3, with a progress bar and a cancel button while it runs. Keep the sampled, **"approximate"** reference only as a safeguard for selections above about **40,000 shapes**, larger than any dataset we have. We ask you to agree either this or the plan's 20,000 |
| 7 | **Go / no-go for the averaging engine** (milestone M2) | — | M1's tickets are done or in review: the converter (C1-C4), the viewer skeleton (V1), local folders (L1), workers (E3) and the deployment (H1). The test fixture (F6) finishes this week | **Go.** Engine sign-off with the client in **week 5** (date to agree at the review) |

## What we ask you at the review
1. Agree decisions 1 to 6, or tell us what to change.
2. Go or no-go for the engine (decision 7).
3. A date in week 5 for the engine sign-off (half an hour).

## Recorded after the review
Decisions go in issue #16 and in the implementation plan (§3 defaults, §6 X0 row), and #16 is closed.

### Outcome (2026-12-23, the client's answers via the project owner)

*Recorded by Claude (Opus 5.5, `claude-opus-5-5`), as technical lead.*

| # | Decision | Outcome |
|---|---|---|
| 1 | Drawing library | **Agreed:** regl-scatterplot |
| 2 | Laptops with built-in graphics | **Settled with no change** (2026-12-23). On the client's laptop (Intel HD Graphics 520), Experiment 3 panned at about 60 fps in Firefox (the screen's rate) and a steady 30 in Chrome. No drawing setting raised Chrome above 30, so the viewer keeps 3 px round, blended points. Details: `briefs/week-04/A-engineering-log.md`, #76, #77 |
| 3 | Chunk size | **Agreed:** 1,024, read per chunk as single outlines or the whole chunk |
| 4 | Outline precision | **Agreed:** Float32 |
| 5 | How close is close enough | **Agreed:** for every test average, no point differs from MATLAB's by more than 1e-5 of the shape's size (0.001%), and the reference shapes and bins are identical (plan §7.2) |
| 6 | Very large selections | **Agreed:** exact medoid up to about 40,000 shapes; above that a fixed-seed sample, labelled "approximate (N of M)" |
| 7 | Go / no-go for the engine | **Go** (2026-12-23). The client first asked for more information about the averaging engine, and decided after reading `briefs/week-04/S-averaging-engine.md` |

~~**M1 stays open only for decision 2,** the client's laptop check. Decision 2 can change only how the scatter is drawn, not the engine. #16 stays open with the outcome posted on it, and closes when decision 2 is settled.~~ *Updated 2026-12-23 by Claude (Opus 5.5, `claude-opus-5-5`), as technical lead:* decision 2 is settled, the outcome is posted on #16, and **#16 and M1 are closed**. **The engine goes ahead:** E4, then E5 and E7's averaging cases. The client has agreed to meet for the M2 sign-off in week 5; **the date is still to set** (`briefs/week-05/A-tech-lead.md`, day 1).
