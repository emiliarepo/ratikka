"""Serial headless checks with compiled station, display and M300 modules."""
import base64
import gzip
import json
import os
from pathlib import Path
from browser import ROOT, OUT, chromium, serve

setup = """async ([data,quality])=>{
 const T=await import('three')
 const {metroService}=await import('/metro/service.js')
 const {createDisplays}=await import('/metro/displays/index.js')
 const {createStations}=await import('/metro/stations/index.js')
 const {stationFrame}=await import('/metro/stations/frame.js')
 const {createM300}=await import('/metro/m300/index.js')
 const {readMetro}=await import('/metro/data.js')
 const service=metroService(readMetro(data)),stage=window.ratikka?.stage
 const rooms=stage?null:createStations(service.stations.filter(s=>!s.platforms),quality)
 const boards=createDisplays(service,quality),train=createM300()
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(60,16/9,.045,8000)
 const renderer=new T.WebGLRenderer({antialias:true,logarithmicDepthBuffer:true,preserveDrawingBuffer:true})
 renderer.toneMapping=T.NeutralToneMapping
 renderer.setSize(960,540)
 if(stage){
   const a=window.ratikka
   a.loading=true
   Object.assign(a.settings,{quality:quality==='light'?0:2,season:'summer',weather:'clouds',
     resolution:1,shadows:quality==='high',optics:quality==='high',reflections:false})
   stage.resize()
   await stage.prepare({mode:'drive',key:'13-0',time:48600,s:1246,view:'exterior'})
   const {createRedi}=await import('/landmarks/redi/index.js')
   const {createKalasatama}=await import('/metro/kalasatama/index.js')
   stage.scene.getObjectByName('Kalasatama')?.removeFromParent()
   stage.city.redi.group.removeFromParent()
   stage.city.redi=stage.city.ground.redi=createRedi(true)
   stage.city.layers.landmarks.add(stage.city.redi.group)
   stage.scene.add(createKalasatama(quality).group,boards.group,train.group)
 }else{
   const key=new T.DirectionalLight(0xfff3dd,2.08)
   key.position.set(6,7,-4)
   scene.add(new T.HemisphereLight(0xfffaff,0x9398a1,1.75),key,rooms.group,boards.group,train.group)
 }
 return ([i,d,view,hz])=>{
   const route=service.routes[d],station=route.stations[i],s=route.stops[i].s
   const f=stationFrame(station),side=route.stops[i].side,k=side==='left'?1:-1
   const board=boards.group.getObjectByName(station.fi+'/'+d)
   const target=new T.Box3().setFromObject(board.children[1]).getCenter(new T.Vector3())
   const [x,,z]=f.local(target.toArray())
   const next=route.next(i,view==='last'?route.runs.at(-1).calls[i].depart:8*3600)
   const start=next.depart+(view==='next'?1:-8)
   train.setDestination(next.trip.line,next.trip.fi,next.trip.sv)
   train.group.visible=view==='window'
   for(let j=0;j<=hz;j++){
     const t=j/hz
     const clock=start+t
     const frame=route.sample(next.run,clock,next.offset)
     train.update(route,frame.s,frame.doors,side)
     if(view==='window'){
       const p=route.pose(s-7.5),offset=stage?1.32:1.14
       camera.position.set(p.x+p.tz*k*offset,p.y+2.45,p.z-p.tx*k*offset)
     }else camera.position.set(...f.world([x+(view==='front'?-1:1)*(7-t*2),1.62,z]))
     camera.lookAt(target)
     rooms?.update(camera.position)
     boards.update(camera.position,clock)
   }
   if(boards.group.children.filter(b=>b.visible).length!==2)throw Error('platform pair')
   if(stage){
     const {x,y,z}=camera.position,dx=x-target.x,dz=z-target.z
     stage.game.clock=(start+1)%86400
     stage.lens.fly({x,y,z,pitch:Math.atan2(target.y-y,Math.hypot(dx,dz)),yaw:Math.atan2(dx,dz),fov:60})
     for(let j=0;j<5;j++)stage.frame(1/hz,{})
     if(stage.gl.getError()||stage.city.failed.size||!stage.city.redi.group.visible)throw Error('REDI stage')
     return document.querySelector('#world').toDataURL().split(',')[1]
   }
   renderer.render(scene,camera)
   return renderer.domElement.toDataURL().split(',')[1]
 }
}"""

pack = Path(os.environ.get("METRO_FILE", ROOT / "web/city/metro.rc"))
data = json.loads(gzip.decompress(pack.read_bytes()))
output = OUT / "metro-displays" / pack.parent.name
output.mkdir(parents=True, exist_ok=True)
with serve(ROOT / "web") as url, chromium() as browser:
    for surface in (True, False):
        stations = [i for i, station in enumerate(data["stations"]) if bool(station.get("platforms")) == surface]
        if not stations:
            continue
        for quality in ("light", "high"):
            page = browser.new_page(viewport={"width": 960, "height": 540})
            if surface:
                page.goto(url + "/?qa")
                page.wait_for_function("window.__ratikkaSmoke", timeout=80000)
                assert page.evaluate("window.__ratikkaSmoke").startswith("PASS")
            else:
                page.route("**/fixture", lambda route: route.fulfill(content_type="text/html", body="""
                    <script type="importmap">{"imports":{"three":"/vendor/build/three.module.js","three/webgpu":"/vendor/build/three.webgpu.js","three/tsl":"/vendor/build/three.tsl.js"}}</script>"""))
                page.goto(url + "/fixture")
            draw = page.evaluate_handle(setup, [data, quality])
            for station in reversed(stations):
                for d in (0, 1):
                    i = len(data["stations"]) - 1 - station if d else station
                    for view in ("front", "back", "window", "last", "next"):
                        frames = []
                        for hz in (15, 60):
                            frame = draw.evaluate("(draw,args)=>draw(args)", [i, d, view, hz])
                            path = output / f"{quality}_{station}_{d}_{view}_{hz}.png"
                            path.write_bytes(base64.b64decode(frame))
                            frames.append(frame)
                        if not surface and frames[0] != frames[1]:
                            raise AssertionError(path)
                print(pack, quality, station, flush=True)
            page.close()
