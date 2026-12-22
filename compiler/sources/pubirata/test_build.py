"""Integration checks with the local source cache, after running build.py."""
import math
from types import SimpleNamespace

import numpy as np
import pytest

from compiler.sources.pubirata.build import OUT, RAILS, SOUTH, Graph, angle, read
from compiler.geo import xz
from compiler.pointwork import occupation


@pytest.mark.skipif(not (OUT/'audit.json').exists(), reason='Run compiler/sources/pubirata/build.py first')
@pytest.mark.parametrize('key,expected', [('PUB-0',8803.300), ('KALLIO-0',7476.591),
                                          ('TOOLO-0',6076.711)])
def test_export(key, expected):
    network = read(RAILS/'network.json')
    graph = Graph(network['ways'])
    data = read(OUT/'routes.json')
    route = data['routes'][key]
    walks = read(OUT/'walks.json')
    walk = walks[key]
    points = route['points']
    assert data['crs'] == 'EPSG:3879' and not route['fallback']
    assert len(points) == len(walk) and points[0] == points[-1]
    assert walk[0][0] == walk[-1][0] and walk[0][1] is None
    nodes = [tuple(n) if isinstance(n,list) else n for n,_,_ in walk]
    assert np.array_equal([graph.xy[n] for n in nodes], points)
    assert len(set(zip(nodes,nodes[1:]))) == len(nodes)-1
    for a,b,(_,k,_) in zip(nodes,nodes[1:],walk[1:]):
        assert any(c == b and w == k for c,w,_ in graph.adj[a])
        tags = graph.tags[k]
        assert tags['oneway']=='yes' and tags['railway']=='tram' and not tags.get('service')
        assert tags.get('gauge','1000')=='1000'
    assert max(angle(a,b,c) for a,b,c in zip(points[-2:-1]+points,points,points[1:])) < 31
    length = sum(map(math.dist,points,points[1:]))
    assert route['length'] == round(length,3) == expected
    used = occupation([SimpleNamespace(key=key,xy=xz(points))], network, walks)
    assert sum(hi-lo for intervals in used.values() for lo,hi in intervals) == pytest.approx(length)
    if key == 'PUB-0':
        sequence = iter(k for _,k,_ in walk)
        assert all(gate in sequence for gate in SOUTH)
        assert [(p['id'],p['s']) for p in route['stops']] == [('n506726723',0),('n506726723',expected)]
        assert route['stops'][0]['offset'] < 3
        assert read(OUT/'audit.json')['routes'][key]['outsideWalkM'] == 368.06
