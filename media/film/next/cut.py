"""Cut the next trailer to its music: CUES.json MUSIC OUT.mp4 FOLDER...

Each line of CUT is the first picture of a shot at 60 a second, its name in ten.py, and the second of the film at which it starts.
A film NAME.mp4 is taken before a still NAME.jpg, and the first folder that has one wins. What is missing is shown by name on
a dark card, so that the cut can be watched from the first day. --wide 960 is the rough cut. --part 4 cuts one part alone.
"""
import argparse
from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import subprocess
from tempfile import TemporaryDirectory

from PIL import Image, ImageDraw, ImageFilter, ImageFont

import ten

RATE = 60
# The pictures where the music stands still, with the one picture that is held meanwhile.
HOLDS = [(3626, 3682)]
# Names with a bar between them: the first that is there wins, and the full film `f-NAME` comes before the draft and the still.
CUT = [
    (0, '1a', 0), (168, '1d', 0), (336, 'x-wet-stop-3|x-wet-stop-2|1c', 0),
    (448, 'y-tram-front', 0), (560, 'y-tram-seat-2|2e-tram', 0), (672, 'y-rail-front', 0), (784, 'y-rail-seat-2|2a-rail', 0),
    (896, 'y-metro-seat-2', 0), (1008, 'sea-metro|m-metro-1300', 0), (1120, '2b-train', 0), (1232, 'y-train-front-4', 0),
    (1344, '2b-bike-2|2b-bike', 0), (1456, '2c-bike', 0), (1568, 'y-foot-sea', 0), (1680, 'y-foot-out-2', 0),
    # One storm: it stands over the sea, its wind arrives, it rains into the night, it strikes, and the sun comes out under it.
    (1792, '3r', 0), (1904, '3a', 0), (2016, '3k', 0), (2128, '3d', 0), (2240, '3n', 0), (2352, '3b', 0), (2464, 'x-cab-night-2', 0), (2576, '3h', 0),
    (2688, 'glide-hall-4|glide-hall-3|glide-hall-2|glide-hall|glide-central', 0), (3024, 'glide-rider|glide-rider-2', 0), (3136, 'hall-yliopisto-3|hall-yliopisto-4|hall-yliopisto-2|hall-yliopisto', 0), (3248, 'hit-rastila-2|hit-rastila', 0), (3360, 'hit-soukka', 0),
    (3472, 'hit-airport-3|hit-airport-2', 0), (3584, 'hit-puistola-7|hit-puistola-5|hit-puistola-4|hit-puistola-2', 0),
    (3808, 'x-kallio-dawn', 0), (3920, '5a', 0), (4032, '5b-2|5b', 0), (4144, '5h-sweep', 0),
    (4256, '6b-16', 0), (4368, '6c-4|6c-3|6c-2|6c', 0), (4480, 'x-january-tram-2', 0), (4592, 'x-january-square-2', 0), (4704, '6f-2|6f', 0), (4816, 'ice-metro|m-metro-ice', 0),
    (4928, '7m-hush|7k-hush|7j-hush', 0), (5096, '7c-hush', 0),
    (5264, 'n10a', 0), (5320, 'n9a', 0), (5376, 'n8b', 0), (5432, 'n7b', 0), (5488, 'n6a', 0), (5544, 'n5b', 0), (5572, 'n4a', 0), (5600, 'n3b', 0),
    # The last number is held through the silent beat.
    (5628, 'n2a', 0), (5656, 'n1a', 0),
    # The gold fills the last line of the music and stays for four oom-pahs of the last chord before the title comes.
    (5712, 'film-9a', 0), (5936, 'film-9s-2|film-9s', 0), (6160, 'film-9d-2|film-9d', 0), (6272, 'film-9e-2', 0),
    (6608, 'end', 0),
]

# The short cut, on the bars that SHORT in media/film/keskiyo/form.py keeps: 64.4 s, and something happens in every shot.
BRIEF = [
    (0, '1d', .93), (112, 'doors-near', 1.35),
    (224, 'kruunu-14', 0), (336, '2e-tram', 0), (448, 'y-rail-front', 0), (560, 'square-walk-2|square-walk|square-4', .3), (672, 'y-metro-seat-2', 0), (784, 'y-train-front-4', 0), (896, '2b-train', 0), (1008, 'bike-15|2d-bike', 0),
    (1120, 'kaivo-left-2', 0), (1232, '3b', 0), (1344, '3g|3h', 0),
    (1456, 'glide-hall-4|glide-hall-3', 0), (1568, 'hit-soukka', 0), (1680, 'hit-airport-3', 0), (1792, 'hit-puistola-7', 0),
    (2016, 'limes|5a', .1), (2128, '5h-sweep', 0), (2240, '6b-16', 0), (2352, '6c-4', 0),
    (2464, '7m-hush', 0), (2576, '7a-hush|7c-hush', 0),
    (2688, 'n10a', 0), (2744, 'n9a', 0), (2800, 'n8b', 0), (2856, 'n7b', 0), (2912, 'n6a', 0), (2968, 'n5b', 0), (2996, 'n4a', 0), (3024, 'n3b', 0), (3052, 'n2a', 0), (3080, 'n1a', 0),
    (3136, 'film-9a', 0), (3248, 'film-9d-2', 0), (3360, 'film-9s-2', 0), (3472, 'film-9e-2', 0), (3696, 'end', 0),
]

# Shots that are shown closer than they were filmed: share of the width, and where it begins from the left and from the top.
# On the platform of Puistola the train passes the right edge as 3.5 flashes a second.
# In the side windows of this cab the sunlit crowns pass as 4.5 flashes a second.
# In the storm a thick post stays outside on the right. In the older 6c-3 the deep snow ends in a straight step, which stays below the picture.
# At the first stop the blank back of a round sign stays outside on the left, in the storm the burnt-out white houses, and at 23:59 somebody who stood too near.
CLOSER = {'hit-puistola-5': (.75, 0, .125), '1a': (.66, .315, .24), '3a': (.74, .26, .06), '7m-hush': (.6, .12, .01), '5b-2': (.78125, .109, .157), '6c-4': (.8, 0, .1), '6c-3': (.66, .3, 0)}

# Full films that are longer than their place: the second where the clean part begins. Before this one a trunk stands in front of the sun, after it comes a railing. In the great hall the light settles first.
LATER = {'f-glide-hall-4': 2.7, 'f-glide-hall-3': 1.35, 'f-6f-2': 25/60}

# Plain words on one cut: a mode of travel, or the station. The dead stop, the countdown and midnight have none.
WORDS = {448: 'Tram', 560: 'Tram', 672: 'Light rail', 784: 'Light rail', 896: 'Metro', 1008: 'Metro', 1120: 'Commuter train', 1232: 'Commuter train',
         1344: 'City bike', 1456: 'City bike', 1568: 'On foot', 1680: 'On foot', 2688: 'Helsinki Central', 3024: 'Helsingin yliopisto', 3136: 'Helsingin yliopisto',
         3248: 'Rastila', 3360: 'Soukka', 3472: 'Lentoasema'}
BRIEF_WORDS = {224: 'Tram', 336: 'Tram', 448: 'Light rail', 560: 'On foot', 672: 'Metro', 784: 'Commuter train', 896: 'Commuter train', 1008: 'City bike', 1456: 'Helsinki Central', 1568: 'Soukka', 1680: 'Lentoasema'}
# The shots, the words and the still pictures of each length.
FORMS = dict(whole=(CUT, WORDS, HOLDS), short=(BRIEF, BRIEF_WORDS, [(1834, 1890)]))
MODES = dict(tram='Tram')
FONTS = Path(__file__).resolve().parents[3]/'web/identity/fonts'


def find(name, folders):
    """The studio calls a view of the countdown n6a or 6a, and adds the graphics level."""
    if '|' in name:
        return next((found for one in name.split('|') if (found := find(one, folders))), None)
    names = [f'f-{name}.mp4', f'{name}.mp4', f'{name}.jpg']+([f'{name}-5-after.jpg', f'{name[1:]}-5-after.jpg'] if name and name[0] == 'n' else [])
    return next((folder/n for n in names for folder in folders if name and (folder/n).exists()), None)


def font(name, size, weight):
    face = ImageFont.truetype(FONTS/f'{name}.ttf', round(size))
    face.set_variation_by_axes([weight])
    return face


def card(name, wide, high):
    """The end card, or the name of a shot that is not there yet."""
    picture = Image.new('RGB', (wide, high), '#1b2026')
    pen = ImageDraw.Draw(picture)
    if name == 'end':
        pen.text((wide/2, high*.45), 'RATIKKA', 'white', font('Finlandica', high*.17, 700), 'mm')
        pen.text((wide/2, high*.63), 'ratikka.emiliarepo.dev', '#c9d1d8', font('Manrope', high*.04, 500), 'mm')
        return picture
    shot = next((s for s in ten.SHOTS if s['name'] == name.split('|')[0]), dict(label=name, mode='tram'))
    mode = MODES.get(shot['mode'], shot['mode'])
    pen.text((wide/2, high*.47), shot['label'], '#dfe5ea', font('Manrope', high*.05, 600), 'mm')
    pen.text((wide/2, high*.56), f'{mode[:1].upper()}{mode[1:]} · still to come', '#8b969f', font('Manrope', high*.03, 500), 'mm')
    return picture


def caption(words, wide, high):
    """White words at the lower left, with a soft shadow that reads on snow as well."""
    face, at = font('Manrope', high*.046, 600), (wide*.045, high*.92)
    shade = Image.new('RGBA', (wide, high))
    ImageDraw.Draw(shade).text(at, words, (0, 0, 0, 230), face, 'ls', stroke_width=max(1, high//360), stroke_fill=(0, 0, 0, 230))
    shade = shade.filter(ImageFilter.GaussianBlur(high/180))
    ImageDraw.Draw(shade).text(at, words, 'white', face, 'ls')
    return shade


def main():
    with TemporaryDirectory() as cards:
        cut(cards)


def cut(cards):
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    for name in ('cues', 'music', 'out'):
        parser.add_argument(name, type=Path)
    parser.add_argument('folders', type=Path, nargs='+')
    parser.add_argument('--wide', type=int, default=960)
    parser.add_argument('--form', choices=FORMS, default='whole')
    parser.add_argument('--part', type=int)
    parser.add_argument('--crf', type=int, default=21)
    parser.add_argument('--preset', default='veryfast')
    args = parser.parse_args()
    shots, captions, holds = FORMS[args.form]
    cues = json.loads(args.cues.read_text(encoding='utf8'))
    end, high = cues['length']['picture'], args.wide*9//16
    parts = [(p['from']['picture'], p['to']['picture']) for p in cues['parts']]
    low, top = parts[args.part-1] if args.part else (0, end)
    loose = {c['picture'] for c in cues['cuts']+cues['hits']}-{at for at, *_ in shots}
    if loose:
        print('no picture on the cuts of the music at', sorted(loose))
    missing, graph, sources, lengths = [], [], [], []
    for (at, name, start), (to, *_) in zip(shots, [*shots[1:], (end,)]):
        if at < low or at >= top:
            continue
        count, held = to-at, next((h for h in holds if at <= h[0] < to), None)
        found = find(name, args.folders)
        i, size = len(graph), f'scale={args.wide}:{high}:flags=lanczos,setsar=1,format=yuv420p'
        near = next((v for k, v in CLOSER.items() if found and found.stem in (k, 'f-'+k)), None)
        if near:
            size = 'crop=iw*{0}:ih*{0}:iw*{1}:ih*{2},'.format(*near)+size
        words = caption(captions[at], args.wide, high) if at in captions else None
        if not found or found.suffix == '.jpg':
            if not found and name != 'end':
                missing.append(name)
            picture = Image.open(found).convert('RGB').resize((args.wide, high), Image.LANCZOS) if found else card(name, args.wide, high)
            if words and found:
                picture.paste(words, (0, 0), words)
            picture.save(Path(cards)/f'{at}.png')
            sources.append(['-loop', '1', '-framerate', str(RATE), '-i', Path(cards)/f'{at}.png'])
            graph.append(f'[{i}:v]setsar=1,format=yuv420p,trim=end_frame={count},setpts=N/{RATE}/TB[v]')
        else:
            # A full film begins at the pick, if LATER or the list does not say otherwise. A draft is always entered as the list says.
            sources.append(['-ss', str(start or LATER.get(found.stem, 0) if found.stem.startswith('f-') else start), '-i', found])
            still = f',loop=loop={held[1]-held[0]}:size=1:start={held[0]-at}' if held else ''
            # A film that is too short keeps its last picture.
            line = f'[{i}:v]{size},fps={RATE}{still},setpts=N/{RATE}/TB,tpad=stop_mode=clone:stop_duration=9,trim=end_frame={count},setpts=N/{RATE}/TB'
            graph.append(line+'[v]')
            if words:
                words.save(Path(cards)/f'{at}.png')
                sources[-1] += ['-i', Path(cards)/f'{at}.png']
                graph[-1] = line+f'[film];[film][1:v]overlay=format=auto,format=yuv420p[v]'
        lengths.append(count)
    # Each shot by itself, several at a time, and then one after the other without coding them again.
    def code(i):
        part = Path(cards)/f'{i:03}.mp4'
        subprocess.run(['ffmpeg', '-v', 'error', '-y', *sources[i], '-filter_complex', graph[i].replace(f'[{i}:v]', '[0:v]', 1), '-map', '[v]', '-frames:v', str(lengths[i]), '-r', str(RATE),
                        '-threads', '2', '-c:v', 'libx264', '-preset', args.preset, '-crf', str(args.crf), '-video_track_timescale', '15360', part], check=True)
        return part
    with ThreadPoolExecutor(3) as pool:
        parts = list(pool.map(code, range(len(graph))))
    listed = Path(cards)/'all.txt'
    listed.write_text(''.join(f"file '{part.as_posix()}'\n" for part in parts))
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', listed, '-ss', str(low/RATE), '-t', str((top-low)/RATE), '-i', args.music,
                    '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', args.out], check=True)
    seen = int(subprocess.check_output(['ffprobe', '-v', 'error', '-select_streams', 'v', '-count_packets', '-show_entries', 'stream=nb_read_packets', '-of', 'csv=p=0', args.out], text=True).strip().strip(','))
    print(seen, 'pictures, wanted', top-low, '; missing:', ' '.join(missing) or 'nothing')
    if seen != top-low:
        raise SystemExit('The cut has the wrong length')


if __name__ == '__main__':
    main()
