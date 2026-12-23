import os

import pytest

from compiler.spread import spread


@pytest.mark.parametrize('workers', (1, 3))
def test_results_keep_the_order_of_the_items(workers):
    factor = 7
    assert list(spread(lambda n: n*factor, range(50), workers, chunk=4)) == [n*7 for n in range(50)]


def test_items_run_in_other_processes_after_the_first():
    where = list(spread(lambda n: os.getpid(), range(9), 2))
    assert where[0] == os.getpid() and os.getpid() not in where[1:]


@pytest.mark.parametrize('items', ([], ['one']))
def test_short_lists_need_no_workers(items):
    assert list(spread(str.upper, items, 3)) == [i.upper() for i in items]


def test_a_failing_item_stops_the_bake():
    def work(n):
        if n == 5:
            raise ValueError('tile 5')
        return n
    with pytest.raises(ValueError, match='tile 5'):
        list(spread(work, range(9), 2))
