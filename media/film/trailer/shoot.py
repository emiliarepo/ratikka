"""The game as a film studio: a page at a fixed size, whose clock moves one picture at a time."""
from base64 import b64decode
from contextlib import contextmanager
from pathlib import Path
import subprocess
import sys

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
sys.path[:0] = [str(ROOT), str(HERE)]
from qa.browser import chromium  # noqa: E402
from qa.regional_selector import pinned_city  # noqa: E402
import shots as board  # noqa: E402

OUT = ROOT/'.local/trailer'
SCRIPTS = ['media/film/camera.js', 'media/film/trailer/effects.js', 'media/film/trailer/live.js', 'media/film/trailer/gag.js']
# A JPEG holds full-range BT.601 colour. The film is BT.709.
HD = 'scale=in_range=pc:in_color_matrix=bt601:out_range=tv:out_color_matrix=bt709'
TAGS = ['-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv']
# Clips and cuts are only steps on the way, so a Mac's video engine makes them. The published files get x264.
STEP = ['-c:v', 'h264_videotoolbox', '-b:v', '80M'] if sys.platform == 'darwin' else ['-c:v', 'libx264', '-preset', 'fast', '-crf', '13']
PAGES = {'drive'}  # Filmed as the page itself, controls and all.
GRAB = dict(stage='([i,step])=>take.frame(i,step)', gag='()=>gag.frame()', drive='()=>shift.frame()')
# Crowds, clouds and encounters repeat when the same shot is filmed again.
SEEDED = """(()=>{let s=1;window.reseed=n=>{s=n>>>0||1}
  Math.random=()=>{s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}
  localStorage.setItem('ratikka.v1.preferences',JSON.stringify({graphics:5,muted:true,live:false,reduced:false,time:43200}))})()"""


@contextmanager
def studio(city, web, width):
    """The game at a fixed size with its own clock stopped."""
    with pinned_city(city, web) as url, chromium() as browser:
        def page(upright=False):
            size = dict(viewport=dict(width=width, height=width*9//16))
            if upright:  # A phone, as tall as it will stand in the film.
                size = dict(viewport=dict(width=390, height=844), device_scale_factor=width*9/16*.92/844, is_mobile=True, has_touch=True)
            p = browser.new_page(**size)
            p.set_default_timeout(180_000)
            p.errors = []
            p.on('pageerror', lambda e: p.errors.append(str(e)))
            log = []
            p.on('pageerror', lambda e: log.append('page: '+str(e.stack)[:900]))
            p.on('console', lambda m: m.type in ('error', 'warning') and log.append(m.type+': '+m.text[:500]))
            p.on('requestfailed', lambda q: log.append('request: '+q.url[-120:]+' '+str(q.failure)))
            p.on('response', lambda a: a.status >= 400 and log.append(f'{a.status} '+a.url[-120:]))
            p.add_init_script(SEEDED)
            p.goto(url+'/?qa', wait_until='domcontentloaded')
            try:
                p.wait_for_function('window.__ratikkaSmoke && (window.ratikka?.subway || window.__ratikkaSmoke.startsWith("FAIL"))', timeout=100_000)
            except Exception:
                OUT.mkdir(parents=True, exist_ok=True)
                print('The game did not start', p.evaluate('[window.__ratikkaSmoke,!!window.ratikka,!!window.ratikka?.subway,document.body.innerText.slice(0,400)]'), *log[:25], sep='\n', flush=True)
                p.screenshot(path=OUT/'failed.png', timeout=9000)
                raise
            assert p.evaluate('window.__ratikkaSmoke').startswith('PASS'), p.errors
            # Every shape is drawn anew, so nothing keeps a shader from before an effect.
            p.evaluate('()=>{const {recorder,moved}=ratikka.stage.display;for(const kept of [recorder,moved])if(kept)kept.on=false}')
            for script in SCRIPTS:
                p.evaluate((ROOT/script).read_text())
            return p
        yield page


def start(page, shot):
    page.evaluate('n=>reseed(n)', shot['seed'])
    info = page.evaluate("sh=>({gag:window.gag,drive:window.shift}[sh.kind]??take).start(sh)", shot)
    assert not page.errors, page.errors
    return info


def encode(folder, out):
    part = out.with_suffix('.part.mp4')
    subprocess.run(['ffmpeg', '-y', '-v', 'error', '-framerate', str(board.FPS), '-i', folder/'%04d.jpg', '-vf', HD,
                    *STEP, '-pix_fmt', 'yuv420p', *TAGS, '-g', '30', '-bf', '0', part], check=True)
    part.replace(out)


def sheet(video, out, every, columns=8, width=320):
    subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', video, '-vf',
                    f"select='not(mod(n,{every}))',scale={width}:-2,tile={columns}x{columns*2}:padding=2", '-frames:v', '1',
                    '-fps_mode', 'vfr', '-q:v', '3', out], check=True)
