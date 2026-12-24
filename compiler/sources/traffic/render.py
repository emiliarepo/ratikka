"""Offline WebGL QA using the actual city and life kit through an in-memory origin."""
from pathlib import Path
import sys
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright

WEB = Path(sys.argv[1] if len(sys.argv)>1 else 'web').resolve()
OUT = Path('.local/traffic')
HERE = Path(__file__).parent
ORIGIN = 'https://traffic.invalid/'
HTML = """<!doctype html><style>body{margin:0}</style>
<script type="importmap">{"imports":{"three":"/vendor/build/three.webgpu.js","three/webgpu":"/vendor/build/three.webgpu.js","three/tsl":"/vendor/build/three.tsl.js"}}</script>
<script type="module" src="/render.mjs"></script>"""


def serve(route):
    name = urlparse(route.request.url).path[1:]
    if not name:
        return route.fulfill(body=HTML, content_type='text/html')
    path = {'render.mjs': HERE/'render.mjs', 'traffic.js':Path('web/life/traffic/index.js'),
            'traffic.rc':OUT/'traffic.rc'}.get(name, WEB/name)
    if not path.is_file():
        return route.abort()
    return route.fulfill(path=path,content_type='text/javascript' if name.endswith(('js','mjs')) else 'application/octet-stream')


with sync_playwright() as pw:
    browser = pw.chromium.launch(channel='chromium',args=['--enable-unsafe-swiftshader'])
    page = browser.new_page(viewport={'width':1280,'height':800})
    page.on('pageerror',lambda error:print(error, flush=True))
    page.on('console',lambda msg:print(msg.text[:600],flush=True) if msg.type!='warning' else None)
    page.route('**/*',serve)
    page.goto(ORIGIN)
    page.wait_for_function('window.capture!==undefined',timeout=90000)
    for name in ['centre','east','overview']:
        page.evaluate('name=>window.capture(name)',name)
        page.screenshot(path=OUT/(name+'.png'))
    browser.close()
