#!/usr/bin/env python3
"""Compose the foreground reed band from several generated clumps.

One clump tiled repeated every ~60 px and read as a pattern. This lays a handful of different clumps
along a shared ground line, in a seeded random order with uneven gaps, into one long strip; tiling
*that* repeats every few hundred pixels, which the eye does not pick up. The strip's two ends are
just ordinary gaps, so it tiles seamlessly.

The same composer builds the shoreline cluster on the left edge: overlapping clumps of different
heights (`vary`) packed tight (`gap` can be negative), which reads as one dense stand with depth.

Config keys: clumps ([recipe, seed] pairs from sdgen recipes), height, width, seed, out, and optional
gap [min, max] (px between clumps, negative overlaps) and vary (0..1, how much shorter a clump may be).
  tools/reedband.py                                    the foreground band (assets/recipes/reeds_band.json)
  tools/reedband.py assets/recipes/shore_left.cluster.json
"""
import json, pathlib, random, sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import sdgen
from PIL import Image

cfg_path = sdgen.ROOT / (sys.argv[1] if len(sys.argv) > 1 else "assets/recipes/reeds_band.json")
cfg = json.loads(cfg_path.read_text())
rng = random.Random(cfg["seed"])

gap = cfg.get("gap", [-6, 14])
vary = cfg.get("vary", 0.0)

def clump(name, seed, h):
    r = sdgen.load(name)
    raw, _ = sdgen.txt2img(sdgen.payload(r, seed))
    px = r["pixel"]
    return sdgen.pixelate(raw, h, px.get("colors", 0), px.get("alpha", "none"), px.get("tol", 42),
                          px.get("keep"), True)

clumps = [clump(n, s, cfg["height"]) for n, s in cfg["clumps"]]

H = max(c.height for c in clumps)
W = cfg["width"]
strip = Image.new("RGBA", (W, H), (0, 0, 0, 0))
order = [rng.randrange(len(clumps)) for _ in range(64)]
x = rng.randint(2, 10)
for i in order:
    c = clumps[i]
    if vary:
        # a shorter copy reads as further back; pixelated afresh at that height, never resized
        h = round(cfg["height"] * (1 - rng.random() * vary))
        c = clump(*cfg["clumps"][i], h)
    if rng.random() < 0.5:
        c = c.transpose(Image.FLIP_LEFT_RIGHT)      # mirrored copies double the variety for free
    if x + c.width > W - 2:
        if x > W - 12:
            break
        continue                                    # too wide for what is left: try another clump
    strip.alpha_composite(c, (x, H - c.height))
    x += c.width + rng.randint(*gap)                # sometimes overlapping, sometimes a gap
if cfg.get("trim"):
    strip = strip.crop(strip.getbbox())             # edge layers are placed by their own width
out = sdgen.ROOT / cfg["out"]
strip.save(out)
print(f"{len(clumps)} clumps -> {cfg['out']} ({strip.width}x{strip.height}), filled to x={x}")
