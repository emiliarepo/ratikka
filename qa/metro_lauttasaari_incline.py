"""One actual same-city B rotunda inclined lift round trip; no pose writes."""
from argparse import ArgumentParser
from datetime import datetime, timezone
import json
from pathlib import Path
from urllib.parse import urlparse

from browser import chromium
from fleet_menu import ready
from metro_street_threshold import INSTALL, route_walk, phase_receipt, require_world_phases

KEY='n4709018766'
AP=ArgumentParser(description=__doc__)
AP.add_argument('base')
AP.add_argument('--shots',type=Path,required=True)
AP.add_argument('--shaft-only',action='store_true',help='One ordinary descent just past the sea plane; no repeated platform trip')
args=AP.parse_args()
assert urlparse(args.base).hostname in ('localhost','127.0.0.1','::1')
args.shots.mkdir(parents=True,exist_ok=True)
RECORD="""() => {
  const a=ratikka,s=a.stage,g=a.game,d=s.display
  const bore=s.streetAccess.portals.doors.find(q=>q.entrance==='n4709018766')
  const model=bore.group.getObjectByName('Lauttasaari B incline cabin')
  if(!model||!bore.seaCut?.()||!bore.contact.advanceCarrier)throw Error('Lift not mounted')
  const original={render:d.render,depth:d.clearDepth,scene:s.scene,service:a.subway.data,roads:g.roads}
  const actors=[s.fleet.group,s.life.group,s.signals.group],water=s.scene.getObjectByName('Itämeri')
  const logs={};let phase='outside',lastTick,clock=0,loading=0,ride=[],gap=0
  const stats=()=>logs[phase]??={stage:0,metro:0,wrong:0,clear:0,hidden:0,rail:0}
  const angle=(a,b)=>Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)))
  // One observation per physics step; one slow browser/compositor
  // frame can contain several substeps without a physical position jump.
  const contact=bore.contact,advance=contact.advanceCarrier
  contact.advanceCarrier=function(at,dt){
    const j=a.metro?.journey,p=j?.person,c0=model.position.toArray()
    const d=advance.call(this,at,dt)
    if(j&&p&&d&&(phase==='descending'||phase==='ascending')){
      const actual=model.position.toArray().map((v,k)=>v-c0[k])
      const m=Math.hypot(...d),angleStep=lastTick?angle(p.bearing,lastTick.bearing):0
      const pitch=lastTick?Math.abs(p.pitch-lastTick.pitch):0
      const residual=lastTick?Math.hypot(...at.map((v,k)=>v-lastTick.expected[k])):0
      const timing=lastTick?j.clock-lastTick.clock:dt
      ride.push({phase,dt,timing,m,relative:Math.hypot(...actual.map((v,k)=>v-d[k])),
        residual,y:at[1]+d[1],angle:angleStep,pitch})
      lastTick={clock:j.clock,bearing:p.bearing,pitch:p.pitch,expected:at.map((v,k)=>v+d[k])}
    }else lastTick=undefined
    return d
  }
  function observe(){
    const j=a.metro?.journey
    if(j){
      if(a.loading)loading++
      gap=Math.max(gap,Math.abs(j.clock-g.clock))
      clock=Math.max(clock,j.clock)
    }
    requestAnimationFrame(observe)
  }
  requestAnimationFrame(observe)
  d.render=function(scene,camera){
    if(camera.isPerspectiveCamera&&a.metro?.journey.walking){
      const q=stats()
      if(scene===s.scene){
        q.stage++
        if(actors.some(x=>!x.visible))q.hidden++
        if(scene.getObjectByName('Native underground platform and live Metro actors in the city Stage')?.children.length>=5)q.rail++
      }else if(scene===a.metro?.scene)q.metro++
      else if(!d.getRenderTarget())q.wrong++
    }
    return original.render.call(this,scene,camera)
  }
  d.clearDepth=function(...v){
    if(a.metro?.journey.walking&&!d.getRenderTarget()&&a.playing&&!a.loading)stats().clear++
    return original.depth.apply(this,v)
  }
  function seaProof(){
    const gl=d.getContext(),props=water&&d.properties.get(water.material),program=props?.currentProgram?.program
    return {linked:!!program&&gl.getProgramParameter(program,gl.LINK_STATUS),
      exactMask:water?.material.fragmentShader.includes(bore.seaCut()),
      ownNamespace:!water?.material.fragmentShader.includes('worldPos')}
  }
  window.inclineProof={
    set:p=>{phase=p;lastTick=undefined},
    seaProof,
    report:()=>{
      const gl=d.getContext()
      return {logs,loading,gap,clock,ride,sea:seaProof(),
        service:a.subway.data===original.service,stage:s.scene===original.scene,roads:g.roads===original.roads,
        renderer:gl.getParameter(gl.getExtension('WEBGL_debug_renderer_info')?.UNMASKED_RENDERER_WEBGL??gl.RENDERER)}
    }
  }
}"""
ROUTE="""async () => {
  const {otavantieIncline:S}=await import('/metro/west/lauttasaari-incline-b.js')
  const {otavantieMain:B,otavantieThreshold:t}=await import('/metro/west/lauttasaari-street.js')
  const {stationFrame}=await import('/metro/stations/frame.js')
  const st=ratikka.subway.data.stations.find(s=>s.id==='1000118'),f=stationFrame(st)
  const offset=a=>[t.point[0]+a*Math.sin(t.outward),t.point[1],t.point[2]-a*Math.cos(t.outward)]
  const wp=(name,point,radius=.20,capture=false,observeWorld=false)=>({name,point,radius,capture,observeWorld,steerEvery:2.8,heightTolerance:.21})
  const upper=[wp('rotunda-door',offset(-.52),.18,true),wp('rotunda-hall',[-3644.21,4.69,1112.12]),
    wp('tower-column',[-3644.04,4.69,1116.15]),wp('lift-recess',[-3642.5105,4.69,1120.1729],.16,true)]
  const lower=[wp('protected-connector',[...S.corner.slice(0,1),-25,S.corner[1]],.22,true),
     wp('lobby-turn',[S.lobby[0],-25,S.lobby[1]],.17),wp('avoid-toe-west',B.xyz(-.61,-2.68),.14),
     wp('avoid-toe-east',B.xyz(-.72,-1.28),.14),wp('level-apron',B.xyz(-1,0),.20),wp('platform-opening',B.xyz(-10.3,0),.21)]
  const seam=wp('native-section',f.world([f.length-.96,0,0]),.20)
  return {upper,lower,seam,head:wp('cabin-upper',S.head,.14,true),
    toe:wp('cabin-lower',S.toe,.14),island:wp('original-island',f.world([f.length-6,0,0]),.22,true,true),
    pavement:wp('original-pavement-return',offset(1.97),.22,true,true)}
}"""
def require_ride(report,key,entire=True):
    r=[x for x in report['ride'] if x['phase']==key]
    moving=[x for x in r if x['m']>.001]
    assert len(moving)>(200 if entire else 100),(key,len(moving))
    maxima={v:max(x[v] for x in r) for v in ('dt','timing','m','relative','residual','angle','pitch')}
    assert all(0<x['dt']<=1/60+1e-12 and abs(x['timing']-x['dt'])<1e-8 for x in r),(key,maxima)
    assert all(x['m']<=1.6001*x['dt']+1e-9 for x in r),(key,maxima)
    assert maxima['relative']<1e-8 and maxima['residual']<.001,(key,maxima)
    assert maxima['angle']<.015 and maxima['pitch']<.015,(key,maxima)
    lo,hi=min(x['y'] for x in r),max(x['y'] for x in r)
    assert lo<(-24.9 if entire else -.55) and hi>4.57,(key,lo,hi)
    return dict(ticks=len(r),moving=len(moving),lowest=lo,highest=hi,**maxima)

def require_renderer(report,errors,phases):
    assert not errors,errors
    assert 'Metal' in report['renderer'] and all(report['sea'].values()),report['sea']
    assert report['stage'] and report['roads'] and report['service'] and report['gap']<.051 and not report['loading'],report
    for key in phases:
        q=report['logs'][key]
        assert q['stage']>1 and q['rail']>1 and not any(q[x] for x in ('metro','wrong','clear','hidden')),(key,q)

with chromium() as c:
    p=c.new_page(viewport=dict(width=1280,height=820));p.set_default_timeout(50000)
    p.clock.set_fixed_time(datetime(2026,12,17,10,0,tzinfo=timezone.utc))
    p.add_init_script('localStorage.setItem("ratikka.v1.preferences",JSON.stringify({quality:1,muted:true}));')
    errors=[]
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.on('console',lambda m:errors.append(m.text) if m.type=='error' and any(v in m.text.lower() for v in ('shader','webgl','validate_status')) else None)
    shots=lambda name:p.screenshot(path=args.shots/f'{name}.png',timeout=17000)
    p.goto(args.base+'/?qa&lauttasaari-street&lauttasaari-incline-b',wait_until='domcontentloaded')
    try:
        ready(p);p.wait_for_function('ratikka.subway?.data.stations.length===16')
        p.get_by_role('button',name='Explore on foot').click()
        p.locator('#station').select_option(KEY)
        p.get_by_role('button',name='Start walking').click()
        p.wait_for_function('ratikka.playing&&ratikka.game.walking&&!ratikka.loading')
        p.locator('#load').wait_for(state='hidden');p.locator('#world').focus()
        start=p.evaluate(INSTALL,KEY);p.evaluate(RECORD)
        assert not start['metro'] and start['offset']>1.3,start
        before=phase_receipt(p);shots('original-pavement-start')
        points=p.evaluate(ROUTE)
        phase=lambda tag:p.evaluate('tag=>inclineProof.set(tag)',tag)
        phase('upper');route_walk(p,points['upper']+[points['head']],shots)
        def ride(name,start_y,end_y):
            mid='descending' if end_y<start_y else 'ascending'
            phase(mid)
            p.wait_for_function("""()=>{const j=ratikka.metro?.journey,u=j?.person;
              return !!j?.mappedWalk?.contact.interaction?.([u.x,u.y,u.z])?.label?.includes('Inclined lift to')}""",timeout=5000)
            p.wait_for_function("""()=>{
                const j=ratikka.metro.journey,v=j.walkVelocity;
                return Math.hypot(v.x,v.z)<.0008
              }""",timeout=5000)
            p.keyboard.press('e')
            p.wait_for_function("(y)=>Math.abs(ratikka.metro.journey.person.y-y)>.35",arg=start_y,timeout=7500)
            if name=='up':
                p.wait_for_function('ratikka.metro.journey.person.y>-.74',timeout=63000)
                shots(name+'-below-water-plane')
            p.wait_for_function('Math.abs(ratikka.metro.journey.person.y)<.5',timeout=63000)
            mid_receipt=phase_receipt(p)
            mid_receipt['sea']=p.evaluate('inclineProof.seaProof()')
            print('linked sea during '+name,json.dumps(mid_receipt['sea']),flush=True)
            assert all(mid_receipt['sea'].values()),mid_receipt
            shots(name+'-water-plane')
            if name=='down':
                p.wait_for_function('ratikka.metro.journey.person.y<-.64',timeout=18000)
                shots(name+'-below-water-plane')
            if args.shaft_only:
                return mid_receipt
            p.wait_for_function("""(y)=>{const j=ratikka.metro.journey,u=j.person;
                return Math.abs(u.y-y)<.018&&!!j.mappedWalk.contact.interaction?.([u.x,u.y,u.z])?.label?.includes('Inclined lift to')}""",arg=end_y,timeout=68000)
            shots(name+'-open')
            return mid_receipt
        middle=ride('down',4.69,-25)
        if args.shaft_only:
            report=p.evaluate('inclineProof.report()')
            require_renderer(report,errors,('upper','descending'))
            ticks=require_ride(report,'descending',entire=False)
            assert not before['state']['metro'] and middle['state']['metro']
            assert not middle['state']['loading'] and middle['state']['play'] and before['scene']==middle['scene']
            assert all(middle['retained'][key] for key in ('stage','city','scene','surfaceCamera','roads','table','fleet','separation','metroService'))
            print('PASS focused native sea-plane witness',json.dumps({**report,'ride':ticks}),flush=True)
            raise SystemExit(0)
        phase('lower');route_walk(p,points['lower']+[points['seam']],shots)
        phase('platform');route_walk(p,[points['island']],shots)
        platform=phase_receipt(p)
        phase('lower-return')
        route_walk(p,[points['seam']]+[dict(x,capture=False) for x in reversed(points['lower'])]+[points['toe']],shots)
        reverse=ride('up',-25,4.69)
        phase('upper-return');route_walk(p,[dict(x,capture=False) for x in reversed(points['upper'])]+[points['pavement']],shots)
        after=phase_receipt(p)
        report=p.evaluate('inclineProof.report()')
        observed=p.evaluate('()=>({seam:streetQA.seam,clears:streetQA.clears})')
        print('B incline',json.dumps({**report,'ride':len(report['ride']),'seams':observed,'errors':errors,'retained':after['retained']}),flush=True)
        require_renderer(report,errors,('upper','descending','lower','platform','lower-return','ascending','upper-return'))
        require_world_phases(before,middle,platform,after)
        require_world_phases(before,platform,reverse,after)
        assert len(observed['seam'])==2 and not observed['clears'],observed
        assert all(v['metres']<.19 and v['angle']<.015 and v['pitch']<.015 for v in observed['seam']),observed
        assert not after['state']['metro'] and after['state']['offset']>1.65,after
        print('physical simulation ticks',json.dumps({key:require_ride(report,key) for key in ('descending','ascending')}),flush=True)
        print('PASS genuine Otavantie B round trip through one original Stage',flush=True)
    except Exception:
        try:
            q=p.evaluate('inclineProof?.report()')
            q['ride']=len(q['ride'])
            print('FAILED',json.dumps(dict(report=q,state=p.evaluate('streetQA?.snapshot()'),errors=errors)),flush=True)
            shots('failure')
        finally:
            raise
