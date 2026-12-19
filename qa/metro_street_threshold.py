"""Loopback smoke from ordinary Explore to a Metro entrance and back.

Run with --require-depth to reject a full-frame depth clear at an entrance.
This does not certify the full route or the appearance of the doorway.
On desktop and in the narrow viewport, movement is real keyboard input.
"""
from argparse import ArgumentParser
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlparse
import json
import math
from browser import chromium
from fleet_menu import ready
from metro_combined_pilots import COMBINED_QUERY, EXTENDED_QUERY, JOINED_QUERY, verify_combined_registry
from metro_native_stage_witness import WORLD_DRAW, native_checkpoint, require_native_stage

CENTRAL='n189437356'
ANGLE="(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b))"
INSTALL="""key=>{
    const a=ratikka,s=a.stage,g=a.game,display=s.display
    const pin=a.subway.points.find(e=>e.entrance===key)
    if(!pin)throw Error('Missing advertised entrance '+key)
    const door=s.streetAccess?.portals.atStation(pin.station).find(d=>d.entrance===key)
    const t=door?.threshold
    const e=t?{...pin,x:t.point[0],y:t.point[1],z:t.point[2],bearing:t.outward,halfWidth:t.halfWidth}:pin
    const outward=p=>(p.x-e.x)*Math.sin(e.bearing)-(p.z-e.z)*Math.cos(e.bearing)
    const snapshot=()=>{
      const m=a.metro?.journey,p=m?.person??g.walker
      return {pose:p?{x:p.x,y:p.y,z:p.z,bearing:p.bearing,pitch:p.pitch}:null,
        offset:p?outward(p):null,station:m?.station.id,door:m?.access?.entrance??m?.eastWalk?.route.id,
        metro:!!m,loading:a.loading,play:a.playing}
    }
    const seam=[],clears=[],renderStates=[],pointer={exterior:false,last:null}
    const native=display.clearDepth,render=display.render,separation=g.separation,parked=g.parked,
      roads=g.roads,table=s.table,fleet=s.fleet,clock=g.clock,scene=s.scene,city=s.city,
      camera=s.camera,subway=a.subway,service=subway?.data
    const actors=[s.fleet.group,s.life.group,s.signals.group]
    display.render=function(scene,camera){
      // Check the actual street draw, not Group.visible after the render.
      if(scene===s.scene&&camera.isPerspectiveCamera&&g.mode==='walk'){
        const {metro,offset,pose}=snapshot()
        // Only the street threshold is in scope; the deep hall is
        // intentionally culled even if it lies in the same XZ plane.
        if(pose&&offset!==null&&Math.abs(offset)<2.5&&Math.abs(pose.y-e.y)<1.02){
          renderStates.push({metro,actors:actors.map(x=>x.visible)})
          if(renderStates.length>500)renderStates.shift()
        }
      }
      return render.call(this,scene,camera)
    }
    display.clearDepth=function(...args){
      const at=snapshot(),p=at.pose
      // Only count main-frame depth changes around the real threshold.
      // Shadow maps and offscreen postprocessing targets are not seams.
      const across=p&&(p.x-e.x)*Math.cos(e.bearing)+(p.z-e.z)*Math.sin(e.bearing)
      if(!display.getRenderTarget()&&at.play&&!at.loading&&p&&
         Math.abs(at.offset)<4.6&&Math.abs(across)<(e.halfWidth??1.6)&&Math.abs(p.y-e.y)<1.2){
        const legacy=(new Error().stack??'').includes('/metro/passage/view.js:')
        clears.push({exterior:!a.metro,legacy,at})
      }
      return native.apply(this,args)
    }
    function observe(){
      const state=snapshot()
      if(state.pose){
        if(!state.metro&&state.offset>1.3)pointer.exterior=true
        const before=pointer.last
        if(before&&before.metro!==state.metro){
          const p=before.pose,q=state.pose,delta=p.bearing-q.bearing
          seam.push({inward:state.metro,metres:Math.hypot(p.x-q.x,p.y-q.y,p.z-q.z),
                     angle:Math.abs(Math.atan2(Math.sin(delta),Math.cos(delta))),
                     pitch:Math.abs(p.pitch-q.pitch)})
        }
        pointer.last=state
      }
      requestAnimationFrame(observe)
    }
    requestAnimationFrame(observe)
    window.streetQA={e,snapshot,seam,clears,pointer,renderStates,
        retained:()=>({separation:g.separation===separation,parked:parked?g.parked===parked:null,
          roads:g.roads===roads,table:s.table===table,fleet:s.fleet===fleet,elapsed:g.clock-clock,
          stage:a.stage===s,city:s.city===city,scene:s.scene===scene,
          surfaceCamera:s.camera===camera,metroService:a.subway===subway&&a.subway?.data===service}),
        phase:()=>({state:snapshot(),scene:s.scene.uuid,surfaceClock:g.clock,
          activeClock:a.metro?.journey.clock??g.clock})}
    return snapshot()
}"""

TRAM_WITNESS="""async () => {
    const T=await import('three'),a=ratikka,s=a.stage,g=a.game,eye=s.camera
    const frames=streetQA.renderStates
    if(!s.fleet.group.visible||!frames.at(-1)?.actors[0])return []
    const trams=s.fleet.visible.filter(v=>v.dist<45*45&&v.train.group.visible)
    const cut=s.streetAccess?.doors.find(d=>d.entrance===streetQA.e.entrance)
    const x=Math.floor(eye.position.x/192),z=Math.floor(eye.position.z/192)
    const houses=[s.city.active.get(x+':'+z)?.house,s.city.active.get(x+'_'+z)?.house].filter(Boolean)
    const blockers=[...houses,...cut?[cut.group]:[],s.track.stops]
    const cast=new T.Raycaster(),found=new Map()
    cast.near=.06;cast.far=45
    for(const u of [.55,.64,.73,.81,.89,.94,.98])for(const v of [-.35,-.20,-.06,.08,.23,.38,.53,.73]){
      cast.setFromCamera(new T.Vector2(u,v),eye)
      for(const row of trams){
        if(!row.train.group.visible||found.has(row.entry.uid))continue
        const hits=cast.intersectObject(row.train.group,true).filter(h=>h.object.visible&&
          h.object.material&&!h.object.material.transparent)
        if(!hits.length)continue
        const hit=hits[0]
        const cover=cast.intersectObjects(blockers,true).find(h=>h.object.visible&&
          h.object.material&&!h.object.material.transparent)
        if(cover&&cover.distance<hit.distance-.04)continue
        if(!s.table.at(g.clock).some(t=>t.uid===row.entry.uid&&t.key===row.entry.key))continue
        found.set(row.entry.uid,{uid:row.entry.uid,key:row.entry.key,vehicle:row.train.fleetNumber,
          s:row.entry.s,clock:g.clock,speed:row.entry.speed,screen:[u,v],hit:hit.point.toArray()})
      }
    }
    return [...found.values()]
}"""

def wait_key(page,key,predicate,timeout=14000):
    page.keyboard.down(key)
    try: page.wait_for_function(predicate,timeout=timeout)
    finally: page.keyboard.up(key)

def turn_to(page, bearing):
    # At a slow render cadence the bearing may jump across 0.035 radians
    # in a single frame. Stop when the real arrow crosses the target, not
    # after another full spin trying to hit the exact frame.
    for _ in range(5):
        d=page.evaluate(f'angle=>({ANGLE})(angle,streetQA.snapshot().pose.bearing)',bearing)
        if abs(d)<=.055:
            return d
        sign=1 if d>0 else -1
        key='ArrowRight' if sign>0 else 'ArrowLeft'
        page.keyboard.down(key)
        try:
            page.wait_for_function(
                f'([angle,sign])=>{{const t=({ANGLE})(angle,streetQA.snapshot().pose.bearing)*sign;return t<.025&&t>-.45}}',
                arg=[bearing,sign],timeout=4600)
        finally:
            page.keyboard.up(key)
    # The last crossing may have settled on the exact frame that released
    # the arrow. Never throw before reading that final pose.
    d=page.evaluate(f'angle=>({ANGLE})(angle,streetQA.snapshot().pose.bearing)',bearing)
    if abs(d)<=.055:
        return d
    # On a loaded browser a held key can cross both ends of the poll
    # window in one frame. Finish with real brief arrow taps and read
    # the resulting pose after each tap; never set the camera directly.
    for _ in range(26):
        d=page.evaluate(f'angle=>({ANGLE})(angle,streetQA.snapshot().pose.bearing)',bearing)
        if abs(d)<=.080:return d
        key='ArrowRight' if d>0 else 'ArrowLeft'
        page.keyboard.down(key)
        try:page.wait_for_timeout(max(32,min(165,round(abs(d)*290))))
        finally:page.keyboard.up(key)
        page.wait_for_timeout(55)
    raise AssertionError(('real keyboard turn did not settle',bearing,page.evaluate('streetQA.snapshot()')))

def phase_receipt(page):
    return page.evaluate("()=>({...streetQA.phase(),retained:streetQA.retained()})")

def require_world_phases(street, middle, platform, returned):
    items=(street,middle,platform,returned)
    assert [i['state']['metro'] for i in items]==[False,True,True,False],items
    assert all(not i['state']['loading'] and i['state']['play'] for i in items),items
    assert len({i['scene'] for i in items})==1,items
    assert all(i['retained'][k] for i in items
               for k in ('stage','city','scene','surfaceCamera','roads','table','fleet','separation','metroService')),items
    assert all(a['activeClock']<=b['activeClock']+.05 for a,b in zip(items,items[1:])),items
    assert returned['activeClock']>street['activeClock'],items
    return dict(zip(('street','intermediate','platform','returned'),items))

def route_walk(page,rows,shots):
    # Steer only with ordinary arrow and movement keys. Read the pose to
    # select the next input, but never rewrite it or call journey.advance.
    reached=[]
    for row in rows:
        center=row['point']
        tolerance=row.get('radius',.35)
        steer_every=row.get('steerEvery',4.0)
        first=page.evaluate('streetQA.snapshot().pose')
        attempts=8+2*math.ceil(math.hypot(center[0]-first['x'],center[2]-first['z'])/steer_every)
        for correction in range(attempts):
            q=page.evaluate('streetQA.snapshot().pose')
            remaining=math.hypot(center[0]-q['x'],center[2]-q['z'])
            tolerance_y=row.get('heightTolerance',.23)
            if remaining<=tolerance:
                assert abs(q['y']-center[1])<=tolerance_y,(row,q)
                note=dict(label=row['name'],pose=q)
                if row.get('observeWorld',False):
                    note['world']=phase_receipt(page)
                reached.append(note)
                print('reached',row['name'],q,flush=True)
                if row.get('capture',False):
                    shots(row['name'])
                break
            bearing=math.atan2(center[0]-q['x'],q['z']-center[2])
            turn_error=turn_to(page,bearing)
            # A held key can coast farther than a tight corner's tolerance
            # while the test process and the renderer share a machine.
            # Re-read after turning and use a short real-key tap for the
            # final fraction of a metre, rather than snapping the walker.
            q=page.evaluate('streetQA.snapshot().pose')
            remaining=math.hypot(center[0]-q['x'],center[2]-q['z'])
            if remaining<=tolerance:continue
            if remaining<.53:
                page.keyboard.down('w')
                try:page.wait_for_timeout(min(145,max(65,int((remaining-tolerance*.5)*440))))
                finally:page.keyboard.up('w')
                page.wait_for_timeout(90)
                continue
            # Stop on the plane normal to this movement vector slightly
            # before the target, so releasing the key cannot overshoot it.
            # Recheck the bearing over long flights. Even a small angle
            # error eventually walks into a real divider over forty metres.
            chunk=min(remaining,steer_every if abs(turn_error)<.038 else 2.6)
            dx,dz=math.sin(bearing),-math.cos(bearing)
            plane=[q['x']+chunk*dx,q['z']+chunk*dz,dx,dz,tolerance*.22]
            page.keyboard.down('w')
            try:
                page.wait_for_function("""([x,z,a,b,d])=>{
                  const p=streetQA.snapshot().pose
                  return p&&(x-p.x)*a+(z-p.z)*b<=d
                }""",arg=plane,timeout=int(8000+chunk*1100))
            finally:
                page.keyboard.up('w')
        else:
            raise AssertionError((row,reached,page.evaluate('streetQA.snapshot()')))
    return reached

def test(c,base,door,width,out,preview,route,quality=0,approach=None,kaivotalo=False,tram_island=False,require_tram=False,joint=False,sokos=False,lasipalatsi=False,all_stations=False,simonkatu=False,central_east_k=False,forum_gh=False,combined=False,central_east_l=False,extended=False,central_east_j=False,joined=False,extra_query="",native_stage=None,central_q=False):
    p=c.new_page(viewport=dict(width=width,height=844 if width<500 else 820),
                 has_touch=width<500,is_mobile=width<500)
    p.set_default_timeout(45000)
    p.clock.set_fixed_time(datetime(2026,12,17,10,0,tzinfo=timezone.utc))
    p.add_init_script('localStorage.setItem("ratikka.v1.preferences",JSON.stringify({quality:%d,muted:true}));'%quality)
    errors=[]
    p.on('pageerror',lambda e: errors.append(str(e)))
    p.on('console',lambda m: errors.append(m.text) if m.type=='error' and any(token in m.text.lower() for token in ('webgl','shader','validate_status')) else None)
    def shots(label):
        if native_stage:native_checkpoint(p,label)
        if out:p.screenshot(path=out/f'{door}-{width}-{label}.png')
    try:
        flags='/?qa'+('&central-street' if preview else '')+('&central-kaivotalo' if kaivotalo else '')+('&central-tram-island' if tram_island else '')+('&koivusaari-street' if joint else '')+('&central-sokos' if sokos else '')+('&central-lasipalatsi' if lasipalatsi or simonkatu else '')+('&central-simonkatu' if simonkatu else '')+('&central-east-k' if central_east_k or central_east_l or central_east_j else '')+('&central-east-l' if central_east_l else '')+('&central-east-j' if central_east_j else '')+('&central-forum-gh' if forum_gh else '')+('&lauttasaari-street&lauttis-upper-qa&hakaniemi-north' if all_stations else '')
        p.goto(base+(JOINED_QUERY if joined else EXTENDED_QUERY if extended else COMBINED_QUERY if combined else flags)+extra_query,wait_until='domcontentloaded')
        ready(p)
        p.wait_for_function('ratikka.subway?.data.stations.length===16')
        if combined or extended or joined: verify_combined_registry(p,extended,joined,central_q=central_q)
        p.get_by_role('button',name='Explore on foot').click()
        p.locator('#station').select_option(door)
        p.get_by_role('button',name='Start walking').click()
        p.wait_for_function('ratikka.playing&&ratikka.game.walking&&!ratikka.loading')
        p.locator('#load').wait_for(state='hidden')
        if native_stage:p.evaluate(WORLD_DRAW,native_stage)
        start=p.evaluate(INSTALL,door)
        street=phase_receipt(p)
        assert not start['metro'] and start['pose'],start
        p.locator('#world').focus()
        e=p.evaluate('streetQA.e')
        # Ordinary older planner starts at the entrance facing out. Walk
        # into the square yourself, then turn using the same arrow key a
        # player uses. New eastern portals already start on the pavement.
        if approach:
            route_walk(p,approach,shots)
        elif start['offset']<1.4:
            assert math.cos(start['pose']['bearing']-e['bearing'])>.8,start
            wait_key(p,'w','streetQA.snapshot().offset>1.8&&!streetQA.snapshot().metro')
        p.wait_for_function('streetQA.pointer.exterior')
        turn=p.evaluate(f'()=>({ANGLE})(streetQA.e.bearing+Math.PI,streetQA.snapshot().pose.bearing)')
        if abs(turn)>.06:
            turn_to(p,p.evaluate('streetQA.e.bearing+Math.PI'))
        if (preview or extended or joined) and door in (CENTRAL,'n2261292458','n315285956','n189440704'):
            # Follow one of the visible belts, not the centre handrail.
            wait_key(p,'d','()=>{const {e}=streetQA,p=streetQA.snapshot().pose;return (p.x-e.x)*Math.cos(e.bearing)+(p.z-e.z)*Math.sin(e.bearing)<-.83}')
        before_trams=p.evaluate(TRAM_WITNESS) if require_tram else []
        shots('outside')
        assert not p.evaluate('streetQA.snapshot().metro')
        p.evaluate('()=>{streetQA.seam.length=0;streetQA.clears.length=0}')
        # A physical change of level, not the mere availability of a link,
        # is required before turning around. Stair tests are deliberately
        # distinct from flat/lift-only eastern admissions.
        if route and (sokos or forum_gh or door in ('n315279614','n315279616')):
            # E and S converge via distinct turns before the common stair;
            # the full route's measured platform is the change-of-level gate.
            wait_key(p,'w','()=>streetQA.snapshot().metro')
        else:
            wait_key(p,'w','()=>{const q=streetQA.snapshot();return q.pose&&q.pose.y<streetQA.e.y-.24}')
        inside=p.evaluate('streetQA.snapshot()')
        after_trams=p.evaluate(TRAM_WITNESS) if require_tram else []
        trams=[dict(before=b,after=d) for b in before_trams for d in after_trams
               if b['uid']==d['uid'] and b['key']==d['key'] and b['vehicle']==d['vehicle']
               and d['clock']>b['clock'] and abs(d['s']-b['s'])>.24]
        if require_tram:
            assert trams,('No same moving scheduled tram in unobstructed screen rays',before_trams,after_trams)
        shots('inside')
        milestones=[]
        if route:
            milestones=route_walk(p,route,shots)
        else:
            wait_key(p,'s','()=>{const q=streetQA.snapshot();return q.pose&&q.offset>1.25&&!q.metro&&Math.abs(q.pose.y-streetQA.e.y)<.2}')
        end=p.evaluate('streetQA.snapshot()')
        final_level=route[-1]['point'][1] if route else e['y']
        final_tolerance=route[-1].get('heightTolerance',.23) if route else .2
        assert end['offset']>1.25 and not end['metro'] and abs(end['pose']['y']-final_level)<final_tolerance,end
        shots('outside-again')
        source_sidewalk=None
        if approach:
            back=[dict(row,name='return-'+row['name']) for row in approach[::-1]]
            v=start['pose']
            back.append(dict(name='return-to-public-pavement',point=[v['x'],v['y'],v['z']],
                             radius=.24,heightTolerance=.20,capture=True))
            route_walk(p,back,shots)
            source_sidewalk=p.evaluate('streetQA.snapshot()')
            assert not source_sidewalk['metro'] and not source_sidewalk['loading'],source_sidewalk
        motion=p.evaluate("""()=>{
          const {seam,clears,retained,renderStates}=streetQA
          return {seam,depthClears:clears.length,exteriorDepthClears:clears.filter(c=>c.exterior).length,
            knownLegacyDepthClears:clears.filter(c=>c.legacy).length,
            retained:retained(),streetFrames:renderStates.length,
            suppressedStreetFrames:renderStates.filter(r=>r.metro&&r.actors.every(v=>!v)).length}
        }""")
        assert not errors,errors
        phases={}
        physical={row['label']:row['world'] for row in milestones if 'world' in row}
        if route and 'platform' in physical and 'j-k1-retail-island' in physical:
            phases=require_world_phases(street,physical['j-k1-retail-island'],physical['platform'],phase_receipt(p))
        strict=require_native_stage(native_checkpoint(p,'completed-pavement-return')) if native_stage else None
        return dict(nativeStage=strict,worldPhases=phases,door=door,width=width,start=start,inside=inside,end=end,sourceSidewalk=source_sidewalk,milestones=milestones,movingTramWitness=trams,**motion)
    except Exception:
        print(json.dumps(dict(door=door,width=width,state=p.evaluate('window.streetQA?.snapshot()'),
                              depth=p.evaluate('window.streetQA?.clears.length'),errors=errors)),flush=True)
        raise
    finally:
        p.close()

if __name__=='__main__':
    parser=ArgumentParser(description=__doc__)
    parser.add_argument('base')
    parser.add_argument('--door',default=CENTRAL)
    parser.add_argument('--width',type=int,choices=(390,1320),action='append')
    parser.add_argument('--quality',type=int,choices=(0,1,2),default=0)
    parser.add_argument('--out',type=Path)
    parser.add_argument('--preview',action='store_true',help='Use loopback Central street integration')
    parser.add_argument('--waypoints',type=Path,help='Optional audited XYZ route from first slope to platform and back to the square')
    parser.add_argument('--approach',type=Path,help='Audited public pavement waypoints before a recessed door')
    parser.add_argument('--kaivotalo',action='store_true',help='Opt into the separate private Central B geometry')
    parser.add_argument('--tram-island',action='store_true',help='Opt into local tram-island O and its west balcony')
    parser.add_argument('--require-tram',action='store_true',help='Require the same moving live scheduled tram in visible rays before/after')
    parser.add_argument('--joint',action='store_true',help='Keep Koivusaari active with Central in one city')
    parser.add_argument('--sokos',action='store_true',help='Opt into the separate Sokos branch and its O connection')
    parser.add_argument('--all-stations',action='store_true',help='Also mount the other private station pilots')
    parser.add_argument('--lasipalatsi',action='store_true',help='Opt into the separately gated true Lasipalatsi F pavilion')
    parser.add_argument('--simonkatu',action='store_true',help='Opt into the separate twin Simonkatu D street vestibule')
    parser.add_argument('--central-east-k',action='store_true',help='Opt into the separate K1 north balcony and public K pavilion')
    parser.add_argument('--forum-gh',action='store_true',help='Opt into private Forum G and Mannerheimintie H with the shared D/F/Sokos branch')
    parser.add_argument('--combined',action='store_true',help='Mount and verify all existing and new private pilots')
    parser.add_argument('--central-east-l',action='store_true',help='Opt into the separate physical L pavilion sharing K1')
    parser.add_argument('--extended-pilots',action='store_true',help='Mount and verify all 25 exact private street doors plus the Ruoholahti lift pair')
    parser.add_argument('--central-east-j',action='store_true',help='Opt into the two measured railway arch leaves into the common internal J well')
    parser.add_argument('--joined-pilots',action='store_true',help='Verify the 30 registered doors including D, J and Kalasatama A/south')
    parser.add_argument('--require-depth',action='store_true')
    parser.add_argument('--require-state',action='store_true',help='Require retained live surface separation state')
    args=parser.parse_args()
    base=args.base.rstrip('/')
    url=urlparse(base)
    assert url.scheme=='http' and url.hostname in ('127.0.0.1','localhost') and not url.path
    if args.out: args.out.mkdir(parents=True,exist_ok=True)
    route=json.loads(args.waypoints.read_text()) if args.waypoints else None
    if route:
        assert any(p['name']=='platform' and p['point'][1]<-20 for p in route)
    approach=json.loads(args.approach.read_text()) if args.approach else None
    results=[]
    with chromium() as c:
        for width in args.width or [1320,390]:
            west=args.sokos or args.lasipalatsi or args.simonkatu or args.forum_gh or args.combined or args.extended_pilots or args.joined_pilots
            result=test(c,base,args.door,width,args.out,args.preview,route,args.quality,approach,
                        args.kaivotalo or args.tram_island or west,args.tram_island or west,
                        args.require_tram,args.joint,west,args.lasipalatsi,args.all_stations,args.simonkatu or args.forum_gh,args.central_east_k,args.forum_gh,args.combined,args.central_east_l,args.extended_pilots,args.central_east_j,args.joined_pilots)
            results.append(result)
            print(json.dumps(result),flush=True)
    if args.require_depth:
        assert all(not result['depthClears'] for result in results),'Entrance clears the whole frame depth'
        assert all(all(s['metres']<.35 and s['angle']<.035 and s['pitch']<.035 for s in r['seam']) for r in results),'Discontinuous entrance pose'
    if args.require_state:
        assert all(r['retained']['separation'] and r['retained']['parked'] is not False and r['streetFrames']>0
                   and all(r['retained'][k] for k in ('roads','table','fleet')) and r['retained']['elapsed']>0
                   and not r['suppressedStreetFrames'] for r in results),'Surface state was reset or traffic was hidden'
