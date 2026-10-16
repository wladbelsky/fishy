#!/usr/bin/env python3
"""SD asset pipeline: recipe -> txt2img -> pixel pass -> assets/.

The wallpaper never talks to Stable Diffusion; this is the offline authoring step.
Endpoint, models and timings: see CLAUDE_ENV.md.

  sdgen.py gen  <recipe...>        generate every seed of a recipe (cached)
  sdgen.py sheet <recipe...>       contact sheet of all variants, for picking
  sdgen.py pick <recipe> <seed>    promote one variant to the committed asset
  sdgen.py calibrate               LoRA weight grid -> one contact sheet
  sdgen.py ls                      list recipes and which have a committed asset
"""
import argparse, base64, hashlib, io, json, pathlib, sys, time, urllib.error, urllib.request

import numpy as np
from PIL import Image, ImageDraw

API = "http://192.168.31.1:7860"
ROOT = pathlib.Path(__file__).resolve().parent.parent
RECIPES, RAW, CACHE = ROOT / "assets/recipes", ROOT / "assets/raw", ROOT / "assets/.cache"

# The model sits idle between sessions; the first call pays a ~100 s load. Later calls are 3-4 s.
FIRST_TIMEOUT, TIMEOUT = 1200, 180
_warm = False

DEFAULTS = dict(negative="blurry, photorealistic, 3d render, text, watermark, signature, jpeg artifacts",
                width=1024, height=576, steps=24, cfg=5.0,
                sampler="Euler a", scheduler="normal", seeds=[1])


# ---------------------------------------------------------------- API

def _post(path, payload, timeout):
    req = urllib.request.Request(API + path, data=json.dumps(payload).encode(),
                                 headers={"Content-Type": "application/json"})
    with urllib.request.urlopen(req, timeout=timeout) as r:
        return json.load(r)


def b64png(im):
    b = io.BytesIO(); im.save(b, "PNG"); return base64.b64encode(b.getvalue()).decode()


def generate(p, api="txt2img", key=None):
    """p: the exact API payload for /sdapi/v1/<api>. Cached by its sha1, so re-runs cost nothing.
    key replaces the hash for a payload whose bytes are not stable: an img2img init is a PNG, and its
    deflate stream changes with the zlib Pillow was built against even when the pixels do not."""
    global _warm
    key = key or hashlib.sha1(json.dumps(p, sort_keys=True, ensure_ascii=False).encode()).hexdigest()
    hit = CACHE / f"{'' if api == 'txt2img' else 'i2i_'}{key}.png"
    if hit.exists():
        return Image.open(hit).convert("RGB"), True
    CACHE.mkdir(parents=True, exist_ok=True)
    t0 = time.time()
    try:
        d = _post(f"/sdapi/v1/{api}", p, TIMEOUT if _warm else FIRST_TIMEOUT)
    except urllib.error.HTTPError as e:      # A1111 explains itself in the body (out of memory, ...)
        sys.exit(f"SD request failed ({e}): {e.read()[:400].decode(errors='replace')}")
    except urllib.error.URLError as e:
        sys.exit(f"SD request failed ({e}). Is {API} up? See CLAUDE_ENV.md.")
    _warm = True
    img = Image.open(io.BytesIO(base64.b64decode(d["images"][0]))).convert("RGB")
    part = hit.with_suffix(".part.png")      # an interrupted save must not leave a "hit" behind
    img.save(part); part.replace(hit)
    print(f"    {'gen' if api == 'txt2img' else api} {time.time() - t0:5.1f}s  seed={p['seed']}")
    return img, False


def txt2img(p):
    return generate(p)


def payload(r, seed):
    prompt = r["prompt"]
    for name, w in (r.get("lora") or {}).items():
        prompt = f"<lora:{name}:{w}> " + prompt
    return dict(prompt=prompt, negative_prompt=r.get("negative", DEFAULTS["negative"]),
                width=r.get("width", DEFAULTS["width"]), height=r.get("height", DEFAULTS["height"]),
                steps=r.get("steps", DEFAULTS["steps"]), cfg_scale=r.get("cfg", DEFAULTS["cfg"]),
                sampler_name=r.get("sampler", DEFAULTS["sampler"]),
                scheduler=r.get("scheduler", DEFAULTS["scheduler"]),
                seed=seed, save_images=False, **_controlnet(r))


def _controlnet(r):
    """Optional pose control: `"controlnet": {"image": "assets/poses/x.png", "model": "openpose_pre",
    "weight": 1.0}` in a recipe. The image is a ready-made control map (module None), so it is drawn
    exactly as intended rather than re-detected. It goes into the payload as base64, which also makes
    it part of the cache key — editing the pose map regenerates."""
    cn = r.get("controlnet")
    if not cn:
        return {}
    img = base64.b64encode((ROOT / cn["image"]).read_bytes()).decode()
    unit = {"enabled": True, "module": "None", "model": cn["model"], "weight": cn.get("weight", 1.0),
            "image": img, "resize_mode": "Just Resize", "control_mode": cn.get("mode", "Balanced"),
            "guidance_start": 0.0, "guidance_end": cn.get("end", 1.0), "pixel_perfect": False,
            "processor_res": max(r.get("width", 1024), r.get("height", 1024))}
    return {"alwayson_scripts": {"controlnet": {"args": [unit]}}}


# ---------------------------------------------------------------- pixel pass

def _flood_alpha(img, seeds, thresh=42):
    """Flood the flat background away from `seeds`, like cutting a sprite by hand.

    Asking SD for a keyable background does not work: it ignores "solid magenta background",
    paints a full scene anyway, and the word magenta poisons the palette. What it *will* do
    reliably is paint a plain flat backdrop, and a flood fill cuts that geometrically.
    Run on the full-res image, before the downscale, so edges average cleanly."""
    from PIL import ImageDraw
    SENT = (1, 254, 2)                       # a colour the model will not have produced
    work = img.convert("RGB")
    for xy in seeds:
        try:
            ImageDraw.floodfill(work, xy, SENT, thresh=thresh)
        except ValueError:
            pass                              # seed outside the image
    a = np.asarray(work, np.int16)
    bg = (np.abs(a - np.array(SENT, np.int16)).sum(2) < 12)
    rgb = np.asarray(img.convert("RGB"), np.uint8).copy()
    rgb = _bleed(rgb, bg)                    # or the downscale drags backdrop into the edges
    return Image.fromarray(np.dstack([rgb, np.where(bg, 0, 255).astype(np.uint8)]), "RGBA")


def _key_alpha(img, thresh=100):
    """Global colour key against the backdrop sampled from the border.

    For an isolated subject (framing trees, a boat, a fish) the backdrop also shows *between*
    branches and under an arch, where a flood fill cannot reach and the skyline walk stops at the
    first twig. Keying on colour instead of connectivity cuts those holes too."""
    a = np.asarray(img.convert("RGB"), np.float32)
    border = np.concatenate([a[0], a[-1], a[:, 0], a[:, -1]])
    bg_col = np.median(border, 0)
    cut = np.abs(a - bg_col).sum(2) < thresh
    rgb = _bleed(np.asarray(img.convert("RGB"), np.uint8).copy(), cut)
    return Image.fromarray(np.dstack([rgb, np.where(cut, 0, 255).astype(np.uint8)]), "RGBA")


def _skyline_alpha(img, thresh=38, follow=0.25):
    """Cut the sky off a scenery band by walking each column down from the top.

    A flood fill is the wrong tool here: SD skies are never flat, they carry a vertical gradient
    and faint banding, so a fill either stops at the first band or leaks into pale foliage.
    Walking per column and comparing against a sky estimate that *follows* the gradient tracks the
    treetop profile instead, which is exactly the silhouette we want."""
    a = np.asarray(img.convert("RGB"), np.float32)
    h, w, _ = a.shape
    sky = a[0].copy()                      # per-column running estimate of the sky colour
    cut = np.zeros((h, w), bool)
    open_col = np.ones(w, bool)            # columns still inside the sky
    for y in range(h):
        d = np.abs(a[y] - sky).sum(1)
        hit = open_col & (d < thresh)
        cut[y] = hit
        sky[hit] += (a[y][hit] - sky[hit]) * follow   # drift with the gradient
        open_col &= hit                    # once a column hits the skyline it stays closed
        if not open_col.any():
            break
    rgb = _bleed(np.asarray(img.convert("RGB"), np.uint8).copy(), cut)
    return Image.fromarray(np.dstack([rgb, np.where(cut, 0, 255).astype(np.uint8)]), "RGBA")


def _bleed(rgb, bg, rounds=5):
    """Push opaque colour outwards into the cut-away region."""
    bg = bg.copy()
    for _ in range(rounds):
        if not bg.any():
            break
        src = ~bg
        acc = np.zeros(rgb.shape, np.uint32)
        cnt = np.zeros(bg.shape, np.uint16)
        for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            sh = np.roll(src, (dy, dx), (0, 1))
            v = np.roll(rgb, (dy, dx), (0, 1))
            acc[sh] += v[sh]
            cnt[sh] += 1
        take = bg & (cnt > 0)
        if not take.any():
            break
        rgb[take] = (acc[take] // cnt[take, None]).astype(np.uint8)
        bg &= ~take
    return rgb


def _seeds(mode, w, h):
    """Where the background is known to be. `top` for scenery bands (sky side only),
    `edges` for an isolated object on a plain backdrop."""
    step = max(8, w // 48)
    top = [(x, 1) for x in range(1, w, step)]
    if mode == "top":
        return top
    return top + [(x, h - 2) for x in range(1, w, step)] \
               + [(1, y) for y in range(1, h, step)] + [(w - 2, y) for y in range(1, h, step)]


def _enclosed(clear):
    """Transparent pixels not connected to the border: holes inside the subject."""
    h, w = clear.shape
    out = clear.copy()
    stack = [(y, x) for y in range(h) for x in (0, w - 1) if clear[y, x]] + \
            [(y, x) for x in range(w) for y in (0, h - 1) if clear[y, x]]
    while stack:
        y, x = stack.pop()
        if not out[y, x]:
            continue
        out[y, x] = False
        for ny, nx in ((y + 1, x), (y - 1, x), (y, x + 1), (y, x - 1)):
            if 0 <= ny < h and 0 <= nx < w and out[ny, nx]:
                stack.append((ny, nx))
    return out


def pixelate(img, target_h, colors=0, alpha_mode="none", tol=42, keep=None, trim=False, fill_holes=False):
    """Full-res SD output -> honest pixel art at `target_h` rows.

    alpha_mode: none | skyline (cut the sky off a scenery band) | key (isolate a subject)
                | edges (flood from every edge)
                | top (flood from the top edge, for a genuinely flat backdrop)
    keep: [top, bottom] fractions of the source to keep, e.g. drop the water under a treeline.
    trim: crop to the alpha bounding box (sprites; never bands, whose width must stay framed).
    fill_holes: after the cut, close every transparent region the subject encloses, with the source's
      own colour there. The global key cuts anything backdrop-coloured — and a white backdrop is the
      colour of a fish's belly, a clock's dial: 45 of 50 fish sprites came out with see-through
      bellies. Off for subjects with real holes (a net, a key's ring)."""
    src = img.convert("RGB")
    cut = alpha_mode in ("top", "edges", "skyline", "key")
    if alpha_mode == "key":
        img = _key_alpha(img, thresh=tol)
    elif alpha_mode == "skyline":
        img = _skyline_alpha(img, thresh=tol)
    elif cut:
        img = _flood_alpha(img, _seeds(alpha_mode, img.width, img.height), thresh=tol)
    if keep:
        img = img.crop((0, int(img.height * keep[0]), img.width, int(img.height * keep[1])))
        src = src.crop((0, int(src.height * keep[0]), src.width, int(src.height * keep[1])))
    img = img.convert("RGBA")
    w = max(1, round(img.width * target_h / img.height))
    small = img.resize((w, target_h), Image.BOX)          # area average = clean downscale
    arr = np.asarray(small).copy()
    if cut:
        arr[..., 3] = np.where(arr[..., 3] >= 128, 255, 0)  # pixel art wants hard alpha
        if fill_holes:
            holes = _enclosed(arr[..., 3] == 0)
            plain = np.asarray(src.resize((w, target_h), Image.BOX))
            arr[holes, :3] = plain[holes]
            arr[holes, 3] = 255
    if colors:
        rgb = Image.fromarray(arr[..., :3], "RGB")
        q = rgb.quantize(colors=colors, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE)
        arr[..., :3] = np.asarray(q.convert("RGB"))
    out = Image.fromarray(arr, "RGBA")
    if trim and cut:
        # crop away the transparent padding, so a sprite's size and anchor mean something
        bbox = out.getbbox()
        if bbox:
            out = out.crop(bbox)
    return out


# ---------------------------------------------------------------- recipes

def load(name):
    p = (RECIPES / name) if name.endswith(".json") else (RECIPES / f"{name}.json")
    if not p.exists():
        sys.exit(f"no recipe {p}")
    r = json.loads(p.read_text())
    r.setdefault("id", p.stem)
    return r


def all_recipes():
    return sorted(p.stem for p in RECIPES.glob("*.json"))


def variants(r):
    """[(seed, raw RGB, pixelated RGBA)] for every seed of the recipe."""
    px = r.get("pixel", {})
    out = []
    for seed in r.get("seeds", DEFAULTS["seeds"]):
        raw, cached = txt2img(payload(r, seed))
        out.append((seed, raw, pixelate(raw, px.get("height", 180), px.get("colors", 0),
                                        px.get("alpha", "none"), px.get("tol", 42), px.get("keep"), px.get("trim"),
                                        px.get("fill_holes", False))))
    return out


# ---------------------------------------------------------------- contact sheet

CHECKER = (60, 60, 68), (48, 48, 54)


def _on_checker(im, cell=4):
    """Alpha is invisible on a flat background; show it on a checkerboard."""
    bg = Image.new("RGB", im.size)
    d = ImageDraw.Draw(bg)
    for y in range(0, im.height, cell):
        for x in range(0, im.width, cell):
            d.rectangle([x, y, x + cell - 1, y + cell - 1], CHECKER[((x // cell) + (y // cell)) % 2])
    bg.paste(im, (0, 0), im)
    return bg


def sheet(tiles, path, cols=4, zoom=2, pad=8, label_h=16):
    """tiles: [(label, RGBA image)] -> one PNG I can read and judge at a glance."""
    if not tiles:
        sys.exit("nothing to put on the sheet")
    tw, th = max(t.width for _, t in tiles) * zoom, max(t.height for _, t in tiles) * zoom
    rows = (len(tiles) + cols - 1) // cols
    W = cols * (tw + pad) + pad
    H = rows * (th + label_h + pad) + pad
    out = Image.new("RGB", (W, H), (24, 24, 28))
    d = ImageDraw.Draw(out)
    for i, (label, t) in enumerate(tiles):
        x = pad + (i % cols) * (tw + pad)
        y = pad + (i // cols) * (th + label_h + pad)
        big = _on_checker(t.resize((t.width * zoom, t.height * zoom), Image.NEAREST))
        out.paste(big, (x, y))
        d.text((x + 2, y + big.height + 3), label, (210, 210, 220))
    path.parent.mkdir(parents=True, exist_ok=True)
    out.save(path)
    print(f"  sheet -> {path.relative_to(ROOT)}  ({len(tiles)} tiles, {W}x{H})")
    return path


# ---------------------------------------------------------------- commands

def cmd_gen(args):
    for name in args.recipes or all_recipes():
        r = load(name)
        print(f"{r['id']}:")
        vs = variants(r)
        RAW.mkdir(parents=True, exist_ok=True)
        for seed, raw, px in vs:
            raw.save(RAW / f"{r['id']}.s{seed}.png")
            px.save(RAW / f"{r['id']}.s{seed}.px.png")
        print(f"  {len(vs)} variant(s) -> assets/raw/")


def cmd_sheet(args):
    for name in args.recipes or all_recipes():
        r = load(name)
        print(f"{r['id']}:")
        tiles = [(f"{r['id']} s={seed}", px) for seed, _, px in variants(r)]
        sheet(tiles, RAW / f"_sheet_{r['id']}.png", cols=args.cols, zoom=args.zoom)


def cmd_pick(args):
    r = load(args.recipe)
    if "img2img" in r:
        # a two-pass layer: the seed only picks the composition, and the pixel pass of the LoRA
        # picture alone would overwrite the committed asset with the coarse art it replaced
        r["picked"] = args.seed
        (RECIPES / f"{r['id']}.json").write_text(json.dumps(r, indent=2, ensure_ascii=False) + "\n")
        import farshore
        return farshore.main()
    px = r.get("pixel", {})
    raw, _ = txt2img(payload(r, args.seed))
    img = pixelate(raw, px.get("height", 180), px.get("colors", 0),
                   px.get("alpha", "none"), px.get("tol", 42), px.get("keep"), px.get("trim"))
    out = ROOT / r["out"]
    out.parent.mkdir(parents=True, exist_ok=True)
    img.save(out)
    r["picked"] = args.seed
    (RECIPES / f"{r['id']}.json").write_text(json.dumps(r, indent=2, ensure_ascii=False) + "\n")
    print(f"{r['id']} s={args.seed} -> {out.relative_to(ROOT)}  ({img.width}x{img.height}) [recorded in recipe]")


def cmd_ls(args):
    for name in all_recipes():
        r = load(name)
        out = ROOT / r.get("out", "")
        mark = "ok " if out.exists() else "-- "
        print(f"{mark}{r['id']:<22} seeds={len(r.get('seeds', []))} picked={r.get('picked', '?')} -> {r.get('out', '')}")


CAL_PROMPT = ("pixel art, a small wooden rowboat with a lone fisherman holding a fishing rod, "
              "calm lake, pine forest and hills behind, late afternoon light, "
              "limited palette, flat colors, side view")


def cmd_calibrate(args):
    """The look of the whole project hangs on this: same prompt, same seed, different LoRA weights."""
    combos = [(None, 0)] + [("pixel-art-style-illustrious-by-skormino", w) for w in (0.5, 0.7, 0.9, 1.1)] \
             + [("pixel-art-xl", w) for w in (0.7, 1.0)] \
             + [("pk_trainer_xl_v1", w) for w in (0.7,)]
    tiles = []
    for lora, w in combos:
        r = dict(prompt=CAL_PROMPT, lora=({lora: w} if lora else {}),
                 pixel=dict(height=args.height, colors=args.colors))
        label = "no lora" if not lora else f"{lora.split('-')[-1][:10]}:{w}"
        for seed in args.seeds:
            raw, _ = txt2img(payload(r, seed))
            tiles.append((f"{label} s{seed}", pixelate(raw, args.height, args.colors)))
    sheet(tiles, RAW / "_calibrate.png", cols=len(args.seeds) * 2, zoom=args.zoom)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    sub = ap.add_subparsers(dest="cmd", required=True)
    g = sub.add_parser("gen"); g.add_argument("recipes", nargs="*"); g.set_defaults(fn=cmd_gen)
    s = sub.add_parser("sheet"); s.add_argument("recipes", nargs="*")
    s.add_argument("--cols", type=int, default=4); s.add_argument("--zoom", type=int, default=2)
    s.set_defaults(fn=cmd_sheet)
    p = sub.add_parser("pick"); p.add_argument("recipe"); p.add_argument("seed", type=int)
    p.set_defaults(fn=cmd_pick)
    c = sub.add_parser("calibrate")
    c.add_argument("--seeds", type=int, nargs="+", default=[11, 22])
    c.add_argument("--height", type=int, default=180); c.add_argument("--colors", type=int, default=0)
    c.add_argument("--zoom", type=int, default=1); c.set_defaults(fn=cmd_calibrate)
    l = sub.add_parser("ls"); l.set_defaults(fn=cmd_ls)
    args = ap.parse_args()
    args.fn(args)


if __name__ == "__main__":
    main()
