import gzip
import hashlib
import json

import shapely as sh

from compiler.facades import redivide
from qa import mesh_audit
from scripts import house_cuts
from tests.test_house_passages import house, shell


def stage(path, tile, skyline):
    files = {'city/city.json': json.dumps({'cells': ['0_0']}).encode(), 'city/tiles/0_0.rc': gzip.compress(json.dumps(tile).encode()),
             'city/horizon.rc': gzip.compress(json.dumps({'skyline': skyline}).encode())}
    for name, data in files.items():
        (path/name).parent.mkdir(parents=True, exist_ok=True)
        (path/name).write_bytes(data)
    release = {name[5:]: hashlib.sha256(data).hexdigest() for name, data in files.items()}
    (path/'release.json').write_text(json.dumps({'format': 3, 'files': release}))


def content(path):
    return json.loads(gzip.decompress(path.read_bytes()))


def test_a_wall_without_its_neighbour_is_whole_again(tmp_path):
    pair = [shell('a', house(plan=sh.box(-10, -5, 0, 5))), shell('b', house(8., sh.box(0, -5, 10, 5)))]
    assert redivide({(0, 0): pair}, {b['id']: b['tri'] for b in pair}, set())
    cut = next(b for b in pair if b.get('cuts'))
    sky = {'0_0': [[0, 6, 'office', [], cut['id'], 0, None, None, cut['tri'], None, False, cut['cuts']]]}
    # Side by side the rows are right and nothing changes.
    stage(tmp_path, {'i': 0, 'k': 0, 'buildings': pair}, sky)
    before = {p: p.read_bytes() for p in tmp_path.rglob('*') if p.is_file()}
    assert house_cuts.mend(tmp_path) == {} and {p: p.read_bytes() for p in before} == before

    stage(tmp_path, {'i': 0, 'k': 0, 'buildings': [cut]}, sky)
    assert house_cuts.mend(tmp_path) == {cut['id']: len(cut['cuts'])}
    tile = content(tmp_path/'city/tiles/0_0.rc')
    assert tile['buildings'] == [{key: value for key, value in cut.items() if key != 'cuts'}]
    assert content(tmp_path/'city/horizon.rc')['skyline']['0_0'][0][11:] in ([], [None])
    assert mesh_audit.measure({(0, 0): tile['buildings']}, {})['valid']
    release = json.loads((tmp_path/'release.json').read_bytes())
    assert all(hashlib.sha256((tmp_path/'city'/name).read_bytes()).hexdigest() == sha for name, sha in release['files'].items())
    assert house_cuts.mend(tmp_path) == {}
