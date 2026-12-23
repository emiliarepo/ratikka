"""Heights against the survey, the structure of the map, and shapes that look wrong."""
from base64 import b64decode
import gzip
import json
import os
from pathlib import Path
import tempfile

import numpy as np
from PIL import Image, ImageDraw
from scipy.ndimage import binary_dilation, find_objects, label
from scipy.spatial import cKDTree
import shapely as sh

from compiler.facades import RENDER_EXCLUDED
from qa import bake_faults, ground_scan as gs, path_walk
from . import ways
from .probe import finding

T = 192
WATER = 255
EDGES = np.array([.1, .25, .5, 1., 1.5, 3.])    # Metres away from the survey, for the distribution
STREET = np.isin(np.arange(256), (7, 11, 18, 22, 23))
PAVED = gs.PAVED
# Counted, but never more than minor: a slope or a slanted wall may be real.
RULES = {
    'leaning walls': ('leaning wall', 'looks', 'm²'), 'steep soft ground': ('steep soft ground', 'looks', 'm²'),
    'kerb teeth': ('kerb with teeth', 'looks', 'cells'), 'broken bands': ('broken band of paving', 'looks', 'pieces'),
    'lawn scraps': ('scrap of paving in a lawn', 'looks', 'm²'), 'empty grates': ('tree grate without a tree', 'looks', 'm²'),
}
_job = {}


def patches(mask, least):
    """Slices and cells of every patch of at least so many cells."""
    marks, count = label(mask, np.ones((3, 3)))
    sizes = np.bincount(marks.ravel(), minlength=count+1)
    for number, spot in enumerate(find_objects(marks), 1):
        if sizes[number] >= least:
            yield spot, marks[spot] == number, int(sizes[number])


def cover(shapes, size=T):
    """Raster of polygons given in local metres."""
    image = Image.new('1', (size, size))
    draw = ImageDraw.Draw(image)
    for ring in shapes:
        if len(ring) > 2:
            draw.polygon([tuple(p) for p in ring], fill=1)
    return np.asarray(image)


def against(h, g, x0, z0, hidden):
    """Difference from the survey in metres, and patches where it is large."""
    target = _job['survey'].window(x0, z0, (T, T))
    near = _job['apart'].query(sh.box(x0, z0, x0+T, z0+T))
    shapes = [np.asarray(q.exterior.coords)-(x0, z0) for n in near for q in sh.get_parts(_job['apart'].geometries[n])
              if q.geom_type == 'Polygon']
    known = np.isfinite(target) & ~hidden & (g != WATER) & (h[:T, :T] > .3) & (target > .3) & ~cover(shapes)
    off = np.where(known, h[:T, :T]-np.nan_to_num(target), 0)
    size, table = np.abs(off), {}
    for name, own in (('streets and paths', PAVED[g]), ('soft ground', gs.SOIL[g])):
        table[name] = np.bincount(np.searchsorted(EDGES, size[known & own]), minlength=len(EDGES)+1)
    out = []
    for sign, word in ((1, 'above'), (-1, 'below')):
        # The survey is a metre or two coarse, so the edge of a wall is no error. A patch two cells deep is.
        for spot, own, area in patches(sign*off > 1.5, 25):
            deep = own & (sign*off[spot] > 1.5)
            if not (deep[:-2, :-2] & deep[2:, 2:] & deep[1:-1, 1:-1]).any():
                continue
            z, x = np.unravel_index(np.argmax(np.where(own, size[spot], 0)), own.shape)
            z, x = z+spot[0].start, x+spot[1].start
            worst, paved = float(size[z, x]), PAVED[g[spot][own]].mean() > .3
            typical = float(np.median(size[spot][own]))
            out.append(finding('height', f"{'street' if paved else 'ground'} far {word} the survey",
                               'severe' if paved and typical > 3 else 'medium' if paved or typical > 3 else 'minor',
                               x+x0, z+z0, worst, 'm', f'{area} m²', h[z, x]))
    return table, out


def wet(h, g, x0, z0):
    """Water that slopes, and water that stands above its shore."""
    own = g == WATER
    if not own.any():
        return
    q = np.stack((h[:-1, :-1], h[:-1, 1:], h[1:, :-1], h[1:, 1:]))
    inland = own & (q.min(axis=0) > .3)
    span = np.ptp(q, axis=0)
    for spot, mine, area in patches(inland & (span > .35) & (binary_dilation(own) & own), 12):
        z, x = np.unravel_index(np.argmax(np.where(mine, span[spot], 0)), mine.shape)
        z, x = z+spot[0].start, x+spot[1].start
        yield finding('structure', 'water lies on a slope', 'medium' if area > 60 else 'minor', x+x0, z+z0, span[z, x], 'm in 1 m', f'{area} m²', h[z, x])
    top = np.where(own & (q.max(axis=0) > .3), q.mean(axis=0), -9)
    for dz, dx in ((0, 3), (0, -3), (3, 0), (-3, 0)):
        land = np.roll(~own, (-dz, -dx), (0, 1)) & own
        drop = top-np.roll(h[:-1, :-1], (-dz, -dx), (0, 1))
        inside = np.zeros_like(own)
        inside[3:-3, 3:-3] = True
        for spot, mine, area in patches(land & inside & (drop > .6), 6):
            z, x = np.unravel_index(np.argmax(np.where(mine, drop[spot], 0)), mine.shape)
            z, x = z+spot[0].start, x+spot[1].start
            yield finding('structure', 'water stands above its shore', 'medium', x+x0, z+z0, drop[z, x], 'm', f'{area} m of shore', h[z, x])


def standing(t, ids, factor, x0, z0):
    """Trees and furniture on the paint of a street or in water."""
    def paint(x, z):
        i, k = int((x-x0)*factor)+1, int((z-z0)*factor)+1
        return ids[k, i] if 0 < i < ids.shape[1]-1 and 0 < k < ids.shape[0]-1 else 0
    rows = [('tree', p[0], p[1], p[2], p[-1]) for p in t['plants'] if p[3] > 1.5 and p[4] not in ('grass', 'flower', 'bush')]
    rows += [(p[0].replace('_', ' '), p[1], p[2], p[3], p[-1]) for p in t['props'] if p[0] in ('light', 'bin', 'seat', 'rack')]
    for kind, x, y, z, ident in rows:
        ground = paint(x, z)
        if ground == WATER:
            yield finding('looks', f'{kind} in water', 'medium', x, z, 1, '', str(ident), y)
        elif STREET[ground] and all(STREET[paint(x+a, z+b)] for a, b in ((.7, 0), (-.7, 0), (0, .7), (0, -.7))):
            yield finding('looks', f'{kind} standing in a street', 'medium', x, z, 1, '', str(ident), y)


def jagged(t):
    """Railings and walls that turn back and forth, or jump in height, within a metre or two."""
    for n, (_, flat, *guard) in enumerate(t.get('retaining') or ()):
        p = np.reshape(flat, (-1, 4))
        if len(p) < 4:
            continue
        d = np.diff(p[:, :2], axis=0)
        length = np.hypot(*d.T)
        turn = np.degrees(np.abs(np.angle(np.exp(1j*np.diff(np.arctan2(d[:, 1], d[:, 0]))))))
        short = np.minimum(length[1:], length[:-1]) < 1.6
        bends = np.flatnonzero((turn > 50) & short)
        # Two sharp bends within three points are a tooth. One is a corner.
        teeth = [a for a, b in zip(bends, bends[1:]) if b-a <= 2]
        if len(teeth) >= 2:
            x, z, _, top = p[teeth[0]+1]
            yield finding('looks', 'jagged railing' if guard else 'jagged wall', 'medium' if guard else 'minor', x, z, len(teeth), 'teeth', str(n), top)
        jump = np.abs(np.diff(p[:, 3]))
        high = np.flatnonzero((jump > .6) & (length < 1.2))
        if len(high):
            k = high[np.argmax(jump[high])]
            x, z, _, top = p[k]
            yield finding('looks', 'railing jumps in height' if guard else 'wall jumps in height', 'minor', x, z, jump[k], 'm', str(n), top)


def climbing(t):
    """Rails in the street, used by a line or not, that climb more than a tram could."""
    for name, rows in t.get('rails') or ():
        p = np.array([r[:3] for r in rows], float)
        along = np.r_[0, np.cumsum(np.hypot(*np.diff(p[:, [0, 2]], axis=0).T))]
        if along[-1] < 4:
            continue
        s = np.arange(0, along[-1], .5)
        y = np.interp(s, along, p[:, 1])
        grade = np.abs(y[6:]-y[:-6])/3*100
        n = int(np.argmax(grade)) if len(grade) else 0
        if len(grade) and grade[n] > 15:
            yield finding('height', 'rails climb a bank', 'severe' if grade[n] > 30 else 'medium', np.interp(s[n+3], along, p[:, 0]),
                          np.interp(s[n+3], along, p[:, 2]), grade[n], '%', name, y[n+3])


def buried(t, h, x0, z0):
    """Houses with most of their height below the ground around them."""
    for b in t['buildings']:
        ring = max((r[0] for r in b['rings'] if r), key=len, default=())
        p = np.asarray(ring)-(x0, z0) if len(ring) > 2 else np.zeros((0, 2))
        p = np.rint(p[((p >= 0) & (p <= T)).all(axis=1)]).astype(int)
        if b['kind'] == 'small' or b['id'] in RENDER_EXCLUDED or len(p) < 4 or b['top'] <= b['base']+2:
            continue
        y = float(np.median(h[p[:, 1], p[:, 0]]))
        share = (y-b['base'])/(b['top']-b['base'])
        if share > .5:
            yield finding('looks', 'house is buried', 'severe' if share > .8 else 'medium', p[:, 0].mean()+x0, p[:, 1].mean()+z0,
                          y-b['base'], 'm', f"{b['id']}, {100*share:.0f} % of its height", y)


def tile(job):
    """gs.tile() and every check that needs a single tile."""
    from scripts.compact_tiles import unpack_heights
    city, *rest = job
    key = job[-1]
    t = json.loads(gzip.decompress((city/f'tiles/{key}.rc').read_bytes()))
    heights = unpack_heights(t['hPlanes'])
    base = gs.unpack(t, *rest, h=heights)
    i, k = map(int, key.split('_'))
    if (i, k) not in _job['area']:
        return *base, None
    x0, z0, f = i*T, k*T, t['factor']
    ids = np.frombuffer(b64decode(t['ground']), 'u1').reshape(f*T+2, f*T+2)
    g, h = ids[1+f//2:-1:f, 1+f//2:-1:f], heights/100.
    rings = [np.asarray(part[0])-(x0, z0) for b in t['buildings'] for part in b['rings'] if part]
    hidden = binary_dilation(cover(rings), iterations=2)
    out = [*wet(h, g, x0, z0), *standing(t, ids, f, x0, z0), *jagged(t), *climbing(t)]
    out += buried(t, h, x0, z0)
    _, rows = bake_faults.found(t, i, k)
    for rule, x, z, size, name in rows:
        kind, group, unit = RULES[rule]
        out.append(finding(group, kind, 'minor', x, z, size, unit, name or ''))
    table = {}
    if _job['survey']:
        table, more = against(h, g, x0, z0, hidden)
        out += more
    return *base, (table, out)


def apart(source, decks):
    """Where the ground may differ from the survey: under and beside bridges, tunnels and tracks."""
    rows = [q.buffer(8) for q in decks]
    for _, tags, p in source:
        if any(tags.get(k) not in (None, 'no') for k in ('bridge', 'tunnel', 'covered', 'cutting', 'embankment')) or tags.get('layer', '0') != '0':
            rows.append(sh.LineString(p).buffer(10))
    return sh.STRtree(rows)


def in_lane(rows, streets, half):
    """Leaves out what stands on asphalt beside the lanes: yards, islands and the edge of a street."""
    tree = cKDTree(streets)
    for r in rows:
        if r['kind'].endswith('standing in a street'):
            near, n = tree.query((r['x'], r['z']))
            # Stations are four metres apart, so allow for one half way between two.
            if n == len(streets) or np.sqrt(max(0, near**2-1)) > half[n]-1:
                continue
        yield r


def city_wide(lat, paths, mapped, say, local):
    """The checks of qa.ground_scan and qa.path_walk that look over tile borders."""
    decks = gs.deck_shapes(paths)
    rows, owner, owners, bridges = gs.street_rows(mapped)
    keep = np.isfinite(lat.at(*rows[:, :2].T))
    rows, owner = rows[keep], owner[keep]
    ok, cross, grade, step = gs.flags(lat, rows, decks)
    table = {}
    kind = np.array([o[1] for o in owners])[owner]
    if (road := kind == 'road').any():
        yield from in_lane(local, rows[road, :2], rows[road, 4])
    for name in ('road', 'service road', 'cycle path', 'footway'):
        here = ok & (kind == name)
        if not here.any():
            continue
        table[name] = dict(km=round(here.sum()*gs.STEP/1000), crossFall=pct(cross[here]), grade=pct(grade[here]))
        for word, size, limit, high in (('tilts sideways', cross, 15, 30), ('is too steep', grade, 2*gs.GRADE[name], 3*gs.GRADE[name])):
            for n in runs(here & (size > limit), rows, owner, size):
                yield finding('height', f'{name} {word}', 'medium' if name in ('road', 'cycle path') and size[n] > high else 'minor', *rows[n, :2], size[n], '%', owners[owner[n]][0])
        for n in runs(here & (step > 1), rows, owner, step):
            yield finding('structure', f'{name} has a step at its edge', 'medium' if step[n] > 2 else 'minor', *rows[n, :2], step[n], 'm', owners[owner[n]][0])
    say('streets', table)
    lines = [(q.get('id') or 'main line', q['points']) for q in paths['rata']['lines'] if len(q['points']) > 1]
    lines += [(k, r['points']) for k, r in paths['routes'].items() if r.get('vehicle') != 'sm5' and 'points' in r]
    for x, z, over, name in thinned(gs.buried(lat, lines, decks), 25):
        yield finding('structure', 'ground lies over a track', 'severe' if over > .3 else 'minor', x, z, over, 'm', name)
    for x, z, sag, way, name, road in gs.missing_decks(lat, bridges, decks):
        if sag > 1.2 and way not in gs.DRAWN:
            yield finding('structure', 'bridge without a deck', 'severe', x, z, sag, 'm deep', f'{way} {name}'.strip())
    slabs, below = gs.Decks(paths['crossings']), [w for w in mapped if gs.crossed(w[1])]
    for x, z, high, way, name, road in gs.loose_ends(lat, bridges, below, slabs):
        yield finding('structure', 'bridge ends in a step', 'severe' if high > 1 else 'medium', x, z, high, 'm', f'{way} {name}'.strip())
    for x, z, lack, way, name, road in gs.low_decks(lat, bridges, below, slabs, gs.TRAIN):
        yield finding('structure', f'bridge too low over a {road}', 'severe' if lack > 1.5 else 'medium', x, z, lack, 'm short', f'{way} {name}'.strip())
    for x, z, name, gap, _ in lat.buildings:
        if gap > .25 and name not in RENDER_EXCLUDED:
            yield finding('looks', 'house floats', 'severe' if gap > 1 else 'medium' if gap > .5 else 'minor', x, z, gap, 'm', name)
    yield from tunnels(lat, mapped, decks)


def pct(values):
    return [round(float(v), 1) for v in np.percentile(values, (50, 95, 99))]


def runs(mask, rows, owner, size):
    """The worst sample of each run along one way."""
    return path_walk.groups(np.where(mask, size, 0), 0, owner, rows[:, 5]/2)


def thinned(rows, apart_):
    """The largest of the rows (x, z, size, ...) within each distance."""
    kept = {}
    for r in sorted(rows, key=lambda r: -r[2]):
        i, k = int(r[0]//apart_), int(r[1]//apart_)
        if not any(np.hypot(r[0]-q[0], r[1]-q[1]) < apart_ for a in (-1, 0, 1) for b in (-1, 0, 1) for q in kept.get((i+a, k+b), ())):
            kept.setdefault((i, k), []).append(r)
            yield r


def tunnels(lat, mapped, decks):
    """Mapped path tunnels that are filled with ground."""
    tree = sh.STRtree(decks)
    for ident, tags, p in mapped:
        if not path_walk.tunnel(tags) or (found := gs.stations(p, .5)) is None:
            continue
        xy, _, at = found
        y = lat.at(*xy.T)
        if len(y) < 4 or not np.isfinite(y).all():
            continue
        near = np.zeros(len(y), bool)
        near[tree.query(sh.points(xy), predicate='dwithin', distance=6)[0]] = True
        n, over = path_walk.filled(y, at, near)
        if n is not None:
            yield finding('structure', 'underpass filled with ground', 'severe' if over > 2.5 else 'medium', *xy[n], over, 'm', f"{ident} {tags.get('name', '')}".strip())


def scan(city, source, cells=None, workers=3, say=print, survey=True):
    """Groups 3, 4 and 5 of a city as findings and totals."""
    city = Path(city).resolve()
    keys = json.loads((city/'city.json').read_bytes())['cells']
    known = {tuple(map(int, k.split('_'))): k for k in keys}
    area = set(known) if cells is None else set(known) & set(cells)
    if cells is not None:
        ring = {(i+a, k+b) for i, k in area for a in (-1, 0, 1) for b in (-1, 0, 1)}
        keys = [known[c] for c in sorted(ring & set(known))]
    box = sh.box(*[f(c[n]*T+e*T for c in area) for f, n, e in ((min, 0, -1), (min, 1, -1), (max, 0, 2), (max, 1, 2))])
    mapped = [w for w in (ways.mapped(source) if Path(source).exists() else []) if cells is None or box.intersects(sh.LineString(w[2]))]
    paths = json.loads(gzip.decompress((city/'paths.rc').read_bytes()))
    read = None
    if survey:
        from compiler import regional_ground
        from compiler.geo import GEODATA
        # The manifest names its sheets from the folder above, which is not this checkout's own with another map.
        regional_ground.CACHE = GEODATA.parent
        read = regional_ground.Survey() if (GEODATA/'helsinki/raw/terrain.tif').exists() else None
    _job.update(area=area, survey=read, apart=apart(mapped, gs.deck_shapes(paths)))
    with tempfile.TemporaryDirectory(dir=os.environ.get('RATIKKA_SCRATCH')) as folder:
        lat = gs.Lattice(city, Path(folder), workers, keys, tile)
        table, out = {}, []
        for row in lat.extra:
            if row:
                out += row[1]
                for name, bins in row[0].items():
                    table[name] = table.get(name, 0)+bins
        notes = {}
        out = list(city_wide(lat, paths, mapped, notes.__setitem__, out))
        seams = lat.seams
    totals = dict(seams=seams, **notes)
    if table:
        totals['survey'] = {name: spread(bins) for name, bins in table.items()}
    return [f for f in out if (int(f['x']//T), int(f['z']//T)) in area], totals


def spread(bins):
    """Share of the ground, in per cent, that lies within each distance of the survey."""
    share = 100*np.cumsum(bins)/max(1, bins.sum())
    return {f'within {e:g} m': round(float(s), 2) for e, s in zip(EDGES, share)}
