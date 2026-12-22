#!/usr/bin/env python3
"""Local preview that resolves /work to work.html like Cloudflare Pages does.

    python3 _tools/serve.py [port]
"""
import functools
import http.server
import os
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


class Handler(http.server.SimpleHTTPRequestHandler):
    def translate_path(self, path):
        p = super().translate_path(path)
        return p + ".html" if not os.path.exists(p) and os.path.exists(p + ".html") else p


port = int(sys.argv[1]) if len(sys.argv) > 1 else int(os.environ.get("PORT", 8765))
http.server.ThreadingHTTPServer(
    ("127.0.0.1", port), functools.partial(Handler, directory=ROOT)
).serve_forever()
