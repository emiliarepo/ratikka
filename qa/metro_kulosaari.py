"""Render the island on the real street stage independently of the optional route host."""
import gzip
import json
from browser import ROOT, OUT, chromium, serve, hardware

pack = json.loads(gzip.decompress((ROOT / ".local/metro-kulosaari/metro.rc").read_bytes()))
output = OUT / "kulosaari"
output.mkdir(parents=True, exist_ok=True)
setup = """async ([data,quality])=>{
  ratikka.frame=()=>{}
  const stage=ratikka.stage
  const {createKulosaari}=await import('/metro/kulosaari/index.js')
  const {stationFrame}=await import('/metro/stations/frame.js')
  const {metroService}=await import('/metro/service.js')
  const {MetroJourney}=await import('/metro/journey.js')
  const {createM300}=await import('/metro/m300/index.js')
  const {createEntrances,accessPoints}=await import('/metro/entrances/index.js')
  const {PerspectiveCamera}=await import('three')
  const station=data.stations.at(-1),hall=createKulosaari(station,quality)
  const signs=createEntrances([station],quality),[point]=accessPoints([station])
  const service=metroService(data),train=createM300()
  const {scene,game,city,gl}=stage
  const {world}=stationFrame(station)
  const camera=new PerspectiveCamera(65,innerWidth/innerHeight,.045,8000)
  await stage.prepare({mode:'walk',key:point.key,time:43200,point})
  scene.add(hall.group,train.group,signs.group)
  const check=()=>{if(gl.isContextLost()||gl.getError()||city.failed.size)throw Error('WebGL or tile failure')}
  return async (view,hz,time,dir)=>{
    const step=1/hz
    train.group.visible=false
    if(view==='line12'){
      const key='12-'+dir
      await stage.prepare({mode:'walk',key,index:3,time})
      const {x,z}=game.walker
      for(let i=0;i<hz;i++)game.advance(step,{forward:1})
      if(Math.hypot(game.walker.x-x,game.walker.z-z)<1)throw Error(key+' walk')
      stage.frame(0,{})
      check()
      return [game.walker.x,game.walker.z]
    }
    await city.prepare(point)
    if(view==='street'){
      game.start({mode:'walk',key:point.key,point,time})
      const p=game.walker
      const distance=()=>Math.hypot(p.x-point.x,p.z-point.z)
      if(distance()>.001||Math.abs(p.y-point.y)>.001)throw Error('spawn')
      const walk=()=>{
        for(let i=0;i<6*hz;i++){
          game.advance(step,{forward:1})
          const h=city.ground.surface(p.x,p.z)
          if(h.blocked||!['granite','setts','pavement','asphalt pavement'].includes(h.kind))
            throw Error(JSON.stringify(h))
        }
      }
      walk()
      const d=distance()
      p.bearing+=Math.PI
      p.pitch=.18
      stage.lens.reset()
      signs.update(p,time===43200?0:1)
      stage.frame(0,{})
      walk()
      if(d<10.3||distance()>.25)throw Error('return walk '+d+' '+distance())
      check()
      return [d,distance()]
    }
    const route=service.routes[dir],index=dir?0:7,run=route.runs[0]
    const journey=new MetroJourney(service,hall.obstacles)
    journey.start({mode:'walk',direction:dir,index,time})
    if(journey.exitDistance()>.001)throw Error('wrong landing')
    const p=journey.person
    const [x,,z]=world([5,0,dir?-1:1])
    p.bearing=Math.atan2(x-p.x,p.z-z)
    for(let i=0;i<hz;i++)journey.advance(step,{forward:1})
    if(journey.exitDistance()<1.6)throw Error('blocked landing')
    const end=run.calls[index].depart-6
    let frame
    for(let i=1;i<=hz*12;i++){
      frame=route.sample(run,end-12+i*step,0)
      train.update(route,frame.s,frame.doors,'left')
    }
    if(frame.stop!==index||frame.doors!==1)throw Error('missed stop')
    train.group.visible=view==='train'
    const side=dir?-1:1
    const [eye,target]=view==='exit'?[[9,1.65,side*1.3],[0,1.5,0]]:
      view==='outside'?[[16,1.7,side*14],[46,1,0]]:
      [[dir?85:7,1.65,side*1.42],[dir?65:27,1.5,side*2]]
    camera.position.set(...world(eye))
    camera.lookAt(...world(target))
    await city.prepare(camera.position)
    signs.update(camera.position,0)
    stage.surface(camera,time,0,true)
    check()
    return [frame.s,p.x,p.z,...camera.position.toArray()]
  }
}"""
with serve(ROOT / "web") as url, chromium() as browser:
    for quality in ("high", "light"):
        page = browser.new_page(viewport={"width": 960, "height": 540})
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.add_init_script("localStorage.setItem('ratikka.v1.preferences'," +
                             "JSON.stringify({muted:true,quality:%d,season:'summer',weather:'clouds',fov:66}))"
                             % (2 if quality == "high" else 0))
        page.goto(url + "/?qa")
        page.wait_for_function("window.__ratikkaSmoke", timeout=90000)
        print(hardware(page), flush=True)
        page.add_style_tag(content="body>*:not(#world){display:none!important} #world{filter:none!important}")
        draw = page.evaluate_handle(setup, [pack, quality])
        for view in ("street", "platform", "train", "exit", "outside", "line12"):
            for direction in ([0] if view == "street" else [0, 1]):
                for time in ([43200] if view == "line12" else [43200, 77436]):
                    label = f"{quality}_{view}_{direction}_{time}"
                    poses = []
                    for hz in (15, 60):
                        poses.append(draw.evaluate("(draw,args)=>draw(...args)", [view, hz, time, direction]))
                        page.locator("#world").screenshot(path=output / f"{label}_{hz}.png")
                        assert not errors, errors
                    print(label, poses, flush=True)
                    assert max(abs(a-b) for a,b in zip(*poses)) < .05
        page.close()
