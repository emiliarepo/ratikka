"""Small ground texture replay using the extent extract, without a city build."""
from collections import Counter
import json
from pathlib import Path
import sys
from types import SimpleNamespace

import shapely as sh

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from compiler.geo import Feature, GEODATA, Layer, ORIGIN, T, xz, registry
from compiler.layout import osm_surface, municipal, MATERIALS
from compiler.outer_streets import enrich
from compiler.space import Space

CELLS = [(-42,-39), (-40,-8), (-36,-28), (-42,-5), (-40,-2), (-39,-23), (-33,-11), (-41,-27)]


def fixture(ways, nodes=(), buildings=(), streets=(), sea=()):
    surfaces = [s for w in ways if (s := osm_surface(w)) and not s.g.is_empty]
    for f in streets:
        if (material := municipal(f)) is not None:
            surfaces.append(Feature(f.id, f.g, dict(material=material, priority=14)))
    return SimpleNamespace(ways=Layer(ways), nodes=Layer(nodes), trees=Layer([]),
                           surfaces=Layer(surfaces), buildings=Layer(buildings), streets=Layer(streets),
                           bridges=Layer([]), platforms=Layer([]), crossings=Layer([]), tracks=Layer([]),
                           land=SimpleNamespace(sea=Layer(sea)), counts=Counter())


def replay():
    extent = sh.union_all([sh.box(i*T,k*T,(i+1)*T,(k+1)*T) for i,k in CELLS])
    area = extent.buffer(28)
    sh.prepare(area)
    east = ORIGIN[0]+area.bounds[2]
    ways, nodes = [], []
    with (GEODATA/'osm/features.jsonl').open() as source:
        for record in source:
            ident,tags,positions = json.loads(record)
            if ident.startswith('n'):
                if tags.get('natural') == 'tree':
                    nodes.append(Feature(ident, sh.Point(xz(positions)), tags))
            elif len(positions) >= 2 and min(p[0] for p in positions) < east:
                g = sh.LineString(xz(positions))
                if area.intersects(g) and g.length > .02:
                    ways.append(Feature(ident, g, tags))
    city = fixture(ways, nodes, *(registry(name).near(area) for name in ('buildings','streets','water')))
    city.trees = Layer(registry('trees').near(area))
    space = SimpleNamespace(city=city, trackbeds=Layer([]))
    before = [Space.textures(space,i,k,3) for i,k in CELLS]
    enrich(city, extent)
    print(city.counts)
    assert city.counts['outer_path_finish'] and city.counts['outer_trees']
    assert all(f.g.is_valid for f in city.surfaces if f.id.startswith('outer-'))
    for (i,k), old in zip(CELLS, before):
        new = Space.textures(space,i,k,3)
        changed = (new != old)
        changed[[0,-1],:] = changed[:,[0,-1]] = False
        if (i,k) in [(-42,-39), (-40,-8), (-36,-28)]:
            assert changed.any(), (i,k)
        print(i,k, {MATERIALS[m]: round(n/9,1) for m,n in Counter(new[changed]).items()})


if __name__ == '__main__':
    if '--north' in sys.argv:
        CELLS.extend((i,k) for i in range(-41,38,5) for k in (-38,-35,-30))
    replay()
