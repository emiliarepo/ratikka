"""Loopback-only Itäkeskus normal-map assay; not a release receipt.

With no --walk, audit all physical mouths without moving the player.
With --walk, replay one reference path per selected physical walking
group using only the ordinary Explore menu and keyboard. Lifts, mall
opening hours, finishes and exact release qualification are separate.
"""
from argparse import ArgumentParser
from datetime import datetime, timezone
import json
import math
from urllib.parse import urlparse

from browser import chromium
from fleet_menu import ready
from metro_street_threshold import INSTALL, route_walk, turn_to, phase_receipt, require_world_phases

PRESENCE = r"""async () => {
    const {fitItisGroupPlan,itisStageMouthProbe}=await import('/metro/itakeskus/world-groups.js')
    const {eastRoutes}=await import('/metro/east-access/routes.js')
    const {itisWorld}=await import('/metro/itakeskus/layout.js')
    const {itisStreetRoute,itisVestibule}=await import('/metro/itakeskus/street-proof.js')
    const a=ratikka,s=a.stage,data=a.subway?.data
    const station=data?.stations.find(p=>p.id==='1000111')
    const plan=station&&fitItisGroupPlan(station)
    const doors=[...(s.streetAccess?.portals.atStation('1000111')??[])]
    const ownA=a.subway?.itisAMouth?.(),ownB=a.subway?.itisBMouth?.()
    if(ownA)doors.push(ownA)
    if(ownB)doors.push(ownB)
    const ownC=a.subway?.itisCMouth?.()
    if(ownC)doors.push(ownC)
    const outerD=a.subway?.itisDOuterMouth?.(),innerD=a.subway?.itisDInnerMouth?.()
    if(outerD)doors.push(outerD)
    // Internal D leaf is contact metadata for the owning component, not a
    // second publicly selectable StreetPortal or a spawn point.
    const inner=((s.streetAccess?.internalMouths)??[]).filter(p=>p.station==='1000111')
    if(innerD)inner.push(innerD)
    const mouths=Object.fromEntries(['A','B','C','D','D street'].map(name=>
      [name,itisStageMouthProbe(name,s.scene,name==='D'?inner:doors)]))
    const mountedA=doors.find(d=>d.entrance==='n663817612'),mountedB=doors.find(d=>d.entrance==='n663817610')
    const westContactShared=!!mountedA&&!!mountedB&&mountedA.group===mountedB.group&&mountedA.contact===mountedB.contact
    const routes=eastRoutes().filter(r=>r.station==='1000111')
    const key=label=>plan.states.find(x=>x.label===label).physicalMouth
    const representative=w=>{
      const entry=routes.find(r=>r.door===w.entry&&r.deck===w.deck)
      const exit=routes.find(r=>r.door===w.exit&&r.deck===w.deck)
      if(!entry||!exit||entry.legs.length!==1||exit.legs.length!==1||
          Math.hypot(...entry.landing.map((x,i)=>x-exit.landing[i]))>.02)
        throw Error('Representative paths lack one real shared landing: '+w.id)
      const rows=(label,points)=>points.map((point,i)=>({name:label+'-'+(i+1),point,
        radius:.23,heightTolerance:.22,steerEvery:2.6}))
      // Exercise the actual independent C/D upper halls off-centre rather
      // than giving the old itinerary's line a free pass.
      const upperIn=w.entry==='C'?[[101,10.9,-1.40],[96,10.9,4.12],[92.5,10.9,2.73]].map(itisWorld):
        w.entry==='D'?[[102.18,10.9,22.51],[92.84,10.9,17.33]].map(itisWorld):[]
      const upperOut=w.exit==='C'?[[94,10.9,-1.26],[102,10.9,3.9]].map(itisWorld):
        w.exit==='D'?[[96.27,10.9,22.35],[103.22,10.9,17.43]].map(itisWorld):[]
      // The exterior D leaf is not itself a chooser option. A normal
      // Explore start at C puts the player on its actual pavement. Walk the
      // fitted public plaza (never through C or injecting a viewpoint),
      // then approach the D leaf. Instrument its historical route key only.
      const c=routes.find(r=>r.door==='C'&&r.deck===1)
      const dSpine=itisStreetRoute('D'),[ox,oz]=itisVestibule.outer.p
      const outerAt=dSpine.findIndex(([x,,z])=>x===ox&&z===oz)
      if(w.entry==='D'&&(!c||outerAt<2))throw Error('No exact C plaza to D proof')
      const plaza=w.entry==='D'?[c.outside,...dSpine.slice(outerAt-2,outerAt).map(itisWorld)]:[]
      const startStreet=w.entry==='C'?[entry.outside,itisWorld([110.1,10.903,1.02]),entry.outside]:[...plaza,entry.outside]
      const returnStreet=w.entry==='D'?[...plaza].reverse():[]
      const enter=entry.legs[0],leave=exit.legs[0].toReversed().slice(1)
      const cutIn=w.entry==='D'?3:1,cutOut=w.exit==='D'?3:2
      const inward=rows('inward',[...startStreet,...enter.slice(0,cutIn),...upperIn,...enter.slice(cutIn)])
      const outward=rows('outward',[...leave.slice(0,-cutOut),...upperOut,...leave.slice(-cutOut),exit.outside,...returnStreet])
      inward.at(-1).radius=.095
      const preMallCount=startStreet.length+2 // original pavement, outer, right-angle vestibule
      if(w.entry==='D'){
        inward[startStreet.length-1].capture=true
        inward[preMallCount].capture=true
        inward[startStreet.length-1].observeWorld=true
        inward[preMallCount].observeWorld=true
        inward.at(-1).observeWorld=true
        outward.at(-1).observeWorld=true
      }
      return {...w,entryKey:w.entry==='D'?plan.states.find(x=>x.label==='D').key:key(w.entry),
        physicalStreetKey:key(w.entry),exploreKey:key(w.entry==='D'?'C':w.entry),exitKey:key(w.exit),
        inward,
        outward,
        exitPoint:exit.outside,
        ...(w.entry==='D'?{preMallCount,spawnSeen:c.outside,mallProbe:itisWorld([112.55,11.008,21.80])}:{})}
    }
    const walks=plan?.walks.map(representative)??[]
    const aCanaries=plan?[0,1].map(deck=>representative({id:'A-only-deck-'+deck,
      entry:'A',exit:'A',deck,station:'1000111',pilotOnly:true})):[]
    const bCanaries=plan?[0,1].map(deck=>representative({id:'B-only-deck-'+deck,
      entry:'B',exit:'B',deck,station:'1000111',pilotOnly:true})):[]
    const cCanaries=plan?[representative({id:'C-only-deck-1',entry:'C',exit:'C',deck:1,station:'1000111',pilotOnly:true})]:[]
    const dCanaries=plan?[representative({id:'D-serial-deck-0',entry:'D',exit:'D',deck:0,station:'1000111',pilotOnly:true})]:[]
    return {metroStations:data?.stations.length??0,packRoutes:plan?.states??[],exactDPilot:!!s.itisDPilot,dCanaries,exactCPilot:!!s.itisCPilot,cCanaries,exactLocalCandidate:!!s.itisAPilot,
      exactBLocalCandidate:!!s.itisBPilot,bCanaries,
      atlasArtInCity:!!s.city.east,stageMouths:mouths,westContactShared,walks,aCanaries,lifts:plan?.lifts??[]}
}"""

WATCH_WORLD = r"""async () => {
    const {crossedStreetPortal}=await import("/metro/access/street-portal.js")
    const {itisAExitGate}=await import("/metro/itakeskus/a-dispatch.js")
    const a=ratikka,s=a.stage,g=s.game,display=s.display
    const objects=[s,s.scene,s.city,s.city.ground,g,g.separation,g.roads,g.roads?.room,s.fleet,s.life,s.signals,s.table]
    const current=()=>[a.stage,a.stage.scene,a.stage.city,a.stage.city.ground,a.stage.game,
      a.stage.game.separation,a.stage.game.roads,a.stage.game.roads?.room,a.stage.fleet,
      a.stage.life,a.stage.signals,a.stage.table]
    const names=['stage','scene','city','ground','game','separation','roads','roadRoom','fleet','life','signals','table']
    const resetRuntime=[],replaced=new Set()
    const oldRender=display.render,oldEmerge=s.emerge,oldPrepare=s.prepare,oldDepth=display.clearDepth
    const originalCamera=s.camera, actors=[s.fleet.group,s.life.group,s.signals.group]
    const dOuter=a.subway?.itisDOuterMouth?.(),dInner=a.subway?.itisDInnerMouth?.()
    let lastInner=false
    const dTrace=[]
    let differentCityCamera=0,fullDepthClears=0,streetSuppression=0,cityDepthFrames=0,mainDepth=null
    display.clearDepth=function(...args){
      const target=display.getRenderTarget()
      if(a.playing&&(!target||target===mainDepth))fullDepthClears++
      return oldDepth.apply(this,args)
    }
    const atlas=s.city.east?.itisArtwork,originalParent=atlas?.parent,nativeActors='Metro actors in the shared city depth pass'
    let worldFrames=0,metroFrames=0,foreignFrames=0,loadingFrames=0,peakJump=0,last=null
    let atlasFrames=0,nativeActorFrames=0
    let observedFrames=0,logicalHops=0
    display.render=function(scene,camera){
      const target=display.getRenderTarget()
      if(a.playing&&camera.isPerspectiveCamera){
        if(scene===s.scene&&camera===originalCamera){
          worldFrames++
          if(target?.depthTexture){
            if(mainDepth&&mainDepth!==target)differentCityCamera++
            else mainDepth=target
            cityDepthFrames++
          }
          if(actors.some(o=>!o.visible))streetSuppression++
          if(atlas?.visible&&atlas.parent===originalParent)atlasFrames++
          if(scene.children.some(o=>o.name===nativeActors))nativeActorFrames++
        }
        else if(scene===a.metro?.scene)metroFrames++
        else if(!target){
          if(scene===s.scene)differentCityCamera++
          else foreignFrames++
        }
      }
      return oldRender.call(this,scene,camera)
    }
    s.emerge=function(...p){resetRuntime.push('emerge');return oldEmerge.apply(this,p)}
    s.prepare=function(...p){resetRuntime.push('prepare');return oldPrepare.apply(this,p)}
    function collect(){
      if(a.loading||!a.playing)loadingFrames++
      current().forEach((value,i)=>{if(objects[i]!==value)replaced.add(names[i])})
      const p=streetQA.snapshot()
      if(p.pose&&last?.pose){
        const {x,y,z}=p.pose,old=last.pose
        peakJump=Math.max(peakJump,Math.hypot(x-old.x,y-old.y,z-old.z))
        if(p.metro!==last.metro){
          logicalHops++
          if(dOuter)dTrace.push({door:dOuter.entrance,inward:p.metro,
            crossed:crossedStreetPortal(p.metro?dOuter.threshold:itisAExitGate(dOuter.threshold),
              [old.x,old.y,old.z],[x,y,z],p.metro)})
        }
        if(dInner&&p.metro&&last.metro){
          const now=!!a.subway.itisDInHall,prev=[old.x,old.y,old.z],next=[x,y,z]
          if(lastInner!==now)dTrace.push({door:dInner.entrance,inward:now,
            crossed:crossedStreetPortal(dInner.threshold,prev,next,now),inside:[x,y,z]})
          lastInner=now
        }
      }
      last=p
      observedFrames++
      requestAnimationFrame(collect)
    }
    requestAnimationFrame(collect)
    window.itisWorldReport=()=>({worldFrames,metroFrames,foreignFrames,loadingFrames,peakJump,atlasFrames,nativeActorFrames,
      logicalHops,observedFrames,dTrace,cityDepthFrames,quality:a.settings.quality,opticsSupported:s.optics.supported,resetRuntime,replaced:[...replaced],differentCityCamera,fullDepthClears,streetSuppression,
      expectedLiveObjects:!!(objects[5]&&objects[6]&&objects[7]&&objects[8]&&objects[11])})
}"""

CHECK_DECK = r"""([direction,point])=>{
    const a=ratikka,j=a.metro?.journey,p=j?.person??a.game.walker
    const station=a.subway.data.stations.find(r=>r.id==='1000111')
    const covers=(vertices,x,z)=>{
      let yes=false
      for(let i=0,k=vertices.length-1;i<vertices.length;k=i++){
        const [u,,v]=vertices[i],[m,,n]=vertices[k]
        if((v>z)!==(n>z)&&x<(m-u)*(z-v)/(n-v)+u)yes=!yes
      }
      return yes
    }
    const selected=p&&station.platforms.map(poly=>covers(poly,p.x,p.z))
    return {atItis:!j||j.station.id==='1000111',targetMatched:!!p&&Math.hypot(p.x-point[0],p.y-point[1],p.z-point[2])<.31,
      actualDeck:!!selected&&selected[direction]&&!selected[1-direction],position:p?{x:p.x,y:p.y,z:p.z}:null}
}"""


def config_url(base, query):
    url = urlparse(base)
    if (url.scheme != 'http' or url.hostname not in ('127.0.0.1', 'localhost', '::1')
            or url.username or url.password or url.path or url.query or url.fragment):
        raise SystemExit('Supply a loopback http origin only')
    if not query.startswith('/?qa') or query.startswith('//') or '#' in query:
        raise SystemExit('Supply a loopback /?qa query only')
    return base + query


def boot(client, config, quality=0):
    p = client.new_page(viewport=dict(width=1320, height=820))
    p.set_default_timeout(45000)
    p.clock.set_fixed_time(datetime(2026, 12, 17, 10, tzinfo=timezone.utc))
    p.add_init_script('localStorage.setItem("ratikka.v1.preferences",JSON.stringify({quality:%d,muted:true}));'%quality)
    browser_errors = []
    p.on('pageerror', lambda e: browser_errors.append(str(e)))
    p.goto(config, wait_until='domcontentloaded')
    ready(p)
    p.wait_for_function('!!ratikka.subway')
    return p, browser_errors


def walk(client, config, plan, shots=None):
    p, errors = boot(client, config, quality=1 if plan['entry']=='D' else 0)
    try:
        p.get_by_role('button', name='Explore on foot').click()
        choice=p.locator('#station')
        options=choice.locator('option').evaluate_all('(options)=>options.map(o=>o.value)')
        assert plan['exploreKey'] in options, (plan['exploreKey'], options)
        if plan['entry']=='D':
            print(json.dumps({'ordinarySelector':{'expectedC':plan['exploreKey'],
              'DRouteKeyAdvertised': plan['entryKey'] in options, 'DStreetLeafAdvertised': plan['physicalStreetKey'] in options}}),flush=True)
        choice.select_option(plan['exploreKey'],timeout=8000)
        p.get_by_role('button', name='Start walking').click()
        p.wait_for_function('ratikka.playing&&ratikka.game.walking&&!ratikka.loading')
        p.locator('#load').wait_for(state='hidden')
        start = p.evaluate(INSTALL, plan['entryKey'])
        assert not start['metro'], start
        if plan['entry']=='D':
            assert math.dist([start['pose'][k] for k in ('x','y','z')],plan['spawnSeen']) < .24,(plan['spawnSeen'],start)
            print(json.dumps({'initialOrdinaryC':start}),flush=True)
        if plan.get('pilotOnly'):
            current=p.evaluate(PRESENCE)
            assert current['stageMouths'][plan['entry']]=='mounted-threshold-only', current
        p.locator('#world').focus()
        p.evaluate(WATCH_WORLD)
        if plan['entry']=='D':
            d= p.evaluate(PRESENCE)
            for name in ('D','D street'):
                assert d['stageMouths'][name]=='mounted-threshold-only', (name,d)
            renderer=p.evaluate('''()=>{const gl=ratikka.stage.display.getContext();
              const ext=gl.getExtension("WEBGL_debug_renderer_info");
              return ext&&gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)}''')
            assert renderer and 'Apple' in renderer and 'SwiftShader' not in renderer,renderer
        else: renderer=None
        if shots: p.screenshot(path=f'{shots}-street-before.png')
        def save_shot(label):
            if shots: p.screenshot(path=f'{shots}-{label}.png')
        mall_hold=None
        if plan['entry']=='D':
            pre_mall=plan['preMallCount']
            landmarks=route_walk(p,plan['inward'][:pre_mall],save_shot)
            approach=landmarks[pre_mall-3]['world']
            assert not approach['state']['metro'],approach
            before=p.evaluate('streetQA.snapshot()')
            tx,_,tz=plan['mallProbe']
            turn_to(p,math.atan2(tx-before['pose']['x'],before['pose']['z']-tz))
            p.keyboard.down('w')
            try: p.wait_for_timeout(1450)
            finally: p.keyboard.up('w')
            mall_hold=p.evaluate('''async()=>{const {itisLocal}=await import('/metro/itakeskus/layout.js');
              const p=streetQA.snapshot().pose;
              return {at:itisLocal([p.x,p.y,p.z]),active:!!ratikka.metro,inner:!!ratikka.subway.itisDInHall,
                hops:itisWorldReport().dTrace.length};}''')
            assert mall_hold['active'] and not mall_hold['inner'] and mall_hold['hops']==1 and 20.20<mall_hold['at'][2]<21.31,mall_hold
            save_shot('wrong-mall-side-held')
            corner={**plan['inward'][pre_mall-1],'name':'vestibule-after-mall-hold'}
            landmarks+=route_walk(p,[corner,*plan['inward'][pre_mall:]],save_shot)
        else:
            landmarks=route_walk(p,plan['inward'],save_shot)
        if plan.get('pilotOnly'):
            p.wait_for_function('ratikka.metro?.journey.station.id==="1000111"&&!ratikka.metro.journey.eastWalk')
        if plan['entry']=='A' and plan.get('pilotOnly'):
            p.wait_for_function('''()=>{
              const j=ratikka.metro?.journey, s=JSON.parse(localStorage.getItem("ratikka.v1.session-itis-a-local-proof")??"null");
              return !!(j&&s?.itisA?.entrance==="n663817612"&&s.direction===j.direction&&!s.eastAccess
                &&s.itisA.surface.time===s.time&&Math.hypot(s.person.x-j.person.x,s.person.y-j.person.y,s.person.z-j.person.z)<.35)
            }''')
        deck = p.evaluate(CHECK_DECK, [plan['deck'], plan['inward'][-1]['point']])
        assert all(deck[k] for k in ('atItis', 'actualDeck', 'targetMatched')), deck
        if shots: p.screenshot(path=f'{shots}-platform-native.png')
        landmarks += route_walk(p, plan['outward'], lambda row: print(json.dumps({'outward':row}),flush=True))
        result = p.evaluate('()=>({pose:streetQA.snapshot(),...itisWorldReport(),seams:streetQA.seam,depth:streetQA.clears.length})')
        result.update(deck=deck, landmarks=landmarks, errors=errors, walkingGroup=plan['id'],renderer=renderer,mallHold=mall_hold)
        if plan['entry']=='D':
            result['worldPhases']=require_world_phases(approach,
                next(x['world'] for x in landmarks if x['label']==f'inward-{pre_mall+1}'),
                next(x['world'] for x in landmarks if x['label']==plan['inward'][-1]['name']),landmarks[-1]['world'])
            assert [(x['door'],x['inward']) for x in result['dTrace']]==[
              ('n663817614',True),('n11947656005',True),('n11947656005',False),('n663817614',False)],result
            assert all(x.get('crossed',True) for x in result['dTrace']),result
            assert result['quality']==1 and result['opticsSupported'] and result['cityDepthFrames']==result['worldFrames'] and result['cityDepthFrames']>200,result
        if shots: p.screenshot(path=f'{shots}-street-return.png')
        print(json.dumps(result), flush=True)
        assert not errors and not result['pose']['metro'], result
        assert result['expectedLiveObjects'] and result['worldFrames'] > 0 and result['observedFrames'] > 200, result
        if plan.get('pilotOnly'):
            assert result['atlasFrames']>100 and result['nativeActorFrames']>100 and result['logicalHops']==2, result
        assert result['peakJump'] < .45 and all(step['metres'] < .35 and step['angle'] < .035 and
                 step['pitch'] < .035 for step in result['seams']), result
        assert not any(result[key] for key in ('loadingFrames', 'resetRuntime', 'replaced', 'depth',
                       'metroFrames', 'foreignFrames', 'differentCityCamera', 'fullDepthClears', 'streetSuppression')), result
    finally:
        p.close()


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('base')
    parser.add_argument('--query', default='/?qa', help='Exact local startup query; does not add a gate')
    parser.add_argument('--require', action='append', choices=('A','B','C','D','D street'), default=[])
    parser.add_argument('--walk', action='append', default=[], metavar='GROUP', help='A distinct walking group id, or all')
    parser.add_argument('--a-pilot', action='append', type=int, choices=(0,1), default=[],
                        help='A-only to one deck and back; not a shared west-hall run')
    parser.add_argument('--b-pilot', action='append', type=int, choices=(0,), default=[],
                        help='B through its eastbound bank and back to the real B door')
    parser.add_argument('--c-pilot', action='store_true', help='C plaza to its real westbound strip and back, via off-centre hall detours')
    parser.add_argument('--d-pilot', action='store_true', help='D exterior, real D vestibule/inner leaf and its eastbound strip, normal keyboard round trip')
    parser.add_argument('--shots', help='Optional local screenshot path prefix')
    args = parser.parse_args()
    config = config_url(args.base.rstrip('/'), args.query)
    with chromium() as client:
        p, errors = boot(client, config)
        try:
            signs = p.evaluate(PRESENCE)
            print(json.dumps({**signs,'errors':errors}), flush=True)
            assert not errors, errors
            if args.require or args.walk or args.a_pilot or args.b_pilot or args.c_pilot or args.d_pilot:
                assert signs['metroStations'] == 16 and signs['atlasArtInCity'] and len(signs['packRoutes']) == 4, signs
            for name in args.require:
                if name=='A' and args.a_pilot and signs['exactLocalCandidate']:
                    continue # A is streamed when the canary reaches normal Explore.
                if name=='B' and args.b_pilot and signs['exactBLocalCandidate']:
                    continue
                if name=='C' and args.c_pilot and signs['exactCPilot']:
                    continue
                if name in ('D','D street') and args.d_pilot and signs['exactDPilot']:
                    continue
                assert signs['stageMouths'][name] == 'mounted-threshold-only', (name, signs)
        finally:
            p.close()
        if 'all' in args.walk:
            chosen = signs['walks']
        else:
            chosen = [group for group in signs['walks'] if group['id'] in args.walk]
            assert len(chosen) == len(set(args.walk)), (args.walk, [p['id'] for p in signs['walks']])
        chosen += [p for p in signs['aCanaries'] if p['deck'] in args.a_pilot]
        chosen += [p for p in signs['bCanaries'] if p['deck'] in args.b_pilot]
        if args.c_pilot: chosen += signs['cCanaries']
        if args.d_pilot: chosen += signs['dCanaries']
        for plan in chosen:
            if plan.get('pilotOnly'):
                flag={'A':'exactLocalCandidate','B':'exactBLocalCandidate','C':'exactCPilot','D':'exactDPilot'}[plan['entry']]
                assert signs[flag], signs
                walk(client, config, plan,args.shots)
                continue
            for label in {plan['entry'],plan['exit'],*(['D street'] if 'D' in (plan['entry'],plan['exit']) else [])}:
                assert signs['stageMouths'][label] == 'mounted-threshold-only', (label, signs)
            if plan['entry'] in ('A','B') and not plan.get('pilotOnly'):
                assert signs['westContactShared'], signs
            walk(client, config, plan,args.shots)


if __name__ == '__main__':
    main()
