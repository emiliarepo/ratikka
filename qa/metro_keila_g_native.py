"""Ordinary-keyboard Keilaniemi G walk, private exact archive only."""
import argparse
from datetime import datetime,timezone
import json
import math
from pathlib import Path
from urllib.parse import urlparse

from browser import chromium
from fleet_menu import ready
from metro_combined_pilots import require_packaged_revision

PORTAL='n4107581091'
PROBE="""
() => {
  const a=ratikka,s=a.stage,g=a.game,display=s.display,t0=g.clock,separation=g.separation
  const origRender=display.render,origClear=display.clearDepth
  const actors=[s.fleet.group,s.life.group,s.signals.group], phases={}, seams=[]
  const city=s.city,scene0=s.scene,roads=g.roads,service=a.subway.service
  let clear=0, loading=0, maxClockDelta=0, old, active=false, heldYaw=0, heldPitch=0,lastRoute
  const gl=display.getContext(),info=gl.getExtension('WEBGL_debug_renderer_info')
  const renderer=gl.getParameter(info?.UNMASKED_RENDERER_WEBGL??gl.RENDERER)
  const pose=p=>[p.x,p.y,p.z,p.bearing,p.pitch]
  function phase(){
    const j=a.metro?.journey,k=j?.access
    if(!j)return active?'returned':'city'
    if(!k)return 'platform'
    if(k.inSideCorridor){
      if(k.s<2)return 'threshold'
      if(k.s<16)return 'stairs'
      return 'side-corridor'
    }
    if(k.s<k.route.hall.end)return 'ticket-hall'
    return 'lower-bank'
  }
  display.render=function(scene,camera){
    if(camera.isPerspectiveCamera&&g.mode==='walk'){
      const p=phase(), q=phases[p]??={native:0,other:0,suppressed:0,rail:0}
      if(scene===s.scene&&camera===s.camera){q.native++;if(actors.some(x=>!x.visible))q.suppressed++;if(scene.getObjectByName('Keilaniemi G platform and live Metro actors in the city Stage')?.children.length>=5)q.rail++}
      else if(!display.getRenderTarget()||scene===a.metro?.scene)q.other++
    }
    return origRender.call(this,scene,camera)
  }
  display.clearDepth=function(...args){if(a.metro&&g.mode==='walk'&&!display.getRenderTarget())clear++;return origClear.apply(this,args)}
  function observe(){
    const j=a.metro?.journey,k=j?.access,p=j?.person??g.walker,now=j!==undefined
    if(j){active=true;maxClockDelta=Math.max(maxClockDelta,Math.abs(j.clock-g.clock))}
    if(k?.route.keila)lastRoute=k.route
    if(a.loading)loading++
    if(old&&old.inside!==now){
      seams.push({in:now,step:Math.hypot(p.x-old.pos[0],p.y-old.pos[1],p.z-old.pos[2]),
        yaw:Math.abs(Math.atan2(Math.sin(p.bearing-old.pos[3]),Math.cos(p.bearing-old.pos[3]))),
        pitch:Math.abs(p.pitch-old.pos[4])})
    }
    old={inside:now,pos:pose(p)}
    requestAnimationFrame(observe)
  }
  requestAnimationFrame(observe)
  window.gReport=()=>{
    const j=a.metro?.journey,k=j?.access,p=j?.person??g.walker
    const ground=s.city.ground.surface(p.x,p.z,p.y)
    const origin=[-6390.143,-741.96],angle=Math.atan2(5.9,2.8)
    const outside=(p.x-origin[0])*Math.sin(angle)-(p.z-origin[1])*Math.cos(angle)
    return {phases,seams,clear,loading,maxClockDelta,station:s.city!==undefined&&j?.station.id,
      sameStage:a.stage===s&&s.city===city&&s.scene===scene0,sameGame:a.game===g,oldTraffic:g.separation===separation&&g.roads===roads,
      sameService:a.subway.service===service,clock:g.clock-t0,
      native:!!a.subway.nativeKeilaG,route:s.scene.children.some(o=>o.name==='Keilaniemi G permanent public passage'),
      person:pose(p),side:!!k?.inSideCorridor,s:k?.s,offset:k?.offset,reached:k?.reached,
      ground:{height:ground.y,kind:ground.kind,blocked:ground.blocked},outside,renderer,
      progress:k?.route.keila?(k.inSideCorridor?k.route.keila.link.sideLength:k.route.length):null,
      hall:k?.route.hall?.start}
  }
  window.gExitDelta=()=>{
    const route=lastRoute,p=a.metro?.journey.person
    if(!route||!p)throw Error('No existing G platform passage')
    const e=route.sample(route.length),yaw=e.bearing+Math.PI-p.bearing
    return Math.atan2(Math.sin(yaw),Math.cos(yaw))
  }
}
"""
VECTOR="""
(mode) => {
 const j=ratikka.metro?.journey,k=j?.access,p=j?.person
 if(!k||!p)return 0
 const r=k.route,l=r.keila.link,link=k.inSideCorridor,
       limit=link?l.sideLength:r.length,sample=link?l.side:r.sample
 const dir=mode.includes('reverse')?-1:1
 let q
 if(mode==='centre')q=r.sample(Math.min(r.length,k.s+.12),0)
 else if(mode==='door')q=r.sample(l.gateS,l.sign*(l.gateD+1.25))
 else{
   const a=sample(k.s),h=Math.max(0,Math.min(limit,k.s+dir*1.50))
   const bank=!link&&r.flights.some(f=>h>f.s-.40&&h<f.s+f.run+.50)
   const lanes=[-2.7,-.9,.9],cur=lanes.reduce((a,b)=>Math.abs(a-k.offset)<Math.abs(b-k.offset)?a:b)
   q=sample(h,bank?(a.carry?cur:Math.abs(k.offset)<.25?dir*.9:cur):0)
   if(Math.hypot(q.x-p.x,q.z-p.z)<.27){
     const err=a.bearing+(dir<0?Math.PI:0)-p.bearing
     return Math.atan2(Math.sin(err),Math.cos(err))
   }
 }
 const err=Math.atan2(q.x-p.x,p.z-q.z)-p.bearing
 return Math.atan2(Math.sin(err),Math.cos(err))
}
"""

p=argparse.ArgumentParser(description=__doc__)
p.add_argument('base');p.add_argument('--whole',action='store_true')
p.add_argument('--shots',type=Path);p.add_argument('--width',type=int,default=1320)
p.add_argument('--light',action='store_true')
args=p.parse_args()
assert urlparse(args.base).hostname=='127.0.0.1'

with chromium() as browser:
    page=browser.new_page(viewport={'width':args.width,'height':820})
    page.set_default_timeout(15000)
    page.clock.set_fixed_time(datetime(2026,12,17,10,tzinfo=timezone.utc))
    page.add_init_script('localStorage.setItem("ratikka.v1.preferences",JSON.stringify({quality:'+('0' if args.light else '1')+',muted:true}));')
    errors=[]
    page.on('pageerror',lambda e:errors.append(str(e)))
    page.on('console',lambda m:errors.append(m.text) if 'Shader Error' in m.text or 'INVALID_OPERATION: useProgram' in m.text else None)
    page.goto(args.base+'/?qa&keilaniemi-g-street',wait_until='domcontentloaded')
    require_packaged_revision(page);ready(page)
    page.wait_for_function('()=>ratikka.subway?.fitKeilaG&&ratikka.subway.data.stations.length===16')
    page.get_by_role('button',name='Explore on foot').click()
    page.locator('#station').select_option(PORTAL)
    page.get_by_role('button',name='Start walking').click()
    page.wait_for_function('()=>ratikka.playing&&ratikka.game.walking&&!ratikka.loading&&ratikka.game.walker.y>5')
    page.locator('#load').wait_for(state='hidden')
    page.evaluate(PROBE)
    page.locator('#world').focus()

    def report(which,fatal=True):
        data=page.evaluate('gReport()')
        print(which,json.dumps(data),'errors',errors,flush=True)
        if fatal:
            assert data['sameStage'] and data['sameGame'] and data['oldTraffic'] and data['sameService'] and data['route'],data
            assert not errors and data['clear']==0 and data['loading']==0 and data['maxClockDelta']<.5,data
            assert all(not q['other'] and not q['suppressed'] for q in data['phases'].values()),data
            assert all(s['step']<.19 and s['yaw']<.02 and s['pitch']<.02 for s in data['seams']),data
        if args.shots:
            args.shots.mkdir(parents=True,exist_ok=True)
            page.screenshot(path=args.shots/(which+'.png'))
        return data
    def hold(key, check, timeout=20000,run=False):
        if run:page.keyboard.down('Shift')
        page.keyboard.down(key)
        try:page.wait_for_function(check,timeout=timeout)
        except Exception:
            report('failed',False)
            raise
        finally:
            page.keyboard.up(key)
            if run:page.keyboard.up('Shift')
    def aim(delta):
        angle=page.evaluate(delta)
        if abs(angle)>.13:
            check=f'()=>{{const a=({delta})();return Math.abs(a)<.085||a*({angle})<=0}}'
            hold('ArrowRight' if angle>0 else 'ArrowLeft',check,8000)
    def nav(mode, goal, fast):
        delta=f'()=>({VECTOR})("{mode}")'
        for i in range(180):
            if page.evaluate(goal):return
            aim(delta)
            prior=page.evaluate('()=>gReport().s')
            if prior is None and not page.evaluate(goal):raise AssertionError('Lost passage before expected target')
            hold('w',f'()=>({goal})()||Math.abs(({delta})())>.32||Math.abs((gReport().s??0)-({prior}))>6.5',24000,fast)
        raise AssertionError('No convergence for '+mode)
    start=report('01-pavement')
    assert math.hypot(start['person'][0]+6387.154,start['person'][2]+743.133)<.13,start
    assert not start['ground']['blocked'],start
    hold('w','()=>{const q=gReport();return q.side&&q.s>1.05&&q.phases.threshold?.native>4}')
    entered=report('02-real-threshold')
    assert entered['native'] and entered['station']=='2000101' and len(entered['seams'])==1,entered
    if args.whole:
        nav('forward','()=>gReport().side&&gReport().s>11',True)
        report('03-below-sea')
        nav('forward','()=>!gReport().side',True)
        nav('centre','()=>Math.abs(gReport().offset)<1.5',False)
        report('04-ticket-hall')
        nav('forward','()=>gReport().person[1]<-19.99&&gReport().s===undefined',True)
        platform=report('05-existing-platform')
        assert platform['phases']['platform']['rail']>0,platform
        aim('gExitDelta')
        hold('w','()=>ratikka.metro?.journey.access?.entrance==="n4107581091"',16000)
        nav('reverse','()=>gReport().side||gReport().s<(ratikka.metro?.journey.access?.route.keila?.link.gateS??0)+.43',False)
        if not page.evaluate('()=>gReport().side'):
            nav('door','()=>gReport().side',False)
        nav('reverse','()=>gReport().seams.length===2',True)
    else:
        aim('()=>('+VECTOR+')("reverse")')
        hold('w','()=>gReport().seams.length===2')
    returned=report('06-back-on-public-sidewalk')
    assert not returned['native'] and len(returned['seams'])==2,returned
    hold('w','()=>gReport().outside>1.75')
    result=report('07-out-on-original-paving')
    assert result['outside']>1.75 and not result['ground']['blocked'] and result['ground']['kind'] in ('pavement','setts','asphalt cycleway'),result
