"""Film and cut the trailer. No frame is kept: pictures go straight into the video encoder.

.venv/bin/python media/film/next/film.py --city CITY shoot|glance|stills [shots] [--minutes 5]
.venv/bin/python media/film/next/film.py --city CITY cut [--short]
"""
import argparse
from base64 import b64decode
import json
from pathlib import Path
import re
import shutil
import subprocess
import sys
import time

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[2]
sys.path[:0] = [str(HERE), str(HERE.parent/'trailer')]
import cycles  # noqa: E402
import interval  # noqa: E402
import look  # noqa: E402
import shoot  # noqa: E402
import shots as kit  # noqa: E402
import words as words_kit  # noqa: E402

OUT = ROOT/'.local/trailer/next'
RATE = {960: '12M', 1280: '20M', 1920: '80M'}
MAC = sys.platform == 'darwin'
# What comes by lot or by the calendar stays away, and every shot has the same day for its season and weather.
CALM = """()=>{
 const s=ratikka.stage
 for(const d of [s.days,s.photoDays])if(d){d.reset?.();d.fixed=true;d.held=undefined}
 if(s.passing)s.passing.chance=0
 if(s.midnight)s.midnight.lots.on=()=>false
 for(const one of [s.thunder,s.hush,s.blizzard,s.flags])if(one)one.lots.fixed=false
 if(s.nights)s.nights.fixed={}
 if(s.spells)s.spells.fixed=0
 if(s.calendar)s.calendar.fixed=false
}"""
# A cold day in February, with the snow of the night on everything. Streets are ploughed otherwise, and half of the ground is wet and dark.
WHITE = """async()=>{
 const s=ratikka.stage
 s.calendar.fixed={yday:35,warmer:-9}
 s.spells.fixed=.5
 const root=document.querySelector('script[type=module]').src
 const {fresh,laden}=await import(new URL('render/winter-day.js',root).href)
 for(const one of [fresh,laden])Object.defineProperty(one,'value',{get:()=>1,set(){}})
}"""
# After a jump the light of the new place builds up over many pictures, or shade grows dark while one watches.
SETTLE = """async n=>{
 const s=ratikka.stage
 for(let i=0;i<n;i++){s.frame(0,{});if(i%3===2)await new Promise(resolve=>setTimeout(resolve))}
}"""


def video(width):
    """The video engine of this computer, for clips that are only a step on the way."""
    return ['-c:v', 'h264_videotoolbox', '-b:v', RATE[width]] if MAC else ['-c:v', 'h264_nvenc', '-preset', 'p6', '-rc', 'constqp', '-qp', '15']


def roomy():
    """Stop before the machine runs out of memory for the map build."""
    free = 100
    if MAC:
        text = subprocess.run(['memory_pressure'], capture_output=True, text=True).stdout
        free = int(re.search(r'percentage: (\d+)%', text)[1])
    return free >= 25 and shutil.disk_usage(ROOT).free > 16e9


def encoder(out, width):
    return subprocess.Popen(['ffmpeg', '-y', '-v', 'error', '-f', 'image2pipe', '-c:v', 'mjpeg', '-framerate', str(kit.FPS), '-i', '-', '-vf', 'crop=trunc(iw/2)*2:trunc(ih/2)*2,'+shoot.HD,
                             *video(width), '-pix_fmt', 'yuv420p', *shoot.TAGS, '-g', '30', '-bf', '0', out], stdin=subprocess.PIPE)


def grab(page, shot, i):
    if shot['kind'] == 'cycle':
        data = page.evaluate('()=>rideFrame()')
    else:
        data = page.evaluate(shoot.GRAB[shot['kind']], [i, 1])
    image = page.screenshot(type='jpeg', quality=95) if shot['kind'] in shoot.PAGES else b64decode(data)
    assert image and not page.errors, page.errors
    return image


def film(args, rows):
    folder = args.folder
    folder.mkdir(parents=True, exist_ok=True)
    # The compiled scripts for the page lie beside the build that is filmed.
    shoot.ROOT = args.web.resolve().parent
    # One compiled here is newer, since a build of the game does not know the cameras of this branch.
    shoot.SCRIPTS = [str(ROOT/f) if (ROOT/f).exists() else f for f in shoot.SCRIPTS]
    began, bad = time.monotonic(), []
    init = f'window.filmDetail=true;window.filmBeat={kit.BEAT};window.filmRate={kit.FPS};'
    shoot.SEEDED = init+shoot.SEEDED
    # Shots of one kind share a page, since the next one often needs the same streets.
    with shoot.studio(args.city, args.web, args.width) as pages:
        page = None
        for n, shot in enumerate(rows):
            if time.monotonic()-began > args.minutes*60:
                print('Time is up before', shot['name'], flush=True)
                break
            if not roomy():
                print('Low memory or disk space, stopping before', shot['name'], flush=True)
                break
            if page is None or shot['kind'] != 'stage' or rows[n-1]['kind'] != 'stage' or rows[n-1].get('effect') or n % 6 == 0 or bad and bad[-1] == rows[n-1]['name']:
                if page:
                    page.close()
                page = pages(shot.get('upright'))
            at = time.monotonic()
            try:
                page.evaluate(CALM)
                if shot.get('white'):
                    page.evaluate(WHITE)
                info = page.evaluate(cycles.START, shot) if shot['kind'] == 'cycle' else shoot.start(page, shot)
                settings = page.evaluate('[ratikka.stage.display.api, ratikka.settings.graphics, ratikka.stage.level.deep]')
                assert settings == ['WebGPU', 5, True], settings
                page.evaluate(SETTLE, 120)
                ready = time.monotonic()
                if args.what == 'glance':
                    # One picture from the middle, with a clock in big steps.
                    step = 7 if shot['kind'] == 'stage' else 1
                    for i in range(0, max(1, round(shot['frames']*.6)), step):
                        if shot['kind'] == 'stage':
                            image = b64decode(page.evaluate('([i,step])=>take.frame(i,step)', [i, step]))
                        else:
                            image = grab(page, shot, i)
                    (folder/(shot['name']+'-glance.jpg')).write_bytes(image)
                elif args.what == 'stills':
                    picks = [round(shot['frames']*u) for u in (0, .34, .67)]+[shot['frames']-1]
                    # The clock runs from the start, so a still shows what the film will show.
                    for i in range(shot['frames']):
                        image = grab(page, shot, i) if shot['kind'] != 'stage' or i in picks else page.evaluate('([i])=>take.skip(i)', [i])
                        if i in picks:
                            (folder/f"{shot['name']}-{picks.index(i)}.jpg").write_bytes(image)
                else:
                    part = folder/(shot['name']+'.part.mp4')
                    writer = encoder(part, args.width)
                    for i in range(shot['frames']):
                        writer.stdin.write(grab(page, shot, i))
                        if time.monotonic()-began > args.limit:
                            writer.stdin.close()
                            writer.wait()
                            print('Turn over in', shot['name'], 'at frame', i, 'of', shot['frames'], flush=True)
                            return
                    writer.stdin.close()
                    assert writer.wait() == 0
                    part.replace(folder/(shot['name']+'.mp4'))
                    (folder/(shot['name']+'.json')).write_text(json.dumps(shot))
                if shot['kind'] == 'stage':
                    touched = page.evaluate('()=>take.touched()')
                    (folder/(shot['name']+'-touched.txt')).write_text('\n'.join(touched))
                    seen = {}
                    for t in touched:
                        i, what = t.split(' ', 1)
                        what = re.sub(r'^\d+(\.\d+)? (?=m |of )', '', what)
                        seen.setdefault(what, []).append(int(i))
                    for what, at_ in seen.items():
                        print('  TOUCH', shot['name'], f'{at_[0]}-{at_[-1]} ({len(at_)}x)', what, flush=True)
                print(shot['name'], info, f'{ready-at:.0f}s + {time.monotonic()-ready:.0f}s', flush=True)
            except Exception as error:
                bad.append(shot['name'])
                with (folder/f'failed-{args.what}.txt').open('a') as log:
                    log.write(shot['name']+'\n')
                print('FAILED', shot['name'], str(error)[:600], flush=True)
    if bad:
        raise SystemExit('Failed: '+' '.join(bad))


def grid(folder, shot, width):
    """Put the shots of a grid into their corners. The corners change on each beat."""
    out, n, gap = folder/(shot['name']+'.mp4'), shot['frames'], width//320
    w, h = width, width*9//16
    columns = shot.get('columns', 2)
    a, b = ((size+gap)//columns-gap for size in (w, h))
    inputs, chain, last = ['-f', 'lavfi', '-i', f'color=0x06141b:s={w}x{h}:r={kit.FPS}:d={n/kit.FPS}'], [], '0:v'
    for i, (start, corner, tile) in enumerate(shot['tiles'], 1):
        inputs += ['-threads', '1', '-i', folder/(tile['name']+'.mp4')]
        chain.append(f"[{i}:v]trim=end_frame={tile['frames']},setpts=PTS-STARTPTS+{start*kit.BEAT/kit.FPS}/TB,scale={a}:{b}:force_original_aspect_ratio=increase,crop={a}:{b}[c{i}]")
        chain.append(f"[{last}][c{i}]overlay={corner%columns*(a+gap)}:{corner//columns*(b+gap)}:eof_action=pass[o{i}]")
        last = f'o{i}'
    subprocess.run(['ffmpeg', '-y', '-v', 'error', '-filter_complex_threads', '2', *inputs, '-filter_complex', ';'.join(chain), '-map', f'[{last}]', '-frames:v', str(n),
                    *video(width), '-pix_fmt', 'yuv420p', *shoot.TAGS, out], check=True)


def borrowed(folder, shot, width, films):
    """A film of ten.py, which has 60 pictures a second and the colours of a JPEG, as a clip of this one."""
    source = next((f/(shot['film']+'.mp4') for f in films if (f/(shot['film']+'.mp4')).exists()), None)
    if not source:
        return
    crop = 'crop=iw*{0}:ih*{0}:iw*{1}:ih*{2},'.format(*shot['closer']) if shot['closer'] else ''
    subprocess.run(['ffmpeg', '-y', '-v', 'error', '-ss', str(shot['start']), '-i', source, '-vf', f'{crop}fps={kit.FPS},scale={width}:{width*9//16}:flags=lanczos:in_color_matrix=bt601:out_color_matrix=bt709,tpad=stop_mode=clone:stop_duration=1',
                    '-frames:v', str(shot['frames']), *video(width), '-pix_fmt', 'yuv420p', *shoot.TAGS, folder/(shot['name']+'.mp4')], check=True)


def cut(args, rows, words):
    folder = args.folder
    starts, total = {}, 0
    for r in rows:
        starts[r['name']] = total, r['frames']
        total += r['frames']
    for r in rows:
        r.setdefault('file', r['name'])
        if r['kind'] == 'tiles' and all((folder/(t['name']+'.mp4')).exists() for *_, t in r['tiles']):
            grid(folder, r, args.width)
        if r['kind'] == 'ten':
            borrowed(folder, r, args.width, args.films)
    have = lambda r: (folder/(r['file']+'.mp4')).exists()
    still = lambda r: folder/(r['file']+'-glance.jpg')
    missing = [r['name'] for r in rows if not have(r)]
    if missing and args.width == 1920:
        raise ValueError('Missing clips: '+' '.join(missing))
    placed = [(starts[n][0]+round(b*kit.BEAT), round(l*kit.BEAT) or starts[n][1], *t) for n, b, l, *t in words]
    ends = 0, ''
    for at, length, kind, text, _ in sorted(placed):
        if kind not in ('black', 'end'):
            assert at >= ends[0], f'{text} comes before {ends[1]} is gone'
            ends = at+length, text
    w, h = args.width, args.width*9//16
    inputs, chain = [], []
    for i, r in enumerate(rows):
        n = r['frames']
        skip = r.get('skip', 0)
        inputs += ['-threads', '1', '-i', folder/(r['file']+'.mp4')] if have(r) else ['-loop', '1', '-framerate', str(kit.FPS), '-t', str((n+skip)/kit.FPS), '-i', still(r)] if still(r).exists() else ['-f', 'lavfi', '-i', f'color=0x203038:s={w}x{h}:r={kit.FPS}:d={(n+skip)/kit.FPS}']
        take = f'[{i}:v]trim=start_frame={skip}:end_frame={skip+n},setpts=PTS-STARTPTS,fps={kit.FPS}'+('' if have(r) and args.width == 1920 else f',scale={w}:{h}')
        if any(n_ == r['name'] and kind == 'end' for n_, _, _, kind, *_ in words):
            # The map steps back behind the name.
            at = next(b for n_, b, _, kind, *_ in words if n_ == r['name'] and kind == 'end')*kit.BEAT/kit.FPS
            # A render is dark already and stays easier to see.
            soft = f'gblur={w//320},eq=brightness=-.05:contrast=.75' if r['kind'] == 'render' else f'gblur={w//110},eq=brightness=-.2:contrast=.7:saturation=.8'
            chain.append(f"{take},format=yuv420p,setsar=1,split[a{i}][b{i}];[b{i}]{soft},format=yuva420p,fade=in:st={at}:d=0.4:alpha=1[c{i}];[a{i}][c{i}]overlay,format=yuv420p[v{i}]")
        else:
            chain.append(take+f',format=yuv420p,setsar=1[v{i}]')
    k = len(rows)
    chain.append(''.join(f'[v{i}]' for i in range(k))+f'concat=n={k}[all]')
    pictures, laid, last = words_kit.overlays(placed, args.width, kit.FPS, folder, k+1)
    out = args.out or folder/f"{'short' if args.short else 'film'}.mp4"
    subprocess.run(['ffmpeg', '-y', '-v', 'error', '-filter_complex_threads', '2', *inputs, '-i', args.music or OUT/f"music/vuorovali-{'short' if args.short else 'cut'}.m4a", *pictures,
                    '-filter_complex', ';'.join(chain+laid+[f'[{last}]format=yuv420p[v]']),
                    '-map', '[v]', '-map', f'{k}:a', '-frames:v', str(total), '-t', str(total/kit.FPS), '-r', str(kit.FPS),
                    *(['-c:v', 'h264_videotoolbox', '-b:v', '60M' if args.width == 1920 else '8M'] if MAC else video(args.width)), *shoot.TAGS, '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', out], check=True)
    print(out, look.flashes(out, kit.FPS))


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('what', choices=['shoot', 'glance', 'stills', 'cut'])
    parser.add_argument('names', nargs='*')
    parser.add_argument('--city', type=Path, required=True)
    parser.add_argument('--web', type=Path, default=ROOT/'web')
    parser.add_argument('--width', type=int, default=1280)
    parser.add_argument('--rate', type=int, default=30, choices=[30, 60])
    parser.add_argument('--minutes', type=float, default=5)
    parser.add_argument('--limit', type=float, default=285, help='seconds after which a shot is given up')
    parser.add_argument('--music', type=Path)
    parser.add_argument('--films', type=Path, nargs='*', default=[], help='where the films of ten.py are, the best folder first')
    parser.add_argument('--tries', type=Path, help='other lights and cameras for shots of the film, as JSON')
    parser.add_argument('--folder', type=Path, help='where the clips are')
    parser.add_argument('--out', type=Path)
    parser.add_argument('--short', action='store_true', help='the 30-second cut')
    args = parser.parse_args()
    args.folder = args.folder or OUT/'interval'/str(args.width)
    kit.FPS, kit.BEAT = args.rate, 28*args.rate//60
    interval.CITY = args.city.resolve()
    rows, words = interval.film()
    if args.what != 'cut':
        rows = [r for r in rows if r['kind'] != 'ten']
        # A render is made in Blender, from shots of its own. A shot that starts late in the film is still filmed whole.
        rows = [t for r in rows for t in ([q[2] for q in r['tiles']] if r['kind'] == 'tiles' else r['of'] if r['kind'] == 'render' else [r])]
        rows = [dict(r, frames=r['frames']+r.get('skip', 0)+r.get('tail', 0)) for r in rows]
    elif args.short:
        rows, words = interval.short(rows)
    if args.tries:
        # The same shot again with another light or camera: {"rise+noon": {"sky": {"hour": [[0, 12]]}}}.
        known = {t['name']: t for t in rows}
        for name, change in json.loads(args.tries.read_text(encoding='utf8')).items():
            shot = known[name.split('+')[0]]
            rows.append({**shot, **change, 'name': name, **{k: {**shot[k], **v} for k, v in change.items() if isinstance(v, dict) and isinstance(shot.get(k), dict)}})
    unknown = set(args.names)-{r['name'] for r in rows}
    if unknown:
        parser.error('Unknown shot '+' '.join(unknown))
    if args.what == 'cut':
        return cut(args, rows, words)
    folder = args.folder
    done = '-glance.jpg' if args.what == 'glance' else '.mp4'
    log = folder/f'failed-{args.what}.txt'
    # A shot that failed twice waits for somebody to look at it.
    failed = log.read_text().split() if log.exists() else []
    rows = [r for r in rows if r['name'] in args.names or not args.names and not (folder/(r['name']+done)).exists() and failed.count(r['name']) < 2]
    print(len(rows), 'shots to go', flush=True)
    if rows:
        film(args, rows)


if __name__ == '__main__':
    main()
