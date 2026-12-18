"""Exact-pack Kalasatama A north/south → chosen real deck → other A door/sidewalk."""
from argparse import ArgumentParser
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlparse
import json

from browser import chromium
from fleet_menu import ready
from metro_combined_pilots import JOINED_QUERY, verify_combined_registry, watch_exit, require_packaged_revision
from metro_street_threshold import INSTALL, route_walk, phase_receipt, require_world_phases

args=ArgumentParser(description=__doc__)
args.add_argument('base')
args.add_argument('entry', choices=['north','south'])
args.add_argument('--width',type=int,default=1320)
args.add_argument('--quality',type=int,default=0)
args.add_argument('--joined-pilots',action='store_true',help='Verify exact door composition with the other private routes active')
args.add_argument('--bank',choices=['south','north'],default='south')
args.add_argument('--transfer',action='store_true',help='also walk to the opposite deck via street level without leaving the station')
args.add_argument('--no-shots',action='store_true')
a=args.parse_args()
assert urlparse(a.base).hostname in ('localhost','127.0.0.1','::1')
ids={'north':'n1110673069','south':'n1721173720'}
target='south' if a.entry=='north' else 'north'
folder=Path('.local/captures')/(f'A-{a.entry}-to-A-{target}-{a.width}-{a.quality}'+('-north-bank' if a.bank=='north' else '')+('-transfer' if a.transfer else ''))
folder.mkdir(parents=True,exist_ok=True)
revision='94502ad0b5e020614a641bb619455f70d4bdb2a607d143bacd3e9e990abdbfe7'

with chromium() as c:
    p=c.new_page(viewport={'width':a.width,'height':820})
    p.set_default_timeout(46000)
    errors=[];req=[];packs=set()
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.on('console',lambda m:errors.append(m.text) if 'Shader Error' in m.text else None)
    p.on('response',lambda r:req.append((r.status,r.url)) if r.status>=400 else
         packs.add(r.url.split('/city/r/')[1].split('/')[0]) if '/city/r/' in r.url else None)
    p.clock.set_fixed_time(datetime(2026,12,17,10,0,tzinfo=timezone.utc))
    p.add_init_script('localStorage.setItem("ratikka.v1.preferences",JSON.stringify({quality:%d,muted:true}));'%a.quality)
    p.goto(a.base+(JOINED_QUERY if a.joined_pilots else '/?qa&kalasatama-street-a'),wait_until='domcontentloaded')
    require_packaged_revision(p)
    ready(p)
    p.wait_for_function("ratikka.subway?.data.stations.length===16&&ratikka.stage.streetAccess?.portals.atStation('1000107').length===2")
    registry=verify_combined_registry(p,joined=True) if a.joined_pilots else None
    p.get_by_role('button',name='Explore on foot').click()
    p.locator('#station').select_option(ids[a.entry])
    p.get_by_role('button',name='Start walking').click()
    p.wait_for_function('ratikka.playing&&ratikka.game.walking&&!ratikka.loading')
    p.locator('#world').focus()
    p.locator('#load').wait_for(state='hidden')
    start=p.evaluate(INSTALL,ids[a.entry])
    street_world=phase_receipt(p)
    preview=p.evaluate('''()=>{const s=ratikka.stage,gl=s.display.getContext(),e=gl.getExtension('WEBGL_debug_renderer_info')
      return {quality:ratikka.settings.quality,renderer:gl.getParameter(e?e.UNMASKED_RENDERER_WEBGL:gl.RENDERER),
        optics:s.optics.supported&&ratikka.settings.optics!==false}}''')
    print('ordinary Explore start',start,preview,flush=True)
    assert preview['quality']==a.quality,preview
    if a.quality==2: assert preview['optics'],preview
    assert not start['metro'] and start['offset']>1.3
    p.evaluate('''async()=>{
      const {kalaPhysicalDeck}=await import('/metro/kalasatama/street-a.js')
      const a=ratikka,s=a.stage,display=s.display,prev=display.render,depth=display.clearDepth
      const portals=s.streetAccess.portals.atStation('1000107')
      const witness=window.kalaQA={samples:[0,0,0],actors:[0,0,0],nativeCamera:[0,0,0],nestedMetro:[0,0,0],maxStep:0,maxUp:0,maxTurnDuringW:0,loading:false,mainDepth:0,metroSceneDraws:0,deckChanges:[],seamDoors:[],scene:s.scene.uuid}
      let previous,previousMode,previousDeck,forward=false,turn=false
      document.addEventListener('keydown',e=>{if(e.key==='w')forward=true;if(e.key.startsWith('Arrow'))turn=true})
      document.addEventListener('keyup',e=>{if(e.key==='w')forward=false;if(e.key.startsWith('Arrow'))turn=false})
      display.render=function(scene,camera){
        if(scene===a.metro?.scene&&camera===a.metro.camera)witness.metroSceneDraws++
        if(scene===s.scene&&camera.isPerspectiveCamera&&
           (camera===s.camera||!display.getRenderTarget())){
          const p=streetQA.snapshot().pose
          if(p){
            const level=p.y<4.35?0:p.y<12.95?1:2
            witness.samples[level]++
            if([s.fleet.group,s.life.group,s.signals.group].every(g=>g.visible))witness.actors[level]++
            if(camera===s.camera)witness.nativeCamera[level]++
            if(scene.getObjectByName('Metro actors in the shared city depth pass'))witness.nestedMetro[level]++
          }
        }
        return prev.call(this,scene,camera)
      }
      display.clearDepth=function(...args){
        if(!display.getRenderTarget()&&a.playing&&!a.loading)witness.mainDepth++
        return depth.apply(this,args)
      }
      function check(){
        const {pose:p,loading,metro}=streetQA.snapshot()
        if(previousMode!==undefined&&p&&previousMode!==metro){
          const sorted=portals.map(d=>[d.entrance,Math.hypot(d.threshold.point[0]-p.x,
            d.threshold.point[1]-p.y,d.threshold.point[2]-p.z)]).sort((a,b)=>a[1]-b[1])
          witness.seamDoors.push(sorted[0])
        }
        const dir=a.metro?.journey.direction
        if(p&&previousMode&&metro&&previousDeck!==dir)
          witness.deckChanges.push({from:previousDeck,to:dir,physical:kalaPhysicalDeck([p.x,p.y,p.z]),pose:p})
        previousMode=metro
        previousDeck=dir
        if(loading)witness.loading=true
        if(previous&&p){
          witness.maxStep=Math.max(witness.maxStep,Math.hypot(p.x-previous.x,p.y-previous.y,p.z-previous.z))
          witness.maxUp=Math.max(witness.maxUp,Math.abs(p.y-previous.y))
          if(forward&&!turn)witness.maxTurnDuringW=Math.max(witness.maxTurnDuringW,
            Math.abs(Math.atan2(Math.sin(p.bearing-previous.bearing),Math.cos(p.bearing-previous.bearing))))
        }
        previous=p
        requestAnimationFrame(check)
      }
      requestAnimationFrame(check)
    }''')
    data=p.evaluate('''async ([from,to,bank,transfer])=>{
      const {kalaADoors:D,kalaWorld:W,kalaLocal:L,kalaGround:G,kalaMiddle:M,kalaSouthDeck:T,kalaSouthFlight:F,kalaNorthFlight:N}
        =await import('/metro/kalasatama/street-a.js')
      const ports=ratikka.stage.streetAccess.portals,station=ports.atStation('1000107')
      if(station.length!==2||ports.componentsAt('1000107').length!==1)throw Error('Wrong Kalasatama A doors')
      const q=(name,point,capture=false,radius=.255,heightTolerance=.15)=>({name,point,capture,radius,
         heightTolerance,steerEvery:2.4})
      const rc=(name,u,y,v,capture=false,radius=.255,heightTolerance=.15)=>q(name,W([u,y,v]),capture,radius,heightTolerance)
      const dep=(i,o)=>{const [u,y,v]=L(D[i].point);return W([u+o,y,v])}
      const hall=(side,leave,route=bank)=>{
        const i=side==='north'?0:1,v=L(D[i].point)[2]
        const inside=[q(side+'-inside-jamb',dep(i,-.62),!leave,.22),
          rc(side+'-hall',-24.43,G,v,!leave,.26),
          route==='north'?rc(side+'-hall-north-approach',-24.47,G,-18.75,!leave,.24):
            rc(side+'-hall-to-stair',-24.38,G,-2.91,!leave,.26)]
        return leave?[...inside.reverse(),q(side+'-outer-jamb',dep(i,.55),false,.19),q(side+'-pavement',dep(i,1.77),true)]:
          [q(side+'-real-sidewalk',dep(i,.92),true,.215),...inside]
      }
      const k=(i,t,show=false)=>q('flight-'+(i+1)+'-'+t,F(i,t),show,.185)
      const a=G+(T-G)/4,b=T-(T-G)/4
      const up=[k(0,.047),k(0,.45,true),k(0,.96),rc('west-low-landing',-30.12,a,-2.88,true),
        rc('west-low-turn',-30.12,a,-4.67),k(1,.05),k(1,.5),k(1,.95),
        rc('closed-midway-door',-24.26,M,-4.66,true),rc('east-middle-turn',-24.26,M,-2.87),
        k(2,.05),k(2,.48),k(2,.96),rc('west-high-landing',-30.12,b,-2.87),
        rc('west-high-turn',-30.12,b,-4.67),k(3,.05),k(3,.47,true),k(3,.96),
        rc('actual-deck-level',-24.26,T,-4.66,true),
        rc('deck-approach',-24.26,T,-6.0),rc('inside-old-platform',-24.48,T,-7.86,true,.29),
        rc('along-packed-deck',-18.49,T,-7.90,true,.35)]
      const n=(i,t,show=false)=>q('north-flight-'+(i+1)+'-'+t,N(i,t),show,.19)
      const north=[rc('ground-connection',-24.44,G,-20.03,true),rc('north-first-approach',-24.43,G,-21.51),
        n(0,.042),n(0,.47,true),n(0,.96),rc('north-west-low',-29.85,a,-21.54),
        rc('north-low-turn',-29.85,a,-23.135),n(1,.051),n(1,.51),n(1,.955),
        rc('north-closed-gallery',-24.38,M,-23.135,true),rc('north-middle-turn',-24.38,M,-21.535),
        n(2,.052),n(2,.48,true),n(2,.959),rc('north-west-high',-29.85,b,-21.535),
        rc('north-high-turn',-29.85,b,-23.135),n(3,.046),n(3,.47,true),n(3,.957),
        rc('north-deck-lift-landing',-24.46,T,-23.135),rc('north-deck-mouth',-24.46,T,-22.25,true),
        rc('north-native-platform',-24.46,T,-20.31,true,.29),rc('along-north-packed-deck',-18.66,T,-20.31,true,.345)]
      const chosen=bank==='north'?north:up,other=bank==='north'?up:north
      const back=stairs=>[...stairs.slice(0,-1)].reverse().map(r=>({...r,name:'return-'+r.name,capture:false}))
      // Complete the last straight stair toe before turning across the hall.
      // Turning directly from the 4.7%-height sample walks into the real
      // first-flight side partition even though the nearby hall is clear.
      const southToe=rc('south-stair-exit-toe',-24.38,G,-2.91,false,.19)
      const groundBridge=[...(bank==='south'?[southToe]:[]),rc('transfer-only-at-street-level',-24.42,G,-17.21,true),
        bank==='north'?rc('approach-south-stair',-24.38,G,-2.91):rc('approach-north-stair',-24.47,G,-18.75)]
      return {up:[...hall(from,false),...chosen],
        other:transfer?[...back(chosen),...groundBridge,...other]:[],
        down:transfer?[...back(other),...hall(to,true,bank==='north'?'south':'north')]:[...back(chosen),...hall(to,true)]}
    }''',[a.entry,target,a.bank,a.transfer])
    shot=lambda label:None if a.no_shots else p.screenshot(path=folder/f'{label}.png',timeout=27000)
    try:
        for row in data['up']:
            if row['name'] in ('closed-midway-door','north-closed-gallery','along-packed-deck','along-north-packed-deck'): row['observeWorld']=True
        reached=route_walk(p,data['up'],shot)
        observed={row['label']:row['world'] for row in reached if 'world' in row}
        first_mid,first_deck=observed.values()
        def current_platform(west):
            report=p.evaluate('''()=>({s:streetQA.snapshot(),direction:ratikka.metro.journey.direction,
              markers:ratikka.stage.city.kalasatama.group.children.length,scene:ratikka.stage.scene.uuid,
              stop:ratikka.metro.journey.route.stops[ratikka.metro.journey.index()].code,
              stopId:ratikka.subway.data.directions.find(d=>d.id===ratikka.metro.journey.direction)
                .stops.find(s=>s.station==='1000107').stopId,
              departure:ratikka.metro.journey.next()?.trip.fi})''')
            assert report['s']['metro'] and report['s']['station']=='1000107' and report['direction']==int(west)
            assert (report['stop'],report['stopId'])==(('H0026','1100602') if west else ('H0027','1100601')),report
            assert report['departure'],report
            assert abs(report['s']['pose']['y']-13.3)<.1 and report['markers']>0
            return report
        west=a.bank=='north'
        platform=current_platform(west)
        for row in data['other']:
            if row['name'] in ('transfer-only-at-street-level','closed-midway-door','north-closed-gallery','along-packed-deck','along-north-packed-deck'):
                row['observeWorld']=True
        middle=route_walk(p,data['other'],shot)
        transfer_phases={row['label']:row['world'] for row in middle if 'world' in row}
        second=current_platform(not west) if middle else None
        if second:
            assert second['scene']==platform['scene']
            assert any(q['label']=='transfer-only-at-street-level' and q['pose']['y']<3.90 for q in middle)
            seams=p.evaluate("streetQA.seam")
            assert [mark['inward'] for mark in seams]==[True],seams
        for key in ['r','t','e']:
            p.keyboard.press(key)
        p.wait_for_timeout(170)
        stationary=p.evaluate("()=>({p:streetQA.snapshot(),page:ratikka.pages.type})")
        q,r=(second or platform)['s']['pose'],stationary['p']['pose']
        assert stationary['p']['metro'] and sum((q[d]-r[d])**2 for d in ('x','y','z'))<.20,stationary
        watch_exit(p,ids[target])
        returned=route_walk(p,data['down'],shot)
        result=p.evaluate('''()=>({final:streetQA.snapshot(),seams:streetQA.seam,depth:streetQA.clears,
          retain:streetQA.retained(),scene:ratikka.stage.scene.uuid,evidence:kalaQA})''')
        world=require_world_phases(street_world,first_mid,first_deck,phase_receipt(p))
        if transfer_phases:
            milestones=[world['platform'],*transfer_phases.values(),world['returned']]
            assert [m['state']['metro'] for m in milestones]==[True,True,True,True,False],milestones
            assert all(m['scene']==world['street']['scene'] for m in milestones),milestones
            assert all(m['retained'][k] for m in milestones for k in
                       ('stage','city','scene','surfaceCamera','roads','table','fleet','separation','metroService')),milestones
            assert all(a['activeClock']<=b['activeClock']+.05 for a,b in zip(milestones,milestones[1:])),milestones
        print('result',json.dumps(dict(worldPhases=world,transferPhases=transfer_phases,result=result,platform=platform,second=second,up=len(reached),transfer=len(middle),down=len(returned),registry=registry,preview=preview,packs=sorted(packs),errors=errors,req=req)),flush=True)
        assert not errors and not result['final']['metro'] and result['retain']['separation'],result
        assert result['scene']==platform['scene'] and not result['depth'] and packs=={revision},result
        trace=result['evidence']
        assert trace['scene']==result['scene'] and all(n>5 for n in trace['samples']) and not trace['loading'],trace
        assert trace['mainDepth']==trace['metroSceneDraws']==0 and [m[0] for m in trace['seamDoors']]==[ids[a.entry],ids[target]],trace
        assert all(m[1] < .55 for m in trace['seamDoors']),trace
        assert trace['samples']==trace['actors']==trace['nativeCamera'],trace
        assert all(c['to']==c['physical'] and abs(c['pose']['y']-13.3)<.05 for c in trace['deckChanges']),trace
        if second:
            assert trace['deckChanges'][-1]['from']==platform['direction'] and trace['deckChanges'][-1]['to']==second['direction'],trace
        assert all(n>5 for n in trace['nestedMetro']),trace
        assert trace['maxStep']<.33 and trace['maxUp']<.19 and trace['maxTurnDuringW']<.07,trace
        assert [s['inward'] for s in result['seams']]==[True,False],result
        assert all(s['metres']<.18 and s['angle']<.029 and s['pitch']<.019 for s in result['seams']),result
        end=data['down'][-1]['point']; p0=result['final']['pose']
        assert (p0['x']-end[0])**2+(p0['z']-end[2])**2<.61,result
        assert not [r for r in req if not r[1].endswith('/vehicle-mark.json')]
    except Exception:
        print('failure',p.evaluate('''()=>({s:streetQA.snapshot(),dir:ratikka.metro?.journey.direction,
          group:ratikka.stage.city.kalasatama?.group.visible,seams:streetQA.seam,retain:streetQA.retained()})'''),errors,req,flush=True)
        p.screenshot(path=folder/'failed.png',timeout=27000)
        raise
