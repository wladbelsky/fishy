#!/usr/bin/env python3
"""Render the wallpaper in a real headless Chromium — opened from disk (file://) by default.

file:// is how a user double-clicks index.html and close to how Wallpaper Engine loads it, and it is
the one case the in-app browser cannot reproduce (it only snapshots local files). Each file is its
own origin there, which is how the wallpaper once showed nothing but sky: every texture request was
refused. Run this after anything that touches loading.

Uses the Chromium binary inside the Playwright image directly — no Python package, no image build.

  tools/shot.py                         file://, hour 18.5, prints console errors, saves a PNG
  tools/shot.py --query 'hour=22'       any URL params
  tools/shot.py --http                  via the preview server on :8765 instead of file://

Exit code 1 if the page logged errors. Note: headless Chromium's viewport is 87 px shorter than its
window and the screenshot covers the window, so the bottom 87 rows are always flat background.
"""
import argparse, os, pathlib, re, subprocess, sys

IMAGE = "mcr.microsoft.com/playwright/python:v1.49.0-jammy"
CHROME = "/ms-playwright/chromium-1148/chrome-linux/chrome"
ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / "assets" / "raw"          # git-ignored


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--query", default="hour=18.5")
    ap.add_argument("--out", default="_shot.png")
    ap.add_argument("--size", default="960x540")
    ap.add_argument("--budget", type=int, default=7000, help="virtual ms the page runs before the shot")
    ap.add_argument("--http", action="store_true", help="load from http://127.0.0.1:8765 instead of file://")
    a = ap.parse_args()

    OUT.mkdir(parents=True, exist_ok=True)
    w, h = a.size.split("x")
    url = (f"http://127.0.0.1:8765/index.html?{a.query}" if a.http
           else f"file:///work/index.html?{a.query}")
    cmd = ["docker", "run", "--rm", "--network", "host", "-u", f"{os.getuid()}:{os.getgid()}",
           "-e", "HOME=/tmp", "-v", f"{ROOT}:/work:ro", "-v", f"{OUT}:/out", IMAGE, CHROME,
           "--headless=new", "--no-sandbox", "--use-gl=angle", "--use-angle=swiftshader",
           "--enable-unsafe-swiftshader", f"--window-size={w},{h}",
           f"--virtual-time-budget={a.budget}", "--enable-logging=stderr", "--v=0",
           f"--screenshot=/out/{a.out}", url]
    r = subprocess.run(cmd, capture_output=True, text=True, timeout=180)
    log = r.stdout + r.stderr
    errs = sorted({re.sub(r"^.*?(Access to|Uncaught|Failed to)", r"\1", l)[:160]
                   for l in log.splitlines()
                   if re.search(r"blocked by CORS|Uncaught|Failed to load|ERROR:CONSOLE", l)})
    print(f"{'http' if a.http else 'file'} -> assets/raw/{a.out}")
    for e in errs:
        print("  ERR", e)
    sys.exit(1 if errs else 0)


if __name__ == "__main__":
    main()
