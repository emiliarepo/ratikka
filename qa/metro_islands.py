"""Check western island clearances and replay both directions in the metro renderer."""
import gzip
import json
from browser import ROOT, OUT, chromium, serve, hardware

output = OUT / "metro-islands"
output.mkdir(parents=True, exist_ok=True)
setup = """async ([data,quality])=>{
  ratikka.frame=()=>{}
  const stage=ratikka.stage
  const {underground}=await import('/metro/world.js')
  const {metroService}=await import('/metro/service.js')
  const {stationFrame}=await import('/metro/stations/frame.js')
  const {Vector3,Raycaster}=await import('three')
  const service=metroService(data)
  const metro=underground(data,service,{...ratikka.settings,quality,fov:66,muted:true},undefined,()=>{},43,stage)
  const {journey,scene}=metro
  scene.updateMatrixWorld()
  for(const station of data.stations.slice(0,-8)){
    const {length,world,half}=stationFrame(station)
    const room=scene.getObjectByName(station.fi)
    function clear(a,b){
      const ray=new Raycaster(a,b.clone().sub(a).normalize(),0,a.distanceTo(b))
      const [hit]=ray.intersectObject(room)
      if(hit)throw Error(station.fi+' obstructed at '+hit.point.toArray())
    }
    function space([x,y,z]){
      clear(new Vector3(x,y+.01,z),new Vector3(x,y+2.1,z))
      if(journey.obstacles.some(o=>o.stationId===station.id&&Math.hypot(o.x-x,o.z-z)<o.radius+.5))
        throw Error(station.fi+' blocked at '+[x,z])
    }
    for(const entry of station.entrances)space(entry.landing)
    for(const s of [-1,1]){
      for(const inset of [-.08,-1.68,-3.28,.4,.82,1.7,3]){
        const train=inset<0
        for(const y of train?[-1.09,.1,1.6,2.6,4.14]:[.05,1,2.1]){
          const edge=x=>new Vector3(...world([x,y,s*(half(x)-inset)]))
          clear(edge(train?-1:.32),edge(length-(train?-1:.32)))
        }
      }
      for(let x=length/2-1;x<length/2+4;x+=.5)space(world([x,0,s*(half(x)-5.52)]))
      const board=scene.getObjectByName(station.fi+'/'+(s>0?0:1))
      for(const child of board.children){
        const pos=child.geometry.attributes.position
        for(let i=0;i<pos.count;i+=4)for(let k=0;k<4;k++){
          clear(new Vector3().fromBufferAttribute(pos,i+k),new Vector3().fromBufferAttribute(pos,i+(k+1)%4))
        }
      }
    }
  }
  return async (i,dir,view,hz)=>{
    const step=1/hz
    if(view==='line12'){
      const {game}=stage
      await stage.prepare({mode:'walk',key:'12-'+dir,index:3,time:43200})
      for(let j=0;j<hz;j++)game.advance(step,{forward:1})
      stage.frame(0,{})
      return [game.walker.x,game.walker.z]
    }
    const station=data.stations[i],route=service.routes[dir],index=route.stations.indexOf(station)
    const {length,world,half,local}=stationFrame(station)
    const entrance=station.entrances[dir]??station.entrances[0]
    const [u,,v]=local(entrance.landing),s=dir?-1:1
    const {depart,run,offset}=route.next(index,43200)
    const time=depart-7
    if(view==='cab'||view==='saloon'){
      journey.start({mode:'ride',direction:dir,index:Math.max(index-1,0),time:run.calls[Math.max(index-1,0)].depart+offset-8})
      journey.advance(time-journey.clock,{})
      for(let j=0;j<hz;j++)journey.advance(step,{})
      if(journey.train?.stop!==index||journey.train.doors!==1)throw Error('missed stop')
      metro.reset()
      metro.choose(view)
      metro.render(stage.display,step,true)
      return metro.camera.position.toArray()
    }
    journey.start({mode:'walk',direction:dir,index,entrance:entrance.id,time})
    if(journey.exitDistance()>.001)throw Error('wrong landing')
    const p=journey.person
    const face=([x,,z])=>p.bearing=Math.atan2(x-p.x,p.z-z)
    face(world([length/2,0,v]))
    for(let j=0;j<hz;j++)journey.advance(step,{forward:1})
    if(journey.exitDistance()<1.6)throw Error('blocked landing')
    const x=length/2-s*10
    const pose={
      platform:[[x,0,s*(half(x)-2.4)],[x+s*16,0,s*2],.12],
      train:[[x,0,s*(half(x)-1.6)],[x+s*6,0,s*(half(x)+1)],0],
      exit:[[u+(u<length/2?9:-9),0,v],[u,0,v],.04],
      ceiling:[[x,0,-s*2],[x+s*7,0,s*6],.38]
    }[view]
    ;[p.x,p.y,p.z]=world(pose[0])
    face(world(pose[1]))
    p.pitch=pose[2]
    metro.render(stage.display,step,true)
    if(stage.gl.isContextLost()||stage.gl.getError())throw Error('WebGL failure')
    const room=scene.getObjectByName(station.fi)
    return [p.x,p.z,room.children.length,room.children.reduce((n,m)=>n+m.geometry.index.count/3,0)]
  }
}"""
with serve(ROOT / "web") as url, chromium() as browser:
    for name in ("koivusaari", "lauttasaari"):
        pack = json.loads(gzip.decompress((ROOT / f".local/metro-{name}/metro.rc").read_bytes()))
        for quality in ("high", "light"):
            page = browser.new_page(viewport={"width": 960, "height": 540})
            errors = []
            page.on("pageerror", lambda e: errors.append(str(e)))
            page.add_init_script("localStorage.setItem('ratikka.v1.preferences'," +
                                 "JSON.stringify({muted:true,quality:%d,season:'summer',weather:'clouds',fov:66}))"
                                 % (2 if quality == "high" else 0))
            page.goto(url + "/?qa")
            page.wait_for_function("window.__ratikkaSmoke", timeout=90000)
            print(name, quality, hardware(page), flush=True)
            page.add_style_tag(content="body>*:not(#world){display:none!important} #world{filter:none!important}")
            draw = page.evaluate_handle(setup, [pack, 2 if quality == "high" else 0])
            for i, station in enumerate(pack["stations"][:-8]):
                for view in ("line12", "platform", "ceiling", "train", "exit", "cab", "saloon"):
                    if view == "line12" and (i or name != "koivusaari"):
                        continue
                    for direction in (0, 1):
                        label = f"{name}_{quality}_{i}_{view}_{direction}"
                        poses = []
                        for hz in (15, 60):
                            poses.append(draw.evaluate("(draw,args)=>draw(...args)", [i, direction, view, hz]))
                            page.locator("#world").screenshot(path=output / f"{label}_{hz}.png")
                            assert not errors, errors
                        print(label, poses, flush=True)
                        assert max(abs(a-b) for a,b in zip(*poses)) < .05
            page.close()
