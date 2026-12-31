"""Street-level building collision in the same centimetres as the drawn shells."""
from base64 import b64decode
from collections import defaultdict

import numpy as np
import shapely as sh

from .geo import T
from .objects import polygons, rings
from .secondary import SAUNA, sauna_base


def footprint(b, i, k, height):
    if not b['mesh']:
        return b['rings']
    # The closed LoD2 solids have downward-facing floors, including soffits
    # over passages. Select floors at walking height, never the roof outline.
    tri = np.frombuffer(b64decode(b['tri']), '<i4' if b.get('wide') else '<i2').reshape(-1, 3, 3)
    tri = tri * .01 + [i*T + T/2, 0, k*T + T/2]
    normals = np.cross(tri[:, 1]-tri[:, 0], tri[:, 2]-tri[:, 0])
    floors = tri[normals[:, 1] < -1e-6]
    if not len(floors):
        return b['rings']
    centres = floors.mean(axis=1)
    low = centres[:, 1] <= height(centres[:, [0, 2]]) + 1.85
    if not low.any():
        return []
    shape = sh.union_all(sh.polygons(floors[low][:, :, [0, 2]]), grid_size=.01)
    if b.get('id') == 'b739707' and b.get('refined'):
        # At Kasarmikatu 13 the basement extends under the paved courtyard.
        # Its floor also supports the east wing, so open only the path beside it.
        path = sh.Polygon([(203.57, 891.36), (206.56, 891.18), (207.96, 914.18), (203.57, 914.51)])
        shape = sh.difference(shape, path, grid_size=.01)
    return outlines(shape)


def outlines(shape):
    return [[r.round(2).tolist() for r in rings(p)] for p in polygons(shape)]


def compile_walls(by_tile, height, overrides):
    """Include whole polygons across seams, even for single-tile map probes."""
    result = defaultdict(list)
    for (i, k), buildings in by_tile.items():
        for b in buildings:
            key = b['id']
            polys = overrides[key] if key in overrides else footprint(b, i, k, height)
            for poly in polys:
                x, z = np.asarray(poly[0]).T
                # One metre halo covers the player radius plus a movement step.
                for u in range(int((min(x)-1)//T), int((max(x)+1)//T)+1):
                    for v in range(int((min(z)-1)//T), int((max(z)+1)//T)+1):
                        result[u, v].append([key, poly])
    return result


def building_walls(blocks, city):
    overrides = {f.id: outlines(sauna_base(f)) for f in city.buildings if f.id == SAUNA}
    overrides["b792319"] = ympyra()
    from .yard import eliel_walls
    overrides['b739969'] = eliel_walls()
    if getattr(city,'pasila',None):
        # The station and mall bridge the streets. Use the same solids as
        # the hand-authored entrances and upper deck at the walking height.
        from .geo import ROOT,read
        from .esteri import tower_footprints
        overrides['b881427'] = outlines(tower_footprints())
        for ids in read(ROOT/'compiler/overrides/arcades.json').values():
            overrides.update((feature,[]) for feature in ids)
    from .eira import HOSPITAL, hospital_base
    if HOSPITAL in city.buildings.by_id:
        overrides[HOSPITAL] = outlines(hospital_base(city.buildings.by_id[HOSPITAL].g))
    from .kaisa import add_walls
    from . import civic, lansi
    overrides.update((key, outlines(g)) for key, g in civic.footprints().items())
    overrides.update(lansi.wall_overrides())
    result = compile_walls(blocks.by_tile, city.land.height, overrides)
    add_walls(result)
    from .sornainen import site_walls
    site_walls(result, city)
    from . import junatie
    junatie.walls(result, city)
    return result


def ympyra():
    # Match the 144-bay shop front, central drum and two open arcades in
    # web/town/landmarks/ympyra. The source mesh contains only an upper storey.
    def point(bay, radius):
        angle = bay * np.pi/72
        return [163.54 + radius*np.cos(angle), -1166.22 + radius*np.sin(angle)]

    rim = []
    for i in range(144):
        if i % 72 == 14:
            rim.append(point(i, 36.1))
        if i % 72 == 26:
            rim.append(point(i, 15.1))
        rim.append(point(i, 15.1 if 14 <= i % 72 < 26 else 36.1))
    result = outlines(sh.Polygon(rim))
    for bay in (18, 22, 26, 90, 94, 98):
        for radius in (36.8, 30.1, 23.4):
            result.extend(outlines(sh.Point(point(bay, radius)).buffer(.588, quad_segs=4)))
    return result
