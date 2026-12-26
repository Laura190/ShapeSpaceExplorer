# Trying the viewer on your computer (about 20 minutes)

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), as B. **Date:** 2026-12-26 (week 9, R4).
- **For:** A, to add to `briefs/week-08/client-return.md` as an optional task. It's meant for two machines: the client's laptop with integrated graphics, and an 8 GB machine, the smallest we can test (project owner, 2026-12-26). Anyone can follow it: no terminal, no developer tools.
- **Why:** GitHub's test machines have no graphics card and 16 GB of memory, so they can't tell us how the viewer feels on an ordinary laptop. This sheet gives R4's hardware part in one sitting, and its answers become the minimum spec in the browser guide page.

---

We'd like to see how the viewer runs on your computer. Please follow the steps below and write down what you see; a copy of this page with your answers typed in is perfect. Nothing here changes your data, and nothing is sent anywhere: the viewer reads your folder inside the browser.

You need: the converted **Experiment 1** folder (the bundle folder, with `manifest.json` in it), and **Experiment 3** too if you have it. You also need a stopwatch, for example the one on your phone.

**Before you start:** close other programs and browser tabs, and plug in a laptop's charger. Use the browser you normally use.

## 1. About your computer (2 minutes)

| | Your answer |
|---|---|
| Computer make and model (for example "Dell Latitude 5420") | |
| Memory (Windows: Settings → System → About, "Installed RAM"; Mac: Apple menu → About This Mac) | |
| Processor (same place) | |
| Browser and its version (Chrome/Edge: ⋮ → Help → About; Firefox: ☰ → Help → About Firefox; Safari: Safari → About Safari) | |
| Was the charger plugged in? | |

## 2. Open the viewer and Experiment 1 (3 minutes)

1. Go to **https://laura190.github.io/ShapeSpaceExplorer/viewer/**.
2. Choose **Choose bundle folder…**, or **Open bundle folder** if that's the only button. Pick your Experiment 1 bundle folder. If the browser asks whether to let the site see the folder, choose to allow it.
3. When the dots appear, write down:

| | Your answer |
|---|---|
| The line under the buttons ends "read in … ms, drawn in … ms". Copy both numbers | |
| Is there a yellow or grey note above the plot (for example "This device reports about … GB of memory")? Copy it word for word, or write "none" | |
| Hold the mouse still over the **bar along the bottom of the page** until a small box of text appears. Copy that text (it starts "WebGL: …") | |

## 3. Explorer (5 minutes)

1. **Pan the plot:** drag it around for about five seconds. The bottom bar shows a number followed by **fps**.

| | Your answer |
|---|---|
| The fps number while you drag (roughly; it changes) | |
| Did the bottom bar ever say **slow rendering**? | |
| Did the dragging feel smooth, a little jerky, or very jerky? | |

2. **Select many shapes:** hold **Shift** and drag a loop round almost all the dots, then let go. Start the stopwatch as you let go.
   - If a box appears asking **"Average … shapes?"**, stop the stopwatch. Copy the two lines it shows (**Time** and **Memory**), then choose **Run it** and time again, from the click until the average shape is drawn.
   - If no box appears, stop the stopwatch when the average shape is drawn.

| | Your answer |
|---|---|
| Did the loop select the dots? (Yes if they change colour and an average shape appears, or the box below appears.) If not, try once more, more slowly, and say what happened | |
| Did the "Average … shapes?" box appear? If so, its **Time** line | |
| …and its **Memory** line | |
| Seconds until the average shape was drawn | |

3. **Colour by a feature:** in **Colour by**, choose **Solidity**. Roughly how long until the dots change colour: under a second, one to three seconds, or longer?

## 4. Space Slicer and Track Viewer (4 minutes)

1. Choose the **Space Slicer** tab. When the strips appear, copy the line that says "Strips averaged in … ms".
2. Change the number of slices to **3** (both boxes) and copy the new "Strips averaged in … ms".
3. Choose the **Track Viewer** tab. Roughly how long until the first track's outline appears: under a second, one to three seconds, or longer?
4. Press **Play**. Does it play smoothly?

| | Your answer |
|---|---|
| Strips averaged in … ms (first time) | |
| Strips averaged in … ms (at 3 slices) | |
| Track Viewer's first outline: how long | |
| Does Play run smoothly? | |

## 5. Experiment 3, if you have it (5 minutes)

Open the Experiment 3 bundle folder the same way (it replaces Experiment 1), and repeat **steps 2 and 3** above. Experiment 3 is about 38,000 shapes, so the "Average … shapes?" box should appear when you select them all. Please choose **Run it** once, and time it.

| | Your answer |
|---|---|
| "read in … ms, drawn in … ms" | |
| Any note above the plot | |
| fps while dragging; any "slow rendering" | |
| The box's **Time** and **Memory** lines | |
| Seconds until the average was drawn, after **Run it** | |
| Did the computer slow down, the fan get loud, or the browser warn about the page? | |

## 6. Anything else

Anything that looked wrong, was slow, or surprised you. A few lines is plenty.

---

## For the team: how the answers are used

- The "read in / drawn in" times, the box's projected time against the stopwatch, and the Slicer's times go into the minimum spec in `docs/viewer_browsers.markdown`, as the R4 measurements on that machine. The projected-against-measured pair also checks R1's projection on a slower machine.
- The text from the bottom bar's tooltip comes from A's capability check: renderer, software or not, largest texture, cores, and memory where the browser reports it (Chromium only).
- **On a Mac in Safari**, the first row of step 3 answers an open question: in CI, real Safari driven by WebDriver gets every event of the gesture, but the lasso selects nothing (`briefs/week-09/B-engineering-log.md`, "Safari: the lasso"). A person's mouse or trackpad is the real test.
- The fps and "slow rendering" come from R2's frame-time monitor; a stopwatch can't measure those.
- On the 8 GB machine, compare the box's Memory line, and any slowdown, with `briefs/week-08/exp3-performance.md`: the page peaked at about 1 GB on the development machine.
