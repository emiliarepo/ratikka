"""One exact loopback Siilitie A native world canary, not a release receipt."""
from argparse import ArgumentParser
from datetime import datetime, timezone
from pathlib import Path
import json
from urllib.parse import urlparse

from browser import chromium
from fleet_menu import ready
from metro_street_threshold import INSTALL, phase_receipt, require_world_phases, route_walk

ROUTE = r"""async () => {
  const {eastRoutes}=await import('/metro/east-access/routes.js')
  const {SIILI_A,SIILI_B,siiliLocal,siiliWorld,siiliThresholds}=await import('/metro/siilitie/survey.js')
  const {siiliAThreshold}=await import('/metro/siilitie/a-dispatch.js')
  const {siiliASignedRoute}=await import('/metro/siilitie/a-belts.js')
  const a=ratikka,s=a.stage,entry=eastRoutes(true).find(r=>r.id===SIILI_A&&r.deck===0)
  const row=(name,point,radius=.26)=>({name,point,radius,heightTolerance:.24,steerEvery:2.35, capture:["inside-glazed-A","upper-hall","shared-original-island"].includes(name)})
  const inbound=siiliASignedRoute(entry,true).legs[0], returning=siiliASignedRoute(entry,false).legs[0]
  const at=(pts,s)=>pts.reduce((best,p)=>Math.abs(siiliLocal(p)[0]-s)<Math.abs(siiliLocal(best)[0]-s)?p:best,pts[0])
  const near=s=>at(inbound,s),back=s=>at(returning,s)
  const start=siiliWorld([siiliThresholds.a.outside,5.722,siiliThresholds.a.z])
  const gate=siiliAThreshold()
  const canary=[row('public-approach',start),row('signed-A-apron',entry.outside),row('inside-glazed-A',near(44.3)),
    row('entry-fan',near(43.35)),row('stair-toe',near(41.97)),row('escalators-mid',near(35.5)),row('bank-top',near(29.38)),row('upper-hall-merge',near(25.9)),row('upper-hall',near(12)),
    row('upper-hall-landing',near(1.65)),row('shared-original-island',entry.landing,.100)]
  const outward=[row('return-east-hall',back(1.75)),row('return-upper-hall',back(12)),row('return-hall-merge',back(25.35)),
    row('return-bank-top',back(29.38)),row('return-mid',back(35.5)),row('return-toe',back(41.97)),row('return-below-bank',back(43.25)),
    row('return-inner-glass',back(44.3)),
    row('returned-to-normal-pavement',start)]
  return {entryKey:SIILI_A,liftKey:SIILI_B,gate,canary,outward,
    counts:[a.subway.data.stations.length,a.subway.data.stations.find(x=>x.id==='1000110')?.entrances.length],
    pilot:!!s.siiliAPilot,atlas:!!s.city.east?.siiliArtwork}
}"""

WATCH_WORLD = r"""gate => {
    const a=ratikka,s=a.stage,g=s.game,display=s.display
    const objects=[s,s.scene,s.city,s.city.ground,g,g.separation,g.roads,g.roads?.room,s.fleet,s.life,s.signals,s.table]
    const current=()=>[a.stage,a.stage.scene,a.stage.city,a.stage.city.ground,a.stage.game,
      a.stage.game.separation,a.stage.game.roads,a.stage.game.roads?.room,a.stage.fleet,
      a.stage.life,a.stage.signals,a.stage.table]
    const names=['stage','scene','city','ground','game','separation','roads','roadRoom','fleet','life','signals','table']
    const resetRuntime=[],replaced=new Set(),thresholdHops=[]
    const where=p=>{
      const dx=p.x-gate.point[0],dz=p.z-gate.point[2],C=Math.cos(gate.outward),S=Math.sin(gate.outward)
      return {side:dx*S-dz*C,lateral:dx*C+dz*S,height:p.y-gate.point[1]}
    }
    const oldRender=display.render,oldEmerge=s.emerge,oldPrepare=s.prepare
    const atlas=s.city.east?.siiliArtwork,originalParent=atlas?.parent,nativeActors='Metro actors in the shared city depth pass'
    let worldFrames=0,metroFrames=0,foreignFrames=0,loadingFrames=0,peakJump=0,last=null
    let atlasFrames=0,nativeActorFrames=0,cityDepthFrames=0
    let observedFrames=0,logicalHops=0
    display.render=function(scene,camera){
      if(a.playing&&camera.isPerspectiveCamera){
        if(scene===s.scene&&camera===s.camera){
          worldFrames++
          if(display.getRenderTarget()?.depthTexture)cityDepthFrames++
          if(atlas?.visible&&atlas.parent===originalParent)atlasFrames++
          if(scene.children.some(o=>o.name===nativeActors))nativeActorFrames++
        }
        else if(scene===a.metro?.scene)metroFrames++
        else if(!display.getRenderTarget())foreignFrames++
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
          thresholdHops.push({inward:p.metro,door:p.metro?p.door:last.door,before:where(old),after:where(p.pose)})
        }
      }
      last=p
      observedFrames++
      requestAnimationFrame(collect)
    }
    requestAnimationFrame(collect)
    window.siiliWorldReport=()=>({worldFrames,metroFrames,foreignFrames,loadingFrames,peakJump,atlasFrames,nativeActorFrames,cityDepthFrames,
      opticsSupported:s.optics.supported,quality:a.settings.quality,
      logicalHops,thresholdHops,observedFrames,resetRuntime,replaced:[...replaced],
      expectedLiveObjects:!!(objects[5]&&objects[6]&&objects[7]&&objects[8]&&objects[11])})
}"""

def main():
    parser=ArgumentParser(description=__doc__)
    parser.add_argument('base')
    parser.add_argument('--quality',type=int,choices=(0,1,2),default=1)
    parser.add_argument('--out',type=Path,help='Private optional images from this same canary only')
    args=parser.parse_args()
    url=urlparse(args.base)
    if url.scheme!='http' or url.hostname not in ('127.0.0.1','localhost','::1') or url.query or url.path or url.fragment:
        raise SystemExit('Need exact private loopback origin only')
    with chromium() as client:
        p=client.new_page(viewport=dict(width=1260,height=790))
        p.set_default_timeout(45000)
        p.clock.set_fixed_time(datetime(2026,12,17,10,tzinfo=timezone.utc))
        p.add_init_script('localStorage.setItem("ratikka.v1.preferences",JSON.stringify({quality:%d,muted:true}));'%args.quality)
        errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.on('console',lambda m:errors.append(m.text) if m.type=='error' and any(
            k in m.text.lower() for k in ('webgl','shader','validate_status')) else None)
        try:
            p.goto(args.base+'/?qa&siilitie-a-same-world',wait_until='domcontentloaded')
            ready(p)
            p.wait_for_function('!!ratikka.subway')
            plan=p.evaluate(ROUTE)
            assert plan['counts']==[16,2] and plan['pilot'] and plan['atlas'],plan
            p.get_by_role('button',name='Explore on foot').click()
            p.locator('#station').select_option(plan['entryKey'])
            p.get_by_role('button',name='Start walking').click()
            p.wait_for_function('ratikka.playing&&ratikka.game.walking&&!ratikka.loading')
            p.locator('#load').wait_for(state='hidden')
            start=p.evaluate(INSTALL,plan['entryKey'])
            assert not start['metro'],start
            actual=p.evaluate("""()=>{
              const a=ratikka,p=a.subway.siiliAMouth()
              return {threshold:p?.threshold,art:p?.group===a.stage.city.east?.siiliArtwork}
            }""")
            assert actual['art'] and actual['threshold']==plan['gate'],actual
            p.locator('#world').focus()
            if args.out: args.out.mkdir(parents=True,exist_ok=True)
            shots=lambda name:p.screenshot(path=args.out/f'{name}.png') if args.out else None
            marks=route_walk(p,plan['canary'][:1],shots)
            p.evaluate(WATCH_WORLD,plan['gate'])
            street=phase_receipt(p)
            marks+=route_walk(p,plan['canary'][1:4],shots)
            mid=phase_receipt(p)
            marks+=route_walk(p,plan['canary'][4:],shots)
            p.wait_for_function('ratikka.metro?.journey.station.id==="1000110"&&!ratikka.metro.journey.eastWalk')
            deck=phase_receipt(p)
            p.wait_for_function("""()=>{
              const saved=JSON.parse(localStorage.getItem("ratikka.v1.session-siili-a-local-proof")??"null")
              const j=ratikka.metro?.journey
              return !!(saved?.siiliA?.entrance==="n2118430349"&&saved.siiliA.surface?.time===saved.time&&j&&
                  !saved.eastAccess&&Math.abs(j.person.y-13.255)<.05)
            }""")
            marks+=route_walk(p,plan['outward'],shots)
            returned=phase_receipt(p)
            phases=require_world_phases(street,mid,deck,returned)
            result=p.evaluate('()=>({pose:streetQA.snapshot(),...siiliWorldReport(),seams:streetQA.seam,depth:streetQA.clears.length})')
            lanes=p.evaluate('''async marks=>{
              const {siiliLocal}=await import('/metro/siilitie/survey.js')
              const {siiliASignedLanes}=await import('/metro/siilitie/a-belts.js')
              return marks.filter(p=>["escalators-mid","return-mid"].includes(p.label)).map(p=>{
                const [,y,z]=siiliLocal([p.pose.x,p.pose.y,p.pose.z]),dir=p.label==='escalators-mid'?'inbound':'outbound'
                return {dir,y,lateral:z,expected:siiliASignedLanes[dir].lateral}
              })
            }''',marks)
            result.update(phases=phases,marks=marks,errors=errors,lanes=lanes)
            print(json.dumps(result),flush=True)
            assert not errors and not result['pose']['metro'] and result['logicalHops']==2,result
            assert [q['dir'] for q in lanes]==['inbound','outbound'] and all(abs(q['lateral']-q['expected'])<.29 for q in lanes),lanes
            assert result['expectedLiveObjects'] and result['worldFrames']>200 and result['atlasFrames']>100 and result['nativeActorFrames']>100,result
            assert result['peakJump']<.45 and len(result['seams'])==2 and all(step['metres']<.35 and step['angle']<.035 and step['pitch']<.035 for step in result['seams']),result
            assert result['quality']==args.quality
            if args.quality>0 and result['opticsSupported']: assert result['cityDepthFrames']>100,result
            assert not any(result[k] for k in ('loadingFrames','resetRuntime','replaced','depth','metroFrames','foreignFrames')),result
            hops=result['thresholdHops']
            assert [h['inward'] for h in hops]==[True,False] and all(h['door']==plan['entryKey'] for h in hops),hops
            assert all(abs(site['side'])<.25 and abs(site['lateral'])<.82 and abs(site['height'])<.14
                       for hop in hops for site in (hop['before'],hop['after'])),hops
        except Exception:
            try:
                print(json.dumps({'failure':p.evaluate("()=>({mode:window.__ratikkaSmoke,at:window.streetQA?.snapshot(),status:document.querySelector('#load')?.textContent})"),
                                  'errors':errors}),flush=True)
            except Exception:
                pass
            raise
        finally:
            p.close()

if __name__=='__main__':
    main()
