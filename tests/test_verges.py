"""Street kerbs around real openings, tile edges and ordinary pavements."""

import numpy as np
import shapely as sh

from compiler.verges import ribbons


def unpack(runs):
    return [np.cumsum(np.reshape(run, (-1, 3)), axis=0) for run in runs]


def test_stone_turns_out_of_the_road_and_tapers_at_both_sides_of_an_opening():
    road = sh.box(20, 10, 170, 20)
    opening = sh.box(80, 19, 86, 21)
    line = sh.LineString([(170, 20), (20, 20)]).difference(opening)
    runs = unpack(ribbons(line, road, opening, sh.box(0, 0, 192, 192)))
    assert len(runs) == 2
    for run in runs:
        assert np.all(np.diff(run[:, 0]) > 0)
        assert np.all(run[:, 1] == 2000)
        assert min(run[:, 2]) == 1 and max(run[:, 2]) == 11
        assert np.all(run[:, 0] <= 8000) or np.all(run[:, 0] >= 8600)


def test_one_kerb_crosses_a_seam_at_full_height_and_paint_stays_flat():
    road = sh.box(180, 10, 201, 20)
    line = sh.LineString([(180, 20), (201, 20)])
    empty = sh.GeometryCollection()
    west = sh.box(0, 0, 192, 192)
    east = sh.box(192, 0, 384, 192)
    (a,) = unpack(ribbons(line, road, empty, west))
    (b,) = unpack(ribbons(line, road, empty, east))
    assert a[-1].tolist() == [19200, 2000, 11]
    assert b[0].tolist() == [0, 2000, 11]
    paint = unpack(ribbons(line, road, empty, west, True))
    assert len(paint) == 4 and all(np.all(run[:, 2] == 0) for run in paint)


def test_a_cycleway_beyond_the_street_register_needs_no_road_paint():
    from compiler.verges import survey

    layers = {key: sh.STRtree([]) for key in ('road', 'grass', 'drive')}
    layers['cycle'] = sh.STRtree([sh.box(20, 10, 170, 20)])
    layers['walk'] = sh.STRtree([sh.box(20, 20, 170, 25)])
    tile = dict(i=0, k=0, edges='')
    assert survey(tile, layers, []) is None
    assert 'kerbRuns' not in tile


def test_fitted_tile_keeps_its_heights_and_uses_the_neighbouring_crossing(tmp_path, monkeypatch):
    from compiler import verges
    from compiler.geo import pack
    from compiler.edges import _runs, _unpack, encode
    from base64 import b64decode
    from compiler.layout import GRASS, ROAD

    layers = {key: sh.STRtree([]) for key in ('walk', 'cycle', 'drive')}
    layers['road'] = sh.STRtree([sh.box(170, 10, 210, 20.55)])
    layers['grass'] = sh.STRtree([sh.box(170, 20.55, 210, 26)])
    monkeypatch.setattr(verges, 'load', lambda source: layers)
    fresh = {'props': []}
    (tmp_path / 'tiles').mkdir()
    pack(tmp_path / 'tiles/0_0.rc', fresh)
    pack(tmp_path / 'tiles/1_0.rc', {'props': [['zebra', 193, 1, 20.55, 0, 4]]})
    ground = np.full((194, 194), GRASS, 'u1')
    fitted = dict(
        i=0, k=0, factor=1, hPlanes='fitted', ground=encode(ground), edges=encode(_runs(np.zeros((2, 194, 194), 'u1')))
    )
    # A registered road that has not been built leaves the grass alone.
    assert verges.install(tmp_path, ['0_0', '1_0'], dict(crossings=[]), kept={(0, 0): fitted})['kerbs'] == 0
    ground[:20, :] = ROAD
    fitted.update(
        ground=encode(ground),
        edges=encode(np.concatenate([np.full(194, 16, 'u1'), _runs(np.zeros((2, 194, 194), 'u1'))])),
    )
    counts = verges.install(tmp_path, ['0_0', '1_0'], dict(crossings=[]), kept={(0, 0): fitted})
    assert counts['kerbs'] == 1 and fitted['hPlanes'] == 'fitted'
    (run,) = unpack(fitted['kerbRuns'])
    assert run[-1].tolist() == [18800, 2055, 1]
    # A sample five centimetres into the road must not show a strip of pale stone.
    painted = np.frombuffer(b64decode(fitted['ground']), 'u1').reshape(ground.shape)
    assert painted[21, 181] == ROAD and painted[22, 181] == GRASS
    # The mesh alone supplies the stone. No second painted sliver can
    # escape behind it when the ground shader joins neighbouring samples.
    _, vertical, _, _ = _unpack(painted, np.frombuffer(b64decode(fitted['edges']), 'u1'))
    assert 0 < vertical[21, 181] < 34
    assert verges.read_tile(tmp_path, '0_0') == fresh


def test_cycle_lane_tip_that_rounds_to_a_line_is_not_a_road_boundary():
    from compiler.verges import survey
    layers = {key: sh.STRtree([]) for key in ('walk', 'grass', 'drive')}
    layers['road'] = sh.STRtree([sh.box(0, 0, 10, 10)])
    tip = sh.Polygon([(5, 10), (6, 10), (6, 12), (5.001, 12), (5.001, 14), (5, 14)])
    layers['cycle'] = sh.STRtree([tip])
    assert survey(dict(i=0, k=0), layers, []) is None


def test_a_street_on_a_bridge_leaves_the_way_underneath_alone():
    from base64 import b64decode

    from compiler.edges import _runs, encode
    from compiler.layout import CYCLE, GRASS, ROAD
    from compiler.verges import survey, upper

    layers = {key: sh.STRtree([]) for key in ('walk', 'grass', 'drive')}
    layers['road'] = sh.STRtree([sh.box(20, 10, 170, 20)])
    layers['grass'] = sh.STRtree([sh.box(20, 20, 170, 26)])
    layers['cycle'] = sh.STRtree([sh.box(20, 7, 170, 10)])
    ground = np.full((194, 194), GRASS, 'u1')
    ground[11:21, 21:171] = ROAD
    ground[:, 81:111] = CYCLE

    def run(paths):
        cuts = np.full(np.count_nonzero(ground[:, :-1] != ground[:, 1:]) + np.count_nonzero(ground[:-1] != ground[1:]), 16, 'u1')
        edges = encode(np.concatenate([cuts, _runs(np.zeros((2, 194, 194), 'u1'))]))
        tile = dict(i=0, k=0, factor=1, ground=encode(ground), edges=edges)
        assert survey(tile, layers, [], upper(paths))
        painted = np.frombuffer(b64decode(tile['ground']), 'u1').reshape(ground.shape)
        lines = unpack(tile['kerbRuns']) + unpack(tile.get('cycleDashes', []))
        return painted, [sh.LineString(line[:, :2] / 100) for line in lines]

    under = sh.box(80, 0, 110, 40)
    painted, lines = run(dict(crossings=[]))
    assert not (painted[:, 81:111] == CYCLE).all() and any(line.intersects(under) for line in lines)
    painted, lines = run(dict(crossings=[dict(outline=[[80, 0], [110, 0], [110, 40], [80, 40]])]))
    assert (painted[:, 81:111] == CYCLE).all() and not any(line.intersects(under) for line in lines)
    # The street keeps its kerbs on both sides of the bridge.
    assert any(line.bounds[2] < 80 for line in lines) and any(line.bounds[0] > 110 for line in lines)
