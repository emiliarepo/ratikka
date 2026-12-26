"""Both tracks leave the common line level and pass below M2 before Puotila."""
from base64 import b64encode
import json

import numpy as np
from scipy.spatial import cKDTree

from compiler.metro_fork import supplement
from qa.metro_houses import blocked


def test_vuosaari_tracks_dip_under_mellunmaki_and_level_out_at_puotila():
    rows = []
    for i in (0, 1):
        points = [[n, x, 5.205 if x < 8050 else -2., 0.] for n, x in enumerate(range(7400, 8100)[::1-2*i])]
        rows.append(dict(id=i, points=points))
    trunk = dict(directions=[dict(points=[[0, 7420, 5.205, 0.]]) for _ in rows])
    data = supplement(json.dumps(dict(directions=rows)), trunk)
    assert supplement(data, trunk) == data
    for d in json.loads(data)['directions']:
        p = np.array(d['points'])[::1-2*d['id']]
        assert np.all(p[:21, 2] == 5.205)
        assert np.max(np.abs(np.diff(p[:, 2]))) < .032
        assert np.all(p[295:, 2] == -2.)
        assert np.all(np.diff(p[:, 2]) <= 0)


def test_a_wall_in_a_covered_section_fails_the_house_check():
    rail = np.array([[96., 4., 96.]])
    wall = np.array([[0, 500, -500], [0, 500, 500], [0, 1200, 0]], dtype='<i2')
    tile = dict(i=0, k=0, buildings=[dict(id='house', base=5, top=12, tri=b64encode(wall.tobytes()))])
    assert list(blocked(tile, rail, cKDTree(rail[:, ::2]))) == [('house', 96., 96.)]
    rail[:, 1] = 0
    assert not list(blocked(tile, rail, cKDTree(rail[:, ::2])))
