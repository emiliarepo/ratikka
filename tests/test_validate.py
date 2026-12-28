"""Check packed tiles, including clearances across their edges."""
from base64 import b64encode

import pytest

from compiler import validate
from compiler.geo import compact, pack


def city(root, plants, houses=()):
    route = dict(points=[[x, 1, 0] for x in range(41)], speed=[30]*41,
                 first=17, last=22, length=40, stops=[])
    pack(root/'paths.rc', dict(version=1, routes={'12-0': route}, turns={'12-0': {}}, bridges=[]))
    pack(root/'timetable.rc', dict(version=1, routes={'12-0': []}))
    (root/'city.json').write_bytes(compact(dict(version=1, tileSize=8, cells=['0_0', '1_0'])))
    def field(n):
        return b64encode(bytes(n)).decode()
    for i in range(2):
        pack(root/f'tiles/{i}_0.rc', dict(i=i, k=0, factor=1, h=field(162), ground=field(100),
                                          blocked=field(11), plants=plants if i else [],
                                          buildings=[] if i else houses))


def test_tree_clearance_in_sparse_tiles(tmp_path, monkeypatch):
    monkeypatch.setattr(validate, 'OUT', tmp_path)
    monkeypatch.setattr(validate, 'TREE_BATCH', 1)
    city(tmp_path, [])
    assert validate.check()['trees'] == 0
    tree = [8.5, 1, 5, 8, 'street maple', 42, 'survey']
    city(tmp_path, [tree])
    assert validate.check()['trees'] == 1
    house = dict(id='b1', base=1, top=5, tri=b64encode(bytes(18)).decode(),
                 rings=[[[[6, 4], [9, 4], [9, 6], [6, 6]]]])
    clear = [11, 1, 7, 9, 'birch', 7]
    city(tmp_path, [clear, tree], [house])
    with pytest.raises(AssertionError, match='Trees inside buildings'):
        validate.check()
    tree[2] = 2.99
    city(tmp_path, [clear, tree])
    with pytest.raises(AssertionError):
        validate.check()
