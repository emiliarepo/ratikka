"""Render matched views of the underground world with the exchange isolated for draw counts."""
import base64
import gzip
import json
import sys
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
      const {cast,pose}=await import('/metro/crowd/cast.js')
      const {stationFrame}=await import('/metro/stations/frame.js')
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
          const station=route.stations[i],sign=stop.side==='right'?-1:1
          const deck=station.platforms?.[route.id]??station.platform
          if(station.id==='1000106'||station.platforms){
            const frame=stationFrame({...station,platform:deck})
            const platform=cast(station,j.obstacles,!!quality,12)[route.id]
            const blocked=j.obstacles.filter(o=>o.stationId===station.id)
            if(!platform.people.some(p=>p.role.kind==='walk'))throw Error('No walkers '+station.fi)
            for(let tick=0;tick<360;tick++){
              const points=[]
              for(const p of platform.people){
                const m=pose(p,tick/4,platform.side,1)
                const point=platform.at(m.x,p.inset),[x,,z]=point
                const [u,,v]=frame.local(point)
                const inset=frame.half(u)-v*sign*(route.id===0?1:-1)
                if(inset<2.3||2*frame.half(u)-inset<.55||
                   points.some(([a,b])=>Math.hypot(a-x,b-z)<.55)||
                   blocked.some(o=>Math.hypot(o.x-x,o.z-z)<o.radius+.55))
                  throw Error('Crowd clearance '+station.fi+' '+route.id+' '+tick)
                points.push([x,z])
              }
            }
          }
          model.update(route,stop.s,1,stop.side)
          for(const d of [1,4,7,10]){
            const p=model.door(d,stop.side),q=route.pose(stop.s+M300_DOORS[d])
            if(Math.hypot(p.x-q.x-q.tz*1.6*sign,p.z-q.z+q.tx*1.6*sign,p.y-deck[0][1])>.001)
              throw Error('Sill misaligned '+station.fi)
            for(const lane of [-1,1])for(let n=50;n<=100;n++){
              const m=crossing(n/100,lane,false,.99)
              const x=p.x+p.tz*sign*m.distance+p.tx*m.offset,z=p.z-p.tx*sign*m.distance+p.tz*m.offset
              for(const o of j.obstacles)if(o.stationId===station.id&&Math.hypot(o.x-x,o.z-z)<o.radius+.48)
                throw Error('Blocked path '+station.fi+' '+d)
            }
          }
        }
        // Isolate one train for count comparisons, even on a host with its own exchange.
        const host=scene.getObjectByName('Metro exchange')
        if(host)host.visible=false
        return {dispose:()=>world.dispose(), sample:(direction,index,hz)=>{
          const route=service.routes[direction],run=route.runs[0]
          const start=run.calls[index].arrive,stop=route.stops[index]
          j.start({mode:'walk',direction,index,time:start})
          const exchange=createExchange(service,quality?'high':'light',12)
          scene.add(exchange.group)
          const result=[]
          for(let k=0;k<=8*hz;k++){
            const t=k/hz
            j.clock=start+t
            const frame=route.sample(run,j.clock,0)
            model.update(route,frame.s,frame.doors,stop.side)
            const p=model.door(10,stop.side)
            exchange.update(j.clock,p,[{direction,frame,model}])
            if(![0,3.2,6.4,8].includes(t))continue
            world.render(renderer,1/hz,true)
            for(const view of ['platform','aisle']){
              const side=(view==='platform'?3.26:-2.7)*(stop.side==='right'?-1:1)
              const offset=view==='platform'?1.86:.3
              camera.position.set(p.x+p.tz*side+p.tx*offset,p.y+1.48,p.z-p.tx*side+p.tz*offset)
              camera.lookAt(p.x,p.y+.91,p.z)
              exchange.group.visible=false
              renderer.render(scene,camera)
              const {calls,triangles}=renderer.info.render
              exchange.group.visible=true
              renderer.render(scene,camera)
              result.push([view,t,renderer.info.render.calls-calls,renderer.info.render.triangles-triangles,
                           renderer.domElement.toDataURL()])
            }
          }
          exchange.dispose()
          return result
        }}
      }
    }""")
    for folder in sys.argv[1:] or ("metro-five", "metro"):
        data = json.loads(gzip.decompress((ROOT / ".local" / folder / "metro.rc").read_bytes()))
        for quality in (0, 1):
            world = setup.evaluate_handle("(setup,a)=>setup(...a)", [data, quality])
            samples = [(d["id"], i) for d in data["directions"] for i, stop in enumerate(d["stops"])
                       if stop["station"] in ("1000106", "1000107")]
            for direction, index in samples or [(0, 1), (1, 1)]:
                a, b = [world.evaluate("(w,a)=>w.sample(...a)", [direction, index, hz]) for hz in (15, 60)]
                for left, right in zip(a, b, strict=True):
                    view, t, calls, triangles, png = left
                    station = data["directions"][direction]["stops"][index]["station"]
                    prefix = f"{folder}-{station}" if samples else folder
                    name = f"{prefix}-{quality}-{direction}-{view}-{t}"
                    assert left == right and 0 < calls <= 3, name
                    print(name, calls, triangles)
                    (output / f"{name}.png").write_bytes(base64.b64decode(png.split(",")[1]))
            world.evaluate("w=>w.dispose()")
