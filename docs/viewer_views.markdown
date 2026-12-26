---
layout: default
title: The views
parent: Web Viewer
permalink: /viewer-guide/views/
nav_order: 2
---

# The views
{: .no_toc }

Once a bundle is open, the viewer has three tabs, named after the MATLAB tools: the **Explorer**
(the Interactive Shape Slicer), the **Space Slicer** and the **Track Viewer** (the Cell Track
Viewer). All three share one selection and one set of groups: shapes selected in the Explorer stay
selected when you switch tabs. Use the left and right arrow keys on the tab bar to move between tabs.

1. TOC
{:toc}

## Explorer

The shape space: one point per shape, on the first two shape-space dimensions.

- **Move around:** drag to pan, scroll to zoom.
- **Select shapes:** choose **Lasso** or **Rectangle** under **Select (shift-drag)**, then hold
  **Shift** and drag on the plot: round the shapes for a lasso, or from one corner to the opposite
  one for a rectangle. The line above the plot says how many are selected; **Clear** empties the
  selection. The page's address keeps which of the two you chose.
- **With the keyboard:** everything except making a selection works with the keyboard (Tab, the
  arrow keys, Enter, Escape). Selecting shapes needs a mouse or trackpad in this release: there is no
  keyboard way to select points on the plot. The Space Slicer and the Track Viewer need no selection,
  so they work fully from the keyboard.
- **The average shape** appears beside the plot: the average of every selected shape, and its
  reference shape (the medoid, as in MATLAB). Shape numbers start at 1, as in MATLAB. The average is
  always exact. For more than 40,000 shapes the reference is taken from a fixed sample, and labelled
  approximate. Up to 1,000 of the selected outlines are drawn behind it, aligned to the reference.
- **Colour by** a stack, a group, or any shape feature in the bundle (area, eccentricity and so on,
  with their units). A feature shows a colour bar; **Clamp to percentiles** stops a few extreme
  shapes from taking up the whole scale. Orientation uses a colour scale that wraps round, because
  −90° and 90° are the same direction.
- **Groups:** **Edit groups…** opens the group editor: a name and stack ranges (such as `1-45`) for
  each group, in order. **Apply** uses them now; **Save in this browser** keeps them for this
  dataset; **Export groups.json** and **Import groups.json** move them between computers.
- **Palette:** beside the group legend, **Palette** chooses MATLAB's colours (the default) or
  **Colour-blind safe (Okabe-Ito)**, which people with the common kinds of colour blindness can tell
  apart, for up to eight groups. Its fourth colour, yellow, is pale on the white background: give
  that place to a group you look at less, or reorder the groups in the editor.
- **Save:** the average as **SVG** or **PNG**, and the selection as a **CSV** of shape numbers with
  their stack, track and frame.
- **Open its track:** with one shape selected, opens its track in the Track Viewer at that frame.

## Space Slicer

The shape space cut into slices, as MATLAB's Space Slicer does.

- **x slices** and **y slices** set the number of slices along each axis (1 to 50); the default is
  5 by 5. The average shape of each slice is drawn along the edges: blue along x, green along y, as
  in MATLAB.
- **Equal axes** draws both axes to the same scale.
- Below the figure, a histogram for each grid square counts its shapes, by group if groups are set.
- **Download square counts (CSV)** and **Download group counts (CSV)** give the same tables as MATLAB's
  `Square_Histograms` and `Group_Histograms`. The figure and the histograms save as SVG or PNG.
- While the slice averages are computed, the toolbar shows the progress. On a large bundle the first
  time takes a few seconds (about 2.5 s for Experiment 3 on a 2012 desktop).

## Track Viewer

One cell's track through shape space, frame by frame.

- **Stack** and **Cell** choose the track. Stacks are listed with the labels in your files, gaps
  included. A cell that merged with another is listed as, for example, `6+7`.
- The left panel shows the track's path through shape space and the current frame; the right panel
  shows the cell's raw contour at that frame, with the path of its centre of mass.
- Step with **Previous frame** and **Next frame**, the slider, or the left and right arrow keys.
  **Play** runs to the last frame and stops there. Frames are numbered (*frame 12 of 41*); there is
  no time axis, because the analysis files don't record the time between frames.

## The status strip

The line at the foot of the page says what the viewer is doing (*Idle*, *Loading: reading the
tracks*, *Computing: Averaging the selection*) and the frame rate. It says **slow rendering** when
drawing falls below about 20 frames a second for more than a second. Point at it to see what the
viewer found out about your computer. A note under the buttons says if something it needs is
missing, such as WebGL.

---

*Written by Claude (Opus 5.5, `claude-opus-5-5`), working as A (technical lead), 2026-12-25:
first draft (plan ticket P3).*

*Updated 2026-12-26 by Claude (Opus 5.5, `claude-opus-5-5`), working as A (week 9): the rectangle
selection, what the keyboard can and can't do, and the colour-blind-safe palette.*
