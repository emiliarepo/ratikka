"""Loopback Ruoholahti A/B -> each through-car -> real west island -> opposite exit."""
from argparse import ArgumentParser
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlparse
import json
from browser import chromium
from fleet_menu import ready
from metro_combined_pilots import EXTENDED_QUERY,verify_combined_registry,watch_exit
from metro_street_threshold import INSTALL,route_walk

p=ArgumentParser(description=__doc__);p.add_argument('base');p.add_argument('entry',choices=['A','B']);p.add_argument('--width',type=int,default=1240);p.add_argument('--quality',type=int,default=0)
p.add_argument('--extended-pilots',action='store_true',help='Verify the exact 25-door registry before using the two actual cabins')
a=p.parse_args();assert urlparse(a.base).hostname in ('localhost','127.0.0.1','::1')
folder=Path('.local/captures')/f'ruoholahti-lifts-{a.entry}-{a.width}';folder.mkdir(parents=True,exist_ok=True)
ids={'A':'n2399857026','B':'n4734044267'}

with chromium() as c:
  pg=c.new_page(viewport={'width':a.width,'height':820});pg.set_default_timeout(50000)
  errors=[];pg.on('pageerror',lambda e:errors.append(str(e)))
  pg.on('console',lambda m:errors.append(m.text) if m.type=='error' and any(k in m.text.lower() for k in ('shader','webgl','validate_status')) else None)
  pg.clock.set_fixed_time(datetime(2026,12,17,10,0,tzinfo=timezone.utc))
  pg.add_init_script('localStorage.setItem("ratikka.v1.preferences",JSON.stringify({quality:%d,muted:true}));'%a.quality)
  pg.goto(a.base+(EXTENDED_QUERY if a.extended_pilots else '/?qa&ruoholahti-street&ruoholahti-lifts'),wait_until='domcontentloaded');ready(pg)
  pg.wait_for_function('ratikka.subway?.data.stations.length===16')
  verified=verify_combined_registry(pg,True) if a.extended_pilots else None
  pg.get_by_role('button',name='Explore on foot').click()
  pg.locator('#station').select_option(ids[a.entry]);pg.get_by_role('button',name='Start walking').click()
  pg.wait_for_function('ratikka.playing&&ratikka.game.walking&&!ratikka.loading');pg.locator('#world').focus()
  st=pg.evaluate(INSTALL,ids[a.entry]);assert not st['metro'] and st['offset']>1.3
  rides=[]
  data=pg.evaluate('''async(from)=>{
    const R=await import('/metro/west/ruoholahti-street.js'),F=await import('/metro/west/ruoholahti-lifts.js')
    const H=R.harbourHallPoint,shaft=F.harbourLiftDoors,top=F.harbourLiftFront,bottom=F.harbourLiftBack,mid=F.harbourLiftCentre
    const lower=(s,d)=>{const [x,,z]=H(s,d);return [x,R.foot[1],z]}
    const doors=ratikka.stage.streetAccess.portals.atStation(R.ruoholahtiStreetStation)
    if(doors.length!==2||!doors[0].contact.interaction)throw Error('Lift version not mounted')
    const q=(name,point,capture=false,radius=.185)=>({name,point,capture,radius,heightTolerance:.18,steerEvery:1.55})
    const c=from==='A'?0:1,x=shaft[c],r=shaft[1-c]
    function entry(label,out){
      const B=label==='B',{point:[x,y,z],outward}=doors.find(d=>d.label===label).threshold
      const p=d=>[x+d*Math.sin(outward),y,z-d*Math.cos(outward)]
      const inside=B?[q('B-recess',H(-14.18,4.60),true),q('B-dogleg',H(-14.1,2.60))]:[q('A-portico',H(-16.45,-.70),true)]
      return out?[...inside.reverse(),q(label+'-jamb-out',p(-.53)),q(label+'-public-pavement',p(1.72),true)]:
        [q(label+'-pavement',p(.86),true),q(label+'-jamb-in',p(-.52)),...inside]
    }
    const upper=[q('branch',H(-14.10,-.65)),q('hall',H(-9.50,-.45)),q('lift-turn',H(-4.70,.12)),
      q('hall-side',H(-4.7,2.56)),q('inside-elbow',H(-1.19,2.58)),q('parallel-corridor',H(-.60,3.02)),q('approach-to-lifts',H(2.1,3.02))]
    const bank=(s,y,from,cab,out)=>[
      q('would-be-door-'+s,y(s,from),true,.128),q('threshold-of-cabin-'+s,y(s,cab),false,.115),q('inside-cabin-'+s,y(s,out),true,.115)]
    const lowerBank=(s)=>[q('platform-lift-call-'+s,lower(s,6.44),true,.13),
      q('platform-door-'+s,lower(s,bottom+.31),false,.12),q('lower-cabin-'+s,lower(s,mid),true,.115)]
    const path=(s)=>[q('out-at-platform-'+s,lower(s,bottom+.35)),q('underwest-lobby-'+s,lower(s,6.98)),
      q('turn-in-low-hall',lower(6.60,8.15)),q('bend-to-platform',lower(7.46,9.50)),q('keep-away-from-tracks',lower(8.36,10.94)),
      q('actual-west-gallery-mouth',lower(9.68,12.17),true),q('walk-past-the-original-bench',lower(11.41,12.89)),
      q('city-pack-platform-not-custom-floor',lower(14.77,13.09),true)]
    return {from,to:from==='A'?'B':'A',down:c+1,up:2-c,
      start:[...entry(from,false),...upper,q('upper-lift-call-'+x,H(x,3.12),true,.125)],
      board:bank(x,H,top-.29,top+.32,mid),toDeck:path(x),back:path(r).slice(0,-1).reverse(),backBoard:lowerBank(r),
      finish:[q('stepped-out-in-hall',H(r,top-.37)),q('back-on-upper-side',H(3.2,3.01)),...upper.slice().reverse().slice(1),...entry(from==='A'?'B':'A',true)],
      floors:[R.upper[1],R.foot[1]]}
  }''',a.entry)
  print('walking',a.entry,'lift',data['down'],'down; lift',data['up'],'up; exit',data['to'],flush=True)
  def shot(label):pg.screenshot(path=folder/f'{label}.png',timeout=14000)
  def walk(points):return route_walk(pg,points,shot)
  def button(name):return pg.locator('#metro-actions button[data-do="station-lift"]').filter(has_text=name)
  def settle():
    # Releasing W integrates a small, intentional walk deceleration. Only
    # test the door call or vertical ride once all input-induced translation
    # is stopped. Do not zero velocity or inject a pose to get a pass.
    pg.evaluate('window.liftStill=null')
    pg.wait_for_function("""()=>{
      const p=streetQA.snapshot().pose,k=[p.x,p.y,p.z,p.bearing,p.pitch].join(' ')
      const sample=window.liftStill??(window.liftStill={k,n:0})
      if(sample.k!==k){sample.k=k;sample.n=0}
      return ++sample.n>=8
    }""",timeout=7000)
  def call_if_needed(n):
    call=button(f'Call lift {n}')
    if call.is_visible():
      settle()
      before=pg.evaluate('streetQA.snapshot().pose');call.click();pg.locator('#world').focus()
      pg.wait_for_function("n=>document.getElementById('metro-hint').textContent.includes(`Lift ${n} · enter the cabin`)",arg=n)
      after=pg.evaluate('streetQA.snapshot().pose');assert before==after,(before,after)
  def ride(n,lower):
    settle()
    level=data['floors'][1 if lower else 0]; ride=button(f'Lift {n} to '+('platform' if lower else 'ticket hall'))
    pg.evaluate('''()=>{
      window.liftSamples=[];window.trackLift=true
      function frame(){if(!trackLift)return;liftSamples.push(streetQA.snapshot());requestAnimationFrame(frame)}requestAnimationFrame(frame)
    }''')
    ride.click();pg.locator('#world').focus()
    pg.wait_for_function('goal=>Math.abs(streetQA.snapshot().pose.y-goal)<.005&&document.querySelector("[data-do=station-lift]")',arg=level,timeout=45000)
    pg.evaluate('window.trackLift=false');rows=pg.evaluate('window.liftSamples');assert len(rows)>78
    prev=None;ymin=999;ymax=-999
    for r in rows:
      assert r['metro'] and r['station']=='1000101' and r['play'] and not r['loading'],r
      p=r['pose'];ymin=min(ymin,p['y']);ymax=max(ymax,p['y'])
      if prev:
        assert abs(p['y']-prev['y'])<.23,(prev,p)
        assert abs(p['x']-prev['x'])<.035 and abs(p['z']-prev['z'])<.035,(prev,p)
        assert p['bearing']==prev['bearing'] and p['pitch']==prev['pitch'],(prev,p)
      prev=p
    initial=rows[0]['pose']
    assert all(abs(row['pose']['x']-initial['x'])<.002 and abs(row['pose']['z']-initial['z'])<.002 for row in rows),rows[-1]
    assert ymax-ymin>25.7 and abs(rows[-1]['pose']['y']-level)<.01,(ymin,ymax)
    rides.append(dict(lift=n,direction='down' if lower else 'up',frames=len(rows),minY=ymin,maxY=ymax))
    print('ride',n,'down' if lower else 'up',len(rows),'rendered poses',ymin,ymax,flush=True)
    shot(f"lift-{n}-{'on-platform' if lower else 'in-ticket-hall'}")
  try:
    count=len(walk(data['start']));call_if_needed(data['down']);count+=len(walk(data['board']));ride(data['down'],True)
    count+=len(walk(data['toDeck']))
    platform=pg.evaluate('streetQA.snapshot()')
    assert platform['metro'] and platform['station']=='1000101' and abs(platform['pose']['y']+22)<.12,platform
    watch_exit(pg,ids[data['to']])
    count+=len(walk(data['back']));count+=len(walk(data['backBoard'][:1]));call_if_needed(data['up'])
    count+=len(walk(data['backBoard'][1:]));ride(data['up'],False);count+=len(walk(data['finish']))
    result=pg.evaluate('''()=>({final:streetQA.snapshot(),seams:streetQA.seam,depth:streetQA.clears,retained:streetQA.retained(),
      streetFrames:streetQA.renderStates.length,
      suppressed:streetQA.renderStates.filter(f=>f.metro&&f.actors.every(v=>!v)).length})''')
    assert not errors and not result['final']['metro'] and len(result['seams'])==2
    assert not result['depth'] and result['retained']['separation'] and result['streetFrames']>5 and not result['suppressed'],result
    assert [s['inward'] for s in result['seams']]==[True,False],result
    assert [(r['lift'],r['direction']) for r in rides]==[(data['down'],'down'),(data['up'],'up')],rides
    assert all(x['metres']<.18 and x['angle']<.028 and x['pitch']<.019 for x in result['seams'])
    print('result',json.dumps(dict(count=count,result=result,platform=platform,rides=rides,registry=verified,errors=errors)),flush=True)
  except Exception:
    print('failure',pg.evaluate('streetQA.snapshot()'),errors,flush=True);shot('failed');raise
