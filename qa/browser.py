"""Loopback-only test server and hardware browser harness for both RATIKKA builds."""
from contextlib import contextmanager
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from itertools import count
import os
from pathlib import Path
import re
import shutil
import sys
from threading import Thread
from playwright.sync_api import sync_playwright
if __package__:
    from qa import turn
else:
    import turn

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

# The game needs about 36 MB of compiled shaders. Chromium keeps 6 MB, and none at all for the pages of a test.
SHADERS = 'Default/DawnWebGPUCache'
# The graphics process never hears of the size by itself, so the launcher writes it in front of its command.
ROOM = ['--gpu-disk-cache-size-kb=262144', '--gpu-launcher=chrome.exe --gpu-disk-cache-size-kb=262144']

class Kept:
    """A browser whose first page finds the compiled shaders of earlier runs, which is most of its work on Windows.
    Only a page in a lasting profile does, so that one gets a browser of its own. Nothing but shaders outlives it.
    A second page beside it, and all else, goes to an ordinary browser."""
    def __init__(self, pw, folder):
        self.pw, self.folder, self.page, self.lock, self.plain = pw, folder, None, None, None

    def __getattr__(self, name):
        self.plain = self.plain or self.pw.chromium.launch(channel='chromium', headless=True, args=GPU)
        return getattr(self.plain, name)

    def new_context(self, **options):
        return self.__getattr__('new_context')(**options)

    def profile(self):
        """A profile that no other process uses. The system frees the lock however a process ends."""
        for number in count():
            folder = self.folder / str(number)
            folder.mkdir(parents=True, exist_ok=True)
            file = (self.folder / f'{number}.lock').open('w')
            try:
                turn.lock(file, wait=False)
            except BlockingIOError:
                file.close()
                continue
            self.lock = file
            return folder

    def new_page(self, **options):
        if self.page and not self.page.is_closed():
            return self.__getattr__('new_page')(**options)
        self.end()
        folder = self.profile()
        empty(folder)
        context = self.pw.chromium.launch_persistent_context(str(folder), channel='chromium', headless=True, args=[*GPU, *ROOM], **options)
        self.page = context.new_page()
        context.pages[0].close()
        return self.page

    def end(self):
        if self.page:
            self.page.context.close()
            self.page = None
        if self.lock:
            self.lock.close()
            self.lock = None

    def close(self):
        self.end()
        if self.plain:
            self.plain.close()

def empty(folder):
    """Leave only the shaders in a profile, so that no setting, file or save of an earlier run changes a picture."""
    keep = folder / SHADERS
    for path in [*folder.iterdir(), *(folder / 'Default').glob('*')]:
        if path not in (keep, keep.parent):
            shutil.rmtree(path) if path.is_dir() else path.unlink()

@contextmanager
def chromium():
    with sync_playwright() as pw:
        browser = Kept(pw, turn.home().parent / 'browsers') if sys.platform == 'win32' else pw.chromium.launch(channel="chromium", headless=True, args=GPU)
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
