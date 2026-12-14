import gzip
import json

import numpy as np
import pytest

from compiler.geo import CACHE, OUT
from compiler.speeds import Span, audit, capped, check_hashes, rail_tag, spans


def test_reject_ambiguous_values():
    assert rail_tag({'railway':'tram','maxspeed':'15'}) == 15
    for extra in ({'highway':'primary'}, {'railway':'construction'}, {'maxspeed:forward':'10'},
                  {'maxspeed:conditional':'10 @ (wet)'}, {'maxspeed':'30 mph'}, {'maxspeed':'40;50'},
                  {'maxspeed':'00'}, {'maxspeed':'30.5'}, {'maxspeed':None}):
        assert rail_tag({'railway':'tram','maxspeed':'30', **extra}) is None
    assert rail_tag({'highway':'residential','maxspeed':'30'}) is None


def test_only_peak_can_lower_limits():
    sections = [Span(1,0,2,10,None), Span(2,2,4,60,60)]
    base = [70,70,70,70,30,70]
    assert capped([-1,0,1,2,3,4],base,sections).tolist() == [70,70,70,60,30,70]
    assert base[3] == 70
    for stations in ([0,1], [1,0], [1,np.nan]):
        with pytest.raises(ValueError):
            capped(stations,[30,30],sections)


def test_stale_cache(tmp_path):
    (tmp_path/'source').write_bytes(b'changed')
    with pytest.raises(ValueError,match='source'):
        check_hashes(tmp_path,{'source':'0'*64})


def test_missing_or_unreviewed_bridge():
    route = {'fallback':False,'points':[[25497000,6673000],[25497010,6673000]]}
    for way in (1,2):
        with pytest.raises(ValueError):
            spans('12-0',route,[[3,None,0],[4,1,1]],{1:{'tags':{'railway':'tram','maxspeed':'60'}}},way)
    with pytest.raises(ValueError):
        spans('12-0',dict(route,fallback=True),[],{},1)


@pytest.mark.skipif(not (CACHE/'rails/walks.json').exists(),reason='requires matched rail sources')
def test_directional_coverage_and_compiled_profile():
    report = audit(['12-0','12-1','13-0','13-1','11-0','11-1'])
    for key, items in report.items():
        assert items[0].start == 0
        assert all(a.end == b.start for a,b in zip(items,items[1:]))
        assert all(s.end > s.start for s in items)
        bridge = [s.way for s in items if s.peak is not None]
        if key.startswith('13-'):
            assert bridge == []
        else:
            assert bridge == ([576084801] if key in ('12-0','11-1') else [1024835263])
    if (OUT/'paths.rc').exists():
        with gzip.open(OUT/'paths.rc') as f:
            paths = json.load(f)['routes']
        for key in ('12-0','12-1'):
            path = paths[key]
            stations = np.linspace(0,path['length'],len(path['points'])) - path['lead']
            assert capped(stations,path['speed'],report[key]).tolist() == path['speed']
