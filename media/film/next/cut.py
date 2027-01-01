"""Cut the next trailer to its music: CUES.json MUSIC OUT.mp4 FOLDER...

Each line of CUT is the first picture of a shot at 60 a second, its name in ten.py, and the second of the film at which it starts.
A film NAME.mp4 is taken before a still NAME.jpg, and the first folder that has one wins. What is missing is shown by name on
grey, so that the cut can be watched from the first day. --wide 960 is the rough cut. --part 4 cuts one part alone.
"""
import argparse
import json
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory

from PIL import Image, ImageDraw, ImageFont

RATE = 60
# The pictures where the music stands still, with the one picture that is held meanwhile.
HOLDS = [(3626, 3682)]
CUT = [
    (0, '1a', 0), (168, '1b', 0), (336, '1c', 0),
    (448, '2e-tram', 0), (560, '2f-tram', 0), (672, '2a-rail', 0), (784, '2c-rail', 0), (896, '2b-metro', 0), (1008, '2c-metro', 0),
    (1120, '2b-train', 0), (1232, '2f-train', 0), (1344, '2a-bike', 0), (1456, '2c-bike', 0), (1568, '2a-foot', 0), (1680, '2c-foot', 0),
    (1792, '3a', 0), (1904, '3b', 0), (2016, '3k', 0), (2128, '3d', 0), (2240, '3e', 0), (2352, '3f', 0), (2464, '3i-metro', 0), (2576, '3g', 0),
    (2688, 'glide-central', 0), (3024, 'glide-deep', 0), (3136, 'hall-yliopisto', 0), (3248, 'hit-rastila', 0), (3360, 'hit-soukka', 0),
    (3472, 'hit-airport', 0), (3584, 'hit-puistola', 0),
    (3808, '5a', 0), (4032, '5f-bike', 0), (4144, '5h-curling', 0),
    (4256, '6a', 0), (4368, '6h-train', 0), (4480, '6c', 0), (4592, '6i-metro', 0), (4704, '6f', 0), (4816, '6g', 0),
    (4928, '7d-hush', 0), (5096, '7c-hush', 0),
    (5264, 'n10a', 0), (5320, 'n9a', 0), (5376, 'n8b', 0), (5432, 'n7b', 0), (5488, 'n6b', 0), (5544, 'n5b', 0), (5572, 'n4a', 0), (5600, 'n3b', 0),
    (5628, 'n2a', 0), (5656, 'n1a', 0), (5684, None, 0),
    (5712, '9a-fire', 0), (5936, '9c-fire', 0), (6160, '9d-fire', 0), (6272, 'gold-water', 4.2),
    (6496, 'end', 0),
]


def find(name, folders):
    """The studio calls a view of the countdown n6a or 6a, and adds the graphics level."""
    names = [f'{name}.mp4', f'{name}.jpg']+([f'{name}-5-after.jpg', f'{name[1:]}-5-after.jpg'] if name and name[0] == 'n' else [])
    return next((folder/n for n in names for folder in folders if name and (folder/n).exists()), None)


def card(folder, name, wide, high):
    picture = Image.new('RGB', (wide, high), '#50565c' if name else 'black')
    if name:
        ImageDraw.Draw(picture).text((wide/2, high/2), name, 'white', ImageFont.load_default(high/9), 'mm')
    picture.save(folder/f'{name}.jpg')
    return folder/f'{name}.jpg'


def main():
    with TemporaryDirectory() as cards:
        cut(cards)


def cut(cards):
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    for name in ('cues', 'music', 'out'):
        parser.add_argument(name, type=Path)
    parser.add_argument('folders', type=Path, nargs='+')
    parser.add_argument('--wide', type=int, default=960)
    parser.add_argument('--part', type=int)
    args = parser.parse_args()
    cues = json.loads(args.cues.read_text(encoding='utf8'))
    end, high = cues['length']['picture'], args.wide*9//16
    parts = [(p['from']['picture'], p['to']['picture']) for p in cues['parts']]
    low, top = parts[args.part-1] if args.part else (0, end)
    loose = {c['picture'] for c in cues['cuts']+cues['hits']}-{at for at, *_ in CUT}
    if loose:
        print('no picture on the cuts of the music at', sorted(loose))
    missing, graph, sources = [], [], []
    for (at, name, start), (to, *_) in zip(CUT, [*CUT[1:], (end,)]):
        if at < low or at >= top:
            continue
        count, held = to-at, next((h for h in HOLDS if at <= h[0] < to), None)
        found = find(name, args.folders)
        i, size = len(graph), f'scale={args.wide}:{high}:flags=lanczos,setsar=1,format=yuv420p'
        if not found:
            if name:
                missing.append(name)
            found = card(Path(cards), name, args.wide, high)
        if found.suffix == '.jpg':
            sources += ['-i', found]
            graph.append(f'[{i}:v]{size},loop=loop=-1:size=1,fps={RATE},trim=end_frame={count},setpts=N/{RATE}/TB[v{i}]')
        else:
            sources += ['-ss', str(start), '-i', found]
            still = f',loop=loop={held[1]-held[0]}:size=1:start={held[0]-at}' if held else ''
            # A film that is too short keeps its last picture, and says so.
            graph.append(f'[{i}:v]{size},fps={RATE}{still},setpts=N/{RATE}/TB,tpad=stop_mode=clone:stop_duration=9,trim=end_frame={count},setpts=N/{RATE}/TB[v{i}]')
    graph.append(''.join(f'[v{i}]' for i in range(len(graph)))+f'concat=n={len(graph)}:v=1[v]')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', *sources, '-ss', str(low/RATE), '-t', str((top-low)/RATE), '-i', args.music, '-filter_complex', ';'.join(graph),
                    '-map', '[v]', '-map', f'{len(graph)-1}:a', '-r', str(RATE), '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '21', '-c:a', 'aac', '-b:a', '192k',
                    '-movflags', '+faststart', args.out], check=True)
    seen = int(subprocess.check_output(['ffprobe', '-v', 'error', '-select_streams', 'v', '-count_packets', '-show_entries', 'stream=nb_read_packets', '-of', 'csv=p=0', args.out], text=True).strip().strip(','))
    print(seen, 'pictures, wanted', top-low, '; missing:', ' '.join(missing) or 'nothing')
    if seen != top-low:
        raise SystemExit('The cut has the wrong length')


if __name__ == '__main__':
    main()
