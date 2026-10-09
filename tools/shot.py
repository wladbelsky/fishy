#!/usr/bin/env python3
"""Screenshot / drive the wallpaper in a real Chromium.

This box has no Chromium and its virtual GPU cannot give the in-app browser a WebGL context
(see CLAUDE_ENV.md), so rendering is verified in a Playwright container with SwiftShader.
The script re-execs itself inside that container, so just run it on the host:

  tools/shot.py /?hour=19 --out dusk.png
  tools/shot.py / --eval 'paused=true; for(let i=0;i<60;i++) step(1/30); RENDER.draw();' --out frame.png
  tools/shot.py / --probe 'renderer_info'

Needs the preview server up:  python3 -m http.server 8765
"""
import argparse, json, os, pathlib, subprocess, sys

IMAGE = "mcr.microsoft.com/playwright/python:v1.49.0-jammy"
ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = pathlib.Path(os.environ.get("SHOT_OUT_DIR", "/tmp/claude-1000/-home-wladbelsky-PycharmProjects-fishy-wallpaper/1c4e5a6f-1075-475e-8a2f-d5886db5ff47/scratchpad/shots"))

PROBES = {
    # a few things worth checking that a screenshot cannot show
    "renderer_info": "JSON.stringify({calls: RENDER.renderer.info.render.calls, "
                     "tris: RENDER.renderer.info.render.triangles, "
                     "geo: RENDER.renderer.info.memory.geometries, "
                     "tex: RENDER.renderer.info.memory.textures, "
                     "W: RENDER.W, H: RENDER.H, scale: +RENDER.scale.toFixed(3)})",
    "palette": "JSON.stringify({hour: +sceneHour(RT()).toFixed(2), star: +PAL.star.toFixed(2), "
               "fly: +PAL.fly.toFixed(2), skyTop: '#'+PAL.skyTop.getHexString(), "
               "skyHor: '#'+PAL.skyHor.getHexString(), night: +BODY.night.toFixed(2), up: +BODY.up.toFixed(2)})",
}


def inner(a):
    from playwright.sync_api import sync_playwright
    w, h = (int(x) for x in a.size.split("x"))
    with sync_playwright() as p:
        b = p.chromium.launch(args=[
            "--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader",
            "--disable-dev-shm-usage", "--no-sandbox",
        ])
        pg = b.new_page(viewport={"width": w, "height": h})
        errs = []
        pg.on("pageerror", lambda e: errs.append(str(e)))
        pg.on("console", lambda m: errs.append(f"console.{m.type}: {m.text}") if m.type == "error" else None)
        pg.goto(a.url, wait_until="load")
        try:
            pg.wait_for_function("window.__ready === true", timeout=a.timeout)
        except Exception:
            errs.append("TIMEOUT waiting for window.__ready")
        if a.ms:
            pg.wait_for_timeout(a.ms)
        if a.eval:
            print("eval ->", pg.evaluate(f"(() => {{ {a.eval} }})()"))
        for name in a.probe or []:
            expr = PROBES.get(name, name)
            print(f"{name}: {pg.evaluate(expr)}")
        if a.out:
            pg.screenshot(path=a.out)
            print("shot ->", a.out)
        b.close()
    if errs:
        print("PAGE ERRORS:", file=sys.stderr)
        for e in dict.fromkeys(errs):
            print("  " + e, file=sys.stderr)
        sys.exit(1)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("path", help="path on the preview server, e.g. /?hour=19")
    ap.add_argument("--out", help="screenshot filename (lands in the shots dir)")
    ap.add_argument("--eval", help="JS to run once the page is ready")
    ap.add_argument("--probe", action="append", help=f"named probe ({', '.join(PROBES)}) or raw JS")
    ap.add_argument("--size", default="1280x720")
    ap.add_argument("--ms", type=int, default=0, help="extra settle time")
    ap.add_argument("--timeout", type=int, default=20000)
    ap.add_argument("--port", type=int, default=8765)
    a = ap.parse_args()

    if os.environ.get("SHOT_INNER"):
        a.url = f"http://127.0.0.1:{a.port}{a.path}"
        if a.out:
            a.out = "/out/" + pathlib.Path(a.out).name
        return inner(a)

    OUT.mkdir(parents=True, exist_ok=True)
    cmd = ["docker", "run", "--rm", "--network", "host", "--ipc", "host",
           "-e", "SHOT_INNER=1", "-e", "HOME=/tmp",
           "-u", f"{os.getuid()}:{os.getgid()}",
           "-v", f"{ROOT}:/work:ro", "-v", f"{OUT}:/out", "-w", "/work",
           IMAGE, "python3", "tools/shot.py", a.path, "--port", str(a.port),
           "--size", a.size, "--ms", str(a.ms), "--timeout", str(a.timeout)]
    if a.out:
        cmd += ["--out", a.out]
    if a.eval:
        cmd += ["--eval", a.eval]
    for pr in a.probe or []:
        cmd += ["--probe", pr]
    r = subprocess.run(cmd)
    if a.out and r.returncode == 0:
        print("host path:", OUT / pathlib.Path(a.out).name)
    sys.exit(r.returncode)


if __name__ == "__main__":
    main()
