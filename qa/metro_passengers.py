"""Check passenger poses on the compiled metro at matched times."""
import base64
import gzip
import json
from browser import ROOT, OUT, chromium, serve

pack = json.loads(gzip.decompress((ROOT / "web/city/metro.rc").read_bytes()))
output = OUT / "metro-passengers"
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
      const {createCarriage}=await import('/metro/passengers/index.js')
      const train=createM300()
      scene.add(train.group,new T.HemisphereLight(0xfffaff,0x9398a1,1.7))
      let current,halls,bores,riders
      return (quality,d,tunnel,view,hz)=>{
        if(current!==quality){
          if(current){
            scene.remove(halls.group,bores.group)
            riders.dispose()
          }
          current=quality
          halls=createStations(stations,quality)
          bores=createBores(directions,stations,quality)
          riders=createCarriage(quality,12)
          scene.add(halls.group,bores.group,riders.group)
        }
        const track=alignment(directions[d],stations)
        const front=track.halls[1].entry.s+(tunnel?-143:75)
        for(let i=0;i<=hz;i++){
          train.update(track,front-44.11+16*i/hz,tunnel?0:1,'left')
          riders.update(train,43610+i/hz,tunnel?0:1,view!=='window')
        }
        const eye=view==='cab'?train.cab():train.seat(d&&view!=='window'?'right':'left')
        const side=d&&view!=='window'?1:-1
        camera.position.set(eye.x,eye.y,eye.z)
        const right=new T.Vector3(-eye.tz,0,eye.tx).multiplyScalar(side)
        const ahead=new T.Vector3(eye.tx,0,eye.tz)
        const target=camera.position.clone()
        if(view==='window'){
          camera.position.addScaledVector(right,tunnel?.86:2.4).addScaledVector(ahead,2.15)
          target.addScaledVector(ahead,3.15)
        }else if(view==='seat'){
          target.addScaledVector(right,3).addScaledVector(ahead,4)
        }else{
          target.addScaledVector(ahead,5)
          if(view==='aisle'){
            camera.position.addScaledVector(right,-1.17)
            target.addScaledVector(right,-1.17)
          }
        }
        target.y-=.22
        camera.lookAt(target)
        halls.update(camera.position)
        bores.update(camera.position)
        riders.group.visible=false
        renderer.render(scene,camera)
        const {calls,triangles}=renderer.info.render
        riders.group.visible=true
        renderer.render(scene,camera)
        return [renderer.info.render.calls-calls,renderer.info.render.triangles-triangles,
                renderer.domElement.toDataURL()]
      }
    }""", {key: pack[key] for key in ("directions", "stations")})
    for quality in ("light", "high"):
        for direction in (0, 1):
            for tunnel in (False, True):
                for view in ("seat", "aisle", "window", "cab"):
                    name = f"{quality}-{direction}-{'tunnel' if tunnel else 'station'}-{view}"
                    args = [quality, direction, tunnel, view]
                    a, b = [draw.evaluate("(draw,args)=>draw(...args)", args + [hz]) for hz in (15, 60)]
                    assert a == b and 0 <= a[0] <= 4, name
                    print(name, *a[:2])
                    (output / f"{name}.png").write_bytes(base64.b64decode(a[2].split(",")[1]))
    print(output)
