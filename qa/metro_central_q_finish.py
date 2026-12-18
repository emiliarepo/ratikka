"""Matched Q gate visual review, walking normally on one Stage."""
from argparse import ArgumentParser
from datetime import datetime, timezone
from math import atan2,cos,hypot,sin
from pathlib import Path
from urllib.parse import urlparse
import json

from browser import chromium
from metro_central_q_fit import q_route,row
from metro_combined_pilots import JOINED_QUERY,verify_combined_registry
from metro_street_threshold import INSTALL,WORLD_DRAW,native_checkpoint,ready,route_walk,turn_to,wait_key

query=JOINED_QUERY+'&central-q-native-depth'
door='n4733960685'

def picture(c,base,label,out):
    p=c.new_page(viewport=dict(width=1320,height=820))
    p.clock.set_fixed_time(datetime(2026,12,17,10,0,tzinfo=timezone.utc))
    p.add_init_script('localStorage.setItem("ratikka.v1.preferences",JSON.stringify({quality:2,muted:true}));')
    p.set_default_timeout(40000)
    err=[]
    p.on('pageerror',lambda e: err.append(str(e)))
    try:
        p.goto(base+query,wait_until='domcontentloaded')
        ready(p)
        p.wait_for_function('ratikka.subway?.data.stations.length===16')
        verify_combined_registry(p,joined=True,central_q=True)
        p.get_by_role('button',name='Explore on foot').click()
        p.locator('#station').select_option(door)
        p.get_by_role('button',name='Start walking').click()
        p.wait_for_function('ratikka.playing&&ratikka.game.walking&&!ratikka.loading')
        p.evaluate(WORLD_DRAW,dict(station='1000103',host='Central railway native city depth: original platform and live Metro actors',level=-22,lowHall=-.8))
        p.evaluate(INSTALL,door)
        p.locator('#world').focus()
        route_walk(p,[row('outer exact pavement',-215.06,3.66,-44.332,False,.09)],lambda _:None)
        bearing=p.evaluate('streetQA.e.bearing')
        turn_to(p,bearing+3.141592653589793)
        exterior=p.evaluate('streetQA.snapshot()')
        p.screenshot(path=out/f'{label}-street.png')
        wait_key(p,'w','()=>{const q=streetQA.snapshot();return q.metro&&q.pose&&q.pose.y<streetQA.e.y-.24}')
        approach=q_route()[:4]
        approach.append(row('gate view on original K1',-230.57,-.8,-42.72,False,.08))
        route_walk(p,approach,lambda _:None)
        camera=p.evaluate('streetQA.snapshot().pose')
        turn_to(p,atan2(-228.816-camera['x'],camera['z']+43.688))
        interior=p.evaluate('streetQA.snapshot()')
        p.screenshot(path=out/f'{label}-gate.png')
        evidence=native_checkpoint(p,label+'-gate')
        assert not err,err
        assert interior['metro'] and not interior['loading']
        assert not any(evidence[k] for k in ('defaultClears','emerges','replaced','clockMismatch')),evidence
        phases=evidence['phases'].values()
        assert sum(r['stage'] for r in phases)>45
        assert all(r['depth']==r['stage'] and not (r['foreign'] or r['metro'] or r['hidden']) for r in phases),evidence
        return dict(street=exterior['pose'],gate=interior['pose'],evidence=evidence,revision=p.locator('meta[name="ratikka-app"]').get_attribute('content'))
    finally:
        p.close()

def main():
    a=ArgumentParser(description=__doc__)
    a.add_argument('baseline'); a.add_argument('dressed'); a.add_argument('out',type=Path)
    opt=a.parse_args()
    for url in (opt.baseline,opt.dressed):
        p=urlparse(url)
        assert p.scheme=='http' and p.hostname in ('localhost','127.0.0.1') and not p.path
    opt.out.mkdir(parents=True,exist_ok=True)
    with chromium() as c:
        old=picture(c,opt.baseline,'baseline',opt.out)
        art=picture(c,opt.dressed,'reference-fit',opt.out)
    assert old['revision']!=art['revision']
    for name in ('gate','street'):
        a,b=old[name],art[name]
        assert hypot(a['x']-b['x'],a['z']-b['z'])<.25,(name,a,b)
        delta=a['bearing']-b['bearing']
        assert abs(a['y']-b['y'])<.04 and abs(atan2(sin(delta),cos(delta)))<.13 and a['pitch']==b['pitch'],(name,a,b)
    print(json.dumps(dict(baseline=old,dressed=art)),flush=True)

if __name__=='__main__':main()
