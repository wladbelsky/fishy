#!/usr/bin/env python3
"""Compose the lakeside train from Stable Diffusion: an engine and a passenger car, each generated on
its own (assets/recipes/train_loco.json, train_car.json, the seed under "picked"), cut out, shrunk to
the far-shore scale and coupled into one sprite.

  tools/trainsprite.py      writes assets/sprites/train.png, train_lamps.png and train.json

SD cannot draw a 9:1 train in one picture, so the engine and a car are generated separately. Both
come with extras the cut must drop: a strip of rail under the wheels (a thin horizontal line, removed
by a vertical opening) and puffs of steam (kept out by keeping only the largest piece). The engine
faces left in the picked picture and is mirrored: the sprite faces right, the runtime mirrors it for
trains running left.

The light mask is the village's format (R: how dark before it lights, G: when it goes out, 255 =
never): the car windows — the pixels clearly darker than the coachwork along the window band — and the
engine's headlamp. train.json carries the size and the chimney, where the steam comes from.

Run tools/gen_assets.py afterwards."""
import json, pathlib, random, sys

import numpy as np
from PIL import Image, ImageOps

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import sdgen

ROOT = sdgen.ROOT
OUT = ROOT / "assets/sprites"
CAR_H, LOCO_H, CARS = 8, 10, 3      # px at the 270-row scale; the engine stands taller than its cars


def _components(m):
    h, w = m.shape
    lab = np.zeros((h, w), np.int32); sizes = {}; n = 0
    for y in range(h):
        for x in range(w):
            if m[y, x] and not lab[y, x]:
                n += 1; lab[y, x] = n; stack = [(y, x)]; c = 0
                while stack:
                    cy, cx = stack.pop(); c += 1
                    for ny, nx in ((cy + 1, cx), (cy - 1, cx), (cy, cx + 1), (cy, cx - 1)):
                        if 0 <= ny < h and 0 <= nx < w and m[ny, nx] and not lab[ny, nx]:
                            lab[ny, nx] = n; stack.append((ny, nx))
                sizes[n] = c
    return lab, sizes


def isolate(recipe):
    """The vehicle alone at full resolution, RGBA, cropped to it."""
    r = sdgen.load(recipe)
    raw, _ = sdgen.txt2img(sdgen.payload(r, r["picked"]))
    keyed = np.asarray(sdgen._key_alpha(raw, r["pixel"]["tol"])).copy()
    m = keyed[..., 3] > 0
    small = m[::4, ::4]                       # quarter resolution is plenty to find the pieces
    er = small.copy()
    for d in range(1, 4):                     # vertical opening: rails are a few px tall
        er[d:] &= small[:-d]; er[:-d] &= small[d:]
    op = er.copy()
    for d in range(1, 4):
        op[d:] |= er[:-d]; op[:-d] |= er[d:]
    lab, sizes = _components(op)
    keep = np.kron(lab == max(sizes, key=sizes.get), np.ones((4, 4), bool))[:m.shape[0], :m.shape[1]]
    grown = keep.copy()                       # win back its thin parts: handrails, wheel rims
    for d in range(1, 9):
        grown[d:] |= keep[:-d]; grown[:-d] |= keep[d:]; grown[:, d:] |= keep[:, :-d]; grown[:, :-d] |= keep[:, d:]
    keyed[..., 3] = np.where(m & grown, 255, 0)
    ys, xs = np.nonzero(keyed[..., 3])
    return Image.fromarray(keyed).crop((xs.min(), ys.min(), xs.max() + 1, ys.max() + 1))


def pixel(img, h, colors=12):
    """sdgen's pixel pass, for an already-cut subject."""
    w = max(1, round(img.width * h / img.height))
    a = np.asarray(img.resize((w, h), Image.BOX)).copy()
    a[..., 3] = np.where(a[..., 3] >= 128, 255, 0)
    q = Image.fromarray(a[..., :3]).quantize(colors=colors, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
    a[..., :3] = np.asarray(q.convert("RGB"))
    out = Image.fromarray(a, "RGBA")
    return out.crop(out.getbbox())


def main():
    loco = pixel(ImageOps.mirror(isolate("train_loco")), LOCO_H)
    car = pixel(isolate("train_car"), CAR_H)
    W, H = car.width * CARS + CARS + loco.width, max(car.height, loco.height)
    img = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    lamps = np.zeros((H, W, 4), np.uint8)
    rnd = random.Random(38)

    # car windows: along the window band, the pixels well darker than the coachwork around them
    ca = np.asarray(car).astype(int)
    lum = (ca[..., 0] * 3 + ca[..., 1] * 6 + ca[..., 2]) // 10
    band = [y for y in range(car.height) if 1 < y < car.height // 2 + 1]
    body = np.median([lum[y, x] for y in band for x in range(car.width) if ca[y, x, 3]])
    dark = {y: [x for x in range(1, car.width - 1) if ca[y, x, 3] and lum[y, x] < body * 0.82] for y in band}
    # one row of windows: the band row with the most dark pixels. Taking every dark pixel in the band
    # also lit a seam in the coachwork above them, a pair of stray lights over the windows
    wy = max(dark, key=lambda y: len(dark[y]))
    windows = [(x, wy) for x in dark[wy]]

    x = 0
    for _ in range(CARS):
        y0 = H - car.height
        img.alpha_composite(car, (x, y0))
        for wx, wy in windows:
            lamps[y0 + wy, x + wx] = (round((0.15 + rnd.random() * 0.45) * 255), 255, 0, 255)
        x += car.width + 1
    lx, ly0 = x, H - loco.height
    img.alpha_composite(loco, (lx, ly0))

    la = np.asarray(loco)
    # the headlamp: the nose's front-most pixel a third of the way down
    hy = ly0 + loco.height // 3
    hx = lx + max(i for i in range(loco.width) if la[hy - ly0, i, 3])
    lamps[hy, hx] = (round(0.10 * 255), 255, 0, 255)
    # the chimney: the front-most pixel of the engine's top row
    top = next(y for y in range(loco.height) if la[y, :, 3].any())
    chim = lx + max(i for i in range(loco.width) if la[top, i, 3])

    OUT.mkdir(parents=True, exist_ok=True)
    img.save(OUT / "train.png")
    Image.fromarray(lamps, "RGBA").save(OUT / "train_lamps.png")
    meta = {"w": W, "h": H, "chimney": [chim + 0.5, ly0 + top], "lamps": int((lamps[..., 3] > 0).sum())}
    (OUT / "train.json").write_text(json.dumps(meta) + "\n")
    print(f"ok train {W}x{H}, {meta['lamps']} lamps, chimney at {meta['chimney']}")


if __name__ == "__main__":
    main()
