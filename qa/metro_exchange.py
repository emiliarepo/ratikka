"""Render matched views of the underground world with the exchange isolated for draw counts."""
import base64
import gzip
import json
from browser import ROOT, OUT, chromium, serve

output = OUT / "metro-exchange"
output.mkdir(parents=True, exist_ok=True)
with serve(ROOT / "web") as url, chromium() as browser:
    page = browser.new_page()
    page.route("**/fixture", lambda route: route.fulfill(content_type="text/html", body="""
        <script type="importmap">{"imports":{"three":"/vendor/build/three.module.js"}}</script>"""))
    page.goto(url + "/fixture")
    setup = page.evaluate_handle("""async ()=>{
      const T=await import('three')
      const {underground}=await import('/metro/world.js')
      const {metroService}=await import('/metro/service.js')
      const {createExchange,crossing}=await import('/metro/exchange/index.js')
      const {createM300,M300_DOORS}=await import('/metro/m300/index.js')
      const renderer=new T.WebGLRenderer({antialias:true,logarithmicDepthBuffer:true})
      renderer.toneMapping=T.NeutralToneMapping
      renderer.setSize(960,600)
      const model=createM300()
      return (data,quality)=>{
        const service=metroService(data)
        const world=underground(data,service,{quality,fov:66,muted:true},undefined,()=>{},12)
        const {journey:j,camera,scene}=world
        for(const route of service.routes)for(const [i,stop] of route.stops.entries()){
          const station=route.stations[i]
          model.update(route,stop.s,1,'left')
          for(const d of [1,4,7,10]){
            const p=model.door(d,'left'),q=route.pose(stop.s+M300_DOORS[d])
            if(Math.hypot(p.x-q.x-q.tz*1.6,p.z-q.z+q.tx*1.6,p.y-station.platform[0][1])>.001)
              throw Error('Sill misaligned '+station.fi)
            for(const lane of [-1,1])for(let n=50;n<=100;n++){
              const m=crossing(n/100,lane,false,.99)
              const x=p.x+p.tz*m.distance+p.tx*m.offset,z=p.z-p.tx*m.distance+p.tz*m.offset
              for(const o of j.obstacles)if(o.stationId===station.id&&Math.hypot(o.x-x,o.z-z)<o.radius+.48)
                throw Error('Blocked path '+station.fi+' '+d)
            }
          }
        }
        // Isolate one train for count comparisons, even on a host with its own exchange.
        const host=scene.getObjectByName('Metro exchange')
        if(host)host.visible=false
        return {dispose:()=>world.dispose(), sample:(direction,hz)=>{
          const index=1,route=service.routes[direction],run=route.runs[0]
          const start=run.calls[index].arrive
          j.start({mode:'walk',direction,index,time:start})
          const cast=createExchange(service,quality?'high':'light',12)
          scene.add(cast.group)
          const result=[]
          for(let k=0;k<=8*hz;k++){
            const t=k/hz
            j.clock=start+t
            const frame=route.sample(run,j.clock,0)
            model.update(route,frame.s,frame.doors,'left')
            const p=model.door(10,'left')
            cast.update(j.clock,p,[{direction,frame,model}])
            if(![0,3.2,6.4,8].includes(t))continue
            world.render(renderer,1/hz,true)
            for(const view of ['platform','aisle']){
              const side=view==='platform'?3.26:-2.7
              const offset=view==='platform'?1.86:.3
              camera.position.set(p.x+p.tz*side+p.tx*offset,p.y+1.48,p.z-p.tx*side+p.tz*offset)
              camera.lookAt(p.x,p.y+.91,p.z)
              cast.group.visible=false
              renderer.render(scene,camera)
              const {calls,triangles}=renderer.info.render
              cast.group.visible=true
              renderer.render(scene,camera)
              result.push([view,t,renderer.info.render.calls-calls,renderer.info.render.triangles-triangles,
                           renderer.domElement.toDataURL()])
            }
          }
          cast.dispose()
          return result
        }}
      }
    }""")
    for folder in ("metro-five", "metro"):
        data = json.loads(gzip.decompress((ROOT / ".local" / folder / "metro.rc").read_bytes()))
        for quality in (0, 1):
            world = setup.evaluate_handle("(setup,a)=>setup(...a)", [data, quality])
            for direction in (0, 1):
                a, b = [world.evaluate("(w,a)=>w.sample(...a)", [direction, hz]) for hz in (15, 60)]
                for left, right in zip(a, b, strict=True):
                    view, t, calls, triangles, png = left
                    name = f"{folder}-{quality}-{direction}-{view}-{t}"
                    assert left == right and 0 < calls <= 3, name
                    print(name, calls, triangles)
                    (output / f"{name}.png").write_bytes(base64.b64decode(png.split(",")[1]))
            world.evaluate("w=>w.dispose()")
