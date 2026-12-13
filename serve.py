#!/usr/bin/env python3
"""Serve the synth on localhost for the launch agent and Tailscale.

Usage: serve.py [port]   (default 8776)

Unlike `python3 -m http.server`, this hides dot-files such as .git and tells
the browser not to cache, so an edit shows up on the next reload.
"""
import os
import sys
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

ROOT = os.path.dirname(os.path.abspath(__file__))


class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def send_head(self):
        path = self.path.split("?", 1)[0].split("#", 1)[0]
        if any(part.startswith(".") for part in path.split("/") if part):
            self.send_error(404)
            return None
        return super().send_head()

    def end_headers(self):
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()


if __name__ == "__main__":
    port = int(sys.argv[1]) if len(sys.argv) > 1 else 8776
    ThreadingHTTPServer.request_queue_size = 64  # a page asks for many files at once
    ThreadingHTTPServer(("127.0.0.1", port), Handler).serve_forever()
