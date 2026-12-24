"""Register facts reach only the building whose outline they describe."""
import json

import shapely as sh
from shapely.geometry import mapping

from compiler.geo import ORIGIN
from compiler.register import Register


def row(x, z, width, depth, **fields):
    g = sh.box(ORIGIN[0]+x, ORIGIN[1]-z-depth, ORIGIN[0]+x+width, ORIGIN[1]-z)
    return dict(geometry=mapping(g), properties=dict(kavu=1974, julkisivu_s='Tiili') | fields)


def test_same_outline_gives_year_and_cladding():
    register = Register([row(0, 0, 40, 12), row(60, 0, 10, 10, kavu=1999, julkisivu_s='Puu')])
    assert register.match(sh.box(.5, .3, 40.4, 12.2)) == (1974, 'brick')
    assert register.match(sh.box(60, 0, 70, 10)) == (1999, 'wood')


def test_neighbours_and_whole_rows_do_not_match():
    register = Register([row(0, 0, 40, 12)])
    assert register.match(sh.box(0, 0, 10, 12)) == (None, None)
    assert register.match(sh.box(39, 0, 79, 12)) == (None, None)
    assert register.match(sh.box(200, 0, 240, 12)) == (None, None)


def test_missing_values_stay_unknown():
    register = Register([row(0, 0, 40, 12, kavu=999999999, julkisivu_s=None), dict(geometry=None, properties={})])
    assert register.match(sh.box(0, 0, 40, 12)) == (None, None)
    assert Register().match(sh.box(0, 0, 40, 12)) == (None, None)


def test_storeys_and_floor_area_need_real_numbers():
    register = Register([row(0, 0, 40, 12, kerrosten_lkm=4, kerala=1900),
                         row(60, 0, 10, 10, kerrosten_lkm=999999999, kerala=999999999)])
    assert register.size(sh.box(0, 0, 40, 12)) == (4, 1900)
    assert register.size(sh.box(60, 0, 70, 10)) == (None, None)
    assert register.size(sh.box(200, 0, 240, 12)) == (None, None)


def test_pages_are_read_and_the_manifest_is_not(tmp_path):
    (tmp_path/'000000.json').write_text(json.dumps(dict(features=[row(0, 0, 40, 12)])))
    (tmp_path/'manifest.json').write_text('{}')
    assert Register.read(tmp_path).match(sh.box(0, 0, 40, 12)) == (1974, 'brick')
    assert Register.read(tmp_path/'none').match(sh.box(0, 0, 40, 12)) == (None, None)
