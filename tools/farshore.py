#!/usr/bin/env python3
"""The far shore: txt2img for the composition, img2img for the detail.

  tools/farshore.py      writes assets/layers/far_shore.png from assets/recipes/far_shore.json

Why two passes. The pixel-art LoRA draws in blocks of ~8 px at 1024 wide; cut down to the layer's
height that left one LoRA block 3-4 rows tall, so the mountains read three times coarser than
everything else in the scene. Without the LoRA the composition was lost. So the LoRA picture (seed
"picked") is kept for its composition, blurred until its blocks are gone, and repainted by img2img
without the LoRA at moderate denoise: same mountains, detail at the scale of the scene's own pixels
once the pixel pass shrinks it to exactly the layer's on-screen height (no stretch).

Its sky is painted one flat blue first, through the LoRA picture's own sky cut (which is clean). The
snowy peak is nearly the white of an overcast sky: cutting against white, columns walked on down
into the snow and left slots — and smoothing the slots out left a sheer cliff beside the peak.
Against blue the skyline walk needs a tight tolerance (the blue is close to the shadowed rock) and
then cuts the silhouette cleanly."""
import base64, hashlib, io, json, sys, time, urllib.request, pathlib

import numpy as np
from PIL import Image, ImageFilter

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import sdgen


def b64(im):
    b = io.BytesIO(); im.save(b, "PNG"); return base64.b64encode(b.getvalue()).decode()


def init_image(r):
    raw, _ = sdgen.txt2img(sdgen.payload(r, r["picked"]))
    i2 = r["img2img"]
    w, h = i2["width"], i2["height"]
    cut = np.asarray(sdgen._skyline_alpha(raw, thresh=r["pixel"]["tol"]))[..., 3] == 0
    src = raw.resize((w, h), Image.LANCZOS).filter(ImageFilter.GaussianBlur(i2["blur"]))
    mask = Image.fromarray((cut * 255).astype(np.uint8)).resize((w, h), Image.NEAREST)
    return Image.composite(Image.new("RGB", (w, h), tuple(i2["sky"])), src, mask)


def img2img(r, init):
    i2 = r["img2img"]
    p = dict(init_images=[b64(init)], denoising_strength=i2["denoise"], prompt=i2["prompt"],
             negative_prompt=r["negative"] + ", " + i2["negative_extra"], width=i2["width"], height=i2["height"],
             steps=i2["steps"], cfg_scale=r["cfg"], sampler_name=r["sampler"], scheduler=r["scheduler"],
             seed=i2["seed"], save_images=False)
    key = hashlib.sha1(json.dumps(p, sort_keys=True).encode()).hexdigest()
    hit = sdgen.CACHE / f"i2i_{key}.png"
    if hit.exists():
        return Image.open(hit).convert("RGB")
    t0 = time.time()
    req = urllib.request.Request(sdgen.API + "/sdapi/v1/img2img", data=json.dumps(p).encode(),
                                 headers={"Content-Type": "application/json"})
    d = json.load(urllib.request.urlopen(req, timeout=sdgen.FIRST_TIMEOUT))
    img = Image.open(io.BytesIO(base64.b64decode(d["images"][0]))).convert("RGB")
    sdgen.CACHE.mkdir(parents=True, exist_ok=True)
    img.save(hit)
    print(f"    img2img {time.time() - t0:5.1f}s  seed={i2['seed']}")
    return img


def main():
    r = sdgen.load("far_shore")
    px, i2 = r["pixel"], r["img2img"]
    out = img2img(r, init_image(r))
    layer = sdgen.pixelate(out, px["height"], px["colors"], px["alpha"], i2["tol"], px["keep"])
    layer.save(sdgen.ROOT / r["out"])
    print(f"ok far_shore {layer.width}x{layer.height}")


if __name__ == "__main__":
    main()
