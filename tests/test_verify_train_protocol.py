import shutil

import pytest

from qa.verify_train_protocol import BACK, BESIDE, CODE, FAULTS, LINE, broken, check

pytestmark = [pytest.mark.skipif(not shutil.which('java'), reason='TLC needs Java'),
              pytest.mark.skipif(not CODE.is_file(), reason='Run npm run build first')]


def test_no_order_of_moves_stops_the_trains():
    assert check(trains=3).outcome == 'clean'
    assert check(kinds=LINE, trains=3).outcome == 'clean'


def test_nobody_waits_for_ever():
    assert check(kinds=BESIDE, trains=3, again=True).outcome == 'clean'


@pytest.mark.parametrize('fault', [f for f in FAULTS if f.rule], ids=lambda f: f.rule)
def test_a_missing_rule_shows(fault, tmp_path):
    code = broken(fault, tmp_path)
    assert check(code, trains=1).outcome == 'differs'
    assert check(code, trains=3, off=(fault.rule,)).outcome == fault.harm


def test_the_old_rule_stops_three_trains_that_turn_around(tmp_path):
    result = check(broken(FAULTS[0], tmp_path), kinds=BACK, trains=3, off=('Clears',))
    assert result.outcome == 'standstill'
    assert any('waits before the last switches' in line for line in result.lines)
