"""Trace a suspected bend from the registry and LoD2 to a packed wall.

Run from the root with RATIKKA_GEODATA pointing at the matching source tree:
python -m qa.footprint_trace web/city b739779 -394 -159 4
python -m qa.footprint_trace web/city b739911 -443 -94 11
Coordinates are local x,z and radius in metres. A tilted triangle can be an
intentional setback. Its horizontal projection alone does not prove a defect.
"""
import argparse
import gzip
import json
from pathlib import Path

import numpy as np
import shapely as sh

from compiler.facades import shells
from compiler.geo import HEL, registry
from compiler.leikkaus import local, replacement, wall_projection
from compiler.space import tile_key


def trace(feature, source, tile, point, radius):
    """Include all intersecting render faces spanning at least one vertical metre."""
    item = next(b for b in tile['buildings'] if b['id'] == feature.id)
    if not item['mesh'] or item.get('landmark'):
        raise ValueError('Expected a stock LoD2 building')
    key = tile['i'], tile['k']
    _, (origin,), (packed,) = shells({key: [item]}, set())
    cuts = {i: np.asarray(row).reshape(-1, 3, 3) + origin for i, *row in item.get('cuts', [])}

    def vertices(coords):
        return coords[np.linalg.norm(coords - point, axis=1) <= radius].round(3).tolist()

    # Compare geometry independent of winding, order and duplicate removal.
    def face_key(face):
        return tuple(sorted(map(tuple, face)))

    original = {face_key(face) for face in np.rint((source - origin / 100) * 100) + origin}
    probe = sh.Point(point)
    faces = []
    for i, face in enumerate(packed):
        for piece in cuts.get(i, [face]):
            xyz = piece / 100
            xz = xyz[:, [0, 2]]
            # Include vertical walls whose projection degenerates to a line.
            projection = sh.MultiPoint(xz).convex_hull
            if np.ptp(xyz[:, 1]) >= 1 and probe.distance(projection) <= radius:
                faces.append(dict(index=i, cut=i in cuts, sourceParent=face_key(face) in original,
                                  projectedM2=round(projection.area, 3), xyz=xyz.round(3).tolist()))
    fine = replacement(feature)
    projections = {name: round(float(wall_projection(mesh)[0]), 3)
                   for name, mesh in [('source', source), ('fine', fine), ('packed', packed / 100)]
                   if mesh is not None}
    return dict(id=feature.id, tile=key, tiltedWallM2=projections,
                registryXZ=vertices(sh.get_coordinates(feature.g)),
                packedXZ=vertices(np.concatenate([ring for polygon in item['rings'] for ring in polygon])),
                unmatchedPackedFaces=sum(face_key(face) not in original for face in packed), faces=faces)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('city', type=Path)
    parser.add_argument('building')
    parser.add_argument('x', type=float)
    parser.add_argument('z', type=float)
    parser.add_argument('radius', type=float)
    args = parser.parse_args()
    feature = registry('buildings').by_id[args.building]
    i, k = tile_key(*feature.g.centroid.coords[0])
    with gzip.open(args.city / f'tiles/{i}_{k}.rc') as stream:
        tile = json.load(stream)
    with np.load(HEL / 'buildings_lod2.npz') as data:
        start = feature.get('mesh_start')
        source = local(data['triangles'][start:start + feature.get('mesh_count')].astype(float) + data['origin'])
    print(json.dumps(trace(feature, source, tile, [args.x, args.z], args.radius), indent=2))


if __name__ == '__main__':
    main()
