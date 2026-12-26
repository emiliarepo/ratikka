"""Stage steps use kept tiles again only while nothing that they read has changed."""
import json

import numpy as np
import pytest
import shapely as sh

from scripts import remember
from scripts.remember import Memory, Near, digest, keys, reuse


def tiles(folder, names, text='a'):
    (folder/'tiles').mkdir(exist_ok=True)
    for name in names:
        (folder/f'tiles/{name}.rc').write_text(text)


@pytest.fixture
def city(tmp_path):
    tiles(tmp_path, [f'{i}_{k}' for i in range(6) for k in range(6)])
    return tmp_path


UNITS = [[(1, 1)], [(4, 4)]]


def lines(x):
    return [sh.LineString([(x, 200), (x, 300)]), sh.LineString([(900, 800), (900, 900)])]


def changed(a, b):
    return [x != y for x, y in zip(a, b)]


def test_only_what_is_near_changes_a_key(city):
    def now(x=200., value=1, common='map'):
        return keys(city, UNITS, Near([(lines(x), [value, 7])], 5), common)
    old = now()
    assert now() == old
    assert changed(now(x=201.), old) == [True, False]
    assert changed(now(value=2), old) == [True, False]
    assert changed(now(common='other'), old) == [True, True]
    tiles(city, ['2_2'], 'b')  # beside the first tile
    assert changed(now(), old) == [True, False]
    (city/'tiles/5_5.rc').unlink()
    assert changed(now(), old) == [True, True]


def test_a_new_line_far_away_leaves_the_others(city):
    near = lines(200.)
    old = keys(city, UNITS, Near([(near, None)], 5))
    assert keys(city, UNITS, Near([([sh.Point(5000, 5000), *near], None)], 5)) == old


def test_equal_values_have_one_digest():
    text = 'a'*3
    assert digest([text, text], np.arange(3.)) == digest(['aaa', 'a'+'aa'], np.arange(3.))
    assert digest(['ab', 'c']) != digest(['a', 'bc'])
    with pytest.raises(TypeError):
        digest(object())


def test_results_come_back_in_order(tmp_path, monkeypatch):
    monkeypatch.setattr(remember, 'CHECKED', 1)
    memory, asked = Memory(tmp_path/'kept.sqlite'), []

    def compute(order):
        asked.append(list(order))
        return [None if n == 1 else (b'x%d' % n, n) for n in order]
    known = [b'k0', b'k1', b'k2']
    first = reuse(memory, 'Step', known, compute)
    assert first == [(b'x0', 0), None, (b'x2', 2)] and asked == [[0, 1, 2]]
    assert reuse(memory, 'Step', known, compute) == first and len(asked[1]) == 1
    assert reuse(memory, 'Step', [b'k0', b'new', b'k2'], compute) == first and asked[2][0] == 1


def test_a_wrong_result_stops_the_stage(tmp_path):
    memory = Memory(tmp_path/'kept.sqlite')
    reuse(memory, 'Step', [b'k'], lambda order: ['old'])
    with pytest.raises(ValueError, match='differs'):
        reuse(memory, 'Step', [b'k'], lambda order: ['new'])


def test_the_oldest_results_go_first(tmp_path, monkeypatch):
    monkeypatch.setattr(remember, 'KEEP', 2500)
    memory = Memory(tmp_path/'kept.sqlite')
    for n in range(4):
        memory.put({b'%d' % n: b'x'*1000})
    assert set(memory.get([b'0', b'1', b'2', b'3'])) == {b'2', b'3'}


SOURCE = {
    'step.py': 'from tool import far, near, SIZE as size\nfrom kinds import Box\nimport kinds\n'
               'def convert(n):\n    """Text."""\n    from late import last\n    return near(n)+size+last()+kinds.third(Box())\n'
               'def other():\n    return far()\n',
    'tool.py': 'SIZE = 3\nDEEP = 4\ndef near(n):\n    return n*DEEP\ndef far():\n    return 1\n',
    'kinds.py': 'class Box:\n    def side(self):\n        return 5\ndef third(b):\n    return b.side()\ndef unused():\n    return 6\n',
    'late.py': 'def last():\n    return 1\n'}


@pytest.mark.parametrize('name, old, new, counts', [
    ('step.py', '"""Text."""', '"""Words."""  # and a comment', None),
    ('tool.py', 'def far():\n    return 1', 'def far():\n    return 2', False),
    ('kinds.py', 'return 6', 'return 7', False),
    ('tool.py', 'DEEP = 4', 'DEEP = 5', True),
    ('tool.py', 'SIZE = 3', 'SIZE = 4', True),
    ('kinds.py', 'return 5', 'return 8', True),
    ('kinds.py', 'b.side()', 'b.side()+1', True),
    ('late.py', 'return 1', 'return 2', True)])
def test_only_code_that_a_step_can_reach_counts(tmp_path, monkeypatch, name, old, new, counts):
    monkeypatch.setattr(remember, 'ROOT', tmp_path)
    found = []
    for swap in (False, True):
        remember.module.cache_clear()
        for path, text in SOURCE.items():
            (tmp_path/path).write_text(text.replace(old, new) if swap and path == name else text)
        found.append(remember.code(tmp_path/'step.py', 'convert'))
    remember.module.cache_clear()
    if counts is not None:
        assert (found[0] != found[1]) == counts


def test_the_hand_made_data_counts_without_the_kept_places(tmp_path, monkeypatch):
    monkeypatch.setattr(remember, 'ROOT', tmp_path)
    for path, text in SOURCE.items():
        (tmp_path/path).write_text(text)
    folder = tmp_path/'compiler/overrides'
    folder.mkdir(parents=True)

    def now(name, text):
        (folder/name).write_text(text)
        remember.module.cache_clear()
        return remember.code(tmp_path/'step.py', 'convert')
    old = now('walls.json', '[]')
    assert now('restored_places.json', '[]') == now('restored_places.json', '[1]') == old
    assert now('walls.json', '[1]') != old
    remember.module.cache_clear()


def test_the_steps_know_their_rules():
    root = remember.ROOT
    for step, rules in (('retaining_walls', {'build', 'clear_houses', 'window'}), ('ramp_ground', {'ramps', 'harm', 'reseat'}),
                        ('house_feet', {'hanging', 'trace'})):
        names = {'convert', 'Stage'} if step == 'retaining_walls' else {'convert'}
        found = remember.reachable(root/f'scripts/{step}.py', names)
        text = json.dumps(sorted(found.values()))
        assert all(f"name='{rule}'" in text for rule in rules)
        # The whole bake hangs on an import that no step uses.
        assert not any(path.name == 'bake.py' for path, name in found if name)
