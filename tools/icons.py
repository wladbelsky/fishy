"""The app's icons (stage 15): a trawler by night under the moon, drawn here, no art shipped.

python tools/icons.py assets/app  ->  icon-192.png, icon-512.png, icon-maskable.png (its margin for a mask), icon-180.png
(the apple-touch-icon). Needs Pillow."""
import sys
from PIL import Image, ImageDraw, ImageFilter
def icon(N, pad=0.0):
    S = N * 4  # drawn large, scaled down: smooth edges
    im = Image.new('RGB', (S, S))
    d = ImageDraw.Draw(im)
    hz = int(S * 0.58)
    # the sky by night falling into dusk at the horizon; the sea under it
    for y in range(hz):
        t = y / hz
        c = (int(11 + 40 * t ** 2), int(17 + 45 * t ** 2), int(48 + 70 * t ** 2))
        d.line([(0, y), (S, y)], fill=c)
    for y in range(hz, S):
        t = (y - hz) / (S - hz)
        c = (int(18 - 8 * t), int(52 - 18 * t), int(92 - 34 * t))
        d.line([(0, y), (S, y)], fill=c)
    k = 1 - pad * 2
    o = pad * S
    P = lambda x, y: (o + x * S * k, o + y * S * k)
    # the moon
    r = 0.07
    d.ellipse([P(0.74 - r, 0.17 - r), P(0.74 + r, 0.17 + r)], fill=(236, 232, 214))
    # the moon's path on the water
    import random
    rnd = random.Random(7)
    for i in range(16):
        y = 0.63 + i * 0.022
        w = (0.02 + i * 0.006) * (0.5 + rnd.random())
        x = 0.74 + (rnd.random() - 0.5) * (0.03 + i * 0.006)
        d.rectangle([P(x - w, y), P(x + w, y + 0.008)], fill=(140 + i * 3, 160 + i * 2, 185))
    # the trawler, side on: her red hull, the boot line, the white house, the mast, the yellow gantry astern
    hull = [P(0.14, 0.50), P(0.80, 0.47), P(0.86, 0.43), P(0.78, 0.61), P(0.22, 0.62)]
    d.polygon(hull, fill=(178, 58, 44))
    d.polygon([P(0.205, 0.6), P(0.785, 0.598), P(0.775, 0.625), P(0.225, 0.628)], fill=(230, 226, 214))
    d.rectangle([P(0.47, 0.37), P(0.66, 0.475)], fill=(233, 229, 216))
    for i in range(4):
        x = 0.49 + i * 0.042
        d.rectangle([P(x, 0.39), P(x + 0.028, 0.425)], fill=(40, 60, 80))
    d.rectangle([P(0.555, 0.18), P(0.57, 0.37)], fill=(224, 165, 38))
    d.rectangle([P(0.515, 0.25), P(0.61, 0.262)], fill=(224, 165, 38))
    d.rectangle([P(0.2, 0.33), P(0.215, 0.5)], fill=(224, 165, 38))
    d.rectangle([P(0.31, 0.33), P(0.325, 0.49)], fill=(224, 165, 38))
    d.rectangle([P(0.195, 0.32), P(0.33, 0.345)], fill=(224, 165, 38))
    # her lamps
    for (x, y, rr) in [(0.562, 0.17, 0.016), (0.257, 0.36, 0.013)]:
        d.ellipse([P(x - rr, y - rr), P(x + rr, y + rr)], fill=(255, 230, 170))
    return im.resize((N, N), Image.LANCZOS)
out = sys.argv[1]
icon(192).save(out + '/icon-192.png')
icon(512).save(out + '/icon-512.png')
icon(512, 0.1).save(out + '/icon-maskable.png')
icon(180).save(out + '/icon-180.png')
print('ok')
