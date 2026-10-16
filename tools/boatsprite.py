#!/usr/bin/env python3
"""The boat, seen a little from above so its inside shows, split so the fisherman can sit *in* it.

  tools/boatsprite.py          writes assets/sprites/boat.png (the near side) + boat_back.png (the far
                               side and the inside) from assets/recipes/boat.json
  tools/boatsprite.py --check  also writes assets/raw/_boat_split.png

The first boat was a flat side profile: no thwarts, no inside, and SD had left the inside as white
backdrop, which the colour key cut — the stern showed the lake through its curl. A boat seen slightly
from above shows its thwarts and far gunwale, but then he cannot simply be drawn behind the whole
boat: the far gunwale and the inside are behind him, the near side in front. So the sprite is cut
along the near gunwale — the lowest band of light rim wood in each column — into a back part (drawn
behind him) and a front part (drawn in front).

The picked picture is tilted a few degrees, bow up; it is levelled (`level`, degrees) at full
resolution, before the pixel pass, so the pixels stay on the grid."""
import argparse, json, pathlib, sys

import numpy as np
from PIL import Image

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import sdgen


def build(r):
    px = r["pixel"]
    raw, _ = sdgen.txt2img(sdgen.payload(r, r["picked"]))
    cut = sdgen._key_alpha(raw, px["tol"])
    a = np.asarray(cut).copy()
    holes = sdgen._enclosed(a[..., 3] == 0)
    a[holes, 3] = 255                          # the backdrop seen through a gap in the planks
    cut = Image.fromarray(a).rotate(r["level"], resample=Image.BICUBIC, expand=True)
    cut = cut.crop(cut.getbbox())
    w = px["width"]
    h = max(1, round(cut.height * w / cut.width))
    small = np.asarray(cut.resize((w, h), Image.BOX)).copy()
    small[..., 3] = np.where(small[..., 3] >= 128, 255, 0)
    q = Image.fromarray(small[..., :3]).quantize(colors=px["colors"], method=Image.Quantize.MEDIANCUT,
                                                 dither=Image.Dither.NONE)
    small[..., :3] = np.asarray(q.convert("RGB"))
    full = Image.fromarray(small, "RGBA")
    return full.crop(full.getbbox())


def split(full, light):
    """Per column, the near gunwale: the lowest run of rim-light pixels. Rows from it down are the near
    side; rows above it are the far side and the inside."""
    a = np.asarray(full).astype(int)
    lum = (a[..., 0] * 3 + a[..., 1] * 6 + a[..., 2]) / 10
    h, w = lum.shape
    rim = np.full(w, -1)
    for x in range(w):
        ys = [y for y in range(h) if a[y, x, 3] and lum[y, x] >= light]
        if ys:
            y = ys[-1]
            while y - 1 in ys:                 # the top of that lowest run
                y -= 1
            rim[x] = y
    # columns with no rim (the posts at either end) belong to the near side entirely
    front = np.zeros((h, w), bool)
    for x in range(w):
        front[(rim[x] if rim[x] >= 0 else 0):, x] = True
    fa, ba = a.copy(), a.copy()
    fa[~front, 3] = 0
    ba[front, 3] = 0
    return (Image.fromarray(fa.astype(np.uint8), "RGBA"), Image.fromarray(ba.astype(np.uint8), "RGBA"), rim)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--check", action="store_true")
    a = ap.parse_args()
    r = sdgen.load("boat")
    full = build(r)
    front, back, rim = split(full, r["split"]["light"])
    out = sdgen.ROOT / "assets/sprites"
    front.save(out / "boat.png")
    back.save(out / "boat_back.png")
    print(f"ok boat {full.width}x{full.height}, near gunwale rows {rim[rim >= 0].min()}..{rim.max()}")
    if a.check:
        Z = 6
        sheet = Image.new("RGBA", (full.width * Z, full.height * Z * 3 + 20), (30, 32, 40, 255))
        for i, im in enumerate((full, back, front)):
            bg = Image.new("RGBA", im.size, (90, 140, 190, 255)); bg.alpha_composite(im)
            sheet.paste(bg.resize((im.width * Z, im.height * Z), Image.NEAREST), (0, i * (full.height * Z + 10)))
        sheet.save(sdgen.RAW / "_boat_split.png")


if __name__ == "__main__":
    main()
