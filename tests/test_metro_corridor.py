"""Negative controls for the corridor gate, independent of any installed city."""
from copy import deepcopy
from hashlib import sha256

import pytest

from qa import metro_corridor as gate
from scripts.city_release import inventory


def synthetic():
    rows=gate.CORRIDOR[-10:]
    stations=[]
    for key,_,_,doors in rows:
        entries=[dict(id='n'+n,label=letter,landing=[0,0,0]) for n,letter in
                 (d.split(':') for d in doors.split())]
        stations.append(dict(id=key,fi=key,entrances=entries,platform=[[1,1,1]]))
    directions=[]
    for k in (0,1):
        order=rows[::-1] if k else rows
        stops=[dict(station=r[0],code=r[k+1],side='right' if r[0]=='1000107' else 'left') for r in order]
        trips=[dict(id=str(n),line='M1' if n%2 else 'M2',date='2026-12-14',
                    arrivals=list(range(10)),departures=list(range(10))) for n in range(1919)]
        directions.append(dict(id=k,stops=stops,trips=trips))
    return dict(week='2026-12-14',stations=stations,directions=directions)


@pytest.mark.parametrize('bad,reason', [
    (lambda x: x['stations'].reverse(), 'station order'),
    (lambda x: x['stations'][2]['entrances'].pop(), 'walk-up'),
    (lambda x: x['directions'][0]['stops'][3].update(side='right'), 'boarding'),
    (lambda x: x['directions'][1]['stops'][5].update(code='H0011'), 'boarding'),
    (lambda x: x['directions'][1]['trips'][1].update(id='0'), 'duplicate'),
])
def test_corridor_cannot_hide_missing_routes_and_exits(bad,reason):
    data=synthetic()
    gate.verify_pack(data,10)
    bad(data)
    with pytest.raises(ValueError,match=reason):
        gate.verify_pack(data,10)


def test_same_ids_do_not_allow_rescheduling_or_moved_deck():
    before=synthetic()
    after=deepcopy(before)
    gate.preserve(before,after)
    after['directions'][1]['trips'][12]['departures'][4]+=1
    with pytest.raises(ValueError,match='Changed service'):
        gate.preserve(before,after)
    after['stations'][3]['entrances'][0]['landing'][0]=.2
    with pytest.raises(ValueError,match='landing moved'):
        gate.preserve(before,after)


def test_stop_on_different_payload_or_unreviewed_pin(tmp_path,monkeypatch):
    metro=tmp_path/'metro.rc'
    metro.write_bytes(b'wrong metro')
    with pytest.raises(ValueError,match='metro.rc digest'):
        gate.checked('koivusaari',metro)
    pin=sha256(inventory(tmp_path)).hexdigest()
    with pytest.raises(ValueError,match='reviewed'):
        gate.pinned('aalto',tmp_path,pin)
    monkeypatch.setitem(gate.INVENTORIES,'koivusaari',pin)
    gate.pinned('koivusaari',tmp_path,pin)
    (tmp_path/'tile.rc').write_bytes(b'changed')
    with pytest.raises(ValueError,match='digest differs'):
        gate.pinned('koivusaari',tmp_path,pin)


def test_new_doors_need_their_actual_surface_service():
    paths={line+'-'+d: dict(line=line,stops=[0,1],length=10)
           for line in ['12','15'] for d in ['0','1']}
    gate.verify_transfers('aalto',paths)
    paths.pop('15-1')
    gate.verify_transfers('ruoholahti',paths)
    with pytest.raises(ValueError,match='15-1'):
        gate.verify_transfers('keilaniemi',paths)
    paths['15-0']['line']='12'
    with pytest.raises(ValueError,match='15-0'):
        gate.verify_transfers('aalto',paths)
