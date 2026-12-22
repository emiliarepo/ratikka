"""Line 12 support placement, including the historic false-safe positions."""
import gzip
import json
import subprocess

import numpy as np
import pytest
import shapely as sh

from compiler.contact import Clearance, chords, compile_contact, deck_section, line
from compiler.geo import CACHE, HEL, OUT, ROOT, osm, read, registry


def test_chord_cuts_inside_a_bend():
    points = [[0, 0, 0], [5, 0, 0], [5, 0, 9]]
    section = chords(points)[0]
    assert section.length == pytest.approx(8.8, abs=.05)
    assert line(points).distance(section.centroid) > 2


def test_bridge_axis_and_cycle_margin():
    b = dict(s0=0, s1=10, a=0, b=10, points=[[3, 5, 0, 0, 1], [3, 6, 10, 0, 1]],
             surface=dict(bands=[['track'], ['cycle']], rows=[
                 [s, -5, 3, 0, 0, 3, 6, 0, 0] for s in (0, 10)]))
    assert deck_section(b, 5, 3, 5) == (None, 5.5)
    assert deck_section(b, 5, .2, 5)[0] == 'cycle'
    assert deck_section(b, 5, 8, 5)[0] == 'rim'


@pytest.fixture(scope='module')
def paths():
    if not (OUT/'paths.rc').exists():
        pytest.skip('requires a city bake')
    data = json.load(gzip.open(OUT/'paths.rc'))
    assert data.get('contact'), 'Refresh the local city with python -m compiler.contact'
    return data


def test_registration(paths):
    rows = paths['contact']
    assert len({r['id'] for r in rows}) == len(rows)
    for field, key in [('s','12-0'), ('reverse','12-1')]:
        stations = sorted(r[field] for r in rows if r[field] is not None)
        assert np.diff([0, *stations, paths['routes'][key]['length']]).max() < 52
    assert all(r['reverse'] is not None for r in rows if r['bases'])
    assert all(r['bases'] for r in rows if (r['s'] or 0)>1530)


def test_all_finished_bases(paths):
    if not (CACHE/'osm/features.jsonl').exists() or not (HEL/'streets.geojson').exists():
        pytest.skip('requires local OSM and street inventory')
    index = Clearance(paths, read(OUT/'city.json')['cells'], osm()[0], registry('streets'))
    expected = paths.get('contactNetwork')
    assert paths['contact'] == compile_contact(paths, index)
    assert paths.get('contactNetwork') == expected
    for row in (expected or {}).get('rows', []):
        key,s = row['contacts'][0]
        for x,y,z in row['bases']:
            conflict,h = index.check(s,x,z,y,key)
            assert not conflict, (row['id'], x, z, conflict)
            assert abs(h-y) < .001
    for row in paths['contact']:
        for x, y, z in row['bases']:
            conflict, h = index.check(row['s'], x, z, y)
            assert not conflict, (row['id'], x, z, conflict)
            assert abs(h-y) < .001
    for s, x, z, reason in [
        (822.5, 228.12745, -707.65101, 'cycle'),
        (1837.5, 1019.39, -963.12, 'rim'),
        (2397.5, 1575.95, -965.63, 'platform'),
        (5652.5, 4469.76, 109.57, 'crossing'),
        (5722.5, 4538.23, 94.12, 'lane'),
        (7622.5, 5797.82, -1014.51, 'rail'),
    ]:
        conflict, _ = index.check(s, x, z, 0)
        assert conflict[0] == reason


def test_directed_traffic(paths):
    if not (OUT/'traffic.rc').exists():
        pytest.skip('optional directed graph absent')
    rows = paths['contact'] + paths.get('contactNetwork', {}).get('rows', [])
    bases = sh.points([[x, z] for row in rows for x, _, z in row['bases']])
    modes = json.load(gzip.open(OUT/'traffic.rc'))['modes']
    for mode, radius in [('cycle',.75), ('bus',1.6), ('car',1.35)]:
        lanes = [line(p) for edge in modes[mode] for p in [edge['p'], *(q for _, q in edge['next'])]
                 if len(p)>1]
        assert not sh.STRtree(lanes).query(bases, predicate='dwithin', distance=radius).size, mode


def test_driving_envelope_and_mesh(paths):
    subprocess.run(['node', 'tests/contact-network.mjs'], cwd=ROOT, check=True)
