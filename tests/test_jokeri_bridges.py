"""Both running directions, shared approach seams and lower passage clearance."""
import numpy as np
import pytest
import shapely as sh

from compiler.geo import CACHE, points_at
from compiler.jokeri_bridges import supported
from qa.jokeri_bridges import audit, build, fixture, mesh


@pytest.fixture(scope='module')
def city():
    for path in ('osm/Helsinki.osm.pbf', 'rails/network.json', 'rails/routes.json',
                 'hsl/schedule.json', 'extent/helsinki/raw/terrain.tif', 'extent/osm/features.jsonl',
                 'extent/helsinki/normalized/streets.geojson', 'extent/helsinki/normalized/water.geojson'):
        if not (CACHE/path).exists():
            pytest.skip(f'Needs {path}')
    return build(*fixture())


def test_rail_decks_and_banks(city):
    land = city.land
    assert len(city.crossings) == 14
    for route in land.jokeri.routes.values():
        assert abs(np.diff(route.h)/np.diff(route.station)).max() < .053
        ground, wet = supported(land, route, land.height(route.xy), np.ones(len(route.xy), bool))
        rows = land.jokeri_inventory[route.key]
        bridges = [row for row in rows if row['kind'] == 'bridge']
        assert len(bridges) == 9
        for row in bridges:
            deck, = {city.shore.by_way[k].id for k in row['ways']}
            assert deck in city.crossings.by_id
            mask = (route.station >= row['start']+1) & (route.station <= row['end']-1)
            assert not wet[mask].any()
            assert np.max(abs(ground[mask] - route.h[mask])) < .06
    records = list(audit(city))
    assert len(records) == 28
    for record in records:
        assert record['mesh'] < .012, record
        assert record['seam'] < .07, record
        assert record['protrusion'] <= 0, record


def test_cycle_passages_and_upper_walks(city):
    passages = [d for d in city.crossings if d.get('passage')]
    assert len(passages) == 6
    for deck in passages:
        key = deck.get('passage')
        assert key not in city.shore.by_way
        path = city.ways.by_id[key].g
        assert city.surfaces.by_id[key].g.covers(path)
        xy = points_at(path, np.linspace(0, path.length, 151))
        inside = sh.contains_xy(deck.g.buffer(-.002), *xy.T)
        gap = mesh(deck, xy[inside])-deck.get('depth')-city.land.height(xy[inside])
        assert gap.min() > 2.6, key
    for key in ('w707213241', 'w707213243', 'w24399525', 'w25615805', 'w892958188'):
        upper = city.shore.by_way[key]
        path = city.ways.by_id[key].g
        assert np.isfinite(mesh(upper, points_at(path, [path.length/2]))).all()
    for key in ('w240517906', 'w583260811', 'w583260835', 'w583260838'):
        assert key not in city.shore.by_way
