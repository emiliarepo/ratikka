"""Reach the real Central stairs with normal controls, pause, and cold Continue.

Checks the saved pose and camera before the next game frame. Does not
claim that a reloaded tab retains its previous independent traffic object.
"""
from argparse import ArgumentParser
from urllib.parse import urlparse
from datetime import datetime,timezone
from browser import chromium
from fleet_menu import ready
from metro_street_threshold import CENTRAL,ANGLE,INSTALL,wait_key

parser=ArgumentParser(description=__doc__)
parser.add_argument('base')
parser.add_argument('--door',choices=(CENTRAL,'n1003278927','n315285956'))
args=parser.parse_args()
base=args.base.rstrip('/')
u=urlparse(base)
assert u.scheme=='http' and u.hostname in ('127.0.0.1','localhost') and not u.path
with chromium() as c:
    choices=[(CENTRAL,'&central-street'),('n1003278927','&central-street&central-kaivotalo&central-tram-island')]
    if args.door=='n315285956':
        choices=[(args.door,'&central-street&central-kaivotalo&central-tram-island&central-sokos&central-east-k&koivusaari-street')]
    for door,flags in choices:
        if args.door and door!=args.door:continue
        p=c.new_page(viewport=dict(width=1320,height=820))
        p.clock.set_fixed_time(datetime(2026,12,17,10,0,tzinfo=timezone.utc))
        p.add_init_script('localStorage.setItem("ratikka.v1.preferences",JSON.stringify({quality:0,muted:true}));')
        errors=[]
        p.on('pageerror',lambda e: errors.append(str(e)))
        p.on('console',lambda m: errors.append(m.text) if m.type=='error' and any(t in m.text.lower() for t in ('webgl','shader','validate_status')) else None)
        p.goto(base+'/?qa'+flags,wait_until='domcontentloaded')
        ready(p)
        p.wait_for_function('ratikka.subway?.data.stations.length===16')
        p.get_by_role('button',name='Explore on foot').click()
        p.locator('#station').select_option(door)
        p.get_by_role('button',name='Start walking').click()
        p.wait_for_function('ratikka.playing&&ratikka.game.walking&&!ratikka.loading')
        p.evaluate(INSTALL,door)
        p.locator('#world').focus()
        wait_key(p,'w','streetQA.snapshot().offset>1.8&&!streetQA.snapshot().metro')
        wait_key(p,'ArrowRight',f'()=>Math.abs(({ANGLE})(streetQA.e.bearing+Math.PI,streetQA.snapshot().pose.bearing))<.055')
        if door in (CENTRAL,'n315285956'):
            wait_key(p,'d','()=>{const {e}=streetQA,p=streetQA.snapshot().pose;return (p.x-e.x)*Math.cos(e.bearing)+(p.z-e.z)*Math.sin(e.bearing)<-.83}')
        wait_key(p,'w','()=>{const q=streetQA.snapshot();return q.metro&&q.pose.y<2.8}')
        p.keyboard.press('Escape')
        p.wait_for_function('!ratikka.playing&&!!ratikka.saved?.mappedCentral')
        saved=p.evaluate('ratikka.saved.person')
        assert saved['y']<2.8,saved
        p.reload(wait_until='domcontentloaded')
        ready(p)
        p.wait_for_function('ratikka.subway?.data.stations.length===16')
        p.evaluate("""()=>{
          const c=ratikka.subway,restore=c.restore.bind(c)
          c.restore=(...args)=>{
            const r=restore(...args)
            if(r)window.coldPose={...ratikka.metro.journey.person}
            return r
          }
        }""")
        p.locator('#journeys [data-do=continue]').click()
        p.wait_for_function('!!window.coldPose&&ratikka.playing&&!ratikka.loading')
        resumed=p.evaluate('coldPose')
        assert saved==resumed,(saved,resumed)
        assert not errors,errors
        print(door,saved,resumed,flush=True)
        p.close()
