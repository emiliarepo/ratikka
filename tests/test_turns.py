"""Crossovers survive tile splits and a reversed source fragment."""
import pytest

from compiler.turns import terminal_paths


def test_crossover():
    ident='w1354191065'
    raw=[[0,1,-i*.35] for i in range(90)]
    rails={(3,2):[[ident,raw[39:70][::-1]]],(3,3):[[ident,raw[:40]]],(3,1):[[ident,raw[69:]]]}
    turns=terminal_paths(rails)
    assert turns['12-0']['via']==raw and turns['12-0']['reverse']
    assert turns['12-1']==dict(to='12-0',reverse=False)
    rails.pop((3,2))
    with pytest.raises(ValueError):
        terminal_paths(rails)


def test_missing_crossover():
    with pytest.raises(ValueError):
        terminal_paths({})
