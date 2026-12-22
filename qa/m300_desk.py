"""Compare the active driving desk on the compiled metro at matched times."""
import base64
import gzip
import json
from browser import ROOT, OUT, chromium, serve

pack = json.loads(gzip.decompress((ROOT / "web/city/metro.rc").read_bytes()))
output = OUT / "m300-desk"
output.mkdir(parents=True, exist_ok=True)
with serve(ROOT / "web") as url, chromium() as browser:
    page = browser.new_page()
    page.route("**/fixture", lambda route: route.fulfill(content_type="text/html", body="""
        <script type="importmap">{"imports":{"three":"/vendor/build/three.module.js","three/webgpu":"/vendor/build/three.webgpu.js","three/tsl":"/vendor/build/three.tsl.js"}}</script>"""))
    page.goto(url + "/fixture")
    draw = page.evaluate_handle("""async ({directions,stations})=>{
      const T=await import('three')
      const {createStations}=await import('/metro/stations/index.js')
      const {createBores}=await import('/metro/bore/index.js')
      const {alignment}=await import('/metro/bore/alignment.js')
      const {createM300}=await import('/metro/m300/index.js')
      const scene=new T.Scene(),camera=new T.PerspectiveCamera(60,1.6,.025,8000)
      const renderer=new T.WebGLRenderer({antialias:true,logarithmicDepthBuffer:true})
      renderer.toneMapping=T.NeutralToneMapping
      renderer.setSize(1280,800)
      const halls=createStations(stations,'high'),bores=createBores(directions,stations,'high')
      const hemi=new T.HemisphereLight(0xfffaff,0x9398a1),sun=new T.DirectionalLight(0xfff3dd)
      sun.position.set(6,7,-4)
      const train=createM300()
      scene.add(halls.group,bores.group,train.group,hemi,sun)
      return (night,fov,hz)=>{
        const direction=directions[+night],track=alignment(direction,stations)
        const station=stations.find(s=>s.id===direction.stops[1].station)
        const front=track.halls[1].entry.s+(night?-143:75)
        camera.fov=fov
        camera.updateProjectionMatrix()
        hemi.intensity=night?.68:1.75
        sun.intensity=night?.42:2.08
        const frames=[]
        for(let i=0;i<=hz;i++){
          const t=i/hz
          train.update(track,front-44.11+16*t)
          train.desk({speed:16+t,limit:80/3.6,distance:250-16*t,doors:0,power:1-t,
                      brake:t,clock:(night?23:12)*3600+130,stop:station.fi,ready:true})
          if(3*i%hz)continue
          const eye=train.cab()
          camera.position.set(eye.x,eye.y,eye.z)
          const target=track.pose(front+16*t+8)
          camera.lookAt(target.x,target.y+1.35,target.z)
          halls.update(camera.position)
          bores.update(camera.position)
          renderer.render(scene,camera)
          frames.push(renderer.domElement.toDataURL())
        }
        return frames
      }
    }""", {key: pack[key] for key in ("directions", "stations")})
    for light in ("day", "night"):
        for fov in (54, 66, 78):
            pair = [draw.evaluate("(draw,args)=>draw(...args)", [light == "night", fov, hz]) for hz in (15, 60)]
            assert pair[0] == pair[1] and len(set(pair[0])) == 4, (light, fov)
            for i, frame in enumerate(pair[0]):
                (output / f"{light}-{fov}-{i}.png").write_bytes(base64.b64decode(frame.split(",")[1]))
    print(output)
