import gzip

import pytest

from scripts import stage_matinkyla as stage
from scripts.city_release_v2 import canonical, sha


def direction(east):
    seam = [0, 1, 2, 3]
    calls = ['through', 'pick-up only' if east else 'drop-off only']
    old, new = [], []
    for i, call in enumerate(calls):
        trip = dict(id=str(i), date='2026-12-14', line='M2', tapiolaCall=call, fi='a', sv='b')
        times = list(range(3 if east and not i else 0, 19 if east and not i else 16))
        extended = list(range(16 if i else 19))
        old.append(dict(trip, arrivals=times, departures=times))
        new.append(dict(trip, arrivals=extended, departures=extended))
    base = dict(id=int(not east), points=[seam], trips=old)
    track = dict(id=base['id'], points=[seam.copy()], patterns=[dict(trips=new)],
                 stops=[dict(station=s) for s in (stage.WEST if east else stage.WEST[::-1])])
    return base, track


@pytest.mark.parametrize('east', [True, False])
def test_through_and_short_turn(east):
    base, track = direction(east)
    assert stage.service(base, track) == {'through': 1, 'turnback': 1}
    trips = track['patterns'][0]['trips']
    trips[1]['departures'] = list(range(19))
    with pytest.raises(ValueError, match='call count'):
        stage.service(base, track)


def test_seam_duplicate_and_timing():
    base, track = direction(True)
    track['points'][0][0] += 1
    with pytest.raises(ValueError, match='seam'):
        stage.service(base, track)
    base, track = direction(True)
    trips = track['patterns'][0]['trips']
    trips.append(trips[0])
    with pytest.raises(ValueError, match='duplicate'):
        stage.service(base, track)
    trips.pop()
    trips[0]['arrivals'] = [t+1 for t in trips[0]['arrivals']]
    with pytest.raises(ValueError, match='timing'):
        stage.service(base, track)


def test_misplaced_tile():
    with pytest.raises(ValueError, match='Misplaced'):
        stage.pack_tile(gzip.compress(canonical(dict(i=-2, k=1))), '2_1')


def test_protect_inputs(tmp_path):
    city = tmp_path / 'matin40'
    city.mkdir()
    with pytest.raises(ValueError, match='inside input'):
        stage.stage(tmp_path, tmp_path / 'west', city / 'new')
    with pytest.raises(FileExistsError):
        stage.stage(tmp_path, tmp_path / 'west', tmp_path)
    assert not list(city.iterdir())


def test_independent_inventory_check(tmp_path):
    payload = tmp_path / 'matinkyla.json'
    payload.write_bytes(b'original')
    raw = canonical({'files': {payload.name: sha(payload.read_bytes())}})
    mark = tmp_path / 'candidate.json'
    mark.write_bytes(raw)
    stage.verify(tmp_path, sha(raw))
    (tmp_path / 'release.json').touch()
    with pytest.raises(ValueError, match='surplus'):
        stage.verify(tmp_path, sha(raw))
    (tmp_path / 'release.json').unlink()
    payload.write_bytes(b'changed')
    with pytest.raises(ValueError, match='Changed candidate file'):
        stage.verify(tmp_path, sha(raw))
    mark.write_bytes(raw + b' ')
    with pytest.raises(ValueError, match='inventory'):
        stage.verify(tmp_path, sha(raw))


@pytest.fixture
def staging_inputs(tmp_path, monkeypatch):
    city = tmp_path / 'matin40'
    archive = tmp_path / 'geometry20'
    city.mkdir()
    archive.mkdir()
    cells = ['24_-15', '1_0']
    monkeypatch.setattr(stage, 'TILE_COUNT', len(cells))
    raw = canonical(dict(cells=cells, partial=False, extras=sorted(stage.EXTRAS)))
    (city / 'city.json').write_bytes(raw)
    for name in (set(stage.v2.BASE) | stage.EXTRAS) - {'city.json'}:
        (city / name).write_bytes(b'local')
    (city / 'service.rc').write_bytes(b'private')
    west = tmp_path / 'west'
    west.write_bytes(b'west')
    index = {}
    for name in stage.TRUNK - {'release.json'}:
        path = archive / name
        path.parent.mkdir(exist_ok=True)
        path.write_bytes(canonical({'attribution': 'credit'}) if name == 'city.json' else b'archive')
        index[name] = sha(path.read_bytes())
    (archive / 'release.json').write_bytes(canonical(index))
    monkeypatch.setattr(stage, 'ARCHIVE', sha(canonical(index)))
    monkeypatch.setattr(stage, 'TERRAIN', sha(raw))
    monkeypatch.setattr(stage, 'SUPPLEMENT', sha(b'west'))
    monkeypatch.setattr(stage.v2, 'verify_v2', lambda *args, **kwargs: None)
    monkeypatch.setattr(stage, 'inspect', lambda root: {})
    monkeypatch.setattr(stage, 'pack_tile', lambda data, key: data)
    (city / 'tiles').mkdir()
    for key in cells:
        (city / 'tiles' / (key + '.rc')).write_bytes(b'tile')
    return city, west, raw


def test_staging_keeps_archive_separate_and_reproducible(tmp_path, staging_inputs):
    city, west, raw = staging_inputs
    first = tmp_path / 'first'
    second = tmp_path / 'second'
    stage.stage(tmp_path, west, first)
    stage.stage(tmp_path, west, second)
    assert (first / 'candidate.json').read_bytes() == (second / 'candidate.json').read_bytes()
    assert (first / 'trunk/metro-world.rc').read_bytes() == b'archive'
    for name in ('release.json', 'metro-world.rc', 'metro.rc', 'service.rc'):
        assert not (first / 'city' / name).exists()
    assert (city / 'city.json').read_bytes() == raw


@pytest.mark.parametrize('fit_hertsi', [False, True])
def test_west_doors_add_only_one_inventory_entry(tmp_path, staging_inputs, monkeypatch, fit_hertsi):
    _, west, _ = staging_inputs
    doors = tmp_path / 'export.json'
    data = b'{"notDeployable":true}\n'
    doors.write_bytes(data)
    monkeypatch.setattr(stage, 'WEST_DOORS', sha(data))
    monkeypatch.setattr(stage.hertsi, 'fit', lambda tile, archived: b'fitted')
    plain, packed = tmp_path / 'plain', tmp_path / 'packed'
    stage.stage(tmp_path, west, plain, fit_hertsi=fit_hertsi)
    stage.stage(tmp_path, west, packed, fit_hertsi=fit_hertsi, west_doors=doors)
    expected = stage.v2.strict((plain / 'candidate.json').read_bytes())
    assert 'west-doors.json' not in expected['files']
    expected['files']['west-doors.json'] = sha(data)
    assert (packed / 'candidate.json').read_bytes() == canonical(expected)
    assert (packed / 'west-doors.json').read_bytes() == data
    assert (packed / 'matinkyla.json').read_bytes() == west.read_bytes()
    assert (packed / 'city/tiles/24_-15.rc').read_bytes() == (b'fitted' if fit_hertsi else b'tile')


def test_reject_unverified_west_doors(tmp_path, staging_inputs):
    _, west, _ = staging_inputs
    doors, output = tmp_path / 'doors', tmp_path / 'output'
    with pytest.raises(FileNotFoundError):
        stage.stage(tmp_path, west, output, west_doors=doors)
    doors.write_bytes(canonical(dict(notDeployable=True, stations=[], points=[])))
    with pytest.raises(ValueError, match='western door'):
        stage.stage(tmp_path, west, output, west_doors=doors)
    assert not output.exists()
