#!/usr/bin/env python3
"""Compose the foreground reed band from several generated clumps.

One clump tiled repeated every ~60 px and read as a pattern. This lays a handful of different clumps
along a shared ground line, in a seeded random order with uneven gaps, into one long strip; tiling
*that* repeats every few hundred pixels, which the eye does not pick up. The strip's two ends are
just ordinary gaps, so it tiles seamlessly.

Config: assets/recipes/reeds_band.json   (clumps = [recipe, seed] pairs from sdgen recipes)
  tools/reedband.py        writes the strip named in the config's "out"
"""
import json, pathlib, random, sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import sdgen
from PIL import Image

cfg_path = sdgen.ROOT / "assets/recipes/reeds_band.json"
cfg = json.loads(cfg_path.read_text())
rng = random.Random(cfg["seed"])

clumps = []
for name, seed in cfg["clumps"]:
    r = sdgen.load(name)
    raw, _ = sdgen.txt2img(sdgen.payload(r, seed))
    px = r["pixel"]
    img = sdgen.pixelate(raw, cfg["height"], px.get("colors", 0), px.get("alpha", "none"), px.get("tol", 42),
                         px.get("keep"), True)
    clumps.append(img)

H = max(c.height for c in clumps)
W = cfg["width"]
strip = Image.new("RGBA", (W, H), (0, 0, 0, 0))
order = [rng.randrange(len(clumps)) for _ in range(64)]
x = rng.randint(2, 10)
for i in order:
    c = clumps[i]
    if rng.random() < 0.5:
        c = c.transpose(Image.FLIP_LEFT_RIGHT)      # mirrored copies double the variety for free
    if x + c.width > W - 2:
        break
    strip.alpha_composite(c, (x, H - c.height))
    x += c.width + rng.randint(-6, 14)              # sometimes overlapping, sometimes a gap
out = sdgen.ROOT / cfg["out"]
strip.save(out)
print(f"{len(clumps)} clumps -> {cfg['out']} ({W}x{H}), filled to x={x}")
