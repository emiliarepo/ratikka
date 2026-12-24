"""Write the city as a small model for Blender: houses with heights, the lines, and a picture of sea and parks. `miniature.py CITY OUT`.

OUT gets `city.json` and `ground.png`, which holds sea in red, parks in green and large streets in blue."""
import gzip, json, sys
from math import hypot
from pathlib import Path
from PIL import Image, ImageChops, ImageDraw

city, out = Path(sys.argv[1])/'city', Path(sys.argv[2])
WEST, EAST, NORTH, SOUTH, STEP, TILE = -11000, 11000, -10000, 5000, 2.5, 192
read = lambda name: json.loads(gzip.open(city/name).read())
inside = lambda x, z: WEST < x < EAST and NORTH < z < SOUTH


def track(flat):
    """The points of a shape that is stored as steps from one point to the next."""
    x, z, all_ = 0, 0, []
    for dx, dz in flat:
        x, z = x+dx, z+dz
        all_.append((x, z))
    return all_


def slim(ring, least):
    kept = [ring[0]]
    for p in ring[1:]:
        if hypot(p[0]-kept[-1][0], p[1]-kept[-1][1]) > least:
            kept.append(p)
    return [[round(x, 1), round(z, 1)] for x, z in kept]


chart = read('minimap.rc')
size = round((EAST-WEST)/STEP), round((SOUTH-NORTH)/STEP)
spot = lambda ring: [((x-WEST)/STEP, (z-NORTH)/STEP) for x, z in ring]
sea, park, street = (Image.new('1', size) for _ in range(3))
for ring in chart['sea']:
    # Islands are rings of their own inside the sea.
    piece = Image.new('1', size)
    ImageDraw.Draw(piece).polygon(spot(track(ring)), fill=1)
    sea = ImageChops.logical_xor(sea, piece)
for name, sheet in (('water', sea), ('green', park)):
    draw = ImageDraw.Draw(sheet)
    for _, ring, _ in chart['layers'][name]:
        if len(ring) > 2:
            draw.polygon(spot(track(ring)), fill=1)
draw = ImageDraw.Draw(street)
for name, wide in (('main', 5), ('street', 2)):
    for _, way, _ in chart['layers'][name]:
        draw.line(spot(track(way)), fill=1, width=wide)
Image.merge('RGB', [s.convert('L') for s in (sea, park, street)]).save(out/'ground.png')

houses, near = {}, (-5200, 6600, -6200, 2600)
for i in range(near[0]//TILE, near[1]//TILE+1):
    for k in range(near[2]//TILE, near[3]//TILE+1):
        file = city/f'tiles/{i}_{k}.rc'
        if file.exists():
            for b in json.loads(gzip.open(file).read())['buildings']:
                if b.get('rings') and b['top']-b['base'] > 3:
                    houses[b['id']] = [round(b['top']-b['base'], 1), [slim(r[0], 2) for r in b['rings']]]
rows = list(houses.values())
for _, ring, _ in chart['layers']['buildings']:
    ring = track(ring)
    x, z = ring[0]
    if inside(x, z) and not (near[0] < x < near[1] and near[2] < z < near[3]):
        rows.append([9, [slim(ring, 4)]])

lines = []


def line(kind, points):
    run = []
    for p in points+[None]:
        if p and inside(*p):
            run.append([round(p[0], 1), round(p[1], 1)])
        elif len(run) > 1:
            lines.append([kind, run])
            run = []


for key, r in read('paths.rc')['routes'].items():
    if key.endswith('-0') and 'points' in r:
        name = key[:-2]
        line('light' if name == '15' else 'tram' if name[0].isdigit() else 'train', [(p[0], p[2]) for p in r['points'][::12]])
metro = [read('trunk/metro.rc')['directions'][0]]
for name in ('kivenlahti', 'matinkyla', 'mellunmaki', 'vuosaari'):
    more = json.loads((city/f'{name}.json').read_text())
    metro.append((more.get('directions') or more['tracks'])[0])
for way in metro:
    line('metro', [(p[1], p[3]) for p in way['points'][::12]])
out.joinpath('city.json').write_text(json.dumps(dict(bounds=[WEST, EAST, NORTH, SOUTH], houses=rows, lines=lines)))
print(len(houses), 'houses with heights,', len(rows), 'in all,', len(lines), 'lines,', (out/'city.json').stat().st_size//1000, 'kB')
