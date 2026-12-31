"""Offline regression checks for the regional package and its embedded V2 archive."""
from unittest.mock import patch

import pytest

from scripts import city_release, city_release_v2 as v2, city_release_v3 as v3, sync_city_r2
from tests.test_city_release_v2 import kit, with_marker


@pytest.fixture(scope='module')
def regional():
    old, trunk = with_marker(kit())
    meta = v2.strict(old['city.json'])
    meta['service']['feed'] = {'feed_version': 'fixture'}
    meta['extras'] = sorted(v3.EXTRAS)
    meta['cells'] += [f'{i}_200' for i in range(18298 - len(meta['cells']))]
    data = {n: old.get(n, b'tile') for n in v3.names(meta)}
    data.update({'trunk/' + n: old[n] for n in v3.ARCHIVE})
    data['city.json'] = v2.canonical(meta)
    data['traffic.rc'] = v2.canonical({'modes': {'cycle': [{'w': 1}]}})
    for name, count in v3.SUPPLEMENTS.items():
        doors = [] if name in ('matinkyla.json', 'kivenlahti.json') else [{'x': 0, 'z': 0}]
        data[name] = v2.canonical({'week': '2026-12-14', 'stations': [{'id': 'station', 'entrances': doors}] * count})
    paths = v2.body(old['paths.rc'])
    table = v2.body(old['timetable.rc'])
    for k, size in [('P-0', 747), ('I-0', 728)]:
        paths['routes'][k] = {'vehicle': 'sm5', 'stops': [0] * 26}
        table['routes'][k] = [0] * size
    data['paths.rc'] = v2.canonical(paths)
    data['network.rc'] = data['timetable.rc'] = v2.canonical(table)
    data['service.rc'] = v2.canonical({**table, 'feed': meta['service']['feed']})
    with patch.multiple(v3, TRUNK=trunk, PRODUCER='d' * 64):
        yield data


def verify(data, *, change=None, producer='d' * 64):
    files = {n: v2.sha(b) for n, b in data.items()}
    release = v2.canonical({'files': files, 'format': 3})
    revision = v2.sha(release)
    objects = {**data, 'release.json': release, **(change or {})}
    with patch.object(v3, 'CANDIDATE', revision):
        return city_release.verify_release(objects.__getitem__, revision, expected_app=producer)


def test_regional_package(regional):
    assert len(verify(regional)) == 18298
    with pytest.raises(ValueError, match='producer'):
        verify(regional, producer='a' * 64)


def test_a_wider_city_passes_and_a_smaller_one_does_not(regional):
    meta = v2.strict(regional['city.json'])
    wider = {**meta, 'cells': [*meta['cells'], '-111_-8', '37_-102']}
    more = {f'tiles/{k}.rc': b'tile' for k in ('-111_-8', '37_-102')}
    assert len(verify({**regional, **more, 'city.json': v2.canonical(wider)})) == 18300
    with pytest.raises(ValueError, match='Invalid regional cells'):
        v3.names({**meta, 'cells': meta['cells'][:-1]})


def tables(regional):
    return [v2.strict(regional['city.json']), *(v2.body(regional[n+'.rc']) for n in ('paths', 'timetable', 'network', 'service'))]


def test_more_trains_pass_when_players_can_find_them_or_only_see_them(regional):
    def add(key, trips, listed=False, **route):
        meta, paths, timetable, network, service = tables(regional)
        paths['routes'][key] = {'stops': [0]*26, **route}
        timetable['routes'][key] = service['routes'][key] = [0]*trips
        if listed:
            network['routes'][key] = {}
        return meta, paths, timetable, network, service
    v3.check_service(*tables(regional))
    v3.check_service(*add('U-0', 5, listed=True, vehicle='sm5'))
    v3.check_service(*add('K-0', 5, passing=True))
    with pytest.raises(ValueError, match='A train without a line'):
        v3.check_service(*add('U-0', 5, vehicle='sm5'))
    # Another choice of tracks belongs to the same line, so the number of trains counts both.
    with pytest.raises(ValueError, match='Wrong Sm5 service for P-0'):
        v3.check_service(*add('P-0b', 1, of='P-0'))
    split = add('P-0b', 47, of='P-0')
    split[2]['routes']['P-0'] = split[4]['routes']['P-0'] = [0]*700
    v3.check_service(*split)


@pytest.mark.parametrize('files', [['minimap.rc'], ['minimap.rc', 'map-index.rc', 'map--3-12.rc', 'map-0--1.rc'], ['lamps.rc'], ['houses.rc'], ['land--3-12.rc', 'skyline-0--1.rc']])
def test_files_that_only_newer_cities_have_are_optional(regional, files):
    meta = v2.strict(regional['city.json'])
    meta['extras'] = [*meta['extras'], *files]
    listed = {**regional, 'city.json': v2.canonical(meta), **dict.fromkeys(files, b'map')}
    assert len(verify(listed)) == 18298
    with pytest.raises(ValueError, match='differs from manifest'):
        verify({**regional, 'minimap.rc': b'map'})


@pytest.mark.parametrize('name', ['service.rc', *v3.SUPPLEMENTS, 'trunk/metro-world.rc',
                                  'trunk/tiles/-41_-3.rc', 'tiles/-41_-3.rc'])
def test_public_get_detects_changed_bytes(regional, name):
    with pytest.raises(ValueError, match='digest mismatch'):
        verify(regional, change={name: b'changed'})


def test_even_rehashed_mixed_inputs_fail(regional):
    with pytest.raises(ValueError, match='differs from manifest'):
        verify({**regional, 'vehicle-mark.json': b'private'})
    with pytest.raises(ValueError, match='archived trunk'):
        verify({**regional, 'trunk/metro.rc': b'other'})
    with pytest.raises(ValueError, match='regional service'):
        verify({**regional, 'service.rc': v2.canonical({'week': '2026-12-07'})})
    paths = v2.body(regional['paths.rc'])
    paths['routes']['P-0']['vehicle'] = 'tram'
    with pytest.raises(ValueError, match='Sm5'):
        verify({**regional, 'paths.rc': v2.canonical(paths)})


def test_offline_stage_rejects_upload_links_and_surplus(tmp_path):
    city = tmp_path / 'city'
    city.mkdir()
    (tmp_path / 'release.json').write_bytes(v3.marker({}))
    argv = ['sync_city_r2.py', '--prepared-v3', str(tmp_path)]
    with patch.object(sync_city_r2, 'approved_upload') as upload:
        with patch('sys.argv', argv + ['--upload', v3.CANDIDATE]), pytest.raises(ValueError, match='Wrong regional inventory digest'):
            sync_city_r2.main()
        with patch('sys.argv', argv):
            (city / 'file').write_bytes(b'extra')
            with pytest.raises(ValueError, match='not exact'):
                sync_city_r2.main()
            (city / 'link').symlink_to('file')
            with pytest.raises(ValueError, match='link'):
                sync_city_r2.main()
        upload.assert_not_called()


def test_regional_upload_preserves_nested_keys_and_writes_marker_last(tmp_path):
    city = tmp_path / 'city'
    (city / 'trunk').mkdir(parents=True)
    name = 'trunk/metro.rc'
    (city / name).write_bytes(b'train')
    marker = v3.marker({name: sync_city_r2.sha(b'train')})
    rev = sync_city_r2.sha(marker)
    with patch.object(v3, 'CANDIDATE', rev), patch.object(sync_city_r2, 'store') as store:
        sync_city_r2.upload_city(city, marker, rev, {})
        assert [c.args[0] for c in store.call_args_list] == [f'city/r/{rev}/{n}' for n in (name, 'release.json')]
        store.reset_mock()
        (city / name).write_bytes(b'changed')
        with pytest.raises(ValueError, match='Staged asset changed'):
            sync_city_r2.upload_city(city, marker, rev, {})
        store.assert_not_called()


@pytest.mark.parametrize('modes', [{}, {'cycle': []}, {'car': [1], 'bus': [2], 'cycle': []}])
def test_regional_package_requires_cycle_circuits(regional, modes):
    with pytest.raises(ValueError, match='Missing cycle circuits'):
        verify({**regional, 'traffic.rc': v2.canonical({'modes': modes})})
