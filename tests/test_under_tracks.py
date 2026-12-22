import numpy as np
import shapely as sh

from compiler.under_tracks import conflicts, fit, rails


def slab(way, outline, y, kinds, axis, **extra):
    face = []
    for t in sh.get_parts(sh.constrained_delaunay_triangles(sh.Polygon(outline))):
        for x, z in t.exterior.coords[:3]:
            face += [x, y, z]
    return dict(way=way, name=way, source='outline', axis=[*axis, y, y, 0.], depth=.65, kinds=kinds, members=[way],
                outline=outline, rim=[[x, y, z, 1] for x, z in outline], supports=[], walls=[],
                faces=[[kind, way, face] for kind in kinds], **extra)


def city(*slabs):
    track = [[float(x), 10., 0.] for x in range(-60, 61, 5)]
    return dict(rata=dict(lines=[dict(points=track)], islands=[]), crossings=list(slabs))


def test_a_tunnel_roof_opens_under_the_railway_and_keeps_its_height_elsewhere():
    outline = [[-6, -50], [6, -50], [6, 50], [-6, 50]]
    roof = slab('roof', outline, 13., [6], [0, -50, 0, 1, 100],
                lining=[[[x, 12., float(z)] for z in range(-50, 51, 2)] for x in (-4, 4)])
    roof['walls'] = [[[-6, 13., z], [-6, 13., z+2], 4.] for z in range(-50, 50, 2)]
    paths = city(roof)
    assert fit(paths) == ['roof']
    rows = {d['way']: d for d in paths['crossings']}
    band = rows['roof/tracks']
    assert np.ptp(band['faces'][0][2][1::3]) == 0 and 9.4 < band['faces'][0][2][1] < 9.7
    # Nothing of the roof is left where trains pass, neither slab nor wall.
    for d in (rows['roof'], rows['roof/1']):
        assert abs(sh.get_coordinates(sh.Polygon(d['outline']))[:, 1]).min() > 3
        assert set(d['faces'][0][2][1::3]) == {13.}
    for a, b, _ in rows['roof']['walls']:
        if min(abs(a[2]), abs(b[2])) < 3:
            assert max(a[1], b[1]) < 9.7
    assert abs(sum(sh.Polygon(d['outline']).area for d in rows.values())-1200) < 1
    assert min(p[1] for p in rows['roof']['lining'][0]) < 9.6 and rows['roof']['lining'][0][0][1] == 12


def test_only_a_bridge_along_the_tracks_moves_down():
    own = slab('own', [[-20, -4], [20, -4], [20, 4], [-20, 4]], 10.4, [13], [-20, 0, 1, 0, 40])
    street = slab('street', [[30, -40], [36, -40], [36, 40], [30, 40]], 14., [13], [33, -40, 0, 1, 80])
    paths = city(own, street)
    assert fit(paths) == ['own']
    assert not len(conflicts(own, rails(paths))[1])
    assert own['axis'][5] < 9.62 and street['axis'][5] == 14
