"""Render authored scene components together on an otherwise empty test stage."""
from browser import ROOT, OUT, chromium, serve, hardware

PAGE="""<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,">
<style>body{margin:0}</style>
<script type="importmap">{"imports":{"three":"./vendor/build/three.module.js","three/webgpu":"./vendor/build/three.webgpu.js","three/tsl":"./vendor/build/three.tsl.js"}}</script>
<body></body>"""
with serve(ROOT/'web') as url,chromium() as browser:
    out=OUT/'kit'
    out.mkdir(exist_ok=True,parents=True)
    p=browser.new_page(viewport={'width':1400,'height':820})
    errors=[]
    p.on('pageerror',lambda e: errors.append(str(e)))
    p.on('console',lambda m: errors.append(m.text) if m.type=='error' else None)
    p.route(url+'/kit',lambda r:r.fulfill(body=PAGE,content_type='text/html'))
    p.goto(url+'/kit')
    print(hardware(p))
    print(p.evaluate("""async()=>{
        const T=await import('three')
        const {createTram}=await import('./vehicles/artic/index.js')
        const {createStop}=await import('./town/stops/index.js')
        const {createFlora}=await import('./town/flora/index.js')
        const {createZoo}=await import('./town/landmarks/zoo/index.js')
        const scene=new T.Scene(),eye=new T.PerspectiveCamera(49,innerWidth/innerHeight,.03,800)
        const display=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true})
        display.setSize(innerWidth,innerHeight)
        document.body.append(display.domElement)
        display.shadowMap.enabled=true
        scene.background=new T.Color(0xbddce9)
        scene.fog=new T.FogExp2(0xe1e7eb,.009)
        const sun=new T.DirectionalLight(0xffe6c6,2.4)
        sun.position.set(-16,17,-8)
        sun.castShadow=true
        sun.shadow.mapSize.set(2048,2048)
        Object.assign(sun.shadow.camera,{left:-24,right:24,top:21,bottom:-21,near:.1,far:74})
        sun.shadow.normalBias=.018
        scene.add(sun,new T.HemisphereLight(0xfffaff,0xd1beb1,1.66))
        const floor=new T.Mesh(new T.PlaneGeometry(200,200),new T.MeshStandardMaterial({color:0x9f9e98}))
        floor.rotation.x=-Math.PI/2
        floor.receiveShadow=true
        scene.add(floor)
        const t=createTram(), flora=createFlora()
        const stop=createStop({name:'Rautatientori',nameSV:'Järnvägstorget',code:'H0342',platform:'15',side:-1,width:3.9})
        const ordinary=createStop({code:'H0874',width:5})
        const span=fixture=>new T.Box3().setFromObject(fixture.group).getSize(new T.Vector3()).z
        for(const code of ['H0872','H0873']){
          const island=createStop({code,width:5})
          if(span(island)<13||span(ordinary)>10)throw Error('Wrong shelter at '+code)
          const crossing=new T.Raycaster(new T.Vector3(0,1,0),new T.Vector3(1,0,0))
          if(crossing.intersectObject(island.group).length)throw Error('Blocked shelter passage '+code)
          const lamps=island.group.getObjectByName('lamps').material
          const day=lamps.color.r
          const display=island.group.getObjectByName('leds').material.map
          const before=display.version
          island.update({night:1,departures:[{line:'12',minutes:3}]})
          if(lamps.color.r<=day||display.version===before)throw Error('Inactive shelter '+code)
          island.dispose()
        }
        ordinary.dispose()
        const plants=flora.makeTile(Array.from({length:11},(_,i)=>[-10,0,-15+i*5,10+i%4,'linden',64+i]),0)
        const zoo=createZoo({ground:()=>5})
        zoo.group.position.set(-2042,-5,791)
        stop.group.position.set(-1.35,.27,0)
        const platform=new T.Mesh(new T.BoxGeometry(3.9,.27,54),floor.material)
        platform.position.set(-3.3,.135,0)
        platform.receiveShadow=true
        scene.add(t.group,stop.group,zoo.group,plants,platform)
        stop.update({time:371,night:0,departures:[{line:'12',destination:'Laajasalo',minutes:2}]})
        const leaves=[[],[]]
        t.group.traverse(g=>{
          if(g.name==='left-leaf')leaves[0].push(g)
          if(g.name==='right-leaf')leaves[1].push(g)
        })
        if(!leaves[0].length || leaves[1].length!==leaves[0].length)throw Error('Missing door geometry')
        for(const [i,side] of [-1,1].entries()){
          t.update({doors:1,doorSide:side})
          if(leaves[i].some(g=>Math.abs(g.position.x)<.1)||leaves[1-i].some(g=>g.position.length()>0))
            throw Error('Door side invariant')
        }
        window.pose=(a,b,fov)=>{
          eye.position.fromArray(a)
          eye.lookAt(...b)
          eye.fov=fov;eye.updateProjectionMatrix()
          t.update({doors:1,doorSide:-1})
          display.render(scene,eye)
        }
        window.pose([-6,2.25,-22],[-1.4,1.65,-9],46)
        return {doors:leaves.map(x=>x.length),calls:display.info.render.calls,triangles:display.info.render.triangles}
    }"""))
    p.screenshot(path=out/'vehicle.png')
    p.evaluate('pose([-4.9,1.92,-10.4],[.4,1.52,-10.0],54)')
    p.screenshot(path=out/'left.png')
    p.evaluate('pose([0,1.816,-15.562],[0,1.36,-18.54],74)')
    p.screenshot(path=out/'cab.png')
    assert not errors,errors
