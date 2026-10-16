#!/usr/bin/env python3
"""Slice the pose-controlled character sheet into the fisherman's pose sprites, with joint anchors.

The sheet comes from one generation (see tools/poses.py for why), so every pose is the same man.
Because the poses were *drawn* as skeletons rather than detected, the joint positions are known
exactly — they are carried through the same scale and crop as the pixels and written out as anchors.
The game then plants the feet on the boat floor and hangs the rod and the catch from the fists,
instead of placing anything by eye.

  tools/fisherposes.py              writes assets/sprites/fisher_<pose>.png + fisher_poses.json
  tools/fisherposes.py --check      also writes assets/raw/_poses_anchors.png with the anchors drawn
"""
import argparse, json, pathlib, sys

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import sdgen, poses
from PIL import Image, ImageDraw

RECIPE, SEED = "fisher_poses_openpose_pre", 1602
STAND_PX = 70          # the standing figure's height in texture pixels: about 1:1 on a 16:9, 270-row target
ANCHORS = ["neck", "r_hip", "r_ank", "l_ank", "r_wri", "l_wri"]


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--check", action="store_true")
    a = ap.parse_args()

    r = sdgen.load(RECIPE)
    raw, _ = sdgen.txt2img(sdgen.payload(r, SEED))
    W0, H0 = raw.size
    n = len(poses.ORDER)

    # first pass at a provisional scale, only to measure how tall the standing figure came out
    probe_h = 200
    px = sdgen.pixelate(raw, probe_h, r["pixel"]["colors"], "key", r["pixel"]["tol"])
    i = poses.ORDER.index("show")
    sw = px.width / n
    bb = px.crop((round(sw * i), 0, round(sw * (i + 1)), px.height)).getbbox()
    target_h = round(probe_h * STAND_PX / (bb[3] - bb[1]))

    px = sdgen.pixelate(raw, target_h, r["pixel"]["colors"], "key", r["pixel"]["tol"])
    s = px.width / W0
    slot_raw, slot = W0 / n, px.width / n

    # one shared vertical range for every pose, so a pose swap never shifts the frame
    boxes = [px.crop((round(slot * k), 0, round(slot * (k + 1)), px.height)).getbbox() for k in range(n)]
    top, bottom = min(b[1] for b in boxes) - 1, max(b[3] for b in boxes) + 1

    out_dir = sdgen.ROOT / "assets/sprites"
    meta = {"source": {"recipe": RECIPE, "seed": SEED, "target_h": target_h}, "poses": {}}
    check = []
    for k, name in enumerate(poses.ORDER):
        x0 = round(slot * k)
        spr = px.crop((x0, top, round(slot * (k + 1)), bottom))
        spr.save(out_dir / f"fisher_{name}.png")
        cx_raw = slot_raw * (k + 0.42)
        anchors = {}
        for j in ANCHORS:
            jx, jy = poses.POSES[name][j]
            rx, ry = cx_raw + jx * 560, 730 - (1.0 - jy) * 560      # tools/poses.py draw() geometry
            anchors[j] = [round(rx * s - x0, 1), round(ry * s - top, 1)]
        meta["poses"][name] = {"w": spr.width, "h": spr.height, **anchors}
        if a.check:
            dbg = spr.copy()
            d = ImageDraw.Draw(dbg)
            for j, (ax, ay) in anchors.items():
                c = {"r_ank": (255, 0, 0), "l_ank": (255, 120, 0), "r_wri": (0, 255, 255),
                     "l_wri": (0, 120, 255), "r_hip": (255, 0, 255), "neck": (255, 255, 0)}[j]
                d.point((round(ax), round(ay)), fill=c + (255,))
            check.append((name, dbg))
    (out_dir / "fisher_poses.json").write_text(json.dumps(meta, indent=1) + "\n")
    print(f"target_h={target_h}, sprites {meta['poses']['sit']['w']}x{meta['poses']['sit']['h']} -> assets/sprites/fisher_*.png")
    if a.check:
        sdgen.sheet(check, sdgen.RAW / "_poses_anchors.png", cols=4, zoom=5, pad=6, label_h=13)


if __name__ == "__main__":
    main()
