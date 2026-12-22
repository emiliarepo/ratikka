"""Checks on the optional derived database, after running extract.py."""
import json
from math import hypot, isfinite
from pathlib import Path

import pytest

FILE = Path(__file__).resolve().parents[3]/'.local/sources/fronts/fronts.json'


@pytest.mark.skipif(not FILE.exists(), reason='optional fronts not extracted')
def test_fronts():
    records = json.loads(FILE.read_text())
    assert {'b741301','b743056','b740122','b877492','b878604'} <= records.keys()
    ids = set()
    for walls in records.values():
        for wall in walls:
            x,z,u,v = wall['wall']
            length = hypot(u-x,v-z)
            if street := wall.get('street'):
                assert street['fi'] and street['sv'] and street['id'].startswith('w')
            for item in wall['shops']+wall['doors']:
                assert item['id'].startswith('n') and item['id'] not in ids
                ids.add(item['id'])
                assert isfinite(item['y'])
                margin = item.get('width',1.67)/2
                assert margin < item['x'] < length-margin
            for door in wall['doors']:
                assert any(c.isdigit() for c in door['label'])
            for shop in wall['shops']:
                assert shop['name'] and shop['kind']
