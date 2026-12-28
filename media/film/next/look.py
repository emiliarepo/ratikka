"""Look for black, plain, frozen, jumping and flashing pictures in a film or in its clips, and draw a sheet of five pictures a second.

.venv/bin/python media/film/next/look.py VIDEO [VIDEO ...] [--sheet OUT.jpg] [--cuts CITY]
`--cuts` allows the jumps at the cuts of the film's cue sheet.
"""
import argparse
from pathlib import Path
import subprocess

from PIL import Image, ImageChops, ImageStat

W, H = 160, 90


def pictures(video):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', video, '-vf', f'scale={W}:{H}:flags=area', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], capture_output=True, check=True).stdout
    n = W*H*3
    return [Image.frombytes('RGB', (W, H), raw[i:i+n]) for i in range(0, len(raw), n)]


def faults(video, cuts=()):
    seen, out = pictures(video), []
    grey = [p.convert('L') for p in seen]
    change = [0]+[ImageStat.Stat(ImageChops.difference(a, b)).mean[0] for a, b in zip(grey, grey[1:])]
    for i, p in enumerate(grey):
        stat = ImageStat.Stat(p)
        if stat.mean[0] < 9:
            out.append((i, f'black, {stat.mean[0]:.0f}'))
        elif stat.stddev[0] < 11:
            out.append((i, f'plain, spread {stat.stddev[0]:.0f}'))
        near = sorted(change[max(1, i-4):i]+change[i+1:i+5])
        usual = near[len(near)//2] if near else 0
        if i and i not in cuts and change[i] > 6 and change[i] > 2.2*usual:
            out.append((i, f'jumps, {change[i]:.0f} against {usual:.0f}'))
        if i and i not in cuts and change[i] < .02:
            out.append((i, 'stands still'))
    # A screen that is gone for a moment is too small to move the whole picture.
    spots = [p.resize((32, 18), Image.BOX).tobytes() for p in grey]
    for gone in (1, 2, 3):
        for i in range(2, len(spots)-gone-1):
            if any(c in cuts for c in range(i-1, i+gone+2)):
                continue
            # Calm before and after, so that nothing has just passed by.
            old, before, first, last, after, new = (spots[j] for j in (i-2, i-1, i, i+gone-1, i+gone, i+gone+1))
            lost = sum(abs(b-a) < 4 and abs(e-b) < 5 and abs(f-e) < 4 and abs(c-b) > 11 and abs(d-b) > 11 and abs(c-d) < 6
                       for a, b, c, d, e, f in zip(old, before, first, last, after, new))
            if lost >= (25 if gone == 1 else 10):
                out.append((i, f'flashes, {lost} spots for {gone}'))
    return len(seen), out


def flashes(video, rate):
    """The most large brightness swings, up and back, in any second."""
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', video, '-vf', 'scale=32:18,format=gray', '-f', 'rawvideo', '-'],
                         check=True, stdout=subprocess.PIPE).stdout
    size = 32*18
    light = [sum((v/255)**2.2 for v in raw[i:i+size])/size for i in range(0, len(raw), size)]
    turns, low, high, way = [], light[0], light[0], 0
    for frame, value in enumerate(light):
        low, high = min(low, value), max(high, value)
        if way <= 0 and value-low >= .1 and low < .8:
            turns.append(frame)
            way, high = 1, value
        elif way >= 0 and high-value >= .1 and value < .8:
            turns.append(frame)
            way, low = -1, value
    worst = max(((sum(f <= t < f+rate for t in turns)+1)//2, f) for f in turns) if turns else (0, 0)
    return len(light), worst


def sheet(video, out, every=6, columns=10, width=300):
    """Sheets of at most 60 pictures, numbered when there are several."""
    subprocess.run(['ffmpeg', '-y', '-v', 'error', '-i', video, '-vf',
                    f"select='not(mod(n,{every}))',scale={width}:-2,drawtext=text='%{{pts\\:hms}}':fontsize=15:fontcolor=yellow:box=1:boxcolor=black,tile={columns}x6:padding=2",
                    '-fps_mode', 'vfr', '-q:v', '3', out.with_name(out.stem+'-%d.jpg')], check=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('videos', nargs='+', type=Path)
    parser.add_argument('--sheet', type=Path)
    parser.add_argument('--cuts', type=Path)
    args = parser.parse_args()
    cuts = set()
    if args.cuts:
        import interval
        interval.CITY = args.cuts.resolve()
        rows = interval.board()
        _, timing = interval.check(rows)
        cuts = {round(at*14) for at, _ in timing.values()}
        for _, _, shots in rows:
            for shot in shots:
                first = timing[shot['name']][0]
                cuts.update(round((first+beat)*14) for beat, _, _ in shot.get('tiles', []))
    for video in args.videos:
        n, found = faults(video, cuts)
        kinds = {}
        for i, what in found:
            kinds.setdefault(what.split(',')[0], []).append((i, what))
        print(video.stem, n, 'pictures', '' if kinds else 'clean')
        for kind, all_ in kinds.items():
            print(f'  {kind} ({len(all_)}x):', '; '.join(f'{i} {w}' for i, w in all_[:6]))
        if args.sheet:
            sheet(video, args.sheet)


if __name__ == '__main__':
    main()
