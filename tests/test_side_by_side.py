import sys

import pytest

from qa import side_by_side


def test_one_failure_fails_all_and_every_output_is_shown(capsys):
    good, bad = (f'{sys.executable} -c "print(\'{word}\');raise SystemExit({code})"' for word, code in (('fine', 0), ('broken', 3)))
    assert side_by_side.main([good+'\n', '\n'], jobs=2) == 0
    assert side_by_side.main([good, bad, good], jobs=2) == 1
    out = capsys.readouterr().out
    assert out.count('fine\n') == 3 and 'broken\n' in out
    assert 'FAILED with 3' in out and '2 of 3 good' in out


def test_nothing_to_run_is_a_fault():
    with pytest.raises(SystemExit):
        side_by_side.main(['\n'])
