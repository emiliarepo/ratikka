"""Upper line 15 decks. The fitted running profiles own the wearing course."""
import numpy as np
import shapely as sh
from shapely.affinity import translate
from shapely.ops import substring

from .crossings import lanes, traversable
from .geo import Feature, Layer, along
from .landings import Patch, ease
from .layout import ASPHALT_CYCLE, TRAM, width
from .terrain import project_rail
from .vallila import frame, span

# Short, open cycle passages with identifiable portals. Postipuunkäytävä
# shares Ystävyydenportti with the road and both running tracks.
PASSAGES = ('w916010409', 'w4229423', 'w19839660', 'w1075007654', 'w30280821')
POSTIPUU = 'w1136577107'


def _sites(city, rails, inventory):
    forward, reverse = [[r for r in inventory[t.key] if r['kind'] == 'bridge']
                        for t in rails]
    for f, r in zip(forward, reversed(reverse), strict=True):
        tracks = [city.ways.by_id[k] for k in f['ways'] + r['ways']]
        lines = sh.union_all([t.g for t in tracks])
        outlines = [w for w in city.ways.near(lines, 4)
                    if w.get('man_made') == 'bridge' and w.g.is_ring
                    and sh.Polygon(w.g).buffer(1).intersection(lines).length > .9*lines.length]
        if len(outlines) != 1:
            raise ValueError(f'Check paired bridge outline for {f["ways"]}')
        source = outlines[0]
        poly = sh.Polygon(source.g)
        if source.id == 'w574874045':
            # The northwest edge follows the stream exactly. Carry the slab
            # past wet metre-grid vertices to the dry bank.
            poly = poly.union(translate(poly, -2.5, -3.2))
        members = [w for w in city.ways.near(poly) if traversable(w)
                   and w not in tracks and poly.intersection(w.g).length > .5*w.g.length]
        lower = city.ways.by_id[POSTIPUU]
        yield source, poly, tracks + members, lower if poly.intersects(lower.g) else None

    for key in PASSAGES:
        path = city.ways.by_id[key]
        if not all(any(row['kind'] == 'lower' and key in row['ways']
                       for row in inventory[t.key]) for t in rails):
            raise ValueError(f'Check lower cycleway {key}')
        # A portal-to-portal box carries the street above the lower path.
        roof = path.g.buffer(7, cap_style='flat')
        outlines = [w for w in city.ways.near(path.g, 3) if w.get('man_made') == 'bridge'
                    and w.g.is_ring and all(sh.Polygon(w.g).intersects(t.line) for t in rails)]
        if outlines:
            source, = outlines
            yield source, sh.Polygon(source.g), [], path
        else:
            yield path, roof, [], path


def _surface(rails, xy):
    return np.mean([project_rail(r, xy)[2] for r in rails], axis=0) - .035


def _build(city, rails, source, poly, members, lower):
    sections = []
    for r in rails:
        s = along(r.line, sh.get_coordinates(poly.intersection(r.line)))
        sections.append(substring(r.line, s.min(), s.max()))
    direction = np.subtract(sections[0].coords[-1], sections[0].coords[0])
    a, u, _, length = frame(poly, direction)

    def sample(xy):
        return _surface(rails, xy)

    y0, mid, y1 = sample(a + np.outer([0, length/2, length], u))
    axis = [*a, *u, length, y0, y1, mid-(y0+y1)/2]
    bed = sh.union_all([s.buffer(1.65, cap_style='square') for s in sections])
    key = 'jokeri-'+source.id if source is lower else source.id
    patches = [(TRAM, key, poly.intersection(bed))]
    patches.extend(lanes(poly.difference(bed), city.streets, members))
    depth = .42 if lower else min(.95, .45+.004*length)
    deck = span(key, source.get('name'), poly, axis, depth, patches, members, True, sample)
    if source is lower:
        deck.p['source'] = 'estimated-width'
    p = Patch(city.land, poly.buffer(15).bounds)
    top = sample(p.pts).reshape(p.h.shape)
    # Tie the bank to each running edge independently at skew abutments.
    # Leave the lower survey in place between the two approach bands.
    for r, section in zip(rails, sections):
        d, s, _ = project_rail(r, p.pts)
        lo, hi = along(r.line, np.array(section.coords)[[0,-1]])
        inside = np.minimum(s-lo, hi-s)
        tie = ease((inside+14)/6)*ease((5-inside)/3)*ease((8-d)/5)
        p.blend(top-.025, tie.reshape(p.h.shape))
    for member in members:
        if not member.get('highway'):
            continue
        ends = sh.MultiPoint([member.g.coords[0], member.g.coords[-1]])
        p.blend(top-.025, ease((7-p.distance(ends))/4))
    edge = p.distance(poly)
    p.blend(np.minimum(p.h, top-.045), ease((2-edge)/1.5))
    if lower:
        # The DTM sometimes follows the roof. Interpolate the floor between
        # portals and reserve cycle clearance below the soffit.
        t = along(lower.g, p.pts)/lower.g.length
        ends = np.array(lower.g.coords)[[0,-1]]
        floor = np.interp(t, [0, 1], city.land.height(ends)).reshape(p.h.shape)
        weight = ease((4.8-p.distance(lower.g))/2.2)
        p.blend(np.minimum(floor, top-depth-2.65), weight)
        deck.p['passage'] = lower.id
    return deck


def prepare(city):
    land = city.land
    rails = [land.jokeri.routes[k] for k in ('15-1', '15-0')]
    # Deep service tunnels and station concourses leave the street intact.
    # Restore the upper running grade where the host excluded lower ranges.
    for row in land.jokeri_inventory[rails[0].key]:
        if row['kind'] != 'lower' or set(row['ways']).intersection((*PASSAGES, POSTIPUU)):
            continue
        line = substring(rails[0].line, row['start']-6, row['end']+6)
        p = Patch(land, line.buffer(12).bounds)
        p.blend(_surface(rails, p.pts).reshape(p.h.shape), ease((10-p.distance(line))/4))
    decks = [_build(city, rails, *site) for site in _sites(city, rails, land.jokeri_inventory)]
    owned = {key for d in decks for key in [d.id, *d.get('members')]}

    def retain(d):
        return d.id not in owned and owned.isdisjoint(d.get('members', ()))

    city.crossings = Layer([d for d in city.crossings if retain(d)] + decks)
    # Only explicit upper members inherit a deck height. The shore proximity
    # fallback would also lift lower paths and service roads.
    city.shore.layer = Layer(d for d in city.shore.layer if retain(d))
    city.shore.by_way = {k: d for k, d in city.shore.by_way.items() if retain(d)}
    for d in decks:
        city.shore.by_way.update(dict.fromkeys(d.get('members'), d))
    paths = []
    for deck in decks:
        if deck.get('passage'):
            path = city.ways.by_id[deck.get('passage')]
            shape = path.g.buffer(width(path, 'cycleway')/2)
            paths.append(Feature(path.id, shape, dict(material=ASPHALT_CYCLE, path=True,
                                                      source=path.id, priority=20)))
    city.surfaces = Layer([*city.surfaces, *paths])
    land.jokeri_decks = decks


def supported(land, r, ground, wet):
    if r.key in ('15-1', '15-0'):
        for d in land.jokeri_decks:
            hit = sh.intersects_xy(d.g, *r.xy.T)
            ground[hit] = _surface(tuple(land.jokeri.routes.values()), r.xy[hit])
            wet[hit] = False
    return ground, wet
