"""Line 15 boarding geometry, independent of the city bake."""
from copy import deepcopy
from types import SimpleNamespace

import numpy as np
import pytest

from compiler.geo import CACHE
from compiler.jokeri import load
from compiler.jokeri_platforms import fit, settings
from qa.jokeri_platforms import audit


def test_open_way_fallback():
    stop = dict(code='H0744', s=60., side=1)
    rail = SimpleNamespace(key='15-1', line=SimpleNamespace(length=100), stops=[stop])
    profile = SimpleNamespace(routes={rail.key: rail}, platforms={})
    fit(profile)
    assert settings(rail, stop) == dict(length=45, width=3, midOffset=0, way=[])
    assert settings(SimpleNamespace(key='12-1'), stop) == {}
    stop['code'] = 'H0710'
    with pytest.raises(ValueError, match='H0710'):
        fit(profile)


@pytest.fixture(scope='module')
def fitted():
    for path in ('osm/Helsinki.osm.pbf', 'rails/network.json', 'rails/routes.json', 'hsl/schedule.json'):
        if not (CACHE/path).exists():
            pytest.skip(f'Needs {path}')
    profile = load()
    source = deepcopy(profile)
    return source, fit(profile)


def test_fit_preserves_evidence_and_identity(fitted):
    source, profile = fitted
    assert source.schedule == profile.schedule
    assert source.crossovers == profile.crossovers
    assert source.platforms == profile.platforms
    assert source.issues == profile.issues and len(profile.issues) == 27
    for key, rail in profile.routes.items():
        original = source.routes[key]
        np.testing.assert_array_equal(original.xy, rail.xy)
        assert original.props == rail.props
        assert len(rail.jokeri_platforms) == 34
        for before, stop in zip(original.stops, rail.stops, strict=True):
            code = stop['code']
            assert stop == {**before, 's': stop['s']}
            assert before['s']-stop['s'] == pytest.approx(1 if code == 'H0710' else 0)
            d = settings(rail, stop)
            if code in source.platforms:
                for field in ('way', 'width'):
                    assert d[field] == source.platforms[code][field]
            mid = stop['s'] + d['midOffset']
            assert mid-d['length']/2 >= -1e-6
            assert mid+d['length']/2 <= rail.line.length+1e-6


def test_articulated_sweep_and_level_sills(fitted):
    _, profile = fitted
    rows = audit(profile)
    assert len(rows) == 68 and profile.issues.keys() <= rows.keys()
    for code, row in rows.items():
        assert row['body'] > .02, (code, row)
        assert row['track'] > 1.255, (code, row)
        assert row['flat'] > .7, (code, row)
        assert .11 < row['near'] <= row['far'] < .18, (code, row)
