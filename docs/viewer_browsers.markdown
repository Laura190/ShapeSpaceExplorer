---
layout: default
title: Browsers and limits
parent: Web Viewer
permalink: /viewer-guide/browsers/
nav_order: 3
---

# Which browser to use, and the limits
{: .no_toc }

1. TOC
{:toc}

## Which browser

The viewer works in current desktop **Chrome**, **Edge**, **Firefox** and **Safari**. It is tested
automatically on every change in the engines behind Chrome, Firefox and Safari, and on each change
to the viewer, and once a week, in the real browsers (see "Browsers tested" below).

**For large bundles, use Chrome or Edge.** They open the folder with **Choose bundle folder…**,
and remember it under **Recent folders**. Firefox and Safari open it with **Open bundle folder** or
drag and drop, each time. Whether the browsers differ in speed on large bundles is *to be confirmed
after R4*.

Safari 27.2 is tested on GitHub's virtual Macs. Opening a folder, the averages, the Space Slicer,
the Track Viewer and colouring by a feature all work there. **Selecting with Shift-drag isn't
confirmed in Safari yet**: the automated drag selects nothing, though Safari receives the whole
gesture. Whether a person's drag works is being checked on a real Mac. Until then, use Chrome or Edge
to select. *To be confirmed after R4.*

This release is for desktop browsers. Selecting, panning and zooming the plot need a mouse or trackpad, so phones
and tablets aren't covered.

## What your computer needs

*Draft until R4's devices.* Every line below is based on a measurement, named beside it. The
client's laptop and an 8 GB machine come next (R4's device sheet); until then, nothing here has been
measured on a laptop or on real graphics other than the development machine's.

### Browsers tested

Tested automatically by the workflow *Real browsers* (`.github/workflows/real-browsers.yml`), on
GitHub's runners, 2026-12-26:

| Browser | Version | System | What ran |
|---|---|---|---|
| Google Chrome | 158 | Ubuntu 24.04 | every browser test |
| Google Chrome | 159 | Windows Server 2025 | every browser test |
| Microsoft Edge | 158 | Ubuntu 24.04 | every browser test |
| Microsoft Edge | 159 | Windows Server 2025 | every browser test |
| Firefox | 161 (the installed one) | Ubuntu 24.04 | a smoke set: open, the three tabs, an average, the Slicer, a Track Viewer step, colour by a feature, and an accessibility check (axe-core) on each tab |
| Firefox | 162 (Playwright's build) | Ubuntu 24.04 | every browser test |
| Safari | 27.2 | macOS 26.7 (GitHub's `macos-latest`, a virtual Mac) | the same smoke set as Firefox 161; all of it passes except the lasso (above) |

None of these machines has a real graphics chip: Ubuntu and Windows draw in software (SwiftShader,
or Mesa's llvmpipe for Firefox), and the Mac is a virtual machine with a shared virtual graphics device. So these tests show that
the viewer **works** in each browser, not how **fast** it draws.

### Memory

- **8 GB is the smallest machine tested** (development machine: 8 GB). It is enough for
  Experiment 3, the largest example (37,818 shapes). Opening it takes about 450 MB in the browser,
  and averaging all its shapes raises that to about 1 GB for a while (Safari's engine on the
  development machine, `briefs/week-08/exp3-performance.md`).
- **Below 8 GB the viewer may work, but it hasn't been tested.** With 4 GB or less, the viewer keeps
  less outline data in memory (50 MB instead of 64 MiB). Chrome and Edge tell the viewer how much
  memory the computer has; there it also says that very large selections may be slow or run short
  of memory. Firefox and Safari don't say, so the viewer can't warn there. Close other tabs first.

### Graphics

The Explorer's plot needs **WebGL**, with four extensions that every browser above has. The viewer
checks this when it starts, and says so in a note above the plot when:
- WebGL can't start: the plot can't be drawn ("Turn on hardware (graphics) acceleration…");
- an extension the plot uses is missing: it may draw wrongly;
- the browser draws in software, without the graphics chip: panning and zooming may be slow.

How smooth panning is on integrated graphics (a typical laptop) is *to be measured on the client's
laptop (R4)*.

### Processor

Averages run on background workers, one fewer than the processor's cores (up to 8). With 2 cores
or fewer, there's one worker and the viewer says averages may be slow. Times on the development
machine, an Intel Core i5-3550 desktop from 2012 (4 cores, 8 GB) in Safari's engine, measured with
nothing else running (load under 1), `briefs/week-08/exp3-performance.md`:
- Experiment 3 opens in about **0.7 s**;
- the average of all 37,818 shapes takes about **4 s** the first time (the first time also checks
  every file);
- the Space Slicer at 5 × 5 takes about **1.5 s**;
- the Track Viewer shows its first track, drawn on screen, in about **0.6 s** from the click on its tab
  (`briefs/week-09/B-engineering-log.md`, "The Track Viewer's first showing, measured again").

Times on laptops are *to be measured on the client's laptop (R4)*.

## Limits

- **One bundle at a time.** Opening another replaces it, and clears the selection.
- **Local bundles only.** In this release the viewer opens bundles from your own disk. Opening a
  bundle from a web address comes later.
- **The selection is not saved** with the page's address. Save it as a CSV from the Explorer.
- **Groups you save** are kept in this browser on this computer only. Use **Export groups.json** to
  move them.
- **The reference shape** is exact up to 40,000 selected shapes; above that it is the medoid of a
  fixed sample of 40,000, and labelled approximate. The average itself is always exact.
- **The overlay** draws at most 1,000 of the selected outlines (a fixed sample above that).
- **The Space Slicer** takes 1 to 50 slices on each axis.
- **Large selections take time:** about 4 s for every shape of Experiment 3 on a 2012 desktop. The
  panel shows its progress meanwhile. Before an average projected to take more than about 3 s, the
  viewer says how long it expects and how much memory it needs, and offers **Run it**, **Use a
  sample** (about 1 s's worth, chosen with a fixed seed and labelled approximate), or **Cancel**.
  *Times on other computers are to be confirmed after R4.*
- **The plot needs a mouse or trackpad** to select, pan and zoom. Everything else works with the
  keyboard.

---

*Written by Claude (Opus 5.5, `claude-opus-5-5`), working as A (technical lead), 2026-12-25:
first draft (plan ticket P3). Figures from `briefs/week-08/exp3-performance.md`.*
*Updated by Claude (Opus 5.5, `claude-opus-5-5`), working as B, 2026-12-26 (R4): "What your
computer needs" is now the minimum spec's first draft, from the real-browser runs (B's week-9 log).*

*Updated 2026-12-26 by Claude (Opus 5.5, `claude-opus-5-5`), working as A (week 9): 8 GB as the
smallest tested memory (project owner, 2026-12-26), R1's warning (#129), selection by pointer only.*
