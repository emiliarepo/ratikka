"""Exercise Ruoholahti A and B from their actual sidewalks in the private fixture."""
from argparse import ArgumentParser
from datetime import datetime,timezone
from pathlib import Path
from urllib.parse import urlparse
import json
from browser import chromium
from fleet_menu import ready
from metro_combined_pilots import COMBINED_QUERY, EXTENDED_QUERY, JOINED_QUERY, verify_combined_registry, watch_exit
from metro_street_threshold import INSTALL,route_walk

args=ArgumentParser(description=__doc__)
args.add_argument('--joined-pilots',action='store_true',help='Retest ordinary stairs with every current pilot active')
args.add_argument('--extended-pilots',action='store_true',help='Verify the stair route with both lifted and other private entrances mounted')
args.add_argument('--combined',action='store_true',help='Mount and verify the combined private pilot registry')
args.add_argument('base');args.add_argument('entry',choices=['A','B']);args.add_argument('--width',type=int,default=1320)
args.add_argument('--quality',type=int,default=0);args.add_argument('--same-exit',action='store_true')
a=args.parse_args(); assert urlparse(a.base).hostname in ('localhost','127.0.0.1','::1')
ids={'A':'n2399857026','B':'n4734044267'}; target=a.entry if a.same_exit else ('B' if a.entry=='A' else 'A')
folder=Path('.local/captures')/f'{a.entry}-to-{target}-{a.width}-{a.quality}';folder.mkdir(parents=True,exist_ok=True)
with chromium() as c:
  p=c.new_page(viewport={'width':a.width,'height':820});p.set_default_timeout(46000)
  errors=[];req=[]
  p.on('pageerror',lambda e:errors.append(str(e)))
  p.on('console',lambda m:errors.append(m.text) if 'Shader Error' in m.text else None)
  p.on('response',lambda r:req.append((r.status,r.url)) if r.status>=400 else None)
  p.clock.set_fixed_time(datetime(2026,12,17,10,0,tzinfo=timezone.utc))
  p.add_init_script('localStorage.setItem("ratikka.v1.preferences",JSON.stringify({quality:%d,muted:true}));'%a.quality)
  p.goto(a.base+(JOINED_QUERY if a.joined_pilots else EXTENDED_QUERY if a.extended_pilots else COMBINED_QUERY if a.combined else '/?qa&ruoholahti-street'),wait_until='domcontentloaded');ready(p)
  p.wait_for_function('ratikka.subway?.data.stations.length===16')
  if a.combined or a.extended_pilots or a.joined_pilots: verify_combined_registry(p,a.extended_pilots,a.joined_pilots)
  p.get_by_role('button',name='Explore on foot').click()
  p.locator('#station').select_option(ids[a.entry]);p.get_by_role('button',name='Start walking').click()
  p.wait_for_function('ratikka.playing&&ratikka.game.walking&&!ratikka.loading')
  p.locator('#world').focus();p.locator('#load').wait_for(state='hidden')
  start=p.evaluate(INSTALL,ids[a.entry]);print('start',start,flush=True)
  assert not start['metro'] and start['offset']>1.3
  data=p.evaluate('''async ([from,to])=>{
    const R=await import('/metro/west/ruoholahti-street.js'),{harbourFlight:F,harbourHallPoint:H,harbourTravel:L}=R
    const ports=ratikka.stage.streetAccess.portals,station=ports.atStation(R.ruoholahtiStreetStation)
    if(station.length!==2||ports.componentsAt(R.ruoholahtiStreetStation).length!==1)throw Error('Wrong Ruoholahti hall or doors')
    const q=(name,point,capture=false,radius=.29)=>({name,point,capture,radius,heightTolerance:.26})
    function door(label,out){
      const {point:[x,y,z],outward}=station.find(d=>d.label===label).threshold;
      const f=d=>[x+d*Math.sin(outward),y,z-d*Math.cos(outward)]
      const B=label==='B',inside=B?[q(label+'-arcade',H(-14.18,4.62),true),q(label+'-grade',H(-14.1,2.6))]:[q(label+'-portico',H(-16.45,-.7),true)]
      return out?[...inside.reverse(),q(label+'-out-jamb',f(-.54)),q(label+'-pavement',f(1.73),true)]:
        [q(label+'-approach',f(.91),true),q(label+'-in-jamb',f(-.56)),...inside]
    }
    const hall=[q('real-branch',H(-14.10,-.65),true),q('glass-and-tiling',H(-10.14,-.52),true)]
    const steps=(up,d)=>{
      const v=up?[L+.94,L-1.74,L*.75,L*.51,L*.27,2.21,-1.14]:[-1.11,2.10,L*.27,L*.51,L*.75,L-1.72,L+.94]
      return v.map((s,i)=>({...q((up?'up':'down')+'-bank-'+i,s<0?H(s,d):F(s,d),i===3,.245),steerEvery:2.45}))
    }
    return [...door(from,false),...hall,q('shared-hall',H(-5.88,.89),true),...steps(false,.9),
      q('join-real-deck',F(L+3.88,0),true),q('stock-photo-gallery',F(L+7.1,.08),true),
      q('leave-deck',F(L+3.70,0)),...steps(true,-.9),q('upper-hall-return',H(-5.65,-.9)),...hall.slice().reverse(),...door(to,true)]
  }''',[a.entry,target]);print('waypoints',json.dumps(data),flush=True)
  try:
    middle=next(i+1 for i,row in enumerate(data) if row['name']=='stock-photo-gallery')
    def shot(label):
      p.screenshot(path=folder/f'{label}.png',timeout=20000)
    arrived=route_walk(p,data[:middle],shot)
    platform=p.evaluate('streetQA.snapshot()')
    assert platform['station']=='1000101' and platform['metro'] and abs(platform['pose']['y']+22)<.12,platform
    watch_exit(p,ids[target])
    arrived+=route_walk(p,data[middle:],shot)
    r=p.evaluate('''()=>({final:streetQA.snapshot(),seams:streetQA.seam,
      depth:streetQA.clears,retain:streetQA.retained(),streetFrames:streetQA.renderStates.length,
      suppressed:streetQA.renderStates.filter(f=>f.metro&&f.actors.every(v=>!v)).length})''')
    print('result',json.dumps(dict(r=r,checkpoints=len(arrived),platform=platform,errors=errors,req=req)),flush=True)
    assert not errors and not r['final']['metro'] and len(r['seams'])==2 and not r['depth'],r
    assert all(s['metres']<.18 and s['angle']<.028 and s['pitch']<.019 for s in r['seams']),r
    end=data[-1]['point'];assert (r['final']['pose']['x']-end[0])**2+(r['final']['pose']['z']-end[2])**2<.6,r
    assert r['retain']['separation'] and r['streetFrames']>5 and not r['suppressed']
  except Exception:
    print('failure',p.evaluate('streetQA.snapshot()'),errors,req,flush=True)
    p.screenshot(path=folder/'failed.png',timeout=20000)
    raise
