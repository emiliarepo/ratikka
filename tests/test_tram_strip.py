"""Reservation repair is independent of route coverage and must preserve crossings."""
from types import SimpleNamespace

import pytest
import shapely as sh

from compiler.geo import Feature, Layer
from compiler.layout import GRASS, ROAD
from compiler.tram_strip import outside_run, resolve_reservations


def fixture():
    strip = Feature('s1', sh.box(-200,-3,0,3), dict(material=ROAD, road=True,
        alatyyppi='Ajorata, muu', alueen_kayttotarkoitus='Joukkoliikennekatu',
        materiaali='Ei tiedossa', alueen_nimi='Test'))
    def rail(key, z):
        return Feature(key, sh.LineString([(-210,z),(-180,z),(-150,z+4),
                        (-50,z+4),(-20,z),(10,z)]), dict(railway='tram', name='Test'))
    return SimpleNamespace(streets=Layer([strip]), tracks=Layer([rail('a',-1.5),rail('b',1.5)]),
                           platforms=Layer([]), ways=Layer([]), issue=lambda *_: None)


def test_off_route_pair_keeps_source_geometry():
    city = fixture()
    strip = city.streets.by_id['s1']
    assert 122 < outside_run(city.tracks.by_id['b'].g, strip.g) < 124
    before = [f.g.wkb for f in [strip,*city.tracks]]
    resolve_reservations(city)
    assert strip.get('material') == GRASS and not strip.get('road')
    assert before == [f.g.wkb for f in [strip,*city.tracks]]


@pytest.mark.parametrize('which,tags', [
    ('a', {'bridge':'yes'}), ('b', {'level':'1'}), ('a', {'tunnel':'yes'}),
    ('b', {'name':'Other'}), ('b', {'embedded_rails':'yes'}),
    ('s1', {'bridge':'yes'}), ('s1', {'tunnel':'yes'}),
    ('s1', {'layer':'1'}), ('s1', {'level':'-1'}),
    ('s1', {'materiaali':'Asfalttibetoni'}), ('s1', {'alueen_kayttotarkoitus':'Katu'}),
])
def test_ambiguous_or_surveyed(which, tags):
    city = fixture()
    (city.streets if which=='s1' else city.tracks).by_id[which].p.update(tags)
    resolve_reservations(city)
    assert city.streets.by_id['s1'].get('material') == ROAD


@pytest.mark.parametrize('layer', ['ways','platforms'])
def test_protected_crossing(layer):
    city = fixture()
    setattr(city, layer, Layer([Feature('p',sh.box(-110,-8,-108,8),dict(highway='cycleway'))]))
    resolve_reservations(city)
    assert city.streets.by_id['s1'].get('material') == ROAD


def test_end_approaches_are_not_skew():
    assert outside_run(sh.LineString([(-500,1),(500,1)]),sh.box(-100,-3,100,3)) == 0
