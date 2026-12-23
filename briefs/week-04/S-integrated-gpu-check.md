# Drawing check on a laptop with built-in graphics

- **Author:** Claude (Opus 5.5, `claude-opus-5-5`), as technical lead. **Date:** 2026-12-23.
- **For:** the client. The project owner sends it, with the Experiment 3 data folder, once A's drawing-check page is live (A's week-4 brief, day 1). It settles decision 2 of the spike review (`briefs/week-03/X0-decisions.md`).
- **Time needed:** about 30 minutes.

## Why we're asking

The web viewer draws every shape as a point in the browser, using the computer's graphics chip. So far we've measured it on one desktop only, which has a separate graphics card. Many users will have laptops where the graphics are built into the main processor ("integrated graphics"): most Windows laptops, and every recent Mac. Your laptop tells us whether the viewer stays smooth on that kind of machine.

**What we're looking for:** panning should run at **30 frames a second or more**. Below that, we'll look at the drawing again before building the rest of the viewer on it.

**Nothing is uploaded.** The pages read the data folder inside your browser. Your files never leave the laptop.

## What you need

- **The laptop,** with the browsers you normally use: Chrome, Edge, Firefox and, on a Mac, Safari. Whichever of those you have is fine.
- **The Experiment 3 data folder** (`exp3`, about 215 MB). We send it, zipped, because the web viewer can't open MATLAB results directly. Unzip it anywhere, for example on the Desktop. You should see a folder holding `manifest.json` and the folders `points`, `shapes`, `tracks` and `features`.
- **The drawing-check page:** `https://laura190.github.io/ShapeSpaceExplorer/viewer/check-scatter.html`. The project owner confirms this address when sending this sheet.
- **The charger,** because one run is done unplugged and one plugged in.

## Before you start

1. **Close other programs**, especially video calls, games and anything else using graphics.
2. **Write down the laptop's details** in the first table below:
   - **Windows:** *Settings → System → About* gives the processor. *Task Manager → Performance* lists the graphics (GPU 0 and, if there is one, GPU 1).
   - **Mac:** *Apple menu → About This Mac* gives the chip (for example "Apple M2") and the macOS version.
   - **Screen:** the resolution, and any scaling. *Windows:* *Settings → System → Display*. *Mac:* *System Settings → Displays*.
3. **Use the laptop's own screen,** not an external monitor, with the browser window **maximised**.

## The test, in each browser

1. Open the drawing-check page.
2. Click **Choose a folder…** (or the folder upload button) and pick the `exp3` folder. In Chrome and Edge, allow the page to view the files if asked. The plot of 37,818 points should appear within a second or two.
3. Click **Start the 10-second test** and don't touch the mouse or keyboard while it runs. The plot pans by itself.
4. When it finishes, the page shows a box headed *Results to copy*. Select all its text, copy it, and paste it into an email.
5. **Then try it by hand** for half a minute: drag the plot about and zoom in and out with the mouse wheel or trackpad. Does it feel smooth, a bit jerky, or slow? Write that in the "By hand" column.

Do this twice in **one browser**: once **on battery** and once **plugged in**. Laptops often slow their graphics down on battery. In the other browsers, once, plugged in, is enough.

## If the drawing-check page isn't online yet (Chrome or Edge only)

You can measure the frame rate with the browser's own counter:
1. Open `https://laura190.github.io/ShapeSpaceExplorer/viewer/` and choose the `exp3` folder.
2. Press **F12** (Mac: **Cmd + Option + I**) to open the developer tools.
3. Press **Ctrl + Shift + P** (Mac: **Cmd + Shift + P**), type **rendering**, and choose *Show Rendering*.
4. Tick **Frame rendering stats**. A small box with a frame-rate graph appears at the top left of the page.
5. Drag the plot about continuously for 10 seconds and note the frame rate the box shows most of the time.
6. Also open `chrome://gpu` in a new tab. Note what it says next to **WebGL** and **WebGL2** (for example "Hardware accelerated").

## Write down

**The laptop**

| Make and model | Processor | Graphics (as listed) | Memory (RAM) | Operating system and version | Screen resolution and scaling |
|---|---|---|---|---|---|
| | | | | | |

**The runs**

| Browser and version (*Help → About*) | Battery or plugged in | Median frames a second | Slowest 5% (frames a second) | Graphics reported by the page | Time to draw (ms) | By hand: smooth, jerky or slow? | Anything odd |
|---|---|---|---|---|---|---|---|
| | battery | | | | | | |
| | plugged in | | | | | | |
| | plugged in | | | | | | |
| | plugged in | | | | | | |

## Send back

Send to A (or the project owner):
- both tables;
- the copied *Results to copy* boxes;
- if anything went wrong, a screenshot: a blank plot, an error message, a very slow first draw, or the fan running hard.

A message such as "could not start WebGL" matters especially. It means the browser wouldn't use the graphics chip at all.

When you've finished, you can delete the `exp3` folder.
