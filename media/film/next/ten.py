"""Stills of the next trailer: the shot list, and the lists that qa/studio.py takes.

.venv/bin/python media/film/next/ten.py CITY check [NAME...]              what stands in the way of a camera
.venv/bin/python media/film/next/ten.py CITY hand TOPIC COMMIT THREAD [NAME...]     hand cameras to the studio
.venv/bin/python media/film/next/ten.py CITY sheet FOLDER SHEET.jpg [NAME...]       one sheet with small labels
"""
import argparse
import json
from math import hypot
from pathlib import Path
import subprocess
import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import match_cut  # noqa: E402

WIDTH, HEIGHT = 960, 540


def tram(name, label, key, s, hour, weather='clear', season='summer', kind=None, sky=None, **match):
    """A hit of the countdown. Its camera comes from match_cut.py."""
    return dict(name=name, label=label, key=key, at=s, hour=hour, weather=weather, season=season, kind=kind, match=match, more=sky or {})


COUNT = [
    tram('10a', '10 June noon, Parliament', '10-0', 1804, 12.5, side=-19),
    tram('10b', '10 June noon, St John', '10-0', 560, 12.5),
    tram('9a', '9 rain at night, Kallio church', '9-1', 4960, 22.8, 'rain', 'autumn', 'valmet'),
    tram('9b', '9 rain at night, Central', '9-0', 3580, 22.8, 'rain', 'autumn', 'valmet'),
    tram('8a', '8 October, Botanical garden', '8-0', 760, 15.5, 'clear', 'autumn'),
    tram('8b', '8 October, Linnanmäki', '8-1', 4500, 15.5, 'clear', 'autumn'),
    tram('7a', '7 morning fog, Cathedral', '7-0', 4108, 8.6, 'mist', 'autumn', 'valmet', side=-19),
    tram('7b', '7 morning fog, Cathedral', '7-1', 7408, 8.6, 'mist', 'autumn', 'valmet', side=28),
    tram('6a', '6 evening sun, Eiranranta', '6-0', 140, 21.2),
    tram('6b', '6 evening sun, Pitkäsilta', '6-0', 3800, 21.2),
    tram('5a', '5 grey rain, Uspenski', '5-0', 4900, 13, 'rain', 'autumn', side=-19),
    tram('5b', '5 grey rain, Crusell bridge', '5-0', 980, 13, 'rain', 'autumn'),
    tram('4a', '4 white night, Uspenski', '4-1', 7204, 22.7, 'clouds'),
    tram('4b', '4 white night, Munkkiniemi', '4-1', 760, 22.7, 'clouds'),
    tram('3a', '3 violet dusk, Kallio church', '3-1', 4216, 19.2, 'clear', 'autumn', 'valmet'),
    tram('3b', '3 violet dusk, Kaivopuisto', '3-0', 420, 19.2, 'clear', 'autumn', 'valmet'),
    tram('2a', '2 heavy snow, Cathedral', '2-1', 5380, 12.5, 'snow', 'winter', side=-19),
    tram('2b', '2 heavy snow, Kauppatori', '2-0', 840, 12.5, 'snow', 'winter'),
    tram('1a', '1 blue January night, Parliament', '1-0', 2716, 17.0, 'clear', 'winter', 'valmet', side=-19),
    tram('1b', '1 blue January night, Käpylä', '1-0', 9420, 17.0, 'clear', 'winter', 'valmet'),
]
SHOTS = COUNT


def view(city, shot):
    """What fly() or ride() in qa/immersion.py would give."""
    if 'view' in shot:
        return shot['view']
    line, kind = shot['key'].split('-')[0], shot['kind']
    kind = kind or ('x54' if line in match_cut.LONG else 'x34')
    seen = match_cut.camera(city, shot['key'], shot['at'], kind, **shot['match'])
    return dict(seen, hour=shot['hour'], weather=shot['weather'], season=shot['season'], key=shot['key'], at=shot['at'], stock=kind, speed=0, **shot['more'])


def around(city, x, z):
    """Trees and street furniture of the tile of a place and its neighbours."""
    for i in range(int((x-20)//192), int((x+20)//192)+1):
        for k in range(int((z-20)//192), int((z+20)//192)+1):
            yield from things(city, i, k)


def things(city, i, k, known={}):
    if (i, k) not in known:
        import gzip
        tile = city.folder/f'tiles/{i}_{k}.rc'
        data = json.loads(gzip.open(tile).read()) if tile.exists() else {}
        known[i, k] = [('tree', p[0], p[2]) for p in data.get('plants', [])]+[(p[0], p[1], p[3]) for p in data.get('props', [])]
    return known[i, k]


def in_the_way(city, shot):
    """Walls around the eye, and what stands between it and the number."""
    v, out = view(city, shot), []
    if not v.get('eye'):
        return out
    x, y, z = v['eye']
    if city.inside(x, z, y):
        out.append('inside a house')
    if 'match' not in shot:
        return out
    to = city.number(shot['key'], shot['at'], v['stock'])[0]
    dx, dz = to[0]-x, to[2]-z
    n = hypot(dx, dz)
    for kind, a, b in around(city, x, z):
        along, off = ((a-x)*dx+(b-z)*dz)/n, abs((a-x)*dz-(b-z)*dx)/n
        if -.5 < along < n and off < (2.2 if kind == 'tree' else .9):
            out.append(f'{kind} {along:.1f} m ahead, {off:.1f} m aside')
    return out


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('city')
    parser.add_argument('what', choices=['check', 'hand', 'sheet'])
    parser.add_argument('words', nargs='*')
    args = parser.parse_args()
    city, words = match_cut.City(args.city), args.words
    skip = dict(check=0, hand=3, sheet=2)[args.what]
    own, names = words[:skip], words[skip:]
    shots = [s for s in SHOTS if not names or s['name'] in names or s['name'].split('-')[0] in names]
    if args.what == 'check':
        for shot in shots:
            print(shot['name'], '; '.join(in_the_way(city, shot)) or 'free')
    elif args.what == 'hand':
        topic, commit, thread = own
        home = Path(subprocess.check_output(['git', 'rev-parse', '--path-format=absolute', '--git-common-dir'], text=True).strip()).parent
        data = dict(topic=topic, commit=commit, thread=thread, by='00:00', compare=False, look='Stills of the storyboard. Ultra.',
                    views=[dict(name=s['name'], levels=[5], width=WIDTH, height=HEIGHT, view=view(city, s)) for s in shots])
        (home/f'.local/studio/in/{topic}.json').write_text(json.dumps(data, indent=1), encoding='utf8')
        print(len(shots), 'views')
    else:
        sheet(Path(own[0]), Path(own[1]), shots)


def sheet(folder, to, shots, columns=3, wide=640):
    from PIL import Image, ImageDraw
    found = [(s, folder/f"{s['name']}.jpg") for s in shots if (folder/f"{s['name']}.jpg").exists()]
    high = wide*HEIGHT//WIDTH
    page = Image.new('RGB', (columns*(wide+4)-4, -(-len(found)//columns)*(high+22)), 'white')
    draw = ImageDraw.Draw(page)
    for i, (shot, file) in enumerate(found):
        x, y = i % columns*(wide+4), i//columns*(high+22)
        page.paste(Image.open(file).convert('RGB').resize((wide, high)), (x, y+20))
        draw.text((x+4, y+2), f"{shot['name']}  {shot['label']}", fill='black', font_size=14)
    page.save(to, quality=88)


if __name__ == '__main__':
    main()
