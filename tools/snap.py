#!/usr/bin/env python3
"""Tiny receiver so the page can hand a rendered frame back to disk.

The in-app browser can read the canvas but cannot write files, and piping a PNG back through a
tool result costs more tokens than the picture is worth. So: run this, then from the page

    fetch('http://localhost:8766/shot.png', {method:'PUT', body: canvas.toDataURL('image/png')})

toBlob is async and a WebGL canvas without preserveDrawingBuffer is already cleared by the time its
callback runs, so capture synchronously with toDataURL right after the draw. A data: URL body is
decoded here.

Writes into the directory given as argv[1] (default: the repo's assets/raw)."""
import base64, os, sys
from http.server import BaseHTTPRequestHandler, HTTPServer

OUT = os.path.abspath(sys.argv[1]) if len(sys.argv) > 1 else \
      os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "assets", "raw")


class H(BaseHTTPRequestHandler):
    def _cors(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Access-Control-Allow-Methods", "PUT, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "*")

    def do_OPTIONS(self):
        self.send_response(204); self._cors(); self.end_headers()

    def do_PUT(self):
        name = os.path.basename(self.path) or "shot.png"
        data = self.rfile.read(int(self.headers.get("Content-Length", 0)))
        if data[:11] == b"data:image/":
            data = base64.b64decode(data.split(b",", 1)[1])
        os.makedirs(OUT, exist_ok=True)
        path = os.path.join(OUT, name)
        with open(path, "wb") as f:
            f.write(data)
        print(f"{len(data)} bytes -> {path}", flush=True)
        self.send_response(200); self._cors(); self.end_headers()

    def log_message(self, *a):
        pass


if __name__ == "__main__":
    print(f"snap receiver on :8766 -> {OUT}", flush=True)
    HTTPServer(("127.0.0.1", 8766), H).serve_forever()
