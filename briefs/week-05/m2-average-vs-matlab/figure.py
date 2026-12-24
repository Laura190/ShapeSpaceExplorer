"""Draws the M2 sign-off figure: our average of Experiment 1's 7,845 shapes over MATLAB's, and the
difference at each point against the agreed limit. Plain SVG, no plotting library.

Author: Claude (Opus 5.5, claude-opus-5-5), as A, 2026-12-24.

:param argv[1]: ``mean_all.json``: our mean (the engine's ``onePassAverager`` on the Experiment 1 bundle) and MATLAB's,
    for the index set ``all``, from ``golden_exp1.json``.
:param argv[2]: the SVG to write.
"""
import json
import math
import sys

import numpy as np

d = json.load(open(sys.argv[1]))
mre, mim = np.array(d["matlab"]["re"]), np.array(d["matlab"]["im"])
ore, oim = np.array(d["ours"]["re"]), np.array(d["ours"]["im"])
scale = max(abs(mre).max(), abs(mim).max())
err = np.maximum(abs(ore - mre), abs(oim - mim)) / scale  # as the harness measures it
n = len(mre)

BLUE, ORANGE, INK, INK2, GRID, SURF = "#257de0", "#f47230", "#191919", "#666666", "#e6e6e6", "#ffffff"
W, H = 980, 470
FONT = "font-family='system-ui, -apple-system, Segoe UI, Helvetica, Arial, sans-serif'"
out = [f"<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 {W} {H}' width='{W}' height='{H}' {FONT}>",
       f"<rect width='{W}' height='{H}' fill='{SURF}'/>"]

def text(x, y, s, size=13, fill=INK, anchor="start", weight="normal"):
    out.append(f"<text x='{x:.1f}' y='{y:.1f}' font-size='{size}' fill='{fill}' text-anchor='{anchor}' font-weight='{weight}'>{s}</text>")

# Panel A: the shapes, equal aspect.
ax0, ay0, aw, ah = 30, 70, 400, 330
text(30, 30, "A. Average of all 7,845 shapes, Experiment 1", 15, weight="600")
text(30, 50, f"aligned to shape {d['reference']}; outline of {n} points", 12, INK2)
lo = min(mre.min(), mim.min()) * 1.08
hi = max(mre.max(), mim.max()) * 1.08
k = min(aw, ah) / (hi - lo)
cx, cy = ax0 + aw / 2, ay0 + ah / 2
mx, my = (mre.max() + mre.min()) / 2, (mim.max() + mim.min()) / 2
px = lambda x: cx + (x - mx) * k
py = lambda y: cy - (y - my) * k  # y up
path = " ".join(f"{'M' if i == 0 else 'L'}{px(x):.2f},{py(y):.2f}" for i, (x, y) in enumerate(zip(mre, mim))) + " Z"
out.append(f"<path d='{path}' fill='none' stroke='{BLUE}' stroke-width='2' stroke-linejoin='round'/>")
for x, y in list(zip(ore, oim))[::16]:
    out.append(f"<circle cx='{px(x):.2f}' cy='{py(y):.2f}' r='4' fill='{ORANGE}' stroke='{SURF}' stroke-width='1.5'/>")
# Legend, with direct meaning.
ly = ay0 + ah + 30
out.append(f"<line x1='{ax0}' y1='{ly - 4}' x2='{ax0 + 26}' y2='{ly - 4}' stroke='{BLUE}' stroke-width='2'/>")
text(ax0 + 34, ly, "MATLAB R2024a (line)", 13)
out.append(f"<circle cx='{ax0 + 215}' cy='{ly - 4}' r='4' fill='{ORANGE}' stroke='{SURF}' stroke-width='1.5'/>")
text(ax0 + 226, ly, "web viewer (every 16th point)", 13)

# Panel B: difference at each point, log scale, with the limit.
bx0, by0, bw, bh = 560, 70, 390, 330
text(500, 30, "B. Difference at each point, as % of the shape's size", 15, weight="600")
text(500, 50, "log scale; the agreed limit is 0.001%", 12, INK2)
dec_lo, dec_hi = -10, -4  # relative 1e-10 .. 1e-4, i.e. 1e-8 % .. 1e-2 %
ly_ = lambda v: by0 + bh - (math.log10(v) - dec_lo) / (dec_hi - dec_lo) * bh
lx_ = lambda i: bx0 + i / (n - 1) * bw
labels = {-4: "0.01%", -5: "0.001%", -6: "0.0001%", -7: "0.00001%", -8: "0.000001%", -9: "0.0000001%", -10: "0.00000001%"}
for dec in range(dec_lo, dec_hi + 1):
    y = by0 + bh - (dec - dec_lo) / (dec_hi - dec_lo) * bh
    out.append(f"<line x1='{bx0}' y1='{y:.1f}' x2='{bx0 + bw}' y2='{y:.1f}' stroke='{GRID}' stroke-width='1'/>")
    text(bx0 - 8, y + 4, labels[dec], 11, INK2, "end")
# The limit.
yl = ly_(1e-5)
out.append(f"<line x1='{bx0}' y1='{yl:.1f}' x2='{bx0 + bw}' y2='{yl:.1f}' stroke='{INK}' stroke-width='2' stroke-dasharray='6 4'/>")
text(bx0 + bw, yl - 8, "agreed limit: 0.001%", 12, INK, "end", "600")
# The difference.
pts = " ".join(f"{'M' if i == 0 else 'L'}{lx_(i):.2f},{ly_(v):.2f}" for i, v in enumerate(err))
out.append(f"<path d='{pts}' fill='none' stroke='{ORANGE}' stroke-width='1.5' stroke-linejoin='round'/>")
i = int(err.argmax())
out.append(f"<circle cx='{lx_(i):.1f}' cy='{ly_(err[i]):.1f}' r='4.5' fill='{ORANGE}' stroke='{SURF}' stroke-width='2'/>")
ratio = 1e-5 / err.max()
text(bx0 + bw, ly_(err.max()) - 40, f"largest: {err.max() * 100:.8f}%", 12, INK, "end", "600")
text(bx0 + bw, ly_(err.max()) - 24, f"about {round(ratio, -2):,.0f} times below the limit", 12, INK2, "end")
# x axis.
out.append(f"<line x1='{bx0}' y1='{by0 + bh}' x2='{bx0 + bw}' y2='{by0 + bh}' stroke='{INK2}' stroke-width='1'/>")
for t in (1, 128, 256, 384, 512):
    text(lx_(t - 1), by0 + bh + 18, str(t), 11, INK2, "middle")
text(bx0 + bw / 2, by0 + bh + 38, "point along the outline", 12, INK2, "middle")
out.append("</svg>")
open(sys.argv[2], "w").write("\n".join(out))
print("max", err.max(), "ratio", ratio)
