# Week 4 engineering log: A, tech lead

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), as A. **Started:** 2026-12-23.
- **Brief:** `briefs/week-04/A-tech-lead.md` (on branch `week-04-briefs` until it merges).
- **Worktree:** `.claude/worktrees/a-week4`, branch `a-w4-check-scatter`, from `origin/master` `36cbfe1`. `node_modules` is a symlink to the main checkout's (same `package-lock.json`), to save disk.

## 2026-12-23, day 1: the drawing check page

**What:** `web/viewer/check-scatter.html` (fourth Vite entry; also added to the Pages layout check). It opens a bundle with the *Choose a folder…* picker (Chrome, Edge) or the folder upload button, draws it with the real `Scatter` component, and on **Start the 10-second test** pans it and fills a *Results to copy* box, matching `S-integrated-gpu-check.md`.

- **Measurement:** the bake-off's, unchanged, so laptop numbers compare with week 2's desktop numbers: two turns of radius 0.4 at camera distance 0.5 over 10 s; median fps = 1000 / median interval, slowest 5% = 1000 / 95th-percentile interval. Both are capped by the screen's refresh rate.
- **Box contents:** median and slowest-5% fps, longest frame, frame count, read and draw times, WebGL version, renderer and vendor (unmasked where `WEBGL_debug_renderer_info` exists, and says when masked), hardware or SOFTWARE (SwiftShader, llvmpipe, Basic Render Driver), browser and version from the user agent, `devicePixelRatio`, canvas size in CSS and device pixels, screen size, and a warning if the window was hidden during the run. If WebGL can't start, the box still appears and says "could not start WebGL" with the error.
- **Code:** `src/check/frame-rate.ts` (pure helpers plus `measureFrames`, `webglInfo`), `src/check/check-scatter.tsx`. `Scatter` gained an `onPlot` callback that hands over the plot once drawn, so the page can drive the camera; the viewer doesn't use it. `?seconds=N` shortens the run for tests.
- **Tests:** 18 unit tests (`frame-rate.test.ts`); `e2e/check-scatter.spec.ts` (run on request only; box contents; no network requests; picker button only in Chromium). Typecheck and lint clean.
- **Playwright browsers** were deleted in week 3 for disk space. The user allowed **Chromium only** to be downloaded again (scratchpad, 722 MB, to delete tonight). Firefox and WebKit are left to CI.
- **Local runs:** headless Chromium here has no WebGL by default, so the e2e test took its no-WebGL branch (the failure box). Forced to SwiftShader, Experiment 3 (37,818 points) drew in 323 ms and panned at 15 fps median and 10 fps slowest 5%, correctly flagged **SOFTWARE**. That isn't a hardware result: it shows the page tells software rendering apart, which is the failure the client's run must catch.
- **WebKit, not Chromium (user, later on 2026-12-23):** the Chromium download was deleted and WebKit (321 MB, scratchpad) installed in its place. `e2e/check-scatter.spec.ts` passes in WebKit.
- **Bug found by the WebKit run:** on Experiment 3, Playwright's WebKit on this Linux desktop panned at 17.9 fps median (14.9 slowest 5%; drawn in 536 ms) and reported the renderer as **"Apple GPU"**, which the page called *hardware*. WebKit gives that generic name whatever draws (Safari on a real Mac too), so the page can't tell hardware from software there. **Fix:** a generic name (`isGenericRenderer`) now gives "Acceleration: unknown (the browser gives only a generic graphics name)". In Safari the frame rate is the evidence; on the client's Mac, Chrome or Edge gives the real chip name. Two more unit tests (20 in `frame-rate.test.ts`).
- **Review on #67 (Copilot), fixed:** a *masked* renderer name (no `WEBGL_debug_renderer_info`, for example "WebKit WebGL") was reported as hardware. The rule is now `softwareFromRenderer(renderer, unmasked)`:
  - a software name means software;
  - a masked or generic name means **unknown**, with the box saying which;
  - only an unmasked, specific name means hardware.

  Six more unit tests; the WebKit e2e test passes.
