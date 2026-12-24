# Three proposed selections for the Explorer check (week 7)

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), as A, technical lead. **Date:** 2026-12-24 (ticket U2).
- **For:** the client's check of U2 against MATLAB (plan U2, "done when"). We use these unless the client sends selections of their own (client brief, item 2).

| File | Shapes | Rule (on `SCORE(:,1:2)` of Experiment 1) | Viewer's reference (1-based) |
|---|---|---|---|
| `1-small-region.csv` | 60 | Within 1.35893e-7 of shape 4421, the medoid of all shapes: the 60 nearest, a small lasso | 3479 |
| `2-stack-46.csv` | 41 | Stack 46, the first siControl stack (the golden file already has stack 1) | 5014 |
| `3-large-region.csv` | 3,922 | `SCORE(:,1)` below its median: the left half of the map | 3872 |

- **The CSVs** are what the Explorer's **Save selection CSV** writes: 1-based `index`, `stack`, `track` and `frame`, under `#` header lines naming the dataset (`sse-experiment-1`, revision 1).
- **`*-viewer.svg`** shows the viewer's average (orange) and reference (dashed) for each selection, to compare with the PNG that `average_selection.m` draws.
- **`summary.json`** holds the rules and the viewer's references, with each medoid's runner-up gap. All the gaps are well above rounding, so neither side should choose a different reference.
- **Made with** `node web/viewer/scripts/client-selections.mjs <Experiment 1 bundle> <folder>` (branch `u2-average`), so they can be made again.
- **The check:** the client runs `web/validation/matlab/average_selection.m` on each CSV (guide: `web/validation/matlab/AVERAGE_SELECTION_GUIDE.md`). A then runs `npm run validate -- --bundle <exp1> --selection <csv> --matlab <json>` on each result.

**Source and licence.** Derived from *ShapeSpaceExplorer example data* by Anne Straube (data manager), Laura Cooper (data curator) and Samuel Jeffreyes (data collector), Experiment 1, Zenodo, [doi:10.5281/zenodo.14999396](https://doi.org/10.5281/zenodo.14999396), licensed [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Changes: shape lists and averages computed from it. This folder's data stays CC BY 4.0.
