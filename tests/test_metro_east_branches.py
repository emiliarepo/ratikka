import pytest
from shapely import LineString

from qa.metro_east_branches import branch, coverage, inventory


def fixture(west=False):
    names = ('Itäkeskus', 'Puotila', 'Rastila', 'Vuosaari')
    order = list(range(3, -1, -1) if west else range(4))
    pairs = [(n, 10 + n) for n in order]
    ways = {20: order[:2], 21: order[1:]}
    tags = {20: dict(railway='subway', tunnel='yes'), 21: dict(railway='subway', bridge='yes')}
    xy, refs, stops = {}, {}, {}
    for n, name in enumerate(names):
        xy[n] = (200 * n, 0)
        xy[n + 4] = (200 * n + 20, 2)
        ways[10 + n] = [n, n + 4]
        code = f'H{n}'
        refs[n] = code
        tags[10 + n] = dict(name=name, ref=code)
        stops[code] = dict(stop_name=name, parent_station=str(n), stop_id=str(n + 10))
    # Extend both ends past the platform centres.
    xy[8], xy[9] = (-50, 0), (650, 0)
    ways[20].insert(0, 9 if west else 8)
    ways[21].append(8 if west else 9)
    call = dict(station='0', code='H0', stopId='10', s=110 if west else 0)
    points = [[s, 120 - s if west else s + 10, 5, 0] for s in (0, 55, 110)]
    direction = dict(id=int(west), stops=[call], points=points, trips=[dict(line='M2')])
    return dict(route=([20, 21], pairs), ways=ways, tags=tags, xy=xy, refs=refs,
                stops=stops, names=names, direction=direction, size=100, cells={'0_0'})


@pytest.mark.parametrize('west', [False, True])
def test_cross_running_uses_physical_branch_and_clips_structures(west):
    report = branch(**fixture(west))
    assert report['terminal'] == 'Vuosaari'
    assert report['metres'] == 600
    first, middle, last = report['legs']
    assert first['origin']['platform'] == (13 if west else 10)
    assert last['destination']['code'] == ('H0' if west else 'H3')
    assert first['tunnel'] == (200 if west else 190)
    assert middle['bridge'] == (190 if west else 200)
    assert last['missing'] == (['1_0', '2_0'] if west else ['4_0', '5_0', '6_0'])


def test_cells_include_sparse_crossings_and_exclude_corner_touches():
    line = LineString([(1, -1), (29, -29)])
    assert coverage(line, 10, {'1_-2'}) == dict(
        tiles=['0_-1', '1_-2', '2_-3'], missing=['0_-1', '2_-3'])


def test_disconnected_tracks():
    data = fixture()
    data['ways'][21][0] = 0
    with pytest.raises(ValueError):
        branch(**data)


def test_wrong_platform():
    data = fixture(True)
    data['refs'][1] = 'H0'
    with pytest.raises(ValueError):
        branch(**data)


@pytest.mark.parametrize('shift', [0, 1])
def test_bad_leadout(shift):
    data = fixture()
    points = data['direction']['points']
    if shift:
        points[1][3] += 5
    else:
        points[0][1], points[-1][1] = points[-1][1], points[0][1]
    with pytest.raises(ValueError):
        branch(**data)


def test_unpinned_input(tmp_path):
    (tmp_path / 'osm').mkdir()
    (tmp_path / 'osm/Helsinki.osm.pbf').write_bytes(b'wrong')
    with pytest.raises(ValueError):
        inventory(tmp_path, tmp_path)
