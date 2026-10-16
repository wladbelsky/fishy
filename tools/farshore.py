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
import hashlib, json, sys, pathlib

from PIL import Image, ImageFilter

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import sdgen


def init_image(r):
    """The LoRA picture with its blocks blurred away and its sky painted flat blue. Blurred from the
    sky cut's bled colour, not from the raw picture: blurring the white sky into the ridges left a
    pale fringe, which the tight cut after img2img kept as a dotted outline along every dark ridge."""
    raw, _ = sdgen.txt2img(sdgen.payload(r, r["picked"]))
    i2 = r["img2img"]
    size = (i2["width"], i2["height"])
    cut = sdgen._skyline_alpha(raw, thresh=r["pixel"]["tol"])
    src = cut.convert("RGB").resize(size, Image.LANCZOS).filter(ImageFilter.GaussianBlur(i2["blur"]))
    return Image.composite(src, Image.new("RGB", size, tuple(i2["sky"])),
                           cut.getchannel("A").resize(size, Image.NEAREST))


def img2img(r, init):
    """Its own prompt and negative: the txt2img negative was written against the LoRA pass's white
    sky and negates the blue sky and the snow this pass asks for."""
    i2 = r["img2img"]
    pass2 = dict(r, lora=None, **{k: i2[k] for k in ("prompt", "negative", "width", "height", "steps")})
    p = dict(sdgen.payload(pass2, i2["seed"]), init_images=[sdgen.b64png(init)], denoising_strength=i2["denoise"])
    # keyed on the init's pixels, not on its PNG bytes (see sdgen.generate)
    key = hashlib.sha1(json.dumps(dict(p, init_images=[hashlib.sha1(init.tobytes()).hexdigest(), init.size]),
                                  sort_keys=True, ensure_ascii=False).encode()).hexdigest()
    return sdgen.generate(p, "img2img", key)[0]


def main():
    r = sdgen.load("far_shore")
    px, i2 = r["pixel"], r["img2img"]
    out = img2img(r, init_image(r))
    layer = sdgen.pixelate(out, px["height"], px["colors"], px["alpha"], i2["tol"], px["keep"])
    layer.save(sdgen.ROOT / r["out"])
    print(f"ok far_shore {layer.width}x{layer.height}")


if __name__ == "__main__":
    main()
