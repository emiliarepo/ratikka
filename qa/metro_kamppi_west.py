"""One representative A walk through Kamppi's west shared hall in the private exact archive."""
from argparse import ArgumentParser
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlparse
import json
import math
from browser import chromium
from fleet_menu import ready
from metro_street_threshold import INSTALL, phase_receipt, require_world_phases, route_walk, turn_to
from metro_combined_pilots import KAMPPI_WEST_QUERY, require_packaged_revision, verify_combined_registry

DOOR='n14258325022'
DOORS=[DOOR,'n14258325010','n14258325016']
TOE,OFFSET=56.8295117,8.3742
RUN=math.hypot(TOE,OFFSET)
U,V=.830055921,-.557680167
LOW,HIGH=-15,16.56

def pos(s,y,d):
    d+=OFFSET
    return [-871.84178+U*s-V*d,y,147.323519+V*s+U*d]

def bench(s):
    r=RUN-s
    slope=(HIGH-LOW)/(RUN-2*.55-1.05)
    d=max(0,min(r,RUN-r)-.55)
    height=slope*(d*d/(2*1.05) if d<1.05 else d-1.05/2)
    return LOW+(height if r<=RUN/2 else HIGH-LOW-height)

def row(name,s,y,d,r=.245,capture=False,observe=False):
    return dict(name=name,point=pos(s,y,d),radius=r,steerEvery=12.0,
        heightTolerance=.36,capture=capture,observeWorld=observe)

def bank(name,s,r=.225,capture=False):
    x,d=(TOE*s-OFFSET*1.78)/RUN,(OFFSET*s+TOE*1.78)/RUN-OFFSET
    return row(name,x,bench(max(0,min(s,RUN))),d,r,capture)

def run(base, dest, w, joined=False):
    entrance=[row('outside-toward-real-door',-11.639,16.39,-25.78,.22),
        row('in-vestibule',-11.639,16.41,-22.87,.235,True),
        row('salomonkatu-corridor',-11.55,16.477,-15.14,.28,True),
        row('shared-west-hall',-11.35,16.56,-2.17,.28,True,True),
        row('west-bank-approach',-8.47,16.56,-6.05,.25),
        row('west-bank-view',-5.24,16.56,-5.87,.25,True),
        bank('west-bank-lane',-2.1,.20),
        bank('west-bank-head',-.43,.18,True)]
    stairs=[bank('west-bank-'+str(t),t,.225,t in (3,28.6))
        for t in (3,14.8,28.6,42.3,52.0,56.42)]
    landing=[bank('west-bank-comb',RUN,.24,True),
        row('platform',TOE+5.34,LOW,1.78,.32,True,True)]
    outward=entrance[1:]+stairs+landing[:1]
    leave=[{**r,'name':'return-'+r['name'],'capture':False,'observeWorld':False} for r in reversed(outward)]
    leave.append(row('returned-to-public-pavement',-11.639,16.365,-26.014,.24,True))
    with chromium() as browser:
        p=browser.new_page(viewport=dict(width=w,height=820))
        p.set_default_timeout(40000)
        p.clock.set_fixed_time(datetime(2026,12,17,10,tzinfo=timezone.utc))
        p.add_init_script('localStorage.setItem("ratikka.v1.preferences",JSON.stringify({quality:2,muted:true}));')
        errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.on('console',lambda m:errors.append(m.text) if m.type=='error' and any(k in m.text.lower()
            for k in ('webgl','shader','validate_status')) else None)
        def shot(label):
            if dest:
                p.screenshot(path=dest/(label+'.png'))
        try:
            p.goto(base+(KAMPPI_WEST_QUERY if joined else '/?qa&kamppi-west-street'),wait_until='domcontentloaded')
            require_packaged_revision(p)
            ready(p)
            if joined: verify_combined_registry(p,kamppi=True)
            p.wait_for_function('ratikka.subway?.data.stations.length===16')
            admitted=p.evaluate("ratikka.stage.streetAccess.portals.atStation('1000102').map(d=>d.entrance)")
            assert admitted==DOORS,admitted
            available=p.evaluate("ratikka.subway.points.filter(d=>d.station==='1000102').map(d=>d.entrance)")
            assert available==DOORS,available
            p.get_by_role('button',name='Explore on foot').click()
            p.locator('#station').select_option(DOOR)
            p.get_by_role('button',name='Start walking').click()
            p.wait_for_function('ratikka.playing&&ratikka.game.walking&&!ratikka.loading')
            p.locator('#load').wait_for(state='hidden')
            p.evaluate(INSTALL,DOOR)
            p.locator('#world').focus()
            street=phase_receipt(p)
            shot('public-street')
            route=route_walk(p,entrance+stairs+landing,shot)
            assert route[-1]['pose']['y']<-14.83,route[-1]
            # The existing platform must continue on a different vector
            # than the fitted landing, not just touch its far fence.
            route_walk(p,[row('platform-aisle',TOE+5.34,LOW,5.6,.30,True),
                row('platform-aisle-return',TOE+5.34,LOW,1.78,.26)],shot)
            back=route_walk(p,leave,shot)
            returned=phase_receipt(p)
            worlds=require_world_phases(street,next(r['world'] for r in route if r['label']=='shared-west-hall'),
                route[-1]['world'],returned)
            result=p.evaluate("""()=>({
              seam:streetQA.seam, depth:streetQA.clears.length,
              nativeStreetFrames:streetQA.renderStates.length,
              hidden:streetQA.renderStates.filter(x=>x.metro&&x.actors.every(v=>!v)).length,
              parked:streetQA.retained().parked,
            })""")
            assert len(result['seam'])==2 and all(s['metres']<.29 and s['angle']<.035 and s['pitch']<.035 for s in result['seam']),result
            assert result['nativeStreetFrames']>0 and not result['depth'] and not result['hidden'],result
            assert not errors,errors
            return dict(worlds=worlds,result=result,route=route,returnWalk=back)
        except Exception:
            print(json.dumps(dict(last=p.evaluate('window.streetQA?.snapshot()'),errors=errors)),flush=True)
            raise
        finally:
            p.close()

if __name__=='__main__':
    a=ArgumentParser(description=__doc__);a.add_argument('base');a.add_argument('--out',type=Path);a.add_argument('--width',type=int,default=1320);a.add_argument('--joined-pilots',action='store_true')
    opt=a.parse_args()
    u=urlparse(opt.base)
    assert u.scheme=='http' and u.hostname in ('127.0.0.1','localhost') and not u.path
    if opt.out:opt.out.mkdir(exist_ok=True,parents=True)
    print(json.dumps(run(opt.base,opt.out,opt.width,opt.joined_pilots)),flush=True)
