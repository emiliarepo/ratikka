"""Ordinary Explore from actual Narinkka D, through E and the native island, and back."""
from argparse import ArgumentParser
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlparse
import json
import math
from browser import chromium
from fleet_menu import ready
from metro_street_threshold import INSTALL, phase_receipt, require_world_phases, route_walk, turn_to

DOOR='n256267084'
WEST=['n14258325022','n14258325010','n14258325016']
THETA=math.atan2(44.48,65.88)
C,S=math.cos(THETA),math.sin(THETA)
H,L=10.335,-15
V,HEAD,RUN,LANE=13.925,-53.234,44.78,1.63
Q=41.001

def pos(u,y,v):
    return [-682.27+u*C+v*S,y,-2.10-u*S+v*C]

def height(d):
    x=RUN-max(0,min(d,RUN))
    slope=(H-L)/(RUN-2*.55-1.05)
    t=max(0,min(x,RUN-x)-.55)
    f=slope*(t*t/(2*1.05) if t<1.05 else t-1.05/2)
    return L+(f if x<=RUN/2 else H-L-f)

def waypoint(name,u,y,v,r=.26,shot=False,observe=False):
    return {'name':name,'point':pos(u,y,v),'radius':r,'steerEvery':7.9,
        'heightTolerance':.35,'capture':shot,'observeWorld':observe}

def run(base, dest, w):
    e=[waypoint('real-square-approach',1.61,10.12,Q,.21,True),
       waypoint('narinkka-vestibule',-.72,H,Q,.21,True),
       waypoint('mall-side-of-glazed-d',-6.42,H,40.99,.26,True),
       waypoint('e-public-corridor',-22.8,H,40.84,.31),
       waypoint('e-cross-lobby-turn',-36.34,H,40.56,.28,True),
       waypoint('e-concourse-1',-39,H,35.014,.26),
       waypoint('e-concourse-2',-43.33,H,30.55,.26),
       waypoint('e-main-lobby',-47.54,H,26.55,.31,True,True),
       waypoint('opposite-k-versus-metro',-49.55,H,17.89,.29,True),
       waypoint('e-bank-view',-49.9,H,V,.27,True),
       waypoint('e-left-entry-lane',-51.14,H,V-LANE,.215),
       waypoint('gekko-head',HEAD+.29,H,V-LANE,.188,True)]
    s=[waypoint('tube-'+str(d),HEAD-d,height(d),V-LANE,.23,d in [3.2,14.9,29.0])
        for d in [3.2,10.,14.9,21.4,29.0,37.65,44.36]]
    m=[waypoint('east-comb',HEAD-RUN-.59,L,V-LANE,.255,True),
       waypoint('existing-island',HEAD-RUN-4.67,L,V-LANE,.32,True,True)]
    leave=[{**r,'name':'return-'+r['name'],'capture':False,'observeWorld':False} for r in reversed(e[1:]+s+m[:1])]
    leave.append(waypoint('returned-to-narinkka',2.22,10.091,Q,.24,True))
    with chromium() as b:
        pg=b.new_page(viewport={'width':w,'height':820})
        pg.set_default_timeout(39000)
        pg.clock.set_fixed_time(datetime(2026,12,17,10,tzinfo=timezone.utc))
        pg.add_init_script('localStorage.setItem("ratikka.v1.preferences",JSON.stringify({quality:2,muted:true}));')
        errors=[]
        pg.on('pageerror',lambda e:errors.append(str(e)))
        pg.on('console',lambda m:errors.append(m.text) if m.type=='error' and
            any(k in m.text.lower() for k in ('shader','webgl','validate_status')) else None)
        def take(label):
            if not dest:return
            if label in ('narinkka-context','e-bank-view'):
                turn_to(pg,math.atan2(-C,-S))
            pg.screenshot(path=dest/(label+'.png'))
        try:
            pg.goto(base+'/?qa&kamppi-west-street&kamppi-east-street',wait_until='domcontentloaded')
            ready(pg)
            pg.wait_for_function('ratikka.subway?.data.stations.length===16')
            keys=pg.evaluate("ratikka.stage.streetAccess.portals.atStation('1000102').map(x=>x.entrance)")
            assert keys==WEST+[DOOR],keys
            pg.get_by_role('button',name='Explore on foot').click()
            pg.locator('#station').select_option(DOOR)
            pg.get_by_role('button',name='Start walking').click()
            pg.wait_for_function('ratikka.playing&&ratikka.game.walking&&!ratikka.loading')
            pg.locator('#load').wait_for(state='hidden')
            pg.evaluate(INSTALL,DOOR)
            pg.locator('#world').focus()
            street=phase_receipt(pg)
            take('public-street')
            route_walk(pg,[waypoint('narinkka-context',7.4,10.07,Q,.32,True)],take)
            inbound=route_walk(pg,e+s+m,take)
            # The bank of original benches starts at V+1.34 for a body.
            # Witness on the clear aisle, don't try to walk through them.
            route_walk(pg,[waypoint('native-island-crossing',HEAD-RUN-4.67,L,V+.61,.23,True),
                waypoint('native-island-back',HEAD-RUN-4.67,L,V-LANE,.29)],take)
            outbound=route_walk(pg,leave,take)
            returned=phase_receipt(pg)
            worlds=require_world_phases(street,next(r['world'] for r in inbound if r['label']=='e-main-lobby'),
                inbound[-1]['world'],returned)
            receipt=pg.evaluate("""()=>({seam:streetQA.seam,depth:streetQA.clears.length,
                nativeFrames:streetQA.renderStates.length,hidden:streetQA.renderStates.filter(x=>x.metro&&x.actors.every(v=>!v)).length})""")
            assert len(receipt['seam'])==2 and all(x['metres']<.24 and x['angle']<.035 and x['pitch']<.035 for x in receipt['seam']),receipt
            assert receipt['nativeFrames']>0 and not receipt['hidden'] and not receipt['depth'],receipt
            assert not errors,errors
            return {'worlds':worlds,'receipt':receipt,'inbound':inbound,'outbound':outbound}
        except Exception:
            print(json.dumps(dict(last=pg.evaluate('window.streetQA?.snapshot()'),errors=errors)),flush=True)
            raise
        finally:
            pg.close()

if __name__=='__main__':
    cli=ArgumentParser(description=__doc__)
    cli.add_argument('base');cli.add_argument('--out',type=Path);cli.add_argument('--width',type=int,default=1320)
    opt=cli.parse_args()
    u=urlparse(opt.base)
    assert u.scheme=='http' and u.hostname in ('127.0.0.1','localhost') and not u.path
    if opt.out:opt.out.mkdir(exist_ok=True,parents=True)
    print(json.dumps(run(opt.base,opt.out,opt.width)),flush=True)
