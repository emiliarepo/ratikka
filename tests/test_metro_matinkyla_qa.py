from hashlib import sha256
from urllib.parse import urljoin, urlsplit
from urllib.request import urlopen

import pytest

from qa import metro_matinkyla as qa


@pytest.fixture
def western_inputs(tmp_path, monkeypatch):
    archive = tmp_path / 'geometry20'
    terrain = tmp_path / 'terrain'
    archive.mkdir()
    terrain.mkdir()
    for pin, path in [
        ('REVISION', archive / 'release.json'),
        ('KIVEN_TERRAIN', terrain / 'city.json'),
        ('MATINKYLA', tmp_path / 'inner'),
        ('KIVENLAHTI', tmp_path / 'outer'),
    ]:
        data = pin.encode()
        path.write_bytes(data)
        monkeypatch.setattr(qa, pin, sha256(data).hexdigest())
    return dict(local=tmp_path, terrain=terrain, matinkyla=tmp_path / 'inner', kivenlahti=tmp_path / 'outer')


def test_kivenlahti_loopback(western_inputs):
    with qa.western_city(**western_inputs) as url:
        assert urlsplit(url).hostname == '127.0.0.1'
        assert urlsplit(url).query == 'qa&west=kivenlahti&localTerrain'
        for name, expected in [('city/city.json', b'KIVEN_TERRAIN'), ('trunk/release.json', b'REVISION'),
                               ('matinkyla.json', b'MATINKYLA'), ('kivenlahti.json', b'KIVENLAHTI')]:
            with urlopen(urljoin(url, name)) as response:
                assert response.read() == expected


@pytest.mark.parametrize('name', ['geometry20/release.json', 'terrain/city.json', 'inner', 'outer'])
def test_reject_changed_western_input(western_inputs, name):
    (western_inputs['local'] / name).write_bytes(b'changed')
    with pytest.raises(ValueError), qa.western_city(**western_inputs):
        pytest.fail('Served unverified inputs')


@pytest.mark.parametrize('name', ['matinkyla', 'kivenlahti'])
def test_kivenlahti_requires_both_supplements(western_inputs, name):
    del western_inputs[name]
    with pytest.raises(ValueError), qa.western_city(**western_inputs):
        pytest.fail('Served incomplete inputs')


def test_compact_western_city(western_inputs, monkeypatch):
    root = western_inputs['local']
    (root / 'geometry20').rename(root / 'trunk')
    (root / 'terrain').rename(root / 'city')
    (root / 'inner').rename(root / 'matinkyla.json')
    (root / 'outer').rename(root / 'kivenlahti.json')
    monkeypatch.setattr(qa, 'COMPACT_TERRAIN', qa.KIVEN_TERRAIN)
    with qa.western_city(candidate=root) as url:
        with urlopen(urljoin(url, 'city/city.json')) as response:
            assert response.read() == b'KIVEN_TERRAIN'
        with urlopen(urljoin(url, 'trunk/release.json')) as response:
            assert response.read() == b'REVISION'
    (root / 'city/city.json').write_bytes(b'changed')
    with pytest.raises(ValueError, match='compact regional city'), qa.western_city(candidate=root):
        pytest.fail('Served changed regional city')
