"""Loopback-only test server and hardware browser harness for both RATIKKA builds."""
from contextlib import contextmanager
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
import os
from pathlib import Path
import re
import shutil
import sys
from threading import Thread
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / ".local" / "captures"

class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, fmt, *args):
        if self.command == "GET" and str(args[1]) not in {"200","206","304"}:
            print(fmt % args)

    def end_headers(self):
        # A published city never changes, and its host says so.
        if self.path.startswith('/city/r/'):
            self.send_header('Cache-Control', 'public, max-age=31536000, immutable')
        super().end_headers()

    def do_GET(self):
        """Serve one byte range as the live host does."""
        wanted = re.fullmatch(r'bytes=(\d+)-(\d+)', self.headers.get('Range', ''))
        path = Path(self.translate_path(self.path))
        if not wanted or not path.is_file():
            return super().do_GET()
        start, end, size = int(wanted[1]), int(wanted[2]), path.stat().st_size
        end = min(end, size-1)
        if start > end:
            self.send_response(416)
            self.send_header('Content-Range', f'bytes */{size}')
            self.send_header('Content-Length', '0')
            return self.end_headers()
        self.send_response(206)
        self.send_header('Content-Type', self.guess_type(str(path)))
        self.send_header('Content-Range', f'bytes {start}-{end}/{size}')
        self.send_header('Content-Length', str(end-start+1))
        self.end_headers()
        with path.open('rb') as file:
            file.seek(start)
            self.wfile.write(file.read(end-start+1))

def link(path, target):
    """Let path stand for target. Windows gives symbolic links only to administrators, so there a folder
    becomes a junction and a file a hard link, or a copy when it lies on another disk."""
    if sys.platform != 'win32':
        return path.symlink_to(target)
    if target.is_dir():
        import _winapi
        return _winapi.CreateJunction(str(target.resolve()), str(path))
    try:
        path.hardlink_to(target.resolve())
    except OSError:
        shutil.copyfile(target, path)

@contextmanager
def serve(root):
    ThreadingHTTPServer.request_queue_size=128
    handler = partial(Quiet, directory=str(root))
    with ThreadingHTTPServer(("127.0.0.1",0), handler) as server:
        worker=Thread(target=server.serve_forever, daemon=True)
        worker.start()
        try:
            yield f"http://127.0.0.1:{server.server_port}"
        finally:
            server.shutdown()
            worker.join()

def asked(browser):
    """With FALLBACK=1 in the environment pages have no WebGPU, so any check asks the WebGL 2 fallback."""
    def without_webgpu(make):
        def made(**options):
            page = make(**options)
            page.add_init_script('delete Navigator.prototype.gpu')
            return page
        return made
    if os.environ.get('FALLBACK'):
        browser.new_page, browser.new_context = map(without_webgpu, (browser.new_page, browser.new_context))
    return browser

REFUSED = re.compile(r'WebGPU texture budget exceeded|GPUValidationError|Render pipeline creation failed|is invalid due to a previous error')

def refusals(browser):
    """Everything that the graphics card refuses in any page of a browser, once each. The game goes on
    after such a fault, only without part of its picture, so no check would see it otherwise."""
    heard = {}
    def listen(make):
        def made(**options):
            page = make(**options)
            getattr(page, 'context', page).on('console',
                lambda said: REFUSED.search(said.text) and heard.setdefault(said.text.split('\n')[0][:300]))
            return page
        return made
    browser.new_page, browser.new_context = map(listen, (browser.new_page, browser.new_context))
    return heard

# GitHub's Linux machines have no graphics card. SwiftShader draws there, on the processor.
GPU = (['--enable-gpu', '--use-angle=metal'] if sys.platform == 'darwin' else
       ['--enable-gpu'] if sys.platform == 'win32' else
       ['--enable-unsafe-webgpu', '--enable-features=Vulkan', '--use-webgpu-adapter=swiftshader',
        '--use-vulkan=swiftshader', '--use-angle=swiftshader'] if os.environ.get('CI') else
       ['--enable-gpu', '--enable-unsafe-webgpu', '--enable-features=Vulkan'])

# How much longer a machine without a graphics card may take for the same steps.
PATIENCE = 4 if os.environ.get('CI') and sys.platform != 'darwin' else 1

@contextmanager
def chromium():
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="chromium", headless=True, args=GPU)
        try:
            refused = refusals(browser)
            yield asked(browser)
        finally:
            browser.close()
        if refused:
            raise RuntimeError('The graphics card refused: ' + ' | '.join(refused))

def hardware(page):
    """The graphics card behind a page. A browser tells it only to a page that came from a server."""
    return page.evaluate("""async () => {
        const adapter = await navigator.gpu?.requestAdapter({featureLevel:'compatibility'}), info = adapter?.info;
        if(!info) return {renderer:'WebGPU unavailable'};
        return {renderer:[info.vendor,info.architecture,info.description].filter(Boolean).join(' '),ua:navigator.userAgent};
    }""")

def meter(page):
    page.add_init_script("""(() => {
        window.__frames = []; window.__long = [];
        new PerformanceObserver(e => {for (const v of e.getEntries()) __long.push([v.startTime,v.duration])}).observe({type:'longtask'});
        function frame(time) { __frames.push(time);requestAnimationFrame(frame) } requestAnimationFrame(frame)
    })()""")

def measure(page, seconds=12):
    values=page.evaluate("""async duration=>{
        __frames=[];__long=[];
        const start=performance.now();
        await new Promise(resolve=>{function tick(){if(performance.now()-start>=duration)resolve();else requestAnimationFrame(tick)}tick()});
        return {frames:__frames,long:__long};
    }""",seconds*1000)
    frames=values['frames']
    spans=sorted(b-a for a,b in zip(frames,frames[1:]))
    if not spans:
        raise RuntimeError("no frame intervals captured")
    result={f"p{q}Ms":round(spans[int((len(spans)-1)*q/100)],2) for q in (50,95,99,100)}
    return {**result,"samples":len(spans),"fps":round(1000*len(spans)/sum(spans),2),"longTasks":len(values['long']),"over33ms":sum(i>33.4 for i in spans),"longestTasks":sorted(values['long'],key=lambda x:-x[1])[:5]}

if __name__ == '__main__':
    with serve(ROOT/'web'/'identity') as url, chromium() as browser:
        page = browser.new_page()
        page.goto(url)
        found = hardware(page)
    print(found['renderer'])
    if found['renderer'] == 'WebGPU unavailable':
        raise SystemExit(1)
