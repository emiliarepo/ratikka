from types import SimpleNamespace

import numpy as np
import pytest
import shapely as sh

from compiler.geo import Feature, Layer, X0, Z0
from compiler.dry_bridges import landings, models, separate


def site():
    def way(key, coords, **tags):
        return Feature(key, sh.LineString(np.array(coords) + [X0, Z0]), tags)

    ways = [way('rail', [(45, 5), (45, 55)], railway='rail', bridge='yes', layer='1'),
            way('lower', [(55, 5), (55, 55)], highway='tertiary')]
    for i, z in enumerate((16, 30)):
        ways.append(way(f'deck{i}', sh.box(10, z, 90, z+14).exterior.coords,
                        man_made='bridge', layer='2', **{'bridge:structure': 'beam'}))
        ways.append(way(f'road{i}', [(10, z+7), (90, z+7)], highway='primary',
                        bridge='yes', layer='2'))
    return Layer(ways)


def test_paired_beams_separate_surveys_and_keep_lower_crossings():
    upper = np.full((60, 100), 34.)
    floor = np.full_like(upper, 18.)
    profiles = separate(site(), Layer([]), upper, floor)
    decks = list(models(profiles, Layer([])))
    assert [d.get('members') for d in decks] == [['road0'], ['road1']]
    for deck in decks:
        assert deck.get('faces')
        assert deck.get('axis')[5:7] == pytest.approx([34, 34])
    assert np.all(upper[16:45, 55] == 18)
    assert upper[8, 55] == upper[25, 10] == 34

    upper[23, 10] = 31
    upper[37, 85] = 35
    landings(SimpleNamespace(h=upper, water=np.zeros_like(upper, bool)), decks)
    assert 33.95 < upper[23, 10] < 34
    assert 33.95 < upper[37, 85] < 34
    assert np.all(upper[16:45, 55] == 18)
    assert upper[8, 55] == 34


@pytest.mark.parametrize('missing', ['deck1', 'lower', 'rail', 'road0', 'gap', 'dry', 'continuous'])
def test_ambiguous_surveys_are_untouched(missing):
    upper = np.full((60, 100), 34.)
    floor = np.full_like(upper, 33. if missing == 'gap' else 18.)
    if missing == 'continuous':
        upper[23, 45:56] = 18
    before = upper.copy()
    ways = Layer(w for w in site() if w.id != missing)
    water = Layer([Feature('lake', sh.box(X0+40, Z0+20, X0+42, Z0+22), {})]
                  if missing == 'dry' else [])
    assert not separate(ways, water, upper, floor)
    np.testing.assert_array_equal(upper, before)
