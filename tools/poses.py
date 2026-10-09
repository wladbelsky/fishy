#!/usr/bin/env python3
"""Draw OpenPose control maps for the fisherman's poses.

SD will not hold one character steady across separately generated images, but it does keep one
character consistent *within* an image. So all poses go side by side into a single control map and
come back as one generation: the same man in every pose, then sliced apart.

Poses are written by hand as joint positions rather than detected from a photo, so they are exactly
what the animation needs. Units: a standing figure is 1.0 tall, feet at y = 1.0, x grows to the
right — the way he faces, towards the float. The near side of a profile is his right side.

  tools/poses.py            writes assets/poses/fisher_sheet.png
"""
import math, pathlib
from PIL import Image, ImageDraw

ROOT = pathlib.Path(__file__).resolve().parent.parent

# OpenPose COCO-18 keypoint order and the colours/limbs ControlNet's openpose models were trained on.
KP = ["nose", "neck", "r_sho", "r_elb", "r_wri", "l_sho", "l_elb", "l_wri", "r_hip", "r_kne",
      "r_ank", "l_hip", "l_kne", "l_ank", "r_eye", "l_eye", "r_ear", "l_ear"]
LIMBS = [(2, 3), (2, 6), (3, 4), (4, 5), (6, 7), (7, 8), (2, 9), (9, 10), (10, 11), (2, 12),
         (12, 13), (13, 14), (2, 1), (1, 15), (15, 17), (1, 16), (16, 18)]          # 1-based
COLORS = [(255, 0, 0), (255, 85, 0), (255, 170, 0), (255, 255, 0), (170, 255, 0), (85, 255, 0),
          (0, 255, 0), (0, 255, 85), (0, 255, 170), (0, 255, 255), (0, 170, 255), (0, 85, 255),
          (0, 0, 255), (85, 0, 255), (170, 0, 255), (255, 0, 255), (255, 0, 170), (255, 0, 85)]

POSES = {
    # sitting on the bench, leaning in a little, both hands out in front holding the rod butt
    "sit": dict(nose=(.07, .21), neck=(0, .30), r_eye=(.06, .19), r_ear=(0, .20),
                r_sho=(0, .33), l_sho=(-.02, .33), r_elb=(.10, .48), r_wri=(.20, .45),
                l_elb=(.08, .49), l_wri=(.18, .47), r_hip=(-.04, .66), l_hip=(-.06, .66),
                r_kne=(.16, .68), l_kne=(.14, .69), r_ank=(.17, .95), l_ank=(.13, .95)),
    # the bite: half up off the seat, weight forward, hands rising
    "rise": dict(nose=(.16, .13), neck=(.08, .20), r_eye=(.15, .11), r_ear=(.08, .11),
                 r_sho=(.08, .23), l_sho=(.06, .23), r_elb=(.18, .36), r_wri=(.28, .30),
                 l_elb=(.16, .37), l_wri=(.26, .32), r_hip=(-.04, .52), l_hip=(-.06, .52),
                 r_kne=(.12, .70), l_kne=(.10, .71), r_ank=(.05, .98), l_ank=(.02, .98)),
    # fighting the fish: standing, leaning back against it, hands up in front, feet braced apart
    "fight": dict(nose=(.03, .07), neck=(-.04, .16), r_eye=(.02, .05), r_ear=(-.04, .06),
                  r_sho=(-.04, .19), l_sho=(-.06, .19), r_elb=(.06, .30), r_wri=(.15, .24),
                  l_elb=(.04, .31), l_wri=(.13, .26), r_hip=(-.02, .52), l_hip=(-.04, .52),
                  r_kne=(.06, .76), l_kne=(-.06, .76), r_ank=(.10, 1.0), l_ank=(-.12, 1.0)),
    # showing the catch: standing tall, near arm raised up and forward with the fist above his head
    # (the fish hangs from it), far arm down. Drawn higher than looks natural: at head height the
    # model read it as an arm at rest and dropped it.
    "show": dict(nose=(.07, .07), neck=(0, .16), r_eye=(.06, .05), r_ear=(0, .06),
                 r_sho=(0, .19), l_sho=(-.02, .19), r_elb=(.13, .11), r_wri=(.19, -.02),
                 l_elb=(-.02, .36), l_wri=(0, .50), r_hip=(0, .52), l_hip=(-.02, .52),
                 r_kne=(.02, .76), l_kne=(-.03, .76), r_ank=(.02, 1.0), l_ank=(-.04, 1.0)),
}
ORDER = ["sit", "rise", "fight", "show"]


def draw(path, w=1344, h=768, fig=560, base=730, stick=7, dot=6):
    img = Image.new("RGB", (w, h), (0, 0, 0))
    over = Image.new("RGB", (w, h), (0, 0, 0))
    d, do = ImageDraw.Draw(img), ImageDraw.Draw(over)
    slot = w / len(ORDER)
    for n, name in enumerate(ORDER):
        p = POSES[name]
        cx = slot * (n + 0.42)
        pts = [None] * 18
        for i, k in enumerate(KP):
            if k in p:
                x, y = p[k]
                pts[i] = (cx + x * fig, base - (1.0 - y) * fig)
        for li, (a, b) in enumerate(LIMBS):
            A, B = pts[a - 1], pts[b - 1]
            if not A or not B:
                continue
            # the limb as a filled ellipse, like OpenPose's own renderer
            mx, my = (A[0] + B[0]) / 2, (A[1] + B[1]) / 2
            L = math.hypot(B[0] - A[0], B[1] - A[1]) / 2
            ang = math.atan2(B[1] - A[1], B[0] - A[0])
            poly = [(mx + L * math.cos(t) * math.cos(ang) - stick * math.sin(t) * math.sin(ang),
                     my + L * math.cos(t) * math.sin(ang) + stick * math.sin(t) * math.cos(ang))
                    for t in [k * math.pi / 18 for k in range(36)]]
            do.polygon(poly, fill=tuple(int(c * 0.6) for c in COLORS[li]))
    # limbs first, then the joints on top, as OpenPose renders it
    out = img.copy()
    out.paste(over, (0, 0), Image.eval(over.convert("L"), lambda v: 255 if v else 0))
    d2 = ImageDraw.Draw(out)
    for n, name in enumerate(ORDER):
        p, cx = POSES[name], slot * (n + 0.42)
        for i, k in enumerate(KP):
            if k in p:
                x, y = p[k]
                q = (cx + x * fig, base - (1.0 - y) * fig)
                d2.ellipse([q[0] - dot, q[1] - dot, q[0] + dot, q[1] + dot], fill=COLORS[i])
    path.parent.mkdir(parents=True, exist_ok=True)
    out.save(path)
    return path


if __name__ == "__main__":
    p = draw(ROOT / "assets/poses/fisher_sheet.png")
    print("->", p.relative_to(ROOT))
