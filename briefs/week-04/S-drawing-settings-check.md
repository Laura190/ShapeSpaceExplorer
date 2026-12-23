# Drawing check, part 2: cheaper drawing settings in Chrome

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), as technical lead. **Date:** 2026-12-23.
- **For:** the client. The project owner sends it, after the follow-up to the first check (`S-integrated-gpu-check.md`) is merged and the page is updated.
- **Time needed:** about 10 minutes, with the same laptop, `exp3` folder and page as last time.

## Thank you, and why we're asking again

Thank you for the first check. Firefox drew the 37,818 points at **60 frames a second**, the most your screen shows, and dragging felt smooth in both browsers. Chrome held **30 frames a second**: each frame takes just over the 1/60 s the screen allows, so Chrome shows a new picture every other refresh.

That is on our 30-frames limit, so we'd like to see whether a slightly cheaper way of drawing the points gets Chrome to 60. The page now tries six ways in a row by itself.

## The test, in Chrome

1. Plug the laptop in, close other programs, and use the laptop's own screen with Chrome **maximised**, as last time.
2. Open the drawing-check page: `https://laura190.github.io/ShapeSpaceExplorer/viewer/check-scatter.html`. If it was already open, reload it (**Ctrl + R**) so you get the new version.
3. Choose the `exp3` folder.
4. Click **Compare drawing settings (about 70 seconds)**, and don't touch the mouse or keyboard while it runs. The plot redraws six times and pans each time. The line under the buttons says which of the six it is on.
5. When it finishes, copy the *Results to copy* box into an email. It's a small table, one line per setting.
6. **One more run, in a smaller window:** un-maximise Chrome and make the window about half the width and half the height of the screen. Then click **Start the 10-second test** and copy that box too. This tells us whether the size of the picture matters more than how the points are drawn.

If you have time, run step 4 in Firefox as well. It isn't needed.

## Send back

- the table from step 5;
- the box from step 6;
- anything odd: for example, if one setting looked wrong (points missing, or much fainter).

## What happens next

If one of the settings reaches 60 frames a second in Chrome and looks the same to you, the viewer will use it. That settles the last open question from the spike review (decision 2). It changes nothing else.
