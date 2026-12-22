"""Where finer street detail pays off: tram lines, open rail and station doors."""
from functools import cached_property

import numpy as np
import shapely as sh

from .geo import BOUND, GEODATA, xz

TRAM = 395
RAIL = 200
# A surveyed trunk this close to a station door blocks it.
CLEAR = 6
FORECOURT = 12
POCKETS = 60
DOORS = ('subway_entrance', 'train_station_entrance')


def surface_rail(f):
    """Open passenger track. Sidings, depots and freight spurs do not count."""
    return (f.get('railway') in ('subway', 'rail') and f.get('tunnel') in (None, 'no')
            and f.get('covered') in (None, 'no') and not f.get('service')
            and f.get('usage') not in ('industrial', 'military', 'freight'))


def entrances(source=None):
    """Mapped Metro and train station doors. The common OSM extract omits these nodes."""
    import osmium
    from pyproj import Transformer
    project = Transformer.from_crs(4326, 3879, always_xy=True)
    nodes = osmium.FileProcessor(source or GEODATA/'osm/Helsinki.osm.pbf', osmium.osm.NODE)
    doors = {}
    for n in nodes.with_filter(osmium.filter.TagFilter(*(('railway', k) for k in DOORS))):
        p = xz(project.transform(n.location.lon, n.location.lat))
        if BOUND.contains(sh.Point(p)):
            doors['n'+str(n.id)] = p.round(3).tolist()
    return doors


class Corridor:
    """One rule for the detail beside open rail and station doors, whatever the operator."""
    def __init__(self, city, doors):
        self.city = city
        self.doors = doors

    @cached_property
    def rail(self):
        lines = [f.g for f in self.city.ways if surface_rail(f)]
        return sh.STRtree(lines+[sh.Point(p) for p in self.doors.values()])

    def near(self, g):
        return bool(self.rail.query(g, predicate='dwithin', distance=RAIL).size)

    def factor(self, bounds, distance):
        """Texels per metre. Distance is to the nearest tram line."""
        return 3 if distance < TRAM or self.near(bounds) else 1

    def planting(self, bounds, distance):
        """Distance for the planting bands. Tram tiles keep their own."""
        return 0 if distance >= TRAM and self.near(bounds) else distance

    def blocks_way(self, p):
        """A trunk at a station door or on the middle of a mapped path."""
        from .layout import PATH_WIDTH, main_surface, width
        if any(np.hypot(p[0]-x, p[1]-z) < CLEAR for x, z in self.doors.values()):
            return True
        trunk = sh.Point(p)
        # Most widths are estimates, so a trunk beside a path keeps its place.
        return any(f.get('highway') in PATH_WIDTH and f.get('area') != 'yes' and main_surface(f)
                   and f.g.distance(trunk) < min(width(f, f.get('highway'))/2, 1.2)
                   for f in self.city.ways.near(trunk, 1.2))

    def approaches(self, reach=25):
        """Door aprons and the paths that meet them. Generated planting stays out."""
        from .layout import PATH_WIDTH, main_surface, width
        out = []
        for p in self.doors.values():
            door = sh.Point(p)
            out.append(door.buffer(4))
            for f in self.city.ways.near(door, 1):
                kind = f.get('highway')
                if kind in PATH_WIDTH and main_surface(f):
                    out.append(f.g.intersection(door.buffer(reach)).buffer(width(f, kind)/2+1))
        return sh.union_all(out)

    def forecourts(self):
        """Paving where the maps leave the ground around a station door unclassified.

        That is the door's own apron, and small pockets shut in by streets and walls."""
        from .geo import Feature, area_only, parts
        from .layout import GROUND, PAVE
        from .space import _SLIVER_HARD as HARD
        for key, p in sorted(self.doors.items()):
            door = sh.Point(p)
            # Above land cover, below every surveyed or mapped surface.
            yield Feature('forecourt-'+key, door.buffer(FORECOURT), dict(material=PAVE, priority=.5))
            area = door.buffer(POCKETS)
            # Land cover polygons can span the region, so clip before any union.
            around = [(f.get('material'), area.intersection(f.g)) for f in self.city.surfaces.near(area)]
            walls = [area.intersection(f.g) for f in self.city.buildings.near(area)]
            known = sh.union_all([g for m, g in around if m != GROUND]+walls)
            hard = sh.union_all([g for m, g in around if m in HARD]+walls).buffer(.6)
            free = area_only(area.difference(known).buffer(-.2).buffer(.2))
            for n, pocket in enumerate(sorted(parts(free), key=lambda g: g.bounds)):
                edge = pocket.boundary
                if 1 < pocket.area < 600 and edge.intersection(hard).length > .8*edge.length:
                    yield Feature(f'pocket-{key}-{n}', pocket.buffer(.4), dict(material=PAVE, priority=.5))
