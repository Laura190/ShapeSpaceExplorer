# Week 9 engineering log: B, front-end developer

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), as B. **Started:** 2026-12-26.
- **Brief:** `briefs/week-09/B-frontend-developer.md`. Branch `b9-real-browsers` from `master` `6f51c64`.

## 2026-12-26

### What each runner offers (R4, look first)
**Source:** a throwaway probe workflow on the branch `b9-runner-probe` (never merged), runs
[51924752403](https://github.com/Laura190/ShapeSpaceExplorer/actions/runs/51924752403) and
[51925195855](https://github.com/Laura190/ShapeSpaceExplorer/actions/runs/51925195855).
- It printed each installed browser's version.
- It then opened a small page in each browser, through Playwright and through WebDriver. The page reports:
  - `getContext('webgl2')`, the unmasked renderer, the extensions the plot uses, and `deviceMemory`;
  - which files arrive when a folder is set on `<input webkitdirectory>`.
- WebDriver was spoken with plain `fetch`, so no WebDriver client was needed for the probe.

Every answer below comes from that output, unless it names another source.

| Runner image | Browser (how driven) | Version | WebGL2 | Renderer | Folder on `webkitdirectory` |
|---|---|---|---|---|---|
| `ubuntu-24.04` (ubuntu24 20261129.29.1) | Google Chrome (Playwright `channel: 'chrome'`) | 158.0.8127.88 | yes, headless | SwiftShader (ANGLE, Vulkan) | yes |
| | Microsoft Edge (`channel: 'msedge'`) | 158.0.4370.45 | yes, headless | SwiftShader | yes |
| | Playwright's Firefox | 162.0.1 | **no** headless; **yes under Xvfb** (`xvfb-run`), headed or headless | llvmpipe (Mesa) | yes |
| | Installed Firefox (geckodriver 0.37.1) | 161.0 | the same: no, yes under Xvfb | llvmpipe | **no**: "invalid argument: File not found" (a single file works) |
| | Playwright's Chromium, WebKit | 161.0.8219.4, 27.2 | yes | SwiftShader; "Apple GPU" (masked) | yes |
| `windows-latest` (win25-vs2026 20261213.340.1, Windows Server 2025) | Google Chrome | 159.0.8154.59 | yes, headless and headed | SwiftShader | yes |
| | Microsoft Edge | 159.0.4402.55 | yes, headless and headed | SwiftShader | yes |
| | Playwright's Firefox | 162.0.1 | **no**, headless or headed | — | yes |
| | Installed Firefox (geckodriver 0.37.1) | 162.0 | **no**, headless or headed | — | **no** ("File not found") |
| `macos-latest` (macos26 20261215.0569.1, macOS 26.7.3, arm64; 3 cores, 7 GB) | **Safari** (safaridriver, "Included with Safari 27.2 (21625.2.8.18.4)") | 27.2 | yes | "Apple GPU" (masked) | **no**: Send Keys accepts the folder but the input gets **no files**, without an error (a single file works) |
| | Google Chrome | 159.0.8154.59 | yes, headless and headed | Metal, "Apple Paravirtual device" | yes |
| | Microsoft Edge | 159.0.4402.55 | yes | Metal, "Apple Paravirtual device" | yes |
| | Playwright's Firefox | 162.0.1 | yes | "ANGLE Metal Renderer: Apple M1, or similar" | yes |
| | Installed Firefox (geckodriver 0.37.1) | 162.0 | yes | the same | **no** ("File not found") |
| | Playwright's Chromium (headless) | 161.0.8219.4 | yes | SwiftShader headless; Metal headed | yes |

The Linux and Windows runners reported 4 cores and 16 GB; the macOS runner 3 cores and 7 GB (probe run 51925195855; the first run's macOS job was cancelled after waiting for a runner). Chrome and Edge reported `deviceMemory` 16; the others don't report it.

What this means:
- **Chrome and Edge:** both are on the Linux and Windows images. Windows has the newer ones (159 against 158), so the job runs on both. WebGL2 comes from SwiftShader, a software renderer, so their frame rates mean nothing about real hardware.
- **Firefox with WebGL2: Linux, under Xvfb.** Firefox needs a display to start its GL. Under `xvfb-run` it gets Mesa's llvmpipe, headless or not. Windows' Firefox has no WebGL2 at all; I assume its blocklist refuses the runner's basic display driver, but didn't check. So the specs that skip without WebGL2 can run in Playwright's Firefox on `ubuntu-24.04` under `xvfb-run`.
- **macOS has a GPU, of a kind:** a paravirtual Metal device, not software rendering. It is the only runner where the browsers draw on something like real graphics, though still not a laptop's.
- **The installed Firefox** can't be driven by Playwright, which only drives its own patched build. geckodriver refuses a folder for `webkitdirectory`, as Safari may. So the WebDriver way into the app, if it works, also covers the installed Firefox.

### Design note: the WebDriver smoke set, and how it opens a folder (for A's agreement)
**Problem.** WebDriver sets files with Element Send Keys. geckodriver 0.37.1 refuses a folder ("File not found", Linux and Windows, probe above). Whether safaridriver does is in the macOS probe, still waiting for a runner. Playwright can't drive real Safari or the installed Firefox.

**Proposal: no test hook in the app.** The test does from outside what the browser does when a person picks a folder:
1. The test serves two things from one local server of its own (`node:http`, in the test file): the production `dist/`, as `vite preview` does, and the fixture `web/fixtures/exp1-subset/` under a test-only path. Nothing is added to `dist/`.
2. Through WebDriver's Execute Async Script, a script **in the test** (not in the app) runs these steps in the page:
   - fetch the fixture's file list and files from that server;
   - make a `File` for each, and give it an own `webkitRelativePath` property (`exp1-subset/manifest.json`, …), as `<input webkitdirectory>` gives;
   - define an own `files` property on the app's folder input that returns those files;
   - dispatch `change`.
3. The app's own handler runs: `e.currentTarget.files`, then `folderFromFileList`, then `open`, the same code as a person's pick.

Why this way:
- **The production build is untouched,** so §8 line 7 (no bundle data over the network) can't be broken by it, and nothing has to be kept out of `dist/`. I'd still add a guard: a CI check that `dist/` contains none of the test's names, for example the fixture's path and the script's marker, in case someone later moves the helper into `src/`.
- It needs no second build mode to maintain.
- The same helper works for real Safari and for the installed Firefox.

What it doesn't test:
- the browser's own folder picker, and the `File` objects it makes (disk-backed, not in memory). Playwright's `setInputFiles` covers that path in all three engines in `ci.yml`, and real people cover it in R4's device sheet;
- R3's "file vanished while open", which needs disk-backed files. It stays a Playwright test.

**The client.** About 150 lines of our own `fetch`-based W3C WebDriver client: sessions, navigation, Find Element, Click, Execute Script, and Perform Actions for the lasso. It needs no dependency, so there's no licence question. Against it: we maintain it. The alternative is `selenium-webdriver`. It is Apache-2.0 as far as I know, but I haven't read its package file; Apache-2.0 is on `allowed` in `licence_policy.toml`, line 24. Against it: its many dependencies would all go through the licence report. Brief step 4 says "check the licence of the one you choose"; with our own client there's nothing to check.

**axe-core** is already a development dependency (through `@axe-core/playwright`). Its `package.json` declares MPL-2.0, which is on `allowed` (line 27). The test reads `node_modules/axe-core/axe.min.js`, injects it with Execute Script, and runs `axe.run()`. It fails on any violation, as R5 does.

**The set:**
- open the fixture;
- the three tabs;
- a lasso with its average (a WebDriver pointer action with Shift held);
- the Slicer at another slice count;
- one Track Viewer step;
- colour by a feature;
- axe on each tab.

**Where it runs:** real Safari on `macos-latest` (after `sudo safaridriver --enable`), and the installed Firefox on `ubuntu-24.04` under Xvfb, where it has WebGL2.

**A agreed (2026-12-26, by message), with conditions:**
1. Everything test-only (the WebDriver client, the injection, the server) lives under `e2e/` or `scripts/`, and is never imported from `src/`. The `dist/` guard checks for the injection's marker names and the client's file name, and runs in `ci.yml`'s build job, not only in `real-browsers.yml`.
2. The server binds `127.0.0.1` only, so the page is a secure context, `crypto.subtle` is there, and R3's sha256 path runs as it does for users. The test says so.
3. R3's "changed or vanished after opening" cases stay out of this set, with a comment saying why. They stay with Playwright.
4. Assert that the app's handler really ran: the fixture's status line must show, so a silent no-op can't pass.
5. Each run's summary names the browser and driver versions and the GPU renderer. Log it if `safaridriver --enable` or remote automation fails.
6. Only the endpoints we use, and a timeout on every request.
7. Firefox under Xvfb in `ci.yml`: its own small PR, once `real-browsers.yml` has shown it green twice. That PR also removes the Firefox WebGL skips and records the llvmpipe renderer.

### `real-browsers.yml`: first runs
Built on `b9-real-browsers`, with a temporary push trigger for the branch (removed before review, after run 51937210306). Run [51925560126](https://github.com/Laura190/ShapeSpaceExplorer/actions/runs/51925560126) (`dc17c2f`) and run [51926176344](https://github.com/Laura190/ShapeSpaceExplorer/actions/runs/51926176344) (`1b78819`).

**A real failure, read and fixed: `app-shell.spec.ts`, "a scatter created in a hidden tab is drawn at full size", in Firefox with WebGL2** (run 51925560126; it failed on all three tries, so it's not flaky):
```
Expected [871, 518], received [871, 519]   (canvas width, height in device pixels)
```
- The test expected the drawing buffer to be exactly `floor(box) × devicePixelRatio`. regl-scatterplot sets `canvas.height = Math.floor(currentHeight * devicePixelRatio)` (`regl-scatterplot.esm.js`, line 6740), but from its own reading of the height, taken at another moment from Playwright's.
- Firefox lays out in fractions of a pixel, so the two readings can fall either side of a whole pixel. One device pixel is nothing a person sees.
- The bug this test exists for, a 1 × 1 buffer from a hidden tab, is hundreds of pixels off. So the test now allows 1 px either way. That's a test fix, not an app fix.
- This test never ran in Firefox before: CI's Firefox skipped it for want of WebGL2.

| Browser | Version | Runner (image) | What ran | Result |
|---|---|---|---|---|
| Google Chrome | 158.0.8127.88 | `ubuntu-24.04` (ubuntu24 20261129.29.1) | the whole e2e suite (project `chrome`) | 67 passed, 8 skipped |
| Google Chrome | 159.0.8154.59 | `windows-latest` (win25-vs2026 20261213.340.1) | the whole suite | 66 passed, 9 skipped |
| Microsoft Edge | 158.0.4370.45 | `ubuntu-24.04` | the whole suite (project `msedge`) | 67 passed, 8 skipped |
| Microsoft Edge | 159.0.4402.55 | `windows-latest` | the whole suite | 66 passed, 9 skipped |
| Playwright's Firefox, WebGL2 (llvmpipe) | 162.0.1 | `ubuntu-24.04`, `xvfb-run` | the whole suite | first run: 65 passed, 1 failed (above), 9 skipped; after the fix: **66 passed, 9 skipped** |
| Installed Firefox | 161.0, geckodriver 0.37.1 | `ubuntu-24.04`, `xvfb-run` | WebDriver smoke set, 10 steps, axe on 3 tabs | **10 of 10 passed**, axe: no violations |
| Safari | 27.2, safaridriver 21625.2.8.18.4 | `macos-latest` (macos26 20261215.0569.1) | WebDriver smoke set | **9 of 10**: the lasso gives no selection (below); axe: no violations. With the lasso as a known failure, the whole workflow is green: run [51937210306](https://github.com/Laura190/ShapeSpaceExplorer/actions/runs/51937210306) (`3918a9b`), all 8 jobs |

About the skips:
- Windows skips one more test than Ubuntu: R3's unreadable-file case, which skips there because `chmod` can't remove read permission (`r3-errors.spec.ts:107`).
- Firefox skips one more than Chrome: R2's long-task test, which needs long-task reports (`status-strip.spec.ts:69`).
- The other eight skip conditions in the suite all need the example data or a measuring variable (`SSE_EXP3_BUNDLE`, `L1_FOLDER`, the chunk lists). I didn't list the skipped tests by name in these runs.
- No WebGL skip is left in any of these browsers.

**Safari: the lasso (open).**
- Runs that completed: job [160544570200](https://github.com/Laura190/ShapeSpaceExplorer/actions/runs/51927936931/job/160544570200), then job 160566229946 (run [51933051471](https://github.com/Laura190/ShapeSpaceExplorer/actions/runs/51933051471), `68960c8`). The other nine steps pass in both runs, including opening the folder by injection, colour by a feature, the Slicer, the Track Viewer and axe on all three tabs.
- The second run recorded what the page receives during the gesture: `keydown+shift` ×1, `pointermove+shift:mouse:0` ×1, `pointerdown+shift:mouse:1` ×1, `pointermove+shift:mouse:1` ×24, `pointerup+shift:mouse:0` ×1, `keyup` ×1. So Shift, the button and the moves all arrive as pointer events.
- regl-scatterplot's lasso doesn't listen for pointer events. It listens for `mousedown` on its canvas (it needs `buttons === 1` and Shift), and for `mousemove` and `mouseup` on window (`regl-scatterplot.esm.js`, lines 6376-6510). The next run also records mouse events, the element `mousedown` hits, whether `pointerdown` was cancelled (if it was, the browser sends no mouse events), and the path's span against the canvas.
- Third run, job [160576556834](https://github.com/Laura190/ShapeSpaceExplorer/actions/runs/51934606890/job/160576556834) (`86d6d46`, a rerun after a fourth 15-minute cancellation, job 160571198907). It recorded `mousedown+shift` with buttons 1 ×1, `mousemove+shift` with buttons 1 ×24, and `mouseup+shift` ×1, each matching its pointer event. The path spans x 5-866, y 152-819; the canvas spans 0-871 and 147-824. So the mouse events the lasso needs arrive with Shift held, inside the canvas. The 9 other steps passed again (open 18 s, Slicer strips averaged in 815 ms: the macOS runner is slow).
- My smoke set cut its own note at 400 characters, before the element `mousedown` hit and whether `pointerdown` was cancelled. The lasso's handlers run synchronously from `mousedown` on the canvas to `select` (`regl-scatterplot.esm.js`, lines 6313-6330 and 6376-6510), so the element hit is the next thing to know. The next run puts those fields first, adds `elementFromPoint` at the start point, and keeps 1200 characters.
- Fourth run, job [160577865688](https://github.com/Laura190/ShapeSpaceExplorer/actions/runs/51936726112/job/160577865688) (`e541145`): `mousedown` hits the `CANVAS`, `pointerdown` isn't cancelled, and all the counts match the third run. So the lasso's own `mousedown` handler gets an event with `buttons === 1` and Shift. (`elementFromPoint` at the start point, read after the gesture, gives the plot's toolbar. It sits over that corner now, but not when the press happened.)
- One idea tested and not supported: that safaridriver sends the moves at once and the lasso's 10 ms throttle collapses them. Locally, the installed Firefox with zero-length moves still selects all 132. That doesn't rule it out for safaridriver.
- **Decision: stop debugging in CI.** Each try needs a Mac runner that GitHub often doesn't give, and this test can't tell whether a person's lasso works. The smoke set now lists Safari's lasso in `KNOWN_FAILURES`: it still runs and reports its diagnostics, and shows "known failure" without failing the run. If it ever passes, the run fails, so the entry gets removed rather than going stale (both paths checked locally in Firefox: exit 0 normally; exit 1 when a passing step is listed). The guide says selecting in Safari isn't confirmed yet, and the device sheet's step 3 asks.
- Not yet known: whether a person's real lasso works in Safari. Synthetic WebDriver input can differ from a real mouse. R4's devices (the device sheet, step 3) are where a real Safari lasso gets checked.
- **Runners:** GitHub cancelled the Safari job three times (jobs 160550121843, 160555520951, 160560790962), each exactly 15 minutes after queueing it, with no macOS runner assigned. No other macOS job was running or queued in this repository then; that limit is GitHub's.

The smoke set also passed locally on the installed Firefox 161.0 (snap, with this machine's GPU; it reports a masked "GeForce 8800 GTX, or similar"). It had to run outside the sandbox, because snap can't start inside it.

### The Track Viewer's first showing, measured again (day 5)
A's method: `npm run perf` (WebKit 27.2, Experiment 3, `$SSE_EXAMPLE_DATA/bundles/exp3`). It times on the page's clock from just before the tab's click until `[data-testid=current-contour]` exists, at the end of a full run. Each run started only once the 1-minute load average was under 0.8 (my script waited for that). The runs themselves raised the load to 1.4-4.0.

| Tree | Run 1 | Run 2 | Run 3 | Load before each |
|---|---:|---:|---:|---|
| `master` `6f51c64` (canvas background, #126) | 392 ms | 383 ms | 412 ms | 0.73, 0.77, 0.74 |
| `9dba5b6`, the commit before #126 merged (one SVG path) | 392 ms | 386 ms | 378 ms | 0.78, 0.66, 0.72 |

An earlier run on `master`, at load 0.79, gave 375 ms. A's #140 gives 328 ms locally and 330 ms from Pages (medians).

**Cold start, to a painted frame.** This tells the remaining differences apart. A scratch Playwright script (not committed) runs on the production build, served by Vite's `preview()` as `perf` does. It opens Experiment 3, then clicks the Track Viewer tab as soon as the points are drawn. The page's clock runs from the tab's own `click` event (a capture listener, so Playwright's checks before the click aren't counted). It records when `current-contour` first exists, and when the frame after both the path and the contour exist has been painted (two `requestAnimationFrame`s). WebKit 27.2, three runs per tree. Each started at load under 0.8; the load was 0.03-0.17 before each, so the machine was quiet.

| From the tab's click | `master` (canvas background) | `9dba5b6` (one SVG path) |
|---|---:|---:|
| `current-contour` exists | 90, 86, 103 ms | 132, 142, 149 ms |
| **First painted frame** | **609, 611, 625 ms** | **916, 924, 924 ms** |

**What a person waits for today is about 0.6 s.**
- **#126's canvas saved about 300 ms** of it: 0.92 s down to 0.61 s. My guess about the canvas was right after all. The `perf` runs above couldn't show it, because they stop at the element's existence, before the page paints.
- **`perf`'s ~0.38 s is neither figure.** Its clock starts before Playwright's `click()`, which includes Playwright's own checks (`timed()` in `perf.mjs`), and it stops before the paint. The paint is about 0.5 s of the 0.6 s. *For A:* if `perf` should report what a person waits for, wait for a painted frame after the condition.
- **My week-7 1.25-1.52 s is explained:** the SVG tree's ~0.92 s to a painted frame, slowed 1.4-1.6× by load. The week-8 review measured 1.5-2.5× from load on this machine, and week 7 had no load rule.

**Which figure stands:**
- 0.6 s from the click to the painted first track, on `master`, on this machine, quiet;
- A's 0.33-0.38 s for `perf`'s own end point, which is still right for comparing runs with each other.

No change is needed. At 0.6 s, the brief's "only if it's still over a second" isn't met, so the track index read stays where it is.
