"""Headless escalator approach, carry and exit. Run after npm run build."""
from base64 import b64decode
from browser import ROOT, OUT, chromium, serve, hardware

SETUP = """async () => {
  const T = await import('three')
  const {createEscalator, escalatorSpeed, escalatorHeight} = await import('/metro/escalator/index.js')
  const renderer = new T.WebGLRenderer({antialias:true})
  renderer.setSize(960,600)
  const camera = new T.PerspectiveCamera(68,1.6,.035,160)
  const scene = new T.Scene()
  scene.background = new T.Color(0x42484b)
  const sun = new T.DirectionalLight(0xfff3dd,2.08)
  sun.position.set(6,7,-4)
  scene.add(sun,new T.HemisphereLight(0xfffaff,0x9398a1,1.75))
  let kit, floors = []
  window.ride = ({run,rise,width,quality,sign,hz}) => {
    kit?.dispose()
    for (const floor of floors) {
      floor.removeFromParent()
      floor.geometry.dispose()
      floor.material.dispose()
    }
    floors = [-3,run+3].map(x=>{
      const floor = new T.Mesh(new T.BoxGeometry(6,.2,width+2),new T.MeshPhongMaterial({color:0x888684}))
      floor.position.set(x,(x>0?rise:0)-.1,0)
      scene.add(floor)
      return floor
    })
    kit = createEscalator({run,rise,width,quality})
    scene.add(kit.group)
    const v = escalatorSpeed(run,rise)
    const travel = Math.ceil(run/v*15)
    const marks = [-24,0,Math.round(travel*.17),Math.round(travel*.5),travel-12,travel+6]
    const shots = []
    const steps=kit.group.children.find(m=>m.isInstancedMesh)
    const transforms=steps.instanceMatrix.array
    const pitch=transforms[0], count=steps.count/2
    const start=sign>0 ? count*16 : 0
    const initial=transforms[start+12]
    let previous, peakCalls=0, peakTriangles=0
    for(let i=-24*hz/15;i<=marks.at(-1)*hz/15;i++){
      const time=i/hz
      const d=time<0?time*1.35:time*v
      const x=sign>0?d:run-d, y=escalatorHeight(x,run,rise)
      if(previous!==undefined && Math.abs(y-previous)>.66/hz)throw Error('height discontinuity')
      previous=y
      kit.update(time-17.35)
      const phase=(transforms[start+12]-initial-sign*(time-17.35)*v)/pitch
      if(Math.abs(phase-Math.round(phase))>1e-5)throw Error('belt drift')
      if(i%hz===0 || marks.includes(i*15/hz)){
        for(let j=start;j<start+count*16;j+=16){
          const left=transforms[j+12], top=transforms[j+13]
          if(left<-.00001 || left+pitch>run+.00001)throw Error('overhang')
          if(Math.abs(top-escalatorHeight(left+pitch/2,run,rise))>.00001)throw Error('tread level')
          if(j===start)continue
          if(Math.abs(left-transforms[j-4]-pitch)>.00001)throw Error('tread gap')
          if(top-transforms[j-3]>.218 || top<transforms[j-3])throw Error('riser gap')
        }
      }
      camera.position.set(x,y+1.66,sign*width/4)
      camera.lookAt(x+sign,y+1.66+sign*rise/run-.53,sign*width/4)
      const capture=marks.includes(i*15/hz)
      if(capture || (run===14 && i%(hz/15)===0))renderer.render(scene,camera)
      peakCalls=Math.max(peakCalls,renderer.info.render.calls)
      peakTriangles=Math.max(peakTriangles,renderer.info.render.triangles)
      if(capture)shots.push(renderer.domElement.toDataURL().split(',')[1])
    }
    return {shots,peakCalls,peakTriangles}
  }
}"""


def capture():
    out = OUT/'metro-escalator'
    out.mkdir(parents=True, exist_ok=True)
    with serve(ROOT/'web') as url, chromium() as client:
        page = client.new_page()
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
        page.route(url+'/', lambda route: route.fulfill(content_type='text/html', body=
                   '<script type="importmap">{"imports":{"three":"/vendor/build/three.module.js","three/webgpu":"/vendor/build/three.webgpu.js","three/tsl":"/vendor/build/three.tsl.js"}}</script>'))
        page.goto(url+'/')
        print(hardware(page))
        page.evaluate(SETUP)
        for run, rise, width in [(14, 7, 4), (4, 2.52, 2.4), (100, 30, 4)]:
            for quality in ['light', 'high']:
                for sign in [1, -1]:
                    name = f'{run}-{quality}-{"up" if sign == 1 else "down"}'
                    for hz in [15, 60]:
                        result = page.evaluate('args=>ride(args)', dict(
                            run=run, rise=rise, width=width, quality=quality, sign=sign, hz=hz))
                        for i, data in enumerate(result.pop('shots')):
                            path = out/f'{name}-{i}.png'
                            if hz == 15:
                                path.write_bytes(b64decode(data))
                            else:
                                assert path.read_bytes() == b64decode(data), path
                    print(name, result, flush=True)
        assert not errors, errors


if __name__ == '__main__':
    capture()
