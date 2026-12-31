import gzip
import hashlib
import json
from pathlib import Path
import subprocess
import sys

import pytest

from compiler import far_view, short_paths
from compiler.short_paths import make, restore, same, shorten

TRACK = [[round(i*1.0003, 4), 2.5, -round(i/7+.001, 3)] for i in range(60)]
PATHS = {'version': 1, 'routes': {'12-0': {'points': TRACK, 'speed': [20]*40+[33.5]*20}},
         'crossings': [{'way': 'w1', 'depth': None, 'rim': [[1.25, 3, -4.5, 0.0]]*5, 'faces': [
             [6, 'w1', [1801.5, 23.131, -1934.418, 1794.137, 22.92, -1926.684]*6]]}],
         'empty': [], 'uneven': [[1, 2], [3]], 'zero': [[-0.0, 1]]*8, 'fine': [[1/3, 2/3]]*8, 'flags': [True]*20}


def test_every_value_comes_back():
    short = shorten(PATHS)
    assert same(restore(json.loads(json.dumps(short))), PATHS)
    assert set(short['routes']['12-0']['points']) == {'~rows'} and set(short['routes']['12-0']['speed']) == {'~runs'}
    assert set(short['crossings'][0]['faces'][0][2]) == {'~corners'}
    assert short['zero'] == PATHS['zero'] and short['fine'] == PATHS['fine'] and short['flags'] == PATHS['flags']


def test_a_sign_or_a_missing_value_is_a_difference():
    assert same([3, 0.0], [3.0, 0]) and not same([0.0], [-0.0]) and not same([1], [1, 2]) and not same([1], [True])


def test_a_city_gets_the_file_once_and_knows_its_paths(tmp_path):
    raw = gzip.compress(json.dumps(PATHS).encode())
    (tmp_path/'paths.rc').write_bytes(raw)
    (tmp_path/'city.json').write_text('{"extras":["piers.rc"]}')
    files = {}
    for _ in range(2):
        short_paths.save(tmp_path, files)
    data = (tmp_path/short_paths.NAME).read_bytes()
    assert json.loads((tmp_path/'city.json').read_text())['extras'] == ['piers.rc', short_paths.NAME]
    assert files[short_paths.NAME] == hashlib.sha256(data).hexdigest() and set(files) == {'city.json', short_paths.NAME}
    assert json.loads(gzip.decompress(data))['of'] == hashlib.sha256(raw).hexdigest()


def test_a_changed_value_stops_the_step(monkeypatch):
    monkeypatch.setattr(short_paths, 'whole', lambda values: (0, [round(value) for value in values]))
    with pytest.raises(ValueError):
        make(gzip.compress(json.dumps(PATHS).encode()))


@pytest.mark.parametrize('tool', [far_view, short_paths])
def test_a_tool_never_writes_through_a_link_into_the_city_of_somebody_else(tool, tmp_path, monkeypatch, capsys):
    (tmp_path/'theirs').mkdir()
    (tmp_path/'city').symlink_to(tmp_path/'theirs')
    monkeypatch.setattr('sys.argv', ['tool', str(tmp_path/'city')])
    with pytest.raises(SystemExit):
        tool.main()
    assert 'invalid own_city value' in capsys.readouterr().err
    assert not list((tmp_path/'theirs').iterdir())


def test_the_site_is_packed_without_extra_packages():
    # The jobs that fetch and pack a city run on plain Python.
    code = "import sys; sys.modules.update(numpy=None, shapely=None); sys.path.insert(0, 'scripts'); import package_site"
    result = subprocess.run([sys.executable, '-c', code], cwd=Path(__file__).parent.parent, capture_output=True, text=True)
    assert result.returncode == 0, result.stderr
