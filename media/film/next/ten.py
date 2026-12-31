"""Stills of the next trailer: the shot list, and the lists that qa/studio.py takes.

.venv/bin/python media/film/next/ten.py CITY check [NAME...]              what stands in the way of a camera
.venv/bin/python media/film/next/ten.py CITY hand TOPIC COMMIT THREAD [NAME...]     hand cameras to the studio
`3.` as a name stands for every shot of part 3. Shots that need a moment of a ride go through stills.py.
.venv/bin/python media/film/next/ten.py CITY sheet FOLDER SHEET.jpg [NAME...]       one sheet with small labels
"""
import argparse
import json
from math import hypot
from pathlib import Path
import subprocess
import sys

HERE = Path(__file__).resolve().parent
sys.path[:0] = [str(HERE), str(HERE.parent/'trailer'), str(HERE.parents[2])]
import match_cut  # noqa: E402
import shots as kit  # noqa: E402
from qa.immersion import SCENES, fly  # noqa: E402
from qa.ride import RIDES, drive, glide, walk  # noqa: E402

WIDTH, HEIGHT = 960, 540


def tram(name, label, key, s, hour, weather='clear', season='summer', kind=None, sky=None, **match):
    """A hit of the countdown. Its camera comes from match_cut.py."""
    return dict(name=name, label=label, key=key, at=s, hour=hour, weather=weather, season=season, kind=kind, match=match, more=sky or {})


COUNT = [
    tram('n10a', '10 June noon, Parliament', '10-0', 1804, 12.5, side=-19),
    tram('n10b', '10 June noon, St John', '10-0', 560, 12.5),
    tram('n9a', '9 rain at night, Kallio church', '9-1', 4960, 22.8, 'rain', 'autumn', 'valmet'),
    tram('n9b', '9 rain at night, Central', '9-0', 3580, 22.8, 'rain', 'autumn', 'valmet'),
    tram('n8a', '8 October, Botanical garden', '8-0', 760, 15.5, 'clear', 'autumn'),
    tram('n8b', '8 October, Linnanmäki', '8-1', 4500, 15.5, 'clear', 'autumn'),
    tram('n7a', '7 morning fog, Cathedral', '7-0', 4108, 8.6, 'mist', 'autumn', 'valmet', side=-19),
    tram('n7b', '7 morning fog, Cathedral', '7-1', 7408, 8.6, 'mist', 'autumn', 'valmet', side=28),
    tram('n6a', '6 evening sun, Eiranranta', '6-0', 140, 21.2),
    tram('n6b', '6 evening sun, Pitkäsilta', '6-0', 3800, 21.2),
    tram('n5a', '5 grey rain, Uspenski', '5-0', 4900, 13, 'rain', 'autumn', side=-19),
    tram('n5b', '5 grey rain, Crusell bridge', '5-0', 980, 13, 'rain', 'autumn'),
    tram('n4a', '4 white night, Uspenski', '4-1', 7204, 22.7, 'clouds'),
    tram('n4b', '4 white night, Munkkiniemi', '4-1', 760, 22.7, 'clouds'),
    tram('n3a', '3 violet dusk, Kallio church', '3-1', 4216, 19.2, 'clear', 'autumn', 'valmet'),
    tram('n3b', '3 violet dusk, Kaivopuisto', '3-0', 420, 19.2, 'clear', 'autumn', 'valmet'),
    tram('n2a', '2 heavy snow, Cathedral', '2-1', 5380, 12.5, 'snow', 'winter', side=-19),
    tram('n2b', '2 heavy snow, Kauppatori', '2-0', 840, 12.5, 'snow', 'winter'),
    tram('n1a', '1 blue January night, Parliament', '1-0', 2716, 17.0, 'clear', 'winter', 'valmet', side=-19),
    tram('n1b', '1 blue January night, Käpylä', '1-0', 9420, 17.0, 'clear', 'winter', 'valmet'),
]


def moment(name, label, ride, take, **more):
    """One second of a ride of qa/ride.py."""
    return dict(name=name, label=label, ride={**ride, **more}, take=take)


def still(name, label, view, **more):
    return dict(name=name, label=label, view={**view, **more})


def recorded(name, label, shot, take):
    """One beat of a shot of the recorder."""
    return dict(name=name, label=label, shot=shot, take=take)


GREAT = dict(frost=True, aloft={'lights': 1, 'age': 150})
SOON = lambda t: (24+t/3600) % 24  # Seconds from midnight to an hour.
STATION = dict(key='12-0', at=245)
PARTS = [
    # 1 Wet stones
    moment('1a', 'Wet setts, headlamps come', RIDES['hero'], 2.5),
    moment('1b', 'The tram stops beside us', RIDES['hero'], 9),
    still('1c', 'Doors open, warm light', SCENES['hero-doors']),
    # 2 Drive, ride, walk, cycle
    moment('2a', 'Drive: the lime avenue in Munkkiniemi, June', RIDES['row-cab'], 6),
    moment('2b', 'Drive: up the long bridge', drive('12-0', 3450, 15.5, 'clouds', speed=12), 4),
    moment('2c', 'Ride: Helsinginkatu, new cars', drive('8-0', 1760, 17.6, view='saloon', speed=8, stock='valmet'), 5),
    moment('2d', 'Ride: Sörnäinen, new cars', drive('6-1', 2900, 17.6, view='saloon', speed=8, stock='x34'), 5),
    still('2e', 'Walk: Senate Square, evening', SCENES['cathedral-noon'], hour=20),
    moment('2f', 'Walk: old fronts, Katajanokka', glide('4-1', 7350, 6, 20.2, 'clear', 'summer', 8, [(0, (7440, 5, 1.7), (7380, 1, 3.5), 58), (8, (7436, 5, 1.7), (7376, 1, 3.5), 58)]), 4),
    moment('2g', 'Walk: Helsinginkatu, morning', walk([700, -1962], [640, -1950], 7.2), 4),
    still('2h', 'Cycle: the shore at Kaivopuisto', fly([445, 1.7, 1728], [400, 1, 1800], 62, 20.6, 'clouds')),
    still('2i', 'Cycle: Töölönlahti', fly([-512, 2.6, -1029], [-484, 1.6, -1043], 62, 19.6, key='6-0', at=120)),
    # 3 Weather
    moment('3a', 'Gust front in the avenue', RIDES['storm-gust'], 5),
    moment('3b', 'The wall of rain from the cab', RIDES['storm-wall'], 4),
    moment('3c', 'Shop light on wet setts', walk([107.2, -266.4], [94, -240], 21.2, 'rain', 'autumn', still=True), 5),
    moment('3d', 'Kaivokatu, rain at night', glide('9-0', 3560, 6, 21.2, 'rain', 'autumn', 8, [(0, (3610, 4, 1.5), (3570, 0, 2), 50), (8, (3612, 4, 1.5), (3590, 0, 2), 50)], stock='x34'), 4),
    moment('3e', 'Rain down the window', RIDES['saloon-rain'], 6),
    moment('3f', 'The cloud over the sea', glide('12-0', 3500, 10, 18.7, 'clear', 'summer', 10, [(0, (3560, 30, 12), (3680, -10, 14), 60), (10, (3560, 30, 12), (3700, -10, 14), 60)], storm=190), 6),
    moment('3g', 'Rainbow from the bridge', RIDES['storm-bow'], 4),
    moment('3h', 'Rainbow over the bridge', glide('12-0', 3680, 10, 18.7, 'clear', 'summer', 10, [(0, (3640, 36, 2), (3760, 0, 12), 62), (10, (3640, 36, 2), (3780, 0, 12), 62)], storm=412, wet=1), 5),
    # 4 Inside
    still('4a', 'Helsinki Central, entrance hall', fly([-247.79, 6.4, -104.42], [-249.36, 8, -134.48], 72, 13, **STATION)),
    still('4b', 'The long hall', fly([-217.9, 5.8, -145.73], [-282.3, 6.6, -142.18], 66, 13, **STATION)),
    still('4c', 'The shopping passage', fly([-297.26, 5.85, -175.55], [-299.17, 5.6, -220.01], 68, 13, **STATION)),
    still('4d', 'The tunnel under the tracks', fly([-296.28, 2.01, -295.26], [-286.54, 1.6, -319.8], 62, 13, 'clear', 'winter', **STATION)),
    *[recorded(name, stop, kit.station('p-'+name, 2, stop, eye, look, hide=['water']), 1) for name, stop, eye, look in [
        ('4e', 'Helsingin yliopisto', [[0, 26, -5.4, 3], [2, 20, -5.4, 3]], [[0, -20, -4, 3.4], [2, -26, -4, 3.4]]),
        ('4f', 'Keilaniemi', [[0, 30, -8, 4.2], [2, 24, -8, 4.2]], [[0, -20, -6, 5.4], [2, -26, -6, 5.4]]),
        ('4g', 'Soukka', [[0, 30, -8, 4.2], [2, 24, -8, 4.2]], [[0, -20, -6, 5.4], [2, -26, -6, 5.4]]),
        ('4h', 'Rastila', [[0, 24, -4.4, 2.8], [2, 18, -4.4, 2.8]], [[0, -20, -3, 3], [2, -26, -3, 3]])]],
    # 5 October
    moment('5a', 'The avenue in gold', RIDES['row-october'], 7),
    moment('5b', 'The avenue from the cab', drive('4-1', 760, 14.5, 'clear', 'autumn', speed=10), 6),
    moment('5c', 'The sea from a seat', drive('12-0', 3500, 16.2, 'clouds', 'autumn', 'saloon', speed=12), 5),
    moment('5d', 'The pub tram in a snowstorm', glide('2-0', 1120, 5, 14, 'overcast', 'winter', 10, [(0, (1164, 4.4, 1.6), (1130, 0, 1.9), 46), (10, (1172, 4.4, 1.6), (1150, 0, 1.9), 46)], stock='sparakoff', blizzard=220), 5),
    moment('5e', 'The pub tram in a snowstorm, Kauppatori', glide('2-0', 800, 5, 14, 'overcast', 'winter', 10, [(0, (846, -4.6, 1.6), (810, 0, 1.9), 46), (10, (850, -4.6, 1.6), (825, 0, 1.9), 46)], stock='sparakoff', blizzard=220), 5),
    # 6 Winter
    moment('6a', 'First flakes', walk([-1070, -1392], [-1052, -1330], 14, 'overcast', 'winter', still=True, blizzard=45), 5),
    moment('6b', 'Blizzard from the cab', RIDES['blizzard-cab-220'], 5),
    moment('6c', 'A tram through the storm', glide('12-1', 1370, 10, 14, 'overcast', 'winter', 8, [(0, (1428, 9.3, 1.7), (1396, 0, 1.2), 46), (4.6, (1428, 9.3, 1.7), (1424, .8, 1.2), 56), (8, (1428, 9.3, 1.7), (1450, .5, 1.2), 56)], blizzard=340), 3.6),
    still('6d', 'January noon', SCENES['corner-winter']),
    moment('6e', 'January noon, Helsinginkatu', walk([700, -1962], [640, -1950], 12.2, season='winter'), 4),
    moment('6f', 'Frost on the window', drive('12-0', 3300, 10.2, 'clear', 'winter', 'saloon', speed=8, frost=True), 5),
    moment('6g', 'Breath at dawn', glide('12-0', 240, 7, 9.1, 'clear', 'winter', 12, [(0, (291, 6.4, 1.65), (300, 2.6, 1.5), 40), (12, (291, 6.4, 1.65), (300, 2.6, 1.5), 40)], frost=True), 6),
    # 7 Hush
    moment('7a-hush', 'Northern lights over the bridge', RIDES['lights-bridge'], 9),
    moment('7b-hush', 'Northern lights from the cab', drive('12-0', 3600, 23.7, 'clear', 'winter', speed=10, **GREAT), 4),
    still('7c-hush', 'The town under snow, 23:59', SCENES['roofs'], hour=23.985, season='winter'),
    # 9 Midnight
    moment('9a-fire', 'Bridge, the first wall', RIDES['midnight-bridge'], 14),
    moment('9b-fire', 'Bridge, in the gold', RIDES['midnight-crown'], 16.5),
    moment('9c-fire', 'Snowy street, people from behind', RIDES['midnight-people'], 5),
    still('9d-fire', 'Above the roofs', SCENES['roofs'], hour=SOON(24), season='winter', midnight=True),
    moment('9e-fire', 'The gold in the water', glide('12-1', 3300, 9, SOON(50), 'clear', 'winter', 16, [(0, (3420, 60, -12), (3600, 0, 24), 66), (16, (3420, 60, -12), (3600, 0, 24), 66)], midnight=True), 12.5),
]
# The gold from 56 s after midnight on, from three distances: which of them stays under the flash limit?
FILMS = [dict(name=name, label=label, film=True, take=0, ride=ride) for name, label, ride in [
    ('gold-near', 'Cab, end of the bridge towards the town', drive('12-1', 4000, SOON(56), 'clear', 'winter', seconds=8, speed=9, midnight=True)),
    ('gold-middle', 'Cab, middle of the bridge', drive('12-1', 3380, SOON(56), 'clear', 'winter', seconds=8, speed=9, midnight=True)),
    ('gold-far', 'Cab, before the bridge', drive('12-1', 2900, SOON(56), 'clear', 'winter', seconds=8, speed=9, midnight=True)),
]]
SHOTS = COUNT+PARTS+FILMS
CITY = None


def pick(names):
    """Shots by name, or by the number of their part with a dot, such as `3.`."""
    return [s for s in SHOTS if not names or s['name'] in names or s in PARTS and s['name'][0]+'.' in names]


def view(city, shot):
    """What fly() or ride() in qa/immersion.py would give."""
    if 'match' not in shot:
        return shot.get('view', {})
    line, kind = shot['key'].split('-')[0], shot['kind']
    kind = kind or ('x54' if line in match_cut.LONG else 'x34')
    seen = match_cut.camera(city, shot['key'], shot['at'], kind, **shot['match'])
    return dict(seen, hour=shot['hour'], weather=shot['weather'], season=shot['season'], key=shot['key'], at=shot['at'], stock=kind, speed=0, **shot['more'])


def beside(city, key, s, right, up):
    """A place by its metres along a line, right of the track and above the rails."""
    a, b, p = city.rail(key, s-.5), city.rail(key, s+.5), city.rail(key, s)
    n = hypot(b[0]-a[0], b[2]-a[2])
    return p[0]-(b[2]-a[2])/n*right, p[1]+up, p[2]+(b[0]-a[0])/n*right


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
    for _, (along, right, up), *_ in shot.get('ride', {}).get('path') or ():
        x, y, z = beside(city, shot['ride']['key'], along, right, up)
        if city.inside(x, z, y):
            out.append(f'inside a house at {along} m')
        out += [f'{kind} {hypot(a-x, b-z):.1f} m from the eye' for kind, a, b in around(city, x, z) if hypot(a-x, b-z) < (2.5 if kind == 'tree' else .7)]
    if not v.get('eye'):
        return out
    x, y, z = v['eye']
    if y > 2 and city.inside(x, z, y) or y < 2 and city.inside(x, z, 12):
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
    shots = pick(names)
    if args.what == 'check':
        for shot in shots:
            print(shot['name'], '; '.join(in_the_way(city, shot)) or 'free')
    elif args.what == 'hand':
        topic, commit, thread = own
        home = Path(subprocess.check_output(['git', 'rev-parse', '--path-format=absolute', '--git-common-dir'], text=True).strip()).parent
        data = dict(topic=topic, commit=commit, thread=thread, by='00:00', compare=False, look='Stills of the storyboard. Ultra.',
                    films=[dict(name=topic, script=str(HERE/'stills.py'), args=' '.join(['STAGE OUT WEB', *(s['name'] for s in shots if 'match' not in s)]), seconds=0)] if any('match' not in s for s in shots) else [],
                    views=[dict(name=s['name'], levels=[5], width=WIDTH, height=HEIGHT, view=view(city, s)) for s in shots if 'match' in s])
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
