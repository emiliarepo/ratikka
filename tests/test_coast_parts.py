"""The jobs that share a long walk must walk all of it, once."""
from pathlib import Path
import re

import pytest

from qa.coast_walk import share

WORKFLOW = Path(__file__).resolve().parent.parent/'.github/workflows/city-checks.yml'


@pytest.mark.parametrize('check', ['coast', 'rooms'])
@pytest.mark.parametrize('count', [0, 1, 11, 100])
def test_the_jobs_cover_every_row_once(check, count):
    parts = re.findall(rf'- {check} --part (\S+)', WORKFLOW.read_text())
    assert parts
    rows = list(range(count))
    assert sorted(row for part in parts for row in share(rows, part)) == rows


def test_no_part_outside_the_whole():
    for part in ('0/4', '5/4'):
        with pytest.raises(AssertionError):
            share([1], part)
