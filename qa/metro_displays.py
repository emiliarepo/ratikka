"""Serial headless checks with compiled station, display and M300 modules."""
import gzip
import json
from browser import ROOT, OUT, chromium, serve

setup = """async ([data,quality])=>{
 const T=await import('three')
 const {metroService}=await import('/metro/service.js')
 const {createDisplays}=await import('/metro/displays/index.js')
 const {createStations}=await import('/metro/stations/index.js')
 const {stationFrame}=await import('/metro/stations/frame.js')
 const {createM300}=await import('/metro/m300/index.js')
 const service=metroService(data),rooms=createStations(service.stations,quality)
 const boards=createDisplays(service,quality),train=createM300()
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(60,16/9,.045,8000)
 const renderer=new T.WebGLRenderer({antialias:true,logarithmicDepthBuffer:true,preserveDrawingBuffer:true})
 renderer.toneMapping=T.NeutralToneMapping
 renderer.setSize(960,540)
 document.body.replaceChildren(renderer.domElement)
 scene.add(rooms.group,boards.group,train.group)
 return ([i,d,view,hz])=>{
   const route=service.routes[d],station=route.stations[i],s=route.stops[i].s
   const f=stationFrame(station),side=d?-1:1
   const board=boards.group.getObjectByName(station.fi+'/'+d)
   const target=new T.Box3().setFromObject(board.children[1]).getCenter(new T.Vector3())
   const [x,,z]=f.local(target.toArray())
   const next=route.next(i,8*3600)
   train.setDestination(next.trip.line,next.trip.fi,next.trip.sv)
   train.group.visible=view==='window'
   for(let j=0;j<=hz;j++){
     const t=j/hz
     train.update(route,s,1,'left')
     if(view==='window'){
       const p=route.pose(s-7.5)
       camera.position.set(p.x+p.tz*1.14,p.y+2.45,p.z-p.tx*1.14)
     }else camera.position.set(...f.world([x+(view==='front'?-1:1)*(7-t*2),1.62,z]))
     camera.lookAt(target)
     rooms.update(camera.position)
     boards.update(camera.position,next.depart-8+t,[0,0])
   }
   if(boards.group.children.filter(b=>b.visible).length!==2)throw Error('platform pair')
   renderer.render(scene,camera)
 }
}"""

data = json.loads(gzip.decompress((ROOT / "web/city/metro.rc").read_bytes()))
output = OUT / "metro-displays"
output.mkdir(parents=True, exist_ok=True)
with serve(ROOT / "web") as url, chromium() as browser:
    for quality in ("light", "high"):
        page = browser.new_page(viewport={"width": 960, "height": 540})
        page.route("**/fixture", lambda route: route.fulfill(content_type="text/html", body="""
            <style>body{margin:0}</style>
            <script type="importmap">{"imports":{"three":"/vendor/build/three.module.js"}}</script>"""))
        page.goto(url + "/fixture")
        draw = page.evaluate_handle(setup, [data, quality])
        for i in range(len(data["stations"])):
            for d in (0, 1):
                for view in ("front", "back", "window"):
                    frames = []
                    for hz in (15, 60):
                        draw.evaluate("(draw,args)=>draw(args)", [i, d, view, hz])
                        path = output / f"{quality}_{i}_{d}_{view}_{hz}.png"
                        frames.append(page.screenshot(path=path))
                    if frames[0] != frames[1]:
                        raise AssertionError(path)
        page.close()
