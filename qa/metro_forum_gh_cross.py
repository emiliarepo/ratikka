"""Enter through Forum G east and emerge through H in the same running city."""
from argparse import ArgumentParser
from datetime import datetime, timezone
from json import dumps
from urllib.parse import urlparse
from browser import chromium
from fleet_menu import ready
from metro_combined_pilots import COMBINED_QUERY, verify_combined_registry
from metro_street_threshold import INSTALL,turn_to,route_walk,wait_key

parser=ArgumentParser(description=__doc__)
parser.add_argument('--combined',action='store_true',help='Mount and verify the combined private pilot registry')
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
    p.goto(args.base+(COMBINED_QUERY if args.combined else '/?qa&central-street&central-kaivotalo&central-tram-island&central-sokos&central-lasipalatsi&central-simonkatu&central-forum-gh&koivusaari-street'),
           wait_until='domcontentloaded')
    ready(p);p.wait_for_function('ratikka.subway?.data.stations.length===16')
    if args.combined: verify_combined_registry(p)
    p.get_by_role('button',name='Explore on foot').click()
    p.locator('#station').select_option('n316414443')
    p.get_by_role('button',name='Start walking').click()
    p.wait_for_function('ratikka.playing&&ratikka.game.walking&&!ratikka.loading')
    p.evaluate(INSTALL,'n316414443')
    p.evaluate('()=>{const {stage,game}=ratikka;window.forumReference={roads:game.roads,table:stage.table,fleet:stage.fleet,clock:game.clock}}')
    p.locator('#world').focus()
    wait_key(p,'w','streetQA.snapshot().offset>1.8&&!streetQA.snapshot().metro')
    turn_to(p,p.evaluate('streetQA.e.bearing+Math.PI'))
    wait_key(p,'w','streetQA.snapshot().metro')
    route=p.evaluate("""async()=>{
      const {forumCrossingRoute:r}=await import('/metro/central/forum-crossing-access.js')
      return [...r.gEast,...r.gLower,[-413.5,2.56,3]].map((point,i)=>({name:'Forum G-'+i,point,radius:.17,heightTolerance:.25}))
    }""")
    first=route_walk(p,route,lambda _:None)
    # Retarget only the observer's measurement frame, not game state, so
    # the independent H door gets its own camera and depth gate.
    remaining=p.evaluate("""async()=>{
      const {forumCrossingRoute:r,mannerheimHEntrance:h,forumCrossingApron:apron}=await import('/metro/central/forum-crossing-access.js')
      const {point:[x,y,z],outward:[u,v],halfWidth}=h
      Object.assign(streetQA.e,{x,y,z,bearing:Math.atan2(u,-v),halfWidth})
      return [...r.h.slice().reverse(),apron(h,1.65)].map((point,i)=>({name:'Mannerheimintie H-'+i,point,radius:.17,heightTolerance:.25}))
    }""")
    second=route_walk(p,remaining,lambda _:None)
    r=p.evaluate("""()=>{const {stage,game}=ratikka,q=streetQA.snapshot(),f=forumReference,
      frames=streetQA.renderStates
      return {ended:q.pose,outer:!q.metro&&q.offset>1.47,seam:streetQA.seam,clears:streetQA.clears.length,
        retained:streetQA.retained(),roads:game.roads===f.roads,table:stage.table===f.table,
        fleet:stage.fleet===f.fleet,elapsedGameTime:game.clock-f.clock,frames:frames.length,
        hidden:frames.filter(o=>o.metro&&o.actors.every(v=>!v)).length}}""")
    assert r['outer'] and not r['clears'] and not errors,r
    assert r['retained']['separation'] and r['roads'] and r['table'] and r['fleet'] and r['elapsedGameTime']>0,r
    assert r['frames']>0 and r['hidden']==0,r
    assert [s['inward'] for s in r['seam']]==[True,False],r
    assert all(s['metres']<.35 and s['angle']<.035 and s['pitch']<.035 for s in r['seam']),r
    assert min(row['pose']['y'] for row in first+second)<2.75,r
    print(dumps(r),flush=True)
