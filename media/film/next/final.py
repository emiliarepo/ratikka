"""Make the finished files of the interval film, one step at a time. Each step goes on where the last turn stopped.

.venv/bin/python media/film/next/final.py check|film|wire|town|phone|atlas|cut|files --city CITY [--web WEB] [--width 1920] [--minutes 3.6] [--opening OPENING.mp4]
check  finds cameras inside houses, cuts off the beat and captions on top of each other on this map
film   records the shots that are missing. Exit code 3 says that some are left
wire   uses frames 168 to 278 from pantograph.py or trims a full opening
town   writes the small Helsinki of this map for Blender
phone, atlas  render in Blender. Exit code 3 says that pictures are left
cut    puts the film and its 30-second cut together
files  writes what goes on the page: the film, the smaller film for phones and the short cut
"""
import argparse
import json
from pathlib import Path
import subprocess
import sys
import time

import film
import interval
import shots as kit

HERE, OUT = film.HERE, film.OUT
MUSIC = OUT/'music'
BLENDER = '/Applications/Blender.app/Contents/MacOS/Blender'
CHUNK = 14
COLOUR = ['-pix_fmt', 'yuv420p', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709']


def run(*command):
    subprocess.run([str(c) for c in command], check=True, stdin=subprocess.DEVNULL)


def recorder(args, *more):
    """No recording outlives its turn in the browser queue."""
    try:
        return subprocess.run([sys.executable, HERE/'film.py', *map(str, more), '--city', args.city, '--web', args.web, '--width', str(args.width)],
                              timeout=290 if 'shoot' in more else None).returncode
    except subprocess.TimeoutExpired:
        return 3


def clip(args, name):
    return OUT/'interval'/str(args.width)/(name+'.mp4')


def left(args):
    """The recorded shots without a clip."""
    rows, _ = interval.film()
    rows = [t for r in rows for t in ([q[2] for q in r['tiles']] if r['kind'] == 'tiles' else r['of'] if r['kind'] == 'render' else [r])]
    return [r['name'] for r in rows if not clip(args, r['name']).exists()]


def blend(args, name, frames, script, before, encode, more=()):
    """Render in short pieces, so that a turn can end between two of them. A picture older than its script, its clips or its camera is made again."""
    folder, began = OUT/f'blend/{name}-{args.width}', time.monotonic()
    changed = max(Path(p).stat().st_mtime for p in (HERE/script, HERE/'model.py', *(p for p in before if isinstance(p, Path) and p.is_file())))
    folder.mkdir(parents=True, exist_ok=True)
    # The scripts leave out what is there already, so what is out of date has to go first.
    for old in folder.glob('[0-9][0-9][0-9][0-9].jpg'):
        if old.stat().st_mtime <= changed:
            old.unlink()
    for first in range(1, frames+1, CHUNK):
        last = min(first+CHUNK-1, frames)
        if all((folder/f'{i:04d}.jpg').exists() for i in range(first, last+1)):
            continue
        if time.monotonic()-began > args.minutes*60 or not film.roomy():
            raise SystemExit(3)
        run(BLENDER, '-b', '--factory-startup', '--python-exit-code', '1', '-P', HERE/script, '--', *before, folder, first, last, args.width)
    run('ffmpeg', '-y', '-v', 'error', '-framerate', kit.FPS, '-i', folder/'%04d.jpg', *more, *encode, '-c:v', 'h264_videotoolbox', '-b:v', film.RATE[args.width], *COLOUR, clip(args, name))


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('step', choices=['check', 'film', 'wire', 'town', 'phone', 'atlas', 'cut', 'files'])
    parser.add_argument('--city', type=Path, required=True)
    parser.add_argument('--web', type=Path, default=film.ROOT/'web')
    parser.add_argument('--width', type=int, default=1920)
    parser.add_argument('--minutes', type=float, default=3.6)
    parser.add_argument('--opening', type=Path)
    parser.add_argument('--compare', type=Path, help='Previous film to put above the new one in the review copy')
    args = parser.parse_args()
    kit.FPS, kit.BEAT = 30, 14
    interval.CITY = args.city.resolve()
    town, tv = OUT/'blend', 'scale=out_color_matrix=bt709:out_range=tv'
    film_, short = (OUT/f'cuts/vuorovali-{n}-{args.width}.mp4' for n in ('film', 'short'))
    if args.step == 'check':
        faults, _ = interval.check(interval.board())
        for name, _, _, kind, text, small in interval.WORDS:
            if name == 'borrow':
                caption = film.words_kit.card(kind, text, small, args.width, town)
                if caption.getbbox()[3] > caption.height/3:
                    faults.append('Move the Senate Square caption into the sky above the bikes')
        if faults:
            raise SystemExit('\n'.join(faults))
    elif args.step == 'film':
        recorder(args, 'shoot', '--minutes', args.minutes)
        rest = left(args)
        print('Left:', *rest or ['nothing'])
        raise SystemExit(3 if rest else 0)
    elif args.step == 'wire':
        encode = ['-frames:v', str(4*kit.BEAT), '-c:v', 'h264_videotoolbox', '-b:v', film.RATE[args.width], *COLOUR, clip(args, 'wire')]
        if args.opening:
            run('ffmpeg', '-y', '-v', 'error', '-i', args.opening, '-vf',
                f'trim=start_frame=168:end_frame=280,setpts=PTS-STARTPTS,fps=30,scale={args.width}:-2', *encode)
        else:
            folder = OUT.parent/'pantograph'/str(args.width)
            frames = b''.join((folder/f'{i:04d}.jpg').read_bytes() for i in range(168, 280, 2))
            subprocess.run(['ffmpeg', '-y', '-v', 'error', '-f', 'image2pipe', '-framerate', '30', '-c:v', 'mjpeg', '-i', '-',
                            '-vf', 'scale=in_range=pc:in_color_matrix=bt601:out_range=tv:out_color_matrix=bt709', *encode],
                           input=frames, check=True)
    elif args.step == 'town':
        town.mkdir(parents=True, exist_ok=True)
        run(sys.executable, HERE/'miniature.py', args.city, town)
    elif args.step == 'phone':
        blend(args, 'phone', 8*kit.BEAT, 'phone.py', [town, clip(args, 'glass'), clip(args, 'take')], ['-vf', tv])
    elif args.step == 'atlas':
        # It follows the camera of the bridge through the last two beats of that clip, which melt into it: the lines first, then the sea.
        bridge, lead = next(s for *_, shots in interval.board() for s in shots if s['name'] == 'bridge'), 2*kit.BEAT
        camera = OUT/'blend/bridge.json'
        path = json.dumps([interval.lens(bridge, bridge['frames']/kit.BEAT+i/4) for i in range(9)])
        if not camera.exists() or camera.read_text() != path:
            camera.write_text(path)
        blur = [v*args.width/1280 for v in (6, 26)]
        soft = lambda a, n: f"(clip((N-{a})/{n},0,1)*clip((N-{a})/{n},0,1)*(3-2*clip((N-{a})/{n},0,1)))"
        glow = (f"[0:v]format=gbrp,split=3[a][b][c];[b]curves=all='0/0 0.45/0 1/0.75',gblur={blur[0]}[n];[c]curves=all='0/0 0.45/0 1/0.6',gblur={blur[1]}[w];"
                f'[a][n]blend=all_mode=screen[x];[x][w]blend=all_mode=screen,format=gbrp,split[p][q];[p]trim=end_frame={lead},setpts=PTS-STARTPTS[p1];[q]trim=start_frame={lead},setpts=PTS-STARTPTS[q1];'
                f"[1:v]trim=start_frame={bridge['frames']}:end_frame={bridge['frames']+lead},setpts=PTS-STARTPTS,format=gbrp[g];"
                f"[g][p1]blend=all_expr='min(255,A*(1-{soft(7, 20)})+B*{soft(0, 20)})'[m];[m][q1]concat=n=2,{tv},format=yuv420p")
        blend(args, 'home', 18*kit.BEAT, 'atlas.py', [town, camera, 56], ['-filter_complex', glow], ['-i', clip(args, 'bridge')])
    elif args.step == 'cut':
        film_.parent.mkdir(parents=True, exist_ok=True)
        for music, out, more in ('cut', film_, []), ('short', short, ['--short']):
            if recorder(args, 'cut', '--music', MUSIC/f'vuorovali-{music}.m4a', '--out', out, *more):
                raise SystemExit(1)
    else:
        web = lambda source, name, *how: run('ffmpeg', '-y', '-v', 'error', '-i', source, *how, '-c:v', 'libx264', '-threads', '2', '-preset', 'fast', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', OUT/'cuts'/name)
        full, small = ['-crf', 20, '-maxrate', '24M', '-bufsize', '48M', '-c:a', 'copy'], ['-vf', 'scale=1280:-2', '-crf', 24, '-c:a', 'aac', '-b:a', '160k']
        web(film_, 'trailer-9.mp4', *full)
        web(film_, 'trailer-9-phone.mp4', *small)
        web(short, 'trailer-9-short.mp4', *full)
        if args.compare:
            # Hold the last card of the shorter film. Only the new score plays.
            pair = ('[0:v]scale=1080:608,setsar=1,tpad=stop_mode=clone:stop=-1[a];'
                    '[1:v]scale=1080:608,setsar=1[b];[a][b]vstack=shortest=1[out]')
            web(args.compare, 'stacked.mp4', '-i', film_, '-filter_complex', pair, '-map', '[out]', '-map', '1:a',
                '-crf', 22, '-maxrate', '4250k', '-bufsize', '6000k', '-c:a', 'copy')


if __name__ == '__main__':
    main()
