"""The files in web/models belong to the scripts in scripts/models."""
import gzip
import hashlib
import json
from pathlib import Path

import pytest

from scripts.models import build

FILES = sorted(build.MODELS.glob('*.bin'))
MB = 1024*1024


def header(path):
    data = gzip.decompress(path.read_bytes())
    assert data[:4] == b'RCM1'
    return json.loads(data[8:8+int.from_bytes(data[4:8], 'little')])


@pytest.mark.parametrize('path', FILES, ids=lambda p: p.stem)
def test_a_model_comes_from_the_script_in_the_tree(path):
    made = header(path)['sources']
    assert f'{path.stem}.py' in made
    now = {name: hashlib.sha256((build.HERE/name).read_bytes()).hexdigest()[:16] for name in made}
    assert made == now, f'Run python3 scripts/models/build.py {path.stem}'


def test_models_stay_small():
    sizes = {p.stem: p.stat().st_size for p in FILES}
    assert all(size < 1.5*MB for size in sizes.values()), sizes
    assert sum(sizes.values()) < 12*MB, sizes


@pytest.mark.skipif(not build.blender(), reason='needs Blender')
@pytest.mark.parametrize('path', FILES, ids=lambda p: p.stem)
def test_the_same_script_gives_the_same_bytes(path, tmp_path):
    out = tmp_path/path.name
    build.make(path.stem, out)
    assert Path(out).read_bytes() == path.read_bytes()
