import json

import pytest

from qa.check_city import CLIENT, PRODUCER, check

OLD, NEW = 'a'*64, 'b'*64


@pytest.fixture
def repo(tmp_path):
    for name, text in {'deploy/city.sha256': NEW+'\n', 'deploy/metro-release.sha256': f'{NEW} {PRODUCER}\n', CLIENT: f"export const reviewedRegional:readonly string[]=['{OLD}',\n  '{NEW}']\n",
                       'tests/baselines/rata.json': json.dumps({'city': NEW, 'results': {}})}.items():
        (tmp_path/name).parent.mkdir(parents=True, exist_ok=True)
        (tmp_path/name).write_text(text)
    return tmp_path


def test_a_complete_switch_passes(repo):
    assert check(repo, (OLD, NEW)) == []


def test_baselines_of_the_previous_city_fail(repo):
    (repo/'tests/baselines/rata.json').write_text(json.dumps({'city': OLD, 'results': {}}))
    problem, = check(repo, (OLD, NEW))
    assert 'rata.json in tests/baselines/ were not recorded with the pinned bbbbbbbb' in problem and 'RECORD_BASELINES=1' in problem


def test_a_city_known_to_one_side_fails(repo):
    assert any('reviewed in only one place' in p for p in check(repo, (OLD,)))
    assert any('does not name' in p for p in check(repo, (OLD,)))


def test_a_wrong_producer_or_city_in_the_second_pin_fails(repo):
    for line in (f'{NEW} {OLD}', f'{OLD} {PRODUCER}'):
        (repo/'deploy/metro-release.sha256').write_text(line+'\n')
        problem, = check(repo, (OLD, NEW))
        assert 'deploy/metro-release.sha256 must be' in problem
