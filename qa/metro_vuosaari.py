"""Loopback local branch client. Pass the JSON from compiler.metro_vuosaari."""
import argparse
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

PAGE = b"""<!doctype html><meta charset="utf-8"><title>RATIKKA M1</title>
<style>body{margin:0;overflow:hidden}output{position:fixed;bottom:1rem;left:1rem;
font:16px system-ui;color:white;background:#162336e6;padding:12px;white-space:pre}</style>
<script type="importmap">{"imports":{"three":"./vendor/build/three.module.js","three/webgpu":"./vendor/build/three.webgpu.js","three/tsl":"./vendor/build/three.tsl.js"}}</script>
<canvas></canvas><output>Loading M1...</output>
<script type="module">
import {play} from './metro/vuosaari/local.js'
play(await (await fetch('/branch.json')).json(), document.querySelector('canvas'), document.querySelector('output'))
</script>"""


class LocalServer(ThreadingHTTPServer):
    # Chromium requests the module graph in bursts on a cold load.
    request_queue_size = 128


class Branch(SimpleHTTPRequestHandler):
    protocol_version = 'HTTP/1.1'

    def do_GET(self):
        if self.path not in ('/', '/branch.json'):
            return super().do_GET()
        body = PAGE if self.path == '/' else self.server.branch
        self.send_response(200)
        self.send_header('Content-Length', str(len(body)))
        self.send_header('Content-Type', 'text/html' if self.path == '/' else 'application/json')
        self.end_headers()
        self.wfile.write(body)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('branch', type=Path)
    parser.add_argument('--port', type=int, default=8791)
    args = parser.parse_args()
    with LocalServer(('127.0.0.1', args.port), partial(Branch, directory='web')) as server:
        server.branch = args.branch.read_bytes()
        print(f'http://127.0.0.1:{server.server_port}/', flush=True)
        server.serve_forever()
