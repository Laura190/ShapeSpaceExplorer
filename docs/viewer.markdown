---
layout: default
title: Web Viewer
permalink: /viewer-guide/
nav_order: 12
has_children: true
---

# Using the web viewer

> **Draft.** Written in week 8 of the web viewer project, before the checks on real computers
> (Safari on a Mac, a 4 GB laptop) planned for weeks 9 and 10. Points marked *to be confirmed
> after R4* will be checked then.

The **web viewer** shows ShapeSpaceExplorer's results in a web browser: the shape space, average
shapes, the Space Slicer and the Cell Track Viewer, as in the MATLAB tools. It opens a **bundle**,
the folder the [converter]({{ site.baseurl }}/converter/) makes from an analysis folder.

- **Nothing is uploaded.** The viewer is a web page, but it reads the bundle from your own disk,
  in the browser. No file and no number from it is sent anywhere.
- **Nothing is installed.** Open the page and choose the folder. Your browser may remember the
  folder for next time (Chrome and Edge).
- **Your bundle is not changed.** The viewer only reads it. Groups you edit are kept in your
  browser, or saved to a file you download.

## The steps

1. [Convert your analysis folder]({{ site.baseurl }}/converter/) into a bundle, once.
2. Open the [web viewer]({{ site.baseurl }}/viewer/), and
   [open the bundle folder]({{ site.baseurl }}/viewer-guide/open/).
3. [Use the views]({{ site.baseurl }}/viewer-guide/views/): the Explorer, the Space Slicer and
   the Track Viewer.
4. For large bundles, read [which browser to use, and the limits]({{ site.baseurl }}/viewer-guide/browsers/).

---

*Written by Claude (Opus 5.5, `claude-opus-5-5`), working as A (technical lead), 2026-12-25:
first draft of the viewer pages (plan ticket P3).*
