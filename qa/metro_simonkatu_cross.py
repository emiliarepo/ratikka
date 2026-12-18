"""Enter via Simonkatu D North and leave via D West under ordinary input."""
from argparse import ArgumentParser
from datetime import datetime,timezone
from json import dumps
from urllib.parse import urlparse
from browser import chromium
from fleet_menu import ready
from metro_street_threshold import INSTALL,turn_to,route_walk,wait_key

parser=ArgumentParser(description=__doc__)
parser.add_argument('base')
parser.add_argument('--width',type=int,choices=(1320,390),default=1320)
args=parser.parse_args()
url=urlparse(args.base)
assert url.scheme=='http' and url.hostname in ('127.0.0.1','localhost') and not url.path
with chromium() as c:
    p=c.new_page(viewport={'width':args.width,'height':844 if args.width==390 else 820},
                 has_touch=args.width==390,is_mobile=args.width==390)
    p.clock.set_fixed_time(datetime(2026,12,17,10,0,tzinfo=timezone.utc))
    p.add_init_script('localStorage.setItem("ratikka.v1.preferences",JSON.stringify({quality:0,muted:true}));')
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.on('console',lambda m:errors.append(m.text) if m.type=='error' and any(t in m.text.lower() for t in ('webgl','shader','validate_status')) else None)
    p.goto(args.base+'/?qa&central-street&central-kaivotalo&central-tram-island&central-sokos&central-lasipalatsi&central-simonkatu&koivusaari-street',
           wait_until='domcontentloaded')
    ready(p);p.wait_for_function('ratikka.subway?.data.stations.length===16')
    p.get_by_role('button',name='Explore on foot').click()
    p.locator('#station').select_option('n4642650077')
    p.get_by_role('button',name='Start walking').click()
    p.wait_for_function('ratikka.playing&&ratikka.game.walking&&!ratikka.loading')
    p.evaluate(INSTALL,'n4642650077')
    p.locator('#world').focus()
    wait_key(p,'w','streetQA.snapshot().offset>1.8&&!streetQA.snapshot().metro')
    turn_to(p,p.evaluate('streetQA.e.bearing+Math.PI'))
    wait_key(p,'w','streetQA.snapshot().metro')
    route=p.evaluate("""async()=>{
      const {simonkatuDRoute:d,simonkatuDEntrances:e,simonkatuDApron:a}=await import('/metro/central/forum-simonkatu-access.js')
      return [...d.fromNorth,...d.stair,d.stair[0],...d.fromWest.slice().reverse(),a(e.west,-.06),a(e.west,1.50)].map((point,i)=>({name:'D-cross-'+i,point,radius:.22,heightTolerance:.24}))
    }""")
    rows=route_walk(p,route,lambda _:None)
    r=p.evaluate("""()=>{const q=streetQA.snapshot();return q.metro?{wrong:true}:{
      ended:q.pose,seam:streetQA.seam,clears:streetQA.clears.length,retained:streetQA.retained(),openingStillRegistered:
      ratikka.stage.streetAccess.portals.doors.some(d=>d.entrance==='n296044102')}}""")
    assert r['openingStillRegistered'] and not r['clears'] and r['retained']['separation'] and not errors,r
    assert [s['inward'] for s in r['seam']]==[True,False],r
    assert all(s['metres']<.35 and s['angle']<.035 and s['pitch']<.035 for s in r['seam']),r
    assert min(v['pose']['y'] for v in rows)<3,r
    assert r['ended']['x']<-457.1 and r['ended']['z']>13.3,r
    print(dumps(r),flush=True)
