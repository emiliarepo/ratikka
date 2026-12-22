"""Inspect short boarding kerbs in a southern RC build, without terrain."""
from browser import ROOT, OUT, chromium, serve, hardware

PAGE = """<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,">
<style>body{margin:0}</style>
<script type="importmap">{"imports":{"three":"./vendor/build/three.module.js","three/webgpu":"./vendor/build/three.webgpu.js","three/tsl":"./vendor/build/three.tsl.js"}}</script>
<body></body>"""

with serve(ROOT/'web') as url, chromium() as browser:
    out = OUT/'pysakki'
    out.mkdir(exist_ok=True, parents=True)
    page = browser.new_page(viewport={'width':960,'height':640})
    page.route(url+'/test', lambda r:r.fulfill(body=PAGE,content_type='text/html'))
    page.goto(url+'/test')
    print(hardware(page))
    errors = []
    page.on('pageerror', lambda e:errors.append(str(e)))
    page.on('console', lambda m:errors.append(m.text) if m.type=='error' else None)
    print(page.evaluate("""async()=>{
      const T=await import('three')
      const {routesFrom}=await import('./core/route.js')
      const {createTrack}=await import('./view/track.js')
      const {Ground,stopPostAlong,stopPostInset}=await import('./core/spatial.js')
      const {createValmet,valmetSections}=await import('./valmet/index.js')
      const {boardingPoints}=await import('./valmet/spec.js')
      const raw=await fetch('./city/paths.rc')
      const paths=await new Response(raw.body.pipeThrough(new DecompressionStream('gzip'))).json()
      const routes=routesFrom(paths), ground=new Ground({cells:[]},{bridges:[],platforms:paths.platforms})
      const track=createTrack(routes,paths,{nextAt:()=>[]},{mobile:true})
      const scene=new T.Scene(),eye=new T.PerspectiveCamera(48,innerWidth/innerHeight,.04,300)
      const gl=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true})
      gl.setSize(innerWidth,innerHeight)
      document.body.append(gl.domElement)
      scene.background=new T.Color(0xc9d8df)
      const sun=new T.DirectionalLight(0xfff3e5,2)
      sun.position.set(6,10,3)
      const tram=createValmet({line:'3'})
      scene.add(sun,new T.HemisphereLight(0xffffff,0xdfd2bd,1.8),track.stops,tram.group)
      const stats={narrow:0,short:0,doors:0,walk:0}
      for(const [i,row] of track.furniture.entries()){
        const {d}=row,r=routes[d.track],L=d.end-d.start
        if(d.width>=2&&L>=34)continue
        if(d.width<2){
          stats.narrow++
          const fixture=track.ensureStop(row)
          const b=new T.Box3()
          for(const mesh of fixture.group.children){
            mesh.geometry.computeBoundingBox()
            b.union(mesh.geometry.boundingBox)
          }
          if(b.min.x<.75||b.max.x>d.width+.001)throw Error('fixture '+d.code)
          const p=r.pose(d.s+stopPostAlong,1.35+d.width-stopPostInset)
          if(!ground.surface(p.x,p.z,p.y).blocked)throw Error('post '+d.code)
        }
        if(L<34)stats.short++
        for(const p of boardingPoints(valmetSections(r,d.s))){
          const q=ground.surface(p.x-.4*p.ux,p.z-.4*p.uz,p.y)
          if(q.object!==d||q.blocked||Math.abs(q.y-p.y)>.19)throw Error('landing '+d.code)
          const ray=new T.Raycaster(new T.Vector3(q.x,q.y+1,q.z),new T.Vector3(0,-1,0))
          const hit=ray.intersectObject(track.stops.children[i])[0]
          if(!hit||Math.abs(hit.point.y-q.y)>.015)throw Error('deck '+d.code)
          stats.doors++
        }
        for(const dir of [-1,1]){
          const at=u=>r.pose(dir>0?d.start+u:d.end-u,2.02)
          const p=at(.2)
          p.y=ground.surface(p.x,p.z,p.y).y
          for(let u=.3;u<L-.2;u+=.1){
            const q=at(u)
            if(!ground.move(p,q.x-p.x,q.z-p.z))throw Error('walk '+d.code+' '+u)
          }
          stats.walk++
        }
      }
      if(!stats.narrow||!stats.short)throw Error('Southern platforms required')
      window.view=async(code,along,lateral,h,aim,car)=>{
        const row=track.furniture.find(row=>row.d.code===code),d=row.d,r=routes[d.track]
        const fixture=track.ensureStop(row)
        fixture.group.visible=true
        fixture.update({clock:'08:15',departures:[{line:r.line,destination:r.destination,minutes:3}]})
        tram.group.visible=car
        tram.place(r,d.s)
        tram.update({doors:1})
        const target=r.pose(d.s+stopPostAlong,1.35+d.width-stopPostInset)
        for(let i=0;i<9;i++){
          const p=r.pose(d.s+along+(8-i)*.18,lateral)
          eye.position.set(p.x,p.y+h,p.z)
          eye.lookAt(target.x,target.y+aim,target.z)
          gl.render(scene,eye)
          await new Promise(requestAnimationFrame)
        }
      }
      return stats
    }"""))
    for name,args in {'front':['H0432',-.4,2.1,1.9,3,False],
                      'back':['H0432',5.7,2.1,1.9,3,False],
                      'window':['H0813',1,.98,2,2.6,False],
                      'sill':['H0813',-17,5,3.8,1,True],
                      'far':['H0813',-52,1,2.1,2,False]}.items():
        page.evaluate('args=>view(...args)',args)
        page.screenshot(path=out/(name+'.png'))
    assert not errors, errors
