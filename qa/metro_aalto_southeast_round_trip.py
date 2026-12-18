"""Private ordinary keyboard proof of a fitted Keilaniemi or Aalto A approach.

No scripted player relocation, skip button or synthetic tile. The tester reads
fitted bearings to steer with the same keyboard as a person. Cold Continue,
other exits, accessibility lifts and a physical phone are out of scope.
"""
from argparse import ArgumentParser
from datetime import datetime, timezone
from io import BytesIO
import json
from pathlib import Path
from urllib.parse import urlparse

from PIL import Image

from browser import chromium
from fleet_menu import ready

DOORS={
  'keilaniemi': {'flag':'keilaniemi-a-street','fit':'fitKeilaA','entry':'n4107557023',
                'id':'2000101','layout':'keila','start':[-6495.026,-581.502],
                'sill':6.72,'platform':-20,'margin':3.15},
  'aalto': {'flag':'aalto-a-street','fit':'fitAaltoA','entry':'n4050038154',
            'id':'2000102','layout':'aalto','start':[-6665.086,-1674.702],
            'sill':6.69,'platform':-16.5,'margin':.85},
  'aalto-southeast': {'flag':'aalto-a-street&aalto-southeast-street','fit':'aaltoSouthArt','entry':'n5026528602',
            'id':'2000102','layout':'aalto','start':[-6664.814216505736,-1653.687893002294],
            'sill':6.69,'platform':-16.5,'margin':.17,'materials':['setts','pavement']},
}

OBSERVE='''cfg => {
  const a=ratikka,s=a.stage,g=a.game,display=s.display
  const pose=p=>[p.x,p.y,p.z,p.bearing,p.pitch]
  const gl=display.getContext(),info=gl.getExtension('WEBGL_debug_renderer_info')
  const renderer=gl.getParameter(info?.UNMASKED_RENDERER_WEBGL??gl.RENDERER)
  const city=s.city,nativeScene=s.scene,nativeCamera=s.camera,roads=g.roads,service=a.subway.service
  const draws=[],seams=[],actors=[s.fleet.group,s.life.group,s.signals.group]
  const render=display.render,depth=display.clearDepth,initialSeparation=g.separation
  const passes={}
  function phase(){
    const m=a.metro?.journey,k=m?.access
    if(!m)return 'street'
    if(!k)return 'platform'
    if(k.s<8)return 'mouth'
    if(k.s<k.route.flights[0].s)return 'upperGallery'
    if(k.s<k.route.hall.start)return 'firstBank'
    if(k.s<k.route.hall.end)return 'ticketHall'
    if(k.s<k.route.flights[1].s+k.route.flights[1].run)return 'lowerBank'
    return 'platformThroat'
  }
  function phaseStats(){
    const k=a.metro?.journey.access,n=k?.s??null
    const p=phase()
    const q=passes[p]??={stage:0,metro:0,other:0,clear:0,suppressed:0,
      sMin:n,sMax:n}
    return Object.assign(q,n===null?{}:{sMin:Math.min(q.sMin,n),sMax:Math.max(q.sMax,n)})
  }
  let clears=0,route=null,loadingFrames=0,largestClockGap=0,peakForwardClock=0,railDraws=0,foreignDoor=0
  const prepare=s.prepareEmergence, preparations=[]
  s.prepareEmergence=function(...args){
    const check={point:[args[0].x,args[0].y,args[0].z],outcome:'pending'}
    preparations.push(check)
    return prepare.apply(this,args).then(result=>{check.outcome='resolved';return result},
      error=>{check.outcome=String(error);throw error})
  }
  display.render=function(scene,camera) {
    if(camera.isPerspectiveCamera&&g.mode==='walk'&&
       (cfg.entry==='n5026528602'?(camera===s.camera||scene===a.metro?.scene||!display.getRenderTarget()):!display.getRenderTarget())){
      const q=phaseStats()
      if(scene===s.scene&&(cfg.entry!=='n5026528602'||camera===s.camera)){
        q.stage++
        if(scene.getObjectByName('Aalto platform and live Metro actors in the city Stage')?.children.length>=5)railDraws++
        if(actors.some(x=>!x.visible))q.suppressed++
        draws.push({inside:!!a.metro,actors:actors.map(x=>x.visible)})
      }else if(scene===a.metro?.scene)q.metro++
      else q.other++
    }
    return render.call(this,scene,camera)
  }
  display.clearDepth=function(...args){
    if(!display.getRenderTarget()&&a.playing&&!a.loading){
      phaseStats().clear++
      if(a.metro?.journey.access?.s<8)clears++
    }
    return depth.apply(this,args)
  }
  let previous
  function observe(){
    const m=a.metro?.journey,p=m?.person??g.walker
    if(a.loading)loadingFrames++
    if(m)largestClockGap=Math.max(largestClockGap,Math.abs(m.clock-g.clock))
    peakForwardClock=Math.max(peakForwardClock,g.clock)
    if(m?.access?.route[cfg.layout])route=m.access.route
    if(m?.access?.entrance&&m.access.entrance!==cfg.entry)foreignDoor++
    const current={inside:!!m,pose:pose(p)}
    if(previous&&previous.inside!==current.inside){
      const [x,y,z,b,p]=current.pose,[x0,y0,z0,b0,p0]=previous.pose
      seams.push({in:current.inside,metres:Math.hypot(x-x0,y-y0,z-z0),pose:current.pose,
        bearingDelta:Math.abs(Math.atan2(Math.sin(b-b0),Math.cos(b-b0))),pitchDelta:Math.abs(p-p0)})
    }
    previous=current
    requestAnimationFrame(observe)
  }
  requestAnimationFrame(observe)
  window.approachReport=()=>{const j=a.metro?.journey,k=j?.access,p=j?.person??g.walker
    const q=s.city.ground.surface(p.x,p.z,p.y)
    return {seams,clears,passes,renderer,loadingFrames,largestClockGap,railDraws,foreignDoor,
    sameStage:a.stage===s&&s.scene===nativeScene&&s.city===city&&s.camera===nativeCamera,sameGame:a.game===g&&a.subway.service===service,clock:g.clock,peakForwardClock,streetSession:a.subway.streetSession,fit:!!a.subway[cfg.fit],
    diagnosis:{reached:k?.reached??null,ready:!!k&&a.subway.ready===k,
      preparing:!!k&&a.subway.preparing===k,key:a.subway.preparingEntrance,
      floor:{y:q.y,kind:q.kind,blocked:q.blocked,missing:!!q.missing},
      timeDiff:j?j.clock-g.clock:null,walk:g.walking,preparations},
    station:a.metro?.journey.station.id,s:a.metro?.journey.access?.s,
    branch:a.metro?.journey.access?.inSideCorridor,offset:a.metro?.journey.access?.offset,
    pose:pose(a.metro?.journey.person??g.walker),
    start:a.subway.points.find(p=>p.entrance===cfg.entry),oldTraffic:g.separation===initialSeparation&&g.roads===roads,
    outsideDraws:draws.filter(x=>!x.inside).length,insideDraws:draws.filter(x=>x.inside).length,
    suppressed:draws.filter(x=>x.inside&&x.actors.some(v=>!v)).length}}
  window.approachExitYaw=()=>route?.sample(route.length).bearing+Math.PI
  return pose(g.walker)
}'''

p=ArgumentParser(description=__doc__)
p.add_argument('base')
p.add_argument('--station',choices=DOORS,default='aalto-southeast')
p.add_argument('--width',type=int,default=1280)
p.add_argument('--app-sha')
p.add_argument('--city-sha')
p.add_argument('--whole',action='store_true')
p.add_argument('--apron-still',action='store_true',help='Render a fixed Aalto art fixture, not a route proof')
p.add_argument('--shots',type=Path)
opts=p.parse_args()
if opts.apron_still and (opts.whole or opts.station!='aalto' or not opts.shots):p.error('Use --station aalto --shots for --apron-still instead of --whole.')
cfg=DOORS[opts.station]
x,z=cfg['start']
assert urlparse(opts.base).hostname=='127.0.0.1'
with chromium() as client:
    page=client.new_page(viewport=dict(width=opts.width,height=820))
    page.set_default_timeout(12000)
    page.clock.set_fixed_time(datetime(2026,12,17,10,0,tzinfo=timezone.utc))
    page.add_init_script('localStorage.setItem("ratikka.v1.preferences",JSON.stringify({quality:'+('1' if opts.station=='aalto-southeast' else '0')+',muted:true}));')
    errors=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.on('console',lambda m: errors.append(m.text) if 'Shader Error' in m.text or 'INVALID_OPERATION: useProgram' in m.text else None)
    def shot(name, required=False):
        path=None
        if opts.shots:
            opts.shots.mkdir(parents=True,exist_ok=True)
            path=opts.shots/(name+'.png')
        return page.screenshot(path=path) if path or required else None
    page.goto(opts.base+'/?qa&'+cfg['flag'],wait_until='domcontentloaded')
    if opts.station=='aalto-southeast':
        assert opts.app_sha and opts.city_sha
        for k,expected in [('app',opts.app_sha),('city',opts.city_sha)]:
            assert page.locator('meta[name=ratikka-'+k+']').get_attribute('content')==expected
    try:
        ready(page)
    except Exception:
        boot=page.evaluate("""() => [window.__ratikkaSmoke, document.querySelector('meta[name=ratikka-city]')?.content,
                                  document.querySelector('#load')?.textContent]""")
        print('Boot diagnostics',boot,errors,flush=True)
        raise
    page.wait_for_function('flag=>ratikka.subway?.data.stations.length===16&&ratikka.subway[flag]',arg=cfg['fit'])
    page.get_by_role('button',name='Explore on foot').click()
    page.locator('#station').select_option(cfg['entry'])
    page.get_by_role('button',name='Start walking').click()
    page.wait_for_function('ratikka.playing&&ratikka.game.walking&&!ratikka.loading&&ratikka.game.walker.y>6')
    page.locator('#load').wait_for(state='hidden')
    assert not page.evaluate('()=>!!ratikka.metro')
    start=page.evaluate(OBSERVE,cfg)
    assert abs(start[0]-x)<.08 and abs(start[2]-z)<.08,start
    print('Ordinary Explore on the mapped paving stones',start,flush=True)
    if opts.station.startswith('aalto'):
        front=page.evaluate('''async () => {
          const {Raycaster,Vector2}=await import('three')
          const {scene,camera}=ratikka.stage
          const ray=new Raycaster()
          ray.setFromCamera(new Vector2(0,0),camera)
          ray.far=7
          function visible(o){
            while(o){if(!o.visible)return false;o=o.parent}
            return true
          }
          return ray.intersectObject(scene,true).filter(h=>visible(h.object)).slice(0,5).map(h=>({
            distance:h.distance, point:h.point.toArray(), name:h.object.name, parent:h.object.parent?.name,
            colour:h.object.material?.color?.getHexString(), material:h.object.material?.type}))
        }''')
        print('Aalto visual approach centre ray',json.dumps(front),flush=True)
    shot('01-actual-approach')
    page.locator('#world').focus()

    def hold(key,predicate,timeout=14000,run=False):
        if run:page.keyboard.down('Shift')
        page.keyboard.down(key)
        try: page.wait_for_function(predicate,timeout=timeout)
        except Exception:
            print('Ordinary controls stopped',key,predicate,page.evaluate('approachReport()'),errors,flush=True)
            raise
        finally:
            page.keyboard.up(key)
            if run:page.keyboard.up('Shift')

    hold('w','()=>ratikka.metro?.journey.access?.s>1.0&&approachReport().insideDraws>3')
    r=page.evaluate('approachReport()')
    print('Real A crossing',json.dumps(r),flush=True)
    assert r['station']==cfg['id'] and r['streetSession'] and r['oldTraffic'] and not errors,r
    if opts.station=='aalto-southeast':assert not r['foreignDoor'],r
    assert r['insideDraws']>3 and r['suppressed']==0 and r['clears']==0 and len(r['seams'])==1,r
    assert r['sameStage'] and r['sameGame'] and r['loadingFrames']==0 and r['largestClockGap']<.50,r
    assert r['seams'][0]['metres']<.18 and r['seams'][0]['bearingDelta']<.02 and r['seams'][0]['pitchDelta']<.02,r
    shot('02-inside-a-vestibule')
    if opts.apron_still:
        # Fixed-pose render fixture only. The ordinary run does not write
        # a pose, skip either bank, or replace the camera in this way.
        planned=page.evaluate('''()=>{const a=ratikka,j=a.metro.journey,k=j.access;
          if(!a.subway.nativeAaltoA||k?.entrance!=='n4050038154')throw Error('Requires exact native A');
          const q=k.route.sample(k.route.length)
          j.access=undefined
          Object.assign(j.person,{x:q.x,y:q.y,z:q.z,bearing:q.bearing+Math.PI,pitch:-.048})
          j.setWalkVelocity({x:0,z:0})
          return q.y+1.657}''')
        page.wait_for_function('y=>Math.abs(ratikka.stage.camera.position.y-y)<.018',arg=planned)
        r=page.evaluate('approachReport()')
        print('STAIR APRON STILL ONLY (fixed camera fixture)',json.dumps(r),flush=True)
        assert r['passes']['platform']['stage']>2 and not r['passes']['platform']['metro'] and not errors,r
        shot('platform-facing-a-art-fixture')
    if opts.whole:
        def approach(target,sign):
            # Follow a physical lane around the curved hall and on the
            # moving stairs with keys, never injecting pose or branch.
            delta='''()=>{const j=ratikka.metro?.journey,k=j?.access;if(!k||k.inSideCorridor)return 0;
                const r=k.route,p=j.person,at=r.sample(k.s), sign=SIGN;
                const s=Math.max(0,Math.min(r.length,k.s+sign*1.65));
                const bank=r.flights.some(f=>s>f.s-.48&&s<f.s+f.run+.64);
                const lanes=[-2.7,-.9,.9],current=lanes.reduce((m,l)=>Math.abs(l-k.offset)<Math.abs(m-k.offset)?l:m);
                const want=r.aalto?(at.carry||r.sample(s).carry?(Math.abs(k.offset)>.15?Math.sign(k.offset):sign)*.68:0):
                   at.carry?current:bank?(Math.abs(k.offset)<.35?sign*.9:current):0;
                const q=r.sample(s,want),d=Math.hypot(q.x-p.x,q.z-p.z);
                const a=(d>.26?Math.atan2(q.x-p.x,p.z-q.z):at.bearing+(sign<0?Math.PI:0))-p.bearing;
                return Math.atan2(Math.sin(a),Math.cos(a));}'''.replace('SIGN',str(sign))
            side='()=>!!ratikka.metro?.journey.access?.inSideCorridor'
            for i in range(220):
                if page.evaluate(target): return
                if page.evaluate(side): raise AssertionError(('Unexpected change of public approach',page.evaluate('approachReport()')))
                heading=page.evaluate(delta)
                if abs(heading)>.13:
                    hold('ArrowRight' if heading>0 else 'ArrowLeft',
                         f'()=>{{const remaining=({delta})();return Math.abs(remaining)<.10||remaining*({heading})<=0}}',6000)
                fast=page.evaluate('()=>{const k=ratikka.metro?.journey.access,h=k?.route.hall;return k&&h&&(k.s<h.start-4||k.s>h.end+4)}')
                # At a low render cadence a whole straight flight can exceed
                # a wall-clock timeout while movement still progresses. Re-aim
                # after each eight metres and fail only on a bounded no-progress leg.
                walked=page.evaluate('()=>ratikka.metro?.journey.access?.s')
                if walked is None:
                    if page.evaluate(target): return
                    raise AssertionError(('Unexpected end of passage',page.evaluate('approachReport()')))
                hold('w',f'()=>({target})()||({side})()||Math.abs((ratikka.metro?.journey.access?.s??0)-({walked}))>8||Math.abs(({delta})())>.32',20000,run=bool(fast))
            raise AssertionError('Waypoints did not converge')
        approach('()=>{const k=ratikka.metro?.journey.access;return k&&k.s>k.route.hall.start+2.5}',1)
        hall=shot('03-a-ticket-hall',required=opts.station.startswith('aalto'))
        if opts.station.startswith('aalto'):
            # The sea drape rendered through >96% of this bounded floor
            # patch before the native hall exclusion. Do not count a
            # physically walkable but flooded room as visually verified.
            tile=Image.open(BytesIO(hall)).convert('RGB')
            w,h=tile.size
            patch=tile.crop((int(.18*w),int(.62*h),int(.69*w),int(.92*h)))
            water=sum(b>r+24 and b>g+12 and g>r+8 for r,g,b in patch.get_flattened_data())/(patch.width*patch.height)
            print(f'Aalto A hall floor sea-colour fraction {water:.5f}',flush=True)
            assert water<.03,water
        if opts.station.startswith('aalto'):
            approach('()=>{const k=ratikka.metro?.journey.access;return k&&k.s>k.route.flights[1].s+10}',1)
            shot('03b-on-lower-bank')
        approach(f'()=>{{const j=ratikka.metro?.journey;return j&&Math.abs(j.person.y-({cfg["platform"]}))<.003&&!j.access}}',1)
        platform=page.evaluate('approachReport()')
        print('Existing '+opts.station+' platform',json.dumps(platform),flush=True)
        if opts.station=='aalto-southeast':assert platform['railDraws']>5 and not platform['foreignDoor'],platform
        shot('04-platform')
        hold('ArrowRight','()=>Math.cos(ratikka.metro.journey.person.bearing-approachExitYaw())>.9965',8000)
        if opts.station.startswith('aalto'):shot('04b-platform-facing-the-a-passage')
        hold('w',f'()=>ratikka.metro?.journey.access?.entrance==="{cfg["entry"]}"',10000)
        approach('()=>!ratikka.metro&&approachReport().seams.length===2',-1)
        r=page.evaluate('approachReport()')
        print('Returned on foot to A',json.dumps(r),flush=True)
        assert r['oldTraffic'] and r['clears']==0 and r['suppressed']==0 and not errors,r
        if opts.station=='aalto-southeast':assert not r['foreignDoor'],r
        assert r['sameStage'] and r['sameGame'] and r['loadingFrames']==0 and r['largestClockGap']<.50,r
        assert r['clock']>platform['clock'] and r['peakForwardClock']-r['clock']<.05,r
        if opts.station.startswith('aalto'):
            phases=['mouth','upperGallery','firstBank','ticketHall','lowerBank','platformThroat','platform']
            for phase in phases:
                counts=r['passes'][phase]
                assert counts['stage']>1 and not counts['metro'] and not counts['suppressed'] and not counts['clear'],(phase,counts,r)
        assert [x['in'] for x in r['seams']]==[True,False],r
        assert all(x['metres']<.18 and x['bearingDelta']<.02 and x['pitchDelta']<.02 for x in r['seams']),r
        assert abs(r['pose'][1]-cfg['sill'])<.12,r
        aim='''()=>{const p=ratikka.game.walker;
            const b=Math.atan2(X-p.x,p.z-Z)-p.bearing;
            return Math.atan2(Math.sin(b),Math.cos(b))}'''.replace('X',f'({x})').replace('Z',f'({z})')
        heading=page.evaluate(aim)
        if abs(heading)>.09:
            hold('ArrowRight' if heading>0 else 'ArrowLeft',
                 f'()=>{{const d=({aim})();return Math.abs(d)<.08||d*({heading})<=0}}',6000)
        hold('w',f'()=>!ratikka.metro&&Math.hypot(ratikka.game.walker.x-({x}),ratikka.game.walker.z-({z}))<{cfg["margin"]}',12000)
        pavement=page.evaluate('approachReport()')
        print('Beyond the doorway on the original paving',json.dumps(pavement),flush=True)
        surface=pavement['diagnosis']['floor']
        assert pavement['oldTraffic'] and not errors and len(pavement['seams'])==2,pavement
        assert surface['kind'] in cfg.get('materials',['setts']) and not surface['blocked'] and not surface['missing'],pavement
        if opts.station=='aalto-southeast':
            assert ((pavement['pose'][0]+6665.939432058483)**2+(pavement['pose'][2]+1654.147666329518)**2)**.5>1.03
            assert not pavement['foreignDoor']
        assert abs(pavement['pose'][1]-surface['y'])<.06,pavement
        shot('05-back-on-same-street')
