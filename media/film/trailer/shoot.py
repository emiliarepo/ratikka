"""Film the trailer's shots from the running game, one frame at a time.

.venv/bin/python media/film/trailer/shoot.py --city CITY [--web web] [--width 960] [names | --part tour]
"""
import argparse
from base64 import b64decode
from contextlib import contextmanager
from hashlib import sha256
import json
from pathlib import Path
import shutil
import subprocess
import sys
import time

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
PAGES = {'drive', 'board', 'title'}  # Filmed as the page itself, controls and all.
MENUS = {'board', 'title'}
GRAB = dict(board='()=>board.frame()', title='()=>opening.frame()', wait='()=>wait.frame()', stage='([i,step])=>take.frame(i,step)', gag='()=>gag.frame()', drive='()=>shift.frame()')
# Crowds, clouds and encounters repeat when the same shot is filmed again.
SEEDED = """(()=>{let s=1;window.reseed=n=>{s=n>>>0||1}
  Math.random=()=>{s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}
  localStorage.setItem('ratikka.v1.preferences',JSON.stringify({quality:2,ultra:true,muted:true,live:false,reduced:false,time:43200}))})()"""


@contextmanager
def studio(city, web, width):
    """The game at a fixed size with its own clock stopped."""
    with pinned_city(city, web) as url, chromium() as browser:
        def page(kind=None):
            # The menus and the map are laid out for a small screen, so that their words can be read.
            scale = width/960 if kind in MENUS else 1
            p = browser.new_page(viewport=dict(width=round(width/scale), height=round(width/scale)*9//16), device_scale_factor=scale)
            p.set_default_timeout(180_000)
            p.errors = []
            p.on('pageerror', lambda e: p.errors.append(str(e)))
            p.add_init_script(SEEDED)
            # `direct` draws every shape anew, so nothing keeps a shader from before an effect.
            p.goto(url+'/?qa&direct', wait_until='domcontentloaded')
            p.wait_for_function('window.__ratikkaSmoke && (window.ratikka?.subway || window.__ratikkaSmoke.startsWith("FAIL"))')
            assert p.evaluate('window.__ratikkaSmoke').startswith('PASS'), p.errors
            for script in SCRIPTS:
                p.evaluate((ROOT/script).read_text())
            return p
        yield page


def stamp(shot, city, width):
    """A finished shot is kept until its script, the recorder or the city changes."""
    parts = [json.dumps(shot, sort_keys=True), str(width), sha256((city/'release.json').read_bytes()).hexdigest()]
    parts += [(ROOT/f).read_text() for f in SCRIPTS]
    return sha256('\n'.join(parts).encode()).hexdigest()


def start(page, shot):
    page.evaluate('n=>reseed(n)', shot['seed'])
    info = page.evaluate("sh=>({gag:window.gag,drive:window.shift,wait:window.wait,board:window.board,title:window.opening}[sh.kind]??take).start(sh)", shot)
    assert not page.errors, page.errors
    return info


def film(page, shot, folder, step=1, only=None):
    """Write the frames of a shot. A proof advances the same clock in larger steps."""
    shutil.rmtree(folder, ignore_errors=True)
    folder.mkdir(parents=True)
    n = shot['frames']
    wanted = range(0, n, step) if only is None else only
    for k, i in enumerate(wanted):
        data = page.evaluate(GRAB[shot['kind']], [i, step])
        image = page.screenshot(type='jpeg', quality=95) if shot['kind'] in PAGES else b64decode(data)
        assert image and not page.errors, page.errors
        (folder/f'{k:04}.jpg').write_bytes(image)
    return len(wanted)


def encode(folder, out):
    part = out.with_suffix('.part.mp4')
    subprocess.run(['ffmpeg', '-y', '-v', 'error', '-framerate', str(board.FPS), '-i', folder/'%04d.jpg', '-vf', HD,
                    *STEP, '-pix_fmt', 'yuv420p', *TAGS, '-g', '30', '-bf', '0', part], check=True)
    part.replace(out)


def sheet(video, out, every, columns=8, width=320):
    subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', video, '-vf',
                    f"select='not(mod(n,{every}))',scale={width}:-2,tile={columns}x{columns*2}:padding=2", '-frames:v', '1',
                    '-fps_mode', 'vfr', '-q:v', '3', out], check=True)


def options(parser):
    parser.add_argument('--city', type=Path, required=True, help='release folder with release.json and city/')
    parser.add_argument('--web', type=Path, default=ROOT/'web', help='client build')
    parser.add_argument('--width', type=int, default=960)


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('names', nargs='*')
    parser.add_argument('--part', choices=board.PARTS)
    parser.add_argument('--force', action='store_true')
    options(parser)
    args = parser.parse_args()
    unknown = set(args.names)-set(board.SHOTS)
    if unknown:
        parser.error('Unknown shot '+', '.join(sorted(unknown)))
    chosen = [s for s in board.SHOTS.values() if s['kind'] != 'split' and
              (s['name'] in args.names or not args.names and args.part in (None, s['part']))]
    folder = OUT/str(args.width)
    (folder/'shots').mkdir(parents=True, exist_ok=True)
    todo = []
    for shot in chosen:
        mark = folder/'shots'/(shot['name']+'.json')
        key = stamp(shot, args.city, args.width)
        if args.force or not mark.exists() or json.loads(mark.read_text())['stamp'] != key:
            todo.append((shot, mark, key))
    print(len(chosen)-len(todo), 'shots are up to date,', len(todo), 'to film', flush=True)
    if not todo:
        return
    with studio(args.city, args.web, args.width) as pages:
        page = None
        for n, (shot, mark, key) in enumerate(todo):
            # A long session holds more of the city than one shot needs.
            if n % 6 == 0 or {shot['kind'], todo[n-1][0]['kind']} != {'stage'}:
                if page:
                    page.close()
                page = pages(shot['kind'])
            began = time.monotonic()
            info = start(page, shot)
            ready = time.monotonic()
            frames = folder/'frames'/shot['name']
            film(page, shot, frames)
            took = time.monotonic()-ready
            video = mark.with_suffix('.mp4')
            encode(frames, video)
            sheet(video, mark.with_suffix('.jpg'), max(1, shot['frames']//24))
            shutil.rmtree(frames)
            mark.write_text(json.dumps(dict(stamp=key, frames=shot['frames'], setup=round(ready-began, 1),
                                            seconds=round(took, 1), per_frame=round(took/shot['frames'], 3))))
            print(shot['name'], info, f"{ready-began:.0f}s + {took:.0f}s, {1000*took/shot['frames']:.0f} ms/frame", flush=True)


if __name__ == '__main__':
    main()
