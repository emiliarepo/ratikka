"""Exact native eight/twelve to private sixteen Continue, in both directions."""
import argparse
from hashlib import sha256
import json
import math
from pathlib import Path
from browser import ROOT, chromium
from fleet_menu import ready
from metro_checkpoint import action, test_site
from metro_east_live import RIDE, RESTORE, SLOT, boot, freeze_motion
from metro_planner import launch_metro, select_metro

LEGACY='ratikka.v1.session'

def run(client,base,mount,prior,pinned,count,direction):
    mount(prior)
    p=client.new_page(viewport=dict(width=1320,height=820))
    p.set_default_timeout(30000)
    p.add_init_script('localStorage.setItem("ratikka.v1.preferences",JSON.stringify({quality:0,muted:true}));')
    p.goto(base+'/?qa',wait_until='domcontentloaded')
    ready(p)
    p.wait_for_function('!!ratikka.subway')
    assert p.evaluate('ratikka.subway.data.stations.length')==count
    select_metro(p,'ride',count-1 if direction else 0,direction,'M1')
    launch_metro(p,'ride','M1')
    freeze_motion(p)
    moving=p.evaluate(RIDE,[30,direction,True])
    assert moving['speed']>7 and moving['mode']=='ride',moving
    pose=p.evaluate('()=>{const j=ratikka.metro.journey;return j.route.pose(j.train.s)}')
    action(p,'pause')
    state=p.context.storage_state()
    trip=p.evaluate('k=>JSON.parse(localStorage.getItem(k))',LEGACY)
    assert trip['direction']==direction and trip['train']['runId']==moving['run']
    p.close()
    mount(pinned)
    for older in ([False,True] if count==8 else [False]):
        p=client.new_page(storage_state=state,viewport=dict(width=390,height=844),has_touch=True,is_mobile=True)
        p.set_default_timeout(30000)
        boot(p,base)
        if older:
            # Historical v1 save shape omitted the optional route origin.
            # Its vehicle, chainage, mode and clock all come from real gameplay.
            old=p.evaluate('k=>{const s=JSON.parse(localStorage.getItem(k));delete s.train.origin;localStorage.setItem(k,JSON.stringify(s));return s}',LEGACY)
            p.reload(wait_until='domcontentloaded')
            ready(p)
            p.wait_for_function('ratikka.subway?.data.stations.length===16')
        else:
            old=trip
        freeze_motion(p)
        assert p.evaluate('k=>JSON.parse(localStorage.getItem(k))',LEGACY)==old
        assert p.evaluate('k=>localStorage.getItem(k)',SLOT) is None
        p.evaluate(RESTORE)
        action(p,'continue')
        p.wait_for_function('window.eastReceipt&&ratikka.playing&&ratikka.metro?.journey.mode==="ride"')
        result=p.evaluate('window.eastReceipt');new=result['save']
        delta=math.dist([pose[k] for k in ('x','y','z')],[result['pose'][k] for k in ('x','y','z')])
        assert delta<.025 and new['direction']==direction and new['station']==old['station'],(old,result,delta)
        assert new['time']==old['time'] and new['train']['runId']==old['train']['runId'],(old,new)
        action(p,'pause')
        assert p.evaluate('k=>JSON.parse(localStorage.getItem(k))',LEGACY)==old
        assert p.evaluate('k=>JSON.parse(localStorage.getItem(k)).train.runId',SLOT)==old['train']['runId']
        print(json.dumps(dict(predecessor=count,direction=direction,unmarkedV1=older,drift=delta,trip=new['train']['runId'])),flush=True)
        p.close()


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--eight',type=Path,required=True)
    parser.add_argument('--twelve',type=Path,required=True)
    parser.add_argument('--pinned',type=Path,required=True)
    parser.add_argument('--metro-sha',required=True)
    args=parser.parse_args()
    assert sha256((args.pinned/'metro-east-preview.rc').read_bytes()).hexdigest()==args.metro_sha
    with test_site(ROOT/'web') as (base,mount), chromium() as client:
        for prior,count in ((args.eight,8),(args.twelve,12)):
            for direction in (0,1):
                run(client,base,mount,prior,args.pinned,count,direction)


if __name__=='__main__':
    main()
