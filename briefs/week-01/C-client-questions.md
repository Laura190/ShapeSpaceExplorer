# Questions for the client from C (data), week 1

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), working as C. **Date:** 2026-12-21.
- **Status:** questions 1-6 sent and **answered by the client on 2026-12-21** (see "Answers"). Follow-up question 7 sent and **answered on 2026-12-21**: show the frame position.
- **Why:** reading the data files for tickets C1 and F4 raised questions that only the client can answer. Details are in [C-engineering-log.md](C-engineering-log.md) and `web/schema/SOURCE_FIELDS.md`. Each question says what we will do if we don't hear back, so nothing is blocked.
- **Needed by:** the day-5 check-in if possible. Questions 1 and 2 shape the bundle format (F4), the rest are needed before the views are built (week 5).

## Message

> **Subject:** ShapeSpaceExplorer web viewer: six questions about the data
>
> Hi [name],
>
> While reading the Experiment 1 and 3 result files this week, a few questions came up that only you can answer. Short answers are fine, and "don't know" is a useful answer too. Next to each question is what we'll do if we don't hear back, so nothing is held up.
>
> **1. Merged cell numbers.** In `BigCellDataStruct`, some tracks list several cell numbers instead of one, for example stack 4 in Experiment 1 has a track with cells 1, 3, 8 and 9. We think this means one cell that was tracked under several numbers and merged during shape inspection. Is that right? And how should the viewer label such a track: "Cell 1+3+8+9", or by its first number?
> *If we don't hear back:* we treat it as one cell and label it "Cell 1+3+8+9".
>
> **2. Tracks in Experiment 3.** In Experiment 3, the track numbering in `Bigcellarrayandindex.mat` (`cell_indices`, 880 tracks) sometimes splits one of those merged entries into several pieces. For example, in stack 7 one entry lists cells 2, 6, 8, 10 and 12, but the numbering splits its frames into three tracks. In Experiment 1 this never happens. When someone picks a cell to follow in the Track Viewer, should they get the whole entry (all its frames in order), or each piece separately?
> *If we don't hear back:* the Track Viewer offers the whole entry, as MATLAB's Cell Track Viewer does, and we keep the piece numbers in the data for later.
>
> **3. Units.** The shape measurements in `Morphframe` (Area, Perimeter and so on) are in pixels. What are the pixel size (µm per pixel) and the time between frames, for Experiment 1 and Experiment 3?
> *If we don't hear back:* we show pixels and frame numbers. Users converting their own data can enter the pixel size and frame interval in the converter.
>
> **4. Which measurements to offer.** We plan to offer the 19 single-number measurements as colouring options, plus PerimeterOld, which exists only in Experiment 1. We would leave out Centroid and BoundingBox (where the cell sits in the image, not its shape), and the image and pixel-list fields. Is that right? And should PerimeterOld be offered, or is it superseded by Perimeter?
> *If we don't hear back:* we offer the single-number measurements each dataset has, including PerimeterOld for Experiment 1, and leave out the rest.
>
> **5. Bad frames.** Each track has a `BadFrames` list. MATLAB's Cell Track Viewer doesn't use it. Should the web viewer mark or skip bad frames?
> *If we don't hear back:* we leave it out of the first release.
>
> **6. Empty tracks.** Some entries in `BigCellDataStruct` have no frames at all: 17 in Experiment 1 (with no stack number) and 6 in Experiment 3 (in stacks 52, 62, 63, 79 and 101). We believe they are left over from inspection and can be ignored. Is that right?
> *If we don't hear back:* we leave them out, and the converter lists them in its log.
>
> Thanks,
> [A or project owner]

## Answers (client, 2026-12-21)

| # | Answer | What we do |
|---|---|---|
| 1 | Treat as one cell | `tracks/index.json` carries a `cells` list; label "Cell 1+3+8+9" |
| 2 | Offer the whole entry | Track id = `BigCellDataStruct` entry; `cell_indices` kept as an optional `piece` column |
| 3 | Imaging every 5 minutes; 1024 × 1024 px images at 322 nm/px. Same for Experiments 1 and 3; may differ for other data | Optional calibration in the manifest (converter options); features stay in pixels and the viewer converts them. Units per feature in `web/schema/SOURCE_FIELDS.md` |
| 4 | Drop PerimeterOld | 19 features in both experiments; Centroid and BoundingBox dropped too |
| 5 | Leave bad frames out for now | Not in the bundle v1 |
| 6 | Leave empty tracks out | The converter drops and logs them (17 and 6) |

## Follow-up (sent; answered 2026-12-21)

> **7. Time along a track.** Thanks for the frame interval. One thing it raised: inside a track, the frames are not always consecutive time points. Frames marked bad during inspection were removed from the track, and some tracks start part-way through the movie. For example, one Experiment 3 track has 21 frames, but its bad frames are numbers 57-64. The files don't record which time point a track starts at. So we can't turn "frame 12 of the track" into "55 minutes" reliably. Is it fine for the Track Viewer to show the frame position within the track ("frame 12 of 41") rather than a time in minutes? Or is there another file that records each frame's time point?
> *If we don't hear back:* we show the frame position and state the 5-minute imaging interval as information about the dataset, not as a time axis.

Facts behind it: `BadFrames` is non-empty for 29 tracks in Experiment 1 (403 frame numbers) and 269 tracks in Experiment 3 (7,320). In `Inspect_Shapes.m` (`getContourInfo`), bad frames are left out of `Contours`.

**Answer to 7 (client, 2026-12-21):** it is fine for the Track Viewer to show just "frame 12 of 41". The Track Viewer shows the frame position within the track and no time axis.

## Where each answer goes

| # | Affects | Owner |
|---|---|---|
| 1, 2 | Bundle format `tracks/index.json` (F4); Track Viewer (U4) | A + C; B |
| 3 | `features/index.json` units; converter options (P1) | C |
| 4 | Feature list (C3, U5) | C; A |
| 5 | Track Viewer (U4) | B |
| 6 | Converter log and C2 "done when" | C |
