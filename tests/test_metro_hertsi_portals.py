"""Exact source invariants and fail-closed checks for private walk-tier apertures."""
import gzip
import json

import pytest

from qa.metro_hertsi_portals import CITY_SHA, ROOT, SHELL, TILE, delta, sha

CITY=ROOT/'web/city'

def test_hertsi_opens_only_proved_doorway_faces_and_plan_slivers():
    if not (CITY/'city.json').exists() or sha((CITY/'city.json').read_bytes())!=CITY_SHA:
        pytest.skip('Exact city source unavailable')
    original=json.loads(gzip.decompress((CITY/'tiles'/(TILE+'.rc')).read_bytes()))
    published,info=delta(CITY)
    assert info['faces']==[6,10]
    assert info['claddingArea']==13.48204
    assert info['wallArea']==6.54974
    assert not info['lowerBoreComposed']
    assert {k:v for k,v in original.items() if k not in ('walls','buildings')}=={
        k:v for k,v in published.items() if k not in ('walls','buildings')}
    assert [r for r in original['walls'] if r[0]!=SHELL]==[r for r in published['walls'] if r[0]!=SHELL]
    a={b['id']:b for b in original['buildings']}
    b={b['id']:b for b in published['buildings']}
    assert a.keys()==b.keys()
    assert {k:v for k,v in a.items() if k!=SHELL}=={k:v for k,v in b.items() if k!=SHELL}
    assert [r[0] for r in b[SHELL].pop('cuts') if r not in a[SHELL].get('cuts',[])]==[6,10]
    a[SHELL].pop('cuts',None)
    assert a[SHELL]==b[SHELL]

def test_hertsi_rejects_unreviewed_city(tmp_path):
    (tmp_path/'city.json').write_text('{}')
    with pytest.raises(ValueError,match='reviewed city manifest'):
        delta(tmp_path)
