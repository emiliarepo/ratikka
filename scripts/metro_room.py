"""Give the open Metro its own ground and decks in a stage.

The compiler lays the ground, the streets and the bridges before anybody knows the rails of the Metro. The survey
smears a road, a bank or the roof of a tunnel over the track beside it, and a mapped bridge gets its height from the
banks at its ends. So the trains drove through earth and paving. This pass takes away the ground that stands above
the ballast, with a bank up to the ground beside it, lifts a house of guessed height above the trains, puts a bridge
that carries only the Metro under its rails, and clears lamps and guard rails out of their way.
`train_room.py` lifts the bridges over the tracks, and the client opens the mouths of the tunnels.
`patch_metro.py` runs both on a copy of a finished city.

    python scripts/metro_room.py STAGE [TILE ...]
"""
from base64 import b64decode, b64encode
from collections import defaultdict
import hashlib
from itertools import groupby
import json
import os
from pathlib import Path
import sys

from affine import Affine
import numpy as np
from rasterio.features import rasterize
from scipy.spatial import cKDTree
import shapely as sh

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from compiler.crossings import grade  # noqa: E402
from compiler.edges import repaint  # noqa: E402
from compiler.geo import Feature, GEODATA  # noqa: E402
from compiler.layout import PAVE, SETT, SOIL, STONE, TRAM  # noqa: E402
from compiler.regional_ground import reseat  # noqa: E402
from compiler.regional_rail import above  # noqa: E402
from compiler.vallila import span  # noqa: E402
from scripts.city_release_v3 import marker  # noqa: E402
from scripts.compact_tiles import planes, unpack_heights  # noqa: E402
from scripts.ramp_ground import mapped  # noqa: E402
from scripts.retaining_walls import packed, read, write  # noqa: E402

T = 192
FILES = 'trunk/metro.rc', 'vuosaari.json', 'mellunmaki.json'
STEP = .5     # Metres between two points of a track
BALLAST = .2  # Ground higher than this far below the rails covers the top of the ballast
BED = .35     # and goes down to here
HALF = 2.4    # Half the width of the bed
BANK = .8     # A cutting climbs this much a metre
DEEP = 4.2    # Higher ground above an open track is the roof of a station
DECK = .3     # The deck of a Metro bridge lies this far below the rails, under the ballast that the client draws
LEVEL = 3.    # A deck this near the rails carries them. Any other one passes above or below
WET = -160
SUNK = 1.     # Ground deeper than this below the rails is not their bed
LAND = 1.5    # The ground of a bridge end reaches this far around the deck
SIDE, BESIDE = 1.9, 2.4  # A lamp nearer than this to the middle of a track moves this far from it
HIGH = 3.6    # Metres from the rails to the roof of a train
HALL = 4.4    # Metres from the rails to a house that stands over them
# Houses of the open data that a station model of the client stands for. Some models check their walls.
STATIONS = {
    'b743328', 'bw15802301', 'bw52084398', 'b755883', 'bw1362626478', 'bw1362626479',    # Herttoniemi to Itäkeskus
    'bw22731698', 'bw144174848', 'bw8041412', 'bw8041406', 'bw1254942148', 'bw1254942149', 'bw31731342', 'bw560036089',
    'bw34843869', 'bw907718649', 'bw907718650', 'bw368141384', 'bw95716749', 'bw35739018', 'bw35739016',
}


def lines(city):
    """Both directions of every part of the Metro that the stage holds."""
    for name in FILES:
        path = Path(city)/name
        if path.exists():
            yield from (read(path) if path.suffix == '.rc' else json.loads(path.read_bytes()))['directions']


def pieces(city, kinds=('open', 'bridge')):
    """Every stretch of the Metro of these kinds, as points (x, y, z) half a metre apart."""
    out = []
    for row in lines(city):
        p = np.asarray(row['points'], float)
        for part in row['corridorSections']:
            if part['kind'] in kinds:
                s = np.linspace(part['fromS'], part['toS'], max(2, int(np.ceil((part['toS']-part['fromS'])/STEP))+1))
                out.append(np.column_stack([np.interp(s, p[:, 0], p[:, n]) for n in (1, 2, 3)]))
    return out


def tracks(city, kinds=('open', 'bridge')):
    return np.concatenate([np.zeros((0, 3)), *pieces(city, kinds)])


def cut(i, k, before, rail, tree, roofed, held=None, paved=None):
    """The heights of a tile in centimetres with the track open.

    `roofed` has the points of the tunnels, whose hill stays. `held` marks points that a neighbour shares and keeps,
    and `paved` those that people and cars need. Only the bed itself opens there, without a bank."""
    z, x = np.mgrid[k*T:k*T+T+1, i*T:i*T+T+1]
    distance, near = tree.query(np.stack((x, z), axis=-1), distance_upper_bound=HALF+DEEP/BANK)
    found = np.isfinite(distance) & (before != WET)
    found[found] = distance[found] <= roofed.query(np.column_stack((x[found], z[found])))[0]
    if held is not None:
        found &= ~held
    if paved is not None:
        found &= ~paved | (distance <= HALF)
    level = np.full(before.shape, np.inf)
    y = rail[near[found], 1]-BALLAST
    # The side of a track lies as low as the nearest track, which can be the higher one of two.
    level[found] = np.where(before[found]/100-y < DEEP, y+np.maximum(distance[found]-HALF, 0)*BANK, np.inf)
    dug = np.where(np.isfinite(level), level-(BED-BALLAST), 0)
    return np.where(level*100 < before, np.rint(dug*100), before).astype('<i2')


def kept(i, k, ways, half, decks):
    """Points of a tile that lie on a street or a path on the ground, or at the end of a bridge."""
    area = sh.box(i*T, k*T, i*T+T, k*T+T)
    shapes = [ways.geometries[n].buffer(half[n]+1, cap_style='flat') for n in ways.query(area.buffer(half.max(initial=0)+1))]
    shapes += [decks.geometries[n] for n in decks.query(area)]
    shapes = [s for s in shapes if not s.is_empty]
    if not shapes:
        return np.zeros((T+1, T+1), bool)
    return rasterize(shapes, out_shape=(T+1, T+1), transform=Affine.translation(i*T-.5, k*T-.5), fill=0, default_value=1, dtype='u1') > 0


def aside(props, rail, tree):
    """Move the lamps that stand in a track beside it. Returns how many did."""
    count = 0
    for p in props:
        if p[0] != 'light':
            continue
        distance, near = tree.query((p[1], p[3]))
        x, y, z = rail[near]
        if distance < SIDE and -LEVEL < p[2]-y < HIGH:
            away = np.array((p[1]-x, p[3]-z))/max(distance, .01)
            p[1], p[3] = (round(float(v), 2) for v in (x, z)+away*BESIDE)
            count += 1
    return count


def apart(i, k, heights, barriers, tree, rail):
    """Guard rails without the pieces that a train would hit where they run down into a cutting."""
    out = []
    for row in barriers:
        p = np.cumsum(np.reshape(row[2], (-1, 2)), axis=0)
        if len(row) > 3:  # On a bridge
            out.append(row)
            continue
        spots = p[:-1, None]+(p[1:]-p[:-1])[:, None]*np.linspace(0, 1, 9)[:, None]
        spots = spots.reshape(-1, 2)/100
        distance, near = tree.query(spots+(i*T, k*T))
        gap = bilinear(heights, spots)-rail[near, 1]
        hit = ((distance < SIDE) & (gap > -row[1]/100) & (gap < HIGH)).reshape(-1, 9).any(axis=1)
        if not hit.any():
            out.append(row)
            continue
        for free, n in groupby(range(len(hit)), lambda n: not hit[n]):
            if free:
                n = list(n)
                q = p[n[0]:n[-1]+2]
                out.append([*row[:2], np.vstack([q[:1], np.diff(q, axis=0)]).ravel().tolist()])
    return out


def bilinear(heights, points):
    x, z = np.clip(np.asarray(points, float), 0, T).T
    a, b = np.minimum(x, T-1).astype(int), np.minimum(z, T-1).astype(int)
    u, v = x-a, z-b
    return heights[b, a]*(1-u)*(1-v)+heights[b, a+1]*u*(1-v)+heights[b+1, a]*(1-u)*v+heights[b+1, a+1]*u*v


def painted(i, k, ground, factor, before, after, paved, rail, tree):
    """The surfaces of a tile with the soil of a railway on the bed and its banks, where the city's register has paving."""
    n = int(round(len(ground)**.5))
    out = ground.reshape(n, n).copy()
    at = np.clip((np.arange(n)-.5)/factor, 0, T)
    spots = np.stack(np.meshgrid(at, at), axis=-1).reshape(-1, 2)
    distance, near = tree.query(spots+(i*T, k*T), distance_upper_bound=HALF+.5)
    bed = np.isfinite(distance)
    # A square below a viaduct keeps its paving.
    bed[bed] = bilinear(after/100., spots[bed]) > rail[near[bed], 1]-SUNK
    dug = bilinear((before != after) & ~paved, spots) > .5
    out[(bed | dug).reshape(n, n) & np.isin(out, (PAVE, STONE, SETT))] = SOIL
    return out


def borders(i, k, keep):
    """Points of a tile that also belong to a tile in `keep`."""
    held = np.zeros((T+1, T+1), bool)
    for a in (-1, 0, 1):
        for b in (-1, 0, 1):
            if (a or b) and (i+a, k+b) in keep:
                held[{-1: 0, 0: slice(None), 1: T}[b], {-1: 0, 0: slice(None), 1: T}[a]] = True
    return held


def under(deck, rail):
    """The deck of a Metro bridge below the rails that it carries, or None when it lies there already."""
    shape = sh.Polygon(deck['outline']).buffer(0)
    on = rail[sh.contains_xy(shape, rail[:, 0], rail[:, 2])]
    if len(on) < 2:
        return None
    old = np.asarray(deck['axis'], float)
    gap = grade(old, on[:, ::2])-on[:, 1]
    if np.abs(gap).max() > LEVEL or gap.max() <= -DECK+.05:
        return None
    s = np.clip(((on[:, ::2]-old[:2])@old[2:4])/old[4], 0, 1)
    # Straight between its ends, and at every rail deep enough.
    slope, start = np.polyfit(s, on[:, 1], 1)
    start += (on[:, 1]-(start+slope*s)).min()-DECK
    axis = [*deck['axis'][:5], round(float(start), 3), round(float(start+slope), 3), 0.]

    def at(x, z):
        return round(float(grade(np.asarray(axis, float), np.array([[x, z]]))[0]), 3)
    out = dict(deck, axis=axis, rim=[[p[0], at(p[0], p[2]), *p[2:]] for p in deck['rim']])
    out['faces'] = [[*f[:2], [v if n % 3 != 1 else at(f[2][n-1], f[2][n+1]) for n, v in enumerate(f[2])]] for f in deck['faces']]
    return out


def missing_decks(city, crossings):
    """The branches and the original Kulosaari bridge have their own structures in the client."""
    trunk = city/'trunk/metro.rc'
    if not trunk.exists():
        return
    # entranceDeck in the Siilitie station model carries these two ways over its doors.
    carried = {'w6268482', 'w35696427'}
    carried.update(way for deck in crossings for way in deck.get('members') or ())
    for row in read(trunk)['directions']:
        p = np.asarray(row['points'], float)
        for part in row['corridorSections']:
            if part['kind'] != 'bridge':
                continue
            way = f"w{part['way']}"
            a, b = part['fromS'], part['toS']
            if way in carried or row['bridge'][0] <= (a+b)/2 <= row['bridge'][1]:
                continue
            s = np.r_[a, p[(p[:, 0] > a) & (p[:, 0] < b), 0], b]
            xy = np.column_stack([np.interp(s, p[:, 0], p[:, n]) for n in (1, 3)])
            y = np.interp(s, p[:, 0], p[:, 2])-DECK
            line = sh.LineString(xy)
            # Leave 40 cm outside the 1.57 m ballast shoulder for the railing.
            slab = line.simplify(.02).buffer(1.97, cap_style='flat', join_style='mitre')
            distance = np.r_[0., np.linalg.norm(np.diff(xy, axis=0), axis=1).cumsum()]

            def height(points):
                return np.interp(sh.line_locate_point(line, sh.points(points)), distance, y)

            delta = xy[-1]-xy[0]
            length = np.linalg.norm(delta)
            axis = [*xy[0], *(delta/length), length, y[0], y[-1], 0.]
            yield span('metro-'+way, '', slab, axis, .9, [(TRAM, way, slab)],
                       [Feature(way, line, {})], True, height).p
            carried.add(way)


def apply(stage, names=None, keep=(), source=GEODATA/'osm/features.jsonl'):
    """Write the changed tiles and decks into a stage.

    Returns the lowered points of each tile, the houses that went up and the decks fitted under the tracks."""
    stage = Path(stage)
    city, rail = stage/'city', tracks(stage/'city')
    release = json.loads((stage/'release.json').read_bytes())
    if not len(rail):
        return {}, [], []

    def put(name, data):
        write(city/name, data)
        release['files'][name] = hashlib.sha256(data).hexdigest()
    tree, reach = cKDTree(rail[:, ::2]), HALF+DEEP/BANK
    roofed = cKDTree(tracks(city, ('covered',))[:, ::2])
    corners = rail[:, None, ::2]+np.array([(a, b) for a in (-reach, reach) for b in (-reach, reach)])
    found = {(int(i), int(k)) for i, k in np.unique((corners//T).reshape(-1, 2), axis=0)}-set(keep)
    if names is not None:
        found &= {tuple(map(int, n.split('_'))) for n in names}
    lowered, raised = defaultdict(int), []
    paths = read(city/'paths.rc')
    own = {f"w{part['way']}" for row in lines(city) for part in row['corridorSections'] if part.get('way')}
    (ways, half, _, _), _ = mapped(source)
    mine = [d for d in paths['crossings'] if set(d.get('members') or ('',)) <= own]
    decks = sh.STRtree([sh.Polygon(d['outline']).buffer(LAND) for d in paths['crossings'] if len(d.get('outline') or ()) > 2 and d not in mine])
    rails = pieces(city)
    for i, k in sorted(found):
        name = f'tiles/{i}_{k}.rc'
        if not (city/name).exists():
            continue
        tile = read(city/name)
        before = unpack_heights(tile['hPlanes'])
        paved = kept(i, k, ways, half, decks)
        after = cut(i, k, before, rail, tree, roofed, borders(i, k, keep), paved)
        paint = np.frombuffer(b64decode(tile['ground']), 'u1')
        soil = painted(i, k, paint, tile['factor'], before, after, paved, rail, tree)
        houses = above(tile, i, k, rails, STATIONS, HALL)
        raised += houses
        reseat(i, k, before/100., after/100., tile['plants'], tile['props'])
        lamps = aside(tile['props'], rail, tree)
        fenced = apart(i, k, after/100., tile.get('barriers', []), tree, rail)
        if (np.array_equal(before, after) and np.array_equal(paint, soil.ravel()) and not houses and not lamps and
                fenced == tile.get('barriers', [])):
            continue
        lowered[f'{i}_{k}'] = int((before != after).sum())
        tile['hPlanes'] = planes(b64encode(after.tobytes()).decode())
        if not np.array_equal(paint, soil.ravel()):
            repaint(tile, soil)
        if fenced:
            tile['barriers'] = fenced
        else:
            tile.pop('barriers', None)
        put(name, packed(tile))
    # A fitted mesh already follows the vertical profile. Flattening it onto the axis would leave gaps.
    lower = {deck['way']: new for deck in mine if not deck['way'].startswith('metro-') and (new := under(deck, rail))}
    added = list(missing_decks(city, paths['crossings']))
    if lower or added:
        paths['crossings'] = [lower.get(d['way'], d) for d in paths['crossings']]+added
        put('paths.rc', packed(paths))
    part = stage/'release.part'
    part.write_bytes(marker(release['files']))
    os.replace(part, stage/'release.json')
    return dict(lowered), sorted(raised), sorted([*lower, *(d['way'] for d in added)])


if __name__ == '__main__':
    print(*apply(sys.argv[1], sys.argv[2:] or None), sep='\n')
