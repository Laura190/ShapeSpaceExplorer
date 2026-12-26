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
automatically on every change in the engines behind Chrome, Firefox and Safari.

**For large bundles, use Chrome or Edge.** They open the folder with **Choose bundle folder…**,
and remember it under **Recent folders**. Firefox and Safari open it with **Open bundle folder** or
drag and drop, each time. Whether the browsers differ in speed on large bundles is *to be confirmed
after R4*.

Safari has been tested only through its engine (WebKit) so far, not on a real Mac. *To be confirmed
after R4.*

This release is for desktop browsers. Selecting, panning and zooming the plot need a mouse or trackpad, so phones
and tablets aren't covered.

## What your computer needs

- **WebGL**, which every current desktop browser has, for the Explorer's plot. Without it, the
  viewer says the plot can't be drawn.
- **Memory:** opening Experiment 3 (37,818 shapes) takes about 450 MB in the browser, and averaging
  all its shapes raises that to about 1 GB for a while. A computer with 8 GB of memory is
  comfortable, and is the smallest we test on; computers with less are untested. *The minimum is
  to be confirmed after R4.*
- **A recent processor helps but isn't needed.** On a 2012 desktop (Intel Core i5-3550), in the
  Safari engine: Experiment 3 opens in about 1.2 s; the average of all 37,818 shapes takes about
  5 s; a feature colouring about 0.2 s. *Times on laptops are to be confirmed after R4.*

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

*Updated 2026-12-26 by Claude (Opus 5.5, `claude-opus-5-5`), working as A (week 9): 8 GB as the
smallest tested memory (project owner, 2026-12-26), R1's warning (#129), selection by pointer only.*
