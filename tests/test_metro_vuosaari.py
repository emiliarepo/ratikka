import gzip
import json
import os
from pathlib import Path

import numpy as np
import pytest
from shapely import LineString, Point

from compiler.metro import EDGE, M300_DOORS, TRAIN
from compiler.metro_vuosaari import compile_vuosaari


@pytest.fixture(scope='module')
def supplement():
    root = Path(os.environ.get('RATIKKA_LOCAL', '.local'))
    if not (root/'geometry20/metro.rc').exists():
        pytest.skip('provide RATIKKA_LOCAL with geometry20 and sources')
    with gzip.open(root/'geometry20/metro.rc') as f:
        trunk = json.load(f)
    return trunk, compile_vuosaari(root/'compiler/sources', trunk)


@pytest.mark.parametrize('i', [0, 1])
def test_directed_tracks(supplement, i):
    trunk, data = supplement
    direction = data['directions'][i]
    p = np.array(direction['points'])
    joint = trunk['directions'][i]['points'][0 if i else -1][1:]
    assert np.min(np.linalg.norm(p[:, 1:]-joint, axis=1)) < .00001
    ds = np.diff(p[:, 0])
    assert min(ds) > 0 and max(ds) < 2.1
    assert max(abs(np.diff(p[:, 2])/ds)) < .032
    tangent = np.diff(p[:, [1, 3]], axis=0)/ds[:, None]
    assert max(np.linalg.norm(np.diff(tangent, axis=0), axis=1)) < .025
    sections = direction['corridorSections']
    assert sections[0]['fromS'] == 0
    assert sections[-1]['toS'] == pytest.approx(p[-1, 0])
    assert all(a['toS'] == b['fromS'] for a, b in zip(sections, sections[1:]))
    bridge, = [s for s in sections if s['kind'] == 'bridge']
    assert 380 < bridge['toS']-bridge['fromS'] < 390
    for stop in direction['stops']:
        if stop['station'] == '1000111':
            continue
        station = next(s for s in data['stations'] if s['id'] == stop['station'])
        corners = np.array(station['platform'])
        edge = LineString(corners[2*i:2*i+2, [0, 2]])
        for offset in M300_DOORS:
            x, y, z = [np.interp(stop['s']+offset, p[:, 0], col) for col in p[:, 1:].T]
            assert edge.distance(Point(x, z)) == pytest.approx(EDGE, abs=.002)
            assert y+TRAIN['floor'] == pytest.approx(corners[0, 1])


def test_pinned_week(supplement):
    trunk, data = supplement
    for direction, count in zip(data['directions'], [976, 956], strict=True):
        trips = direction['trips']
        assert len(trips) == len({(t['id'], t['date']) for t in trips}) == count
        index = 0 if direction['id'] else -1
        through = {(t['id'], t['date']): t['departures'][index]
                   for t in trunk['directions'][direction['id']]['trips']}
        assert all(t['line'] == 'M1' and len(t['arrivals']) == len(t['departures']) == 4 for t in trips)
        assert all(through[t['id'], t['date']] == t['departures'][-1 if direction['id'] else 0] for t in trips)


def test_local_ground(supplement):
    from compiler.metro_vuosaari_ground import neighbourhood

    _, data = supplement
    scene = neighbourhood(Path(os.environ.get('RATIKKA_LOCAL', '.local'))/'sources', data)
    terrain = scene['ground']
    heights = np.array(terrain['heights'])
    assert np.isfinite(heights).all()
    assert any('height' in f for f in scene['features'])
    assert any('width' in f for f in scene['features'])
    for d in data['directions']:
        for _, x, y, z in d['points']:
            h = heights[round((z-terrain['z'])/terrain['step']), round((x-terrain['x'])/terrain['step'])]
            assert h < y-.2 or h > y+5, (x, y, z, h)
            col = int((x-terrain['x'])//terrain['step'])
            row = int((z-terrain['z'])//terrain['step'])
            cell = heights[row:row+2, col:col+2]
            if cell.min() < y+5 and cell.max() > y-.2:
                assert row*(heights.shape[1]-1)+col in terrain['holes']
