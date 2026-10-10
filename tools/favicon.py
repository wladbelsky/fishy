#!/usr/bin/env python3
"""Draw the favicon — the red-and-white float riding the lake, 16x16 pixel art — and inline it.

Writes assets/favicon.png (32x32, every pixel doubled, so a 16 px tab icon downsamples to the exact
art) and puts it into index.html as a data: URI. Inline for the same reason as js/assets.js: opened
from disk, every file is its own origin, and the page must not depend on fetching anything."""
import base64, io, os, re
from PIL import Image

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT, CLEAR = 0x232830, None
RED, RED_D, WHITE, WHITE_D, STEM = 0xd8503c, 0xa8382a, 0xece6da, 0xbdb6a8, 0x2a2a2e
WATER, WATER_D, RIPPLE = 0x4f86b8, 0x3c6c9a, 0x9cc4e0


def art():
    px = [[CLEAR] * 16 for _ in range(16)]
    # the lake, darker towards the viewer
    for y in range(10, 16):
        for x in range(16):
            px[y][x] = WATER if y < 13 else WATER_D
    # a ripple ring round the float, squashed like the ones on the lake
    for x, y in [(2, 11), (3, 12), (12, 12), (13, 11), (4, 12), (11, 12), (1, 10), (14, 10)]:
        px[y][x] = RIPPLE
    # the stem
    for y in range(1, 4):
        px[y][7] = STEM
    # the body: an egg, red above the waist, white below, outlined; half sunk in the water
    rows = {4: (6, 9), 5: (5, 10), 6: (4, 11), 7: (4, 11), 8: (4, 11), 9: (5, 10), 10: (5, 10), 11: (6, 9)}
    for y, (x0, x1) in rows.items():
        for x in range(x0, x1 + 1):
            edge = x in (x0, x1) or y in (4, 11)
            top = y <= 7
            col = OUT if edge else (RED if top else WHITE)
            if not edge and x == x1 - 1:                       # shade on the right
                col = RED_D if top else WHITE_D
            px[y][x] = col
    px[5][6] = 0xf08a74                                         # a glint on the paint
    return px


def main():
    px = art()
    im = Image.new("RGBA", (16, 16), (0, 0, 0, 0))
    for y, row in enumerate(px):
        for x, c in enumerate(row):
            if c is not None:
                im.putpixel((x, y), (c >> 16 & 255, c >> 8 & 255, c & 255, 255))
    im = im.resize((32, 32), Image.NEAREST)
    path = os.path.join(ROOT, "assets", "favicon.png")
    im.save(path, optimize=True)
    buf = io.BytesIO(); im.save(buf, "PNG", optimize=True)
    uri = "data:image/png;base64," + base64.b64encode(buf.getvalue()).decode()

    html_path = os.path.join(ROOT, "index.html")
    html = open(html_path, encoding="utf-8").read()
    tag = f'<link rel="icon" type="image/png" href="{uri}">'
    if re.search(r'<link rel="icon"[^>]*>', html):
        html = re.sub(r'<link rel="icon"[^>]*>', lambda m: tag, html)
    else:
        html = html.replace("</title>\n", "</title>\n" + tag + "\n", 1)
    open(html_path, "w", encoding="utf-8").write(html)
    print(f"ok {path} ({len(buf.getvalue())} bytes inline)")


if __name__ == "__main__":
    main()
