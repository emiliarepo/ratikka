"""Reference-gated Siilitie architecture preview. This does not pack or ship rail."""
from base64 import b64decode
import os
import json
from qa.browser import ROOT, OUT, chromium, hardware, serve

STUDY = """async (q) => {
  const T=await import('three')
  const {createSiilitieStudy}=await import('/metro/siilitie/model.js')
  const {siiliWorld,siiliLocal,siiliStudyLevels:f,siiliThresholds,siiliMainBank:b,siiliEdges}=await import('/metro/siilitie/survey.js')
  const {siiliApronY,siiliSillY}=await import('/metro/siilitie/surface.js')
  const {escalatorHeight}=await import('/metro/escalator/index.js')
  const {siiliLiftMotion,siiliLiftAccess}=await import('/metro/siilitie/lift.js')
  const {siiliAPath}=await import('/metro/siilitie/path.js')
  const a=siiliWorld([siiliThresholds.a.s,f.a,siiliThresholds.a.z]),b0=siiliWorld([-.91,f.platform,.16])
  const route=siiliAPath(a,b0,f)
  const A={x:a[0],y:a[1],z:a[2]},B={x:b0[0],y:b0[1],z:b0[2]}
  for(const [sample,expected] of [[route.sample(0),A],[route.sample(route.length),B]]){
    const eps=Math.hypot(sample.x-expected.x,sample.y-expected.y,sample.z-expected.z)
    if(eps>1e-8)throw Error('A absolute endpoint drift '+eps)
  }
  let drift=0,turn=0
  for(let d=.05;d<route.length;d+=.05){
    const a=route.sample(d-.05),b=route.sample(d)
    drift=Math.max(drift,Math.abs(Math.hypot(b.x-a.x,b.z-a.z)-.05))
    turn=Math.max(turn,Math.acos(Math.min(1,Math.cos(b.bearing-a.bearing))))
  }
  if(drift>1e-5||turn>.016)throw Error('A path radius/arc-length drift '+JSON.stringify({drift,turn}))
  const walkingA={length:route.length,run:route.flights[0].run,rise:route.flights[0].rise,maxTurn:turn,maxStepDrift:drift}
  const lifts={}
  for(const hz of [15,60])for(const start of ['street','hall']){
    const end=start==='street'?'hall':'street',lift=siiliLiftMotion(f,start)
    const p0=lift.state(),all=[]
    if(lift.ride(end,false)||lift.summon(start)||lift.ride(start,true)||!lift.ride(end,true)||lift.summon(end)||lift.leave())
      throw Error('B lift accepted an invalid departure')
    let p=lift.state(),elapsed=0
    while(p.available!==end&&elapsed<18){
      const a=lift.step(1/hz)
      if(Math.hypot(a.car[0]-p0.car[0],a.car[2]-p0.car[2])>1e-10)throw Error('B lift changed its XZ')
      if(a.doors.street>.000001&&a.doors.hall>.000001)throw Error('B lift exposed both gates')
      if(a.passengerY!==a.car[1])throw Error('B lift lost boarded passenger')
      if(a.phase==='moving'&&a.doors.street+a.doors.hall!==0)throw Error('B lift moved with open gates')
      if(Math.abs(a.y-p.y)>1.161/hz)throw Error('B lift snapped vertically')
      if((a.y-p.y)*(start==='street'?1:-1)<-1e-9)throw Error('B lift changed direction')
      all.push(a.phase)
      p=a;elapsed+=1/hz
    }
    const exact=end==='street'?f.b:f.platform
    if(p.available!==end||p.y!==exact||p.doors[end]!==1||p.doors[start]!==0)throw Error('B lift wrong exit')
    const entry=siiliLiftAccess(start,f,1),exit=siiliLiftAccess(end,f,1)
    if(Math.hypot(entry[0]-p0.car[0],entry[2]-p0.car[2],exit[0]-p.car[0],exit[2]-p.car[2])>=1e-10)
      throw Error('B lift off its floor path')
    if(lift.summon(start)||!lift.leave()||!lift.summon(start))throw Error('B station call did not allow empty return')
    const cadences=[1/hz,.011,1/hz,1/hz,.025]
    let j=0
    while(lift.state().available!==start&&j<1400){
      const car=lift.step(cadences[j%cadences.length])
      if(car.passengerY!==undefined||Math.hypot(car.car[0]-p0.car[0],car.car[2]-p0.car[2])>1e-10)
        throw Error('Station call picked up a passenger without boarding')
      j++
    }
    const back=lift.state()
    if(back.available!==start||back.y!==p0.y||back.doors[start]!==1||back.doors[end])
      throw Error('B empty lift missed door')
    lifts[hz+':'+start]={elapsed:Math.round(elapsed*1000)/1000,frames:all.length,emptyFrames:j,levels:[p0.y,p.y]}
  }
  const R=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true})
  const scene=new T.Scene(),eye=new T.PerspectiveCamera(54,innerWidth/innerHeight,.047,280)
  R.setClearColor(0x9ca8a7);R.setSize(innerWidth,innerHeight)
  document.body.appendChild(R.domElement)
  const frame=new T.HemisphereLight(0xffefd7,0x697584,1.42),sun=new T.DirectionalLight(0xffe6c6,1.6)
  sun.position.set(7,15,-18)
  scene.add(frame,sun)
  const study=createSiilitieStudy(q)
  scene.add(study.group)
  study.group.updateMatrixWorld(true)
  window.siiliStudy=study
  const p=(u)=>new T.Vector3(...siiliWorld(u))
  const ground=new T.Mesh(new T.PlaneGeometry(230,105),new T.MeshBasicMaterial({color:0x878987}))
  ground.position.copy(p([-46,6.04,0]));ground.rotation.x=-Math.PI/2
  scene.add(ground)
  const down=new T.Vector3(0,-1,0),r=new T.Raycaster()
  const proof={floor:0,walk:0,head:0,minimum:4,missing:[],blocked:[]}
  const up=down.clone().multiplyScalar(-1)
  function section(start,end,atY,side,name,delta){
    const steps=Math.ceil(Math.hypot(end[0]-start[0],end[1]-start[1])/.23)
    for(const d of [-side,0,side])for(let i=0;i<=steps;i++){
      const s=i/steps,x=start[0]+s*(end[0]-start[0]),z=start[1]+s*(end[1]-start[1])+d
      const y=atY(x,z)
      const foot=p([x,y,z])
      r.set(foot.clone().add(new T.Vector3(0,.39,0)),down);r.far=.39+delta
      const hits=r.intersectObject(study.group,true)
      if(!hits.some(h=>Math.abs(h.point.y-y)<delta))proof.missing.push([name,x,z,y,hits[0]?.point?.y])
      proof.floor++
      r.set(foot.clone().add(new T.Vector3(0,.17,0)),up);r.far=4
      const hit=r.intersectObject(study.group,true)[0]
      if(hit){const h=hit.point.y-y;proof.minimum=Math.min(proof.minimum,h);if(h<2.32)proof.blocked.push([name,x,z,h])}
      proof.head++
      if(i===steps)continue
      const t=(i+1)/steps,a=start[0]+t*(end[0]-start[0]),b=start[1]+t*(end[1]-start[1])+d
      for(const h of [.48,1.49]){
        const here=p([x,y+h,z]),q=p([a,atY(a,b)+h,b]),dr=q.sub(here)
        r.set(here,dr.clone().normalize());r.far=dr.length()-.001
        const hits=r.intersectObject(study.group,true)
        if(hits.length)proof.blocked.push([name,x,z,h,siiliLocal(hits[0].point.toArray())])
        proof.walk++
      }
    }
  }
  for(const z of [-1.57,1.88])section([-132,z],[-.12,z],()=>f.platform,.27,'boarding',.042)
  section([49.08,1.146],[41.697,1.146],(s,z)=>siiliSillY(s,z,f),.30,'A sill',.041)
  for(const z of b.lanes)section([b.lower,z],[b.upper,z],
    x=>f.a+escalatorHeight(b.lower-x,b.lower-b.upper,f.rise),.22,'belt',.192)
  section([29.81,1.146],[.02,1.146],()=>f.platform,.29,'hall',.051)
  section([19,-1.28],[9.28,-1.28],(s,z)=>siiliApronY(s,z,f),.25,'B lift approach',.047)
  const views={
    'a-inner':[[45.29,f.a+1.66,1.18],[29.24,f.platform+1.7,1.2],58],
    'upper':[[8.28,f.platform+1.66,1.02],[34.8,f.platform+.95,1.11],57],
    'platform': [[-91,f.platform+1.66,.46],[4,f.platform+1.78,.44],59],
    'platform-west': [[-19.8,f.platform+1.66,.21],[-136,f.platform+1.94,.26],57],
    'b-lift':[[16.52,f.b+1.66,-1.28],[8.95,f.b+1.69,-1.28],56],
    'a-sill':[[52.3,f.a+1.66,1.33],[43.9,f.a+1.7,1.18],56],
  }
  window.drawSiili=(name)=>{
    const [a,b,fov]=views[name]
    eye.fov=fov;eye.updateProjectionMatrix();eye.position.copy(p(a));eye.lookAt(p(b))
    R.render(scene,eye)
    return {calls:R.info.render.calls,triangles:R.info.render.triangles}
  }
  return {...proof,walkingA,lifts,nMissing:proof.missing.length,nBlocked:proof.blocked.length,missing:proof.missing.slice(0,12),blocked:proof.blocked.slice(0,12)}
}"""

REAL = r"""async (quality) => {
  const {stage}=ratikka,city=stage.city
  const T=await import('three')
  const {siiliWorld,siiliStudyLevels:f,SIILI_BUILDING}=await import('/metro/siilitie/survey.js')
  const {createSiilitieStudy}=await import('/metro/siilitie/model.js')
  const {siiliTerrainTile}=await import('/metro/siilitie/surface.js')
  const kit=createSiilitieStudy(quality),eye=new T.PerspectiveCamera(55,innerWidth/innerHeight,.065,2700)
  const here=(q)=>new T.Vector3(...siiliWorld(q))
  const shots={
    'street-a': [[53.18,7.65,1.49],[43.52,8.05,1.2]],
    'street-b': [[25.4,7.72,10.98],[10.45,8.4,-1.28]],
    'under-b': [[19.15,7.86,-10.65],[18.07,8.12,2.38]],
    'upper-east': [[9.55,f.platform+1.66,1.05],[35.8,f.platform+1.32,1.20]],
    'west-screen':[[-29,11.31,18],[-18,15.95,2.1]],
    'east-platform':[[-84.4,f.platform+1.66,.52],[1,f.platform+1.76,.49]],
  }
  async function warm(a,b){
    eye.position.copy(here(a));eye.lookAt(here(b))
    await city.prepare(eye.position)
    for(let i=0;i<5;i++){
      stage.surface(eye,11.85*3600,1/60,i===41)
      await new Promise(ok=>setTimeout(ok,25))
    }
    const near=city.ground.surface(eye.position.x,eye.position.z)
    return {kind:near.kind,y:near.y,blocked:near.blocked,failed:city.failed.size}
  }
  let installed=false
  const corrected=new Map()
  function captureTile(before,after){
    if(before===after)return
    let vertices=0,depth=0
    for(let i=0;i<before.h.length;i++){
      const delta=before.h[i]-after.h[i]
      if(delta<0)throw Error('Siilitie pad elevated the city terrain')
      if(delta>0){vertices++;depth=Math.max(depth,delta)}
    }
    if(!vertices||vertices>440||depth>85)throw Error('Siilitie changed outside the bounded floor fit')
    corrected.set(before.key,{vertices,depth})
  }
  window.siiliCapture=async (name,after)=>{
    if(after&&!installed){
      installed=true
      const create=city.terrain.create
      city.terrain.create=(tile,level,mobile,retained)=>{
        const local=siiliTerrainTile(tile,f)
        captureTile(tile,local)
        return create(local,local===tile?level:0,mobile,retained)
      }
    }
    if(after)city.layers.landmarks.add(kit.group)
    else kit.group.removeFromParent()
    const result=await warm(...shots[name])
    stage.surface(eye,11.85*3600,0,true)
    const pixels=document.querySelector('#world').toDataURL('image/jpeg',.94).split(',')[1]
    return {...result,context:stage.gl.getError(),city:city.active.size,corrected:Object.fromEntries(corrected),pixels}
  }
  window.siiliShellVisible=async () => {
    const [x,,z]=siiliWorld([47.44,f.a,1.38])
    const ck=city.active.get('28_-21')?.tile
    return {stageShell:city.replacements.has(SIILI_BUILDING),
      archiveShell:ck?.buildings?.some(b=>b.id===SIILI_BUILDING)??null,height:city.ground.surface(x,z).y}
  }
}"""

def main():
    out=OUT/'siilitie'
    out.mkdir(parents=True,exist_ok=True)
    with serve(ROOT/'web') as url, chromium() as app:
        tiers=() if os.environ.get('SIILI_ARCHIVE_RENDER')=='only' else ('high','light')
        for tier in tiers:
            page=app.new_page(viewport=dict(width=1320,height=820))
            errors=[]
            page.on('pageerror',lambda error:errors.append(str(error)))
            page.route('**/proof', lambda route: route.fulfill(content_type='text/html',body='''<!doctype html><meta charset="UTF-8"><style>body{margin:0;overflow:hidden}</style><script type="importmap">{"imports":{"three":"/vendor/build/three.module.js","three/webgpu":"/vendor/build/three.webgpu.js","three/tsl":"/vendor/build/three.tsl.js"}}</script>'''))
            page.goto(url+'/proof')
            print(hardware(page),flush=True)
            result=page.evaluate(STUDY,tier)
            for name in ['a-sill','a-inner','upper','platform','platform-west','b-lift']:
                print(tier,name,page.evaluate('x=>drawSiili(x)',name),flush=True)
                page.screenshot(path=str(out/f'{tier}-{name}.jpg'),type='jpeg',quality=93)
            print(json.dumps({tier:result},ensure_ascii=False),flush=True)
            assert not errors,errors
            assert result['nMissing'] == result['nBlocked'] == 0,result
            page.close()
        if os.environ.get('SIILI_ARCHIVE_RENDER'):
            for after in (False,True):
                page=app.new_page(viewport=dict(width=1320,height=820))
                errors=[]
                page.on('pageerror',lambda error:errors.append(str(error)))
                page.on('console',lambda msg:errors.append(msg.text) if msg.type=='error' else None)
                page.add_init_script("localStorage.setItem('ratikka.v1.preferences',JSON.stringify({muted:true,quality:2,season:'summer',weather:'clear',fov:66}))")
                page.goto(url+'/?qa')
                page.wait_for_function("window.__ratikkaSmoke?.startsWith('PASS')&&ratikka.subway",timeout=90000)
                page.evaluate("ratikka.frame=()=>{}; "+("ratikka.stage.city.replacements.add('b755883');" if after else ""))
                page.evaluate(REAL,'high')
                page.add_style_tag(content='#menu,#wash,#hud,#underground{visibility: hidden!important}')
                screenshots=set()
                for name in ['street-a','street-b','under-b','west-screen','east-platform','upper-east']:
                    r=page.evaluate("([name,on])=>siiliCapture(name,on)",[name,after])
                    pixels=r.pop('pixels')
                    assert len(pixels)>3000 and pixels not in screenshots, 'Repeated, blank, or menu capture'
                    screenshots.add(pixels)
                    print('archived-city candidate' if after else 'city baseline',name,r,page.evaluate('siiliShellVisible()'),flush=True)
                    assert not r['context'] and not r['failed'] and r['city']>0 and not errors,(r,errors)
                    assert bool(r['corrected'])==after,r
                    out_name=('candidate' if after else 'baseline')+'-'+name+'.jpg'
                    (out/out_name).write_bytes(b64decode(pixels))
                assert not errors,errors
                page.close()

if __name__=='__main__':
    main()
