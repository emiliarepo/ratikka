"""Dry-run a source-only alternative to the Palosaari construction apron.

Pass the unmodified municipal w0 polygon and the compiler ways Layer before
completed_water(). No image, image-derived coordinates or runtime edits.
"""
from hashlib import sha256
import sys
from pathlib import Path
import shapely as sh


def candidate(water, ways):
    source = ways.by_id['w1064047152']
    island = sh.Polygon(source.g)
    if (source.get('natural') != 'coastline' or not source.g.is_ring or
        not island.is_valid or
        sha256(island.wkb).hexdigest() != 'e39764d0c34d93c905483154a640f35d6aa428f1bd18b128442f4814520454ed' or
        sha256(water.wkb).hexdigest() != '40b311041c225e3ccfcd8b18ce3e21d09a8882df5392c36a6cd5afb07a9c1731'):
        raise ValueError('Recheck the Palosaari source edition before using this candidate')
    window = sh.box(2590,-750,2710,-627)
    parts = sh.get_parts(window.difference(water).difference(island))
    # Select a complete discrepancy between two existing shorelines. No
    # artificial cut along the search rectangle. Leave adjacent slivers alone.
    patch, = [g for g in parts if g.area > 500 and not g.intersects(window.boundary)]
    restored = water.union(patch)
    if not restored.is_valid or abs(restored.area-water.area-570.1644) > .01:
        raise ValueError('Unexpected Palosaari difference')
    return restored,patch


if __name__ == '__main__':
    sys.dont_write_bytecode = True
    sys.path.insert(0,str(Path(sys.argv[1] if len(sys.argv)>1 else '.').resolve()))
    from compiler.geo import registry,osm
    ways,_ = osm()
    restored,patch = candidate(registry('water').by_id['w0'].g,ways)
    print('candidate m²',round(patch.area,2),'bounds',patch.bounds)
    print('highways touching',[(f.id,f.get('highway')) for f in ways.near(patch) if f.get('highway')])
