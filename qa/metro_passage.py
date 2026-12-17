"""Check the fitted passage meshes and compare headless rides at two simulation rates."""
from argparse import ArgumentParser
from base64 import b64decode
from pathlib import Path
import gzip
import json
from browser import ROOT, OUT, chromium, serve, hardware

SETUP = """async payload => {
  const {readMetro} = await import('/metro/data.js')
  const {stations} = readMetro(payload)
  const T = await import('three')
  const {passage,createPassage} = await import('/metro/passage/index.js')
  const {accessPoints} = await import('/metro/entrances/index.js')
  const renderer = new T.WebGLRenderer({antialias:true})
  renderer.setSize(960,600)
  const camera = new T.PerspectiveCamera(68,1.6,.035,240)
  const scene = new T.Scene()
  scene.background = new T.Color(0x697882)
  const sun = new T.DirectionalLight(0xfff3dd,2.08)
  sun.position.set(6,7,-4)
  scene.add(sun,new T.HemisphereLight(0xfffaff,0x9398a1,1.75))
  const paths = stations.flatMap(station => accessPoints([station]).flatMap(point =>
    (station.platforms ? [0,1] : [0]).map(deck => ({
      name:point.entrance+'-'+deck, layout:passage(station,point,deck)
    }))))
  window.check = ({index,quality}) => {
    const {layout,name} = paths[index]
    const kit = createPassage(layout,quality)
    scene.add(kit.group)
    scene.updateMatrixWorld()
    const ray = new T.Raycaster()
    // Vertical floor probes can miss a solid panel across a street
    // opening. Trace the walkable centre and both sides of the actual
    // threshold from outside, including perpendicular branch corridors.
    const link=layout.keila?.link??layout.harbour
    const door=link?.b===layout.entrance ? link.side(0) : layout.sample(0)
    const sin=Math.sin(door.bearing),cos=Math.cos(door.bearing)
    ray.ray.direction.set(sin,0,-cos)
    ray.far=1.1
    for (const offset of [-.86,0,.86]) for(const y of [.35,1.55,1.95]){
      ray.ray.origin.set(door.x-.5*sin+offset*cos,door.y+y,door.z+.5*cos+offset*sin)
      const block=ray.intersectObject(kit.group)[0]
      if(block)throw Error([name,'closed street opening',offset,y,block.distance])
    }
    ray.far=Infinity
    ray.ray.direction.set(0,-1,0)
    let clearance = Infinity
    const points = layout.flights.flatMap(f => [f.s,f.s+f.run].flatMap(s =>
      [-.82,-.01,.01,.82].map(d=>s+d)))
    for (let s=.05;s<layout.length;s+=.47) points.push(s)
    for (const s of points) {
      for (const offset of [-1.34,-.9,.9,1.34]) {
        const p = layout.sample(s,offset)
        // Ruoholahti has a level soffit above its descending bank (up to 6.2 m).
        ray.ray.origin.set(p.x,p.y+Math.max(7,(layout.hall?.ceiling??0)+.2),p.z)
        const hits = ray.intersectObject(kit.group).map(hit=>hit.point.y-p.y)
        if (!hits.some(h=>Math.abs(h)<.16)) throw Error([name,s,offset,'floor',hits])
        const roof = hits.filter(h=>h>.16)
        if (!roof.length || Math.min(...roof)<2.33) throw Error([name,s,offset,'roof',hits])
        clearance = Math.min(clearance,...roof)
      }
    }
    // Check motion in world coordinates after reversing descending banks.
    const steps = []
    // Kurvi's station clock hands are also instanced, but are not a bank.
    kit.group.traverse(mesh=>{if(mesh.isInstancedMesh && mesh.name==='Escalator treads') steps.push(mesh)})
    if (steps.length!==layout.flights.length) throw Error(name+' missing bank')
    for (const mesh of steps) {
      const matrix = new T.Matrix4()
      function centre(index,time) {
        kit.update(time)
        mesh.getMatrixAt(index,matrix)
        return new T.Vector3(.5,0,0).applyMatrix4(matrix).applyMatrix4(mesh.matrixWorld)
      }
      const f = layout.flights[steps.indexOf(mesh)]
      const p = layout.sample(f.s+f.run/2)
      const cross = a => (a.x-p.x)*Math.cos(p.bearing)+(a.z-p.z)*Math.sin(p.bearing)
      // Treads are grouped by lane. Quarter-count probes miss the walking
      // pair on the three- and four-lane banks, and may hit a comb plate.
      const lanes = 1+Math.round(Math.abs(cross(centre(0,0))-cross(centre(mesh.count-1,0)))/1.8)
      if (![2,3,4].includes(lanes) || mesh.count%lanes) throw Error(name+' lane spacing')
      // Late-2026 ordinary service: one four-lane bank from Kompassitaso
      // to the platform. Five lanes are the future renewal rendering.
      if(layout.station.id==='1000103'&&f===layout.flights.at(-1)&&lanes!==4)
        throw Error(name+' Rautatientori main bank needs four existing escalators')
      const offsets = []
      for (let lane=0;lane<lanes;lane++) {
        const index = Math.floor(mesh.count*(lane+.5)/lanes)
        const a = centre(index,.1), b = centre(index,.15)
        const offset = cross(a)
        offsets.push(offset)
        const travel = (b.x-a.x)*Math.sin(p.bearing)-(b.z-a.z)*Math.cos(p.bearing)
        if (Math.abs(Math.abs(offset)-.9)>.001 && Math.abs(Math.abs(offset)-2.7)>.001 ||
            Math.abs(travel-Math.sign(offset)*.05*p.carry)>.0001)
          throw Error([name,offset,travel,p.carry])
      }
      for(const lane of [-.9,.9])if(!offsets.some(d=>Math.abs(d-lane)<.001))
        throw Error(name+' missing walking lane '+lane)
    }
    kit.dispose()
    return {name,clearance}
  }
  window.ride = ({name,quality,sign,hz}) => {
    const {layout} = paths.find(p=>p.name===name)
    const kit = createPassage(layout,quality)
    scene.add(kit.group)
    const shots = []
    function view(s) {
      const p = layout.sample(s,sign*.9)
      camera.position.set(p.x,p.y+1.66,p.z)
      camera.lookAt(p.x+sign*Math.sin(p.bearing),p.y+1.66+sign*p.slope-.28,
        p.z-sign*Math.cos(p.bearing))
      renderer.render(scene,camera)
      shots.push(renderer.domElement.toDataURL().split(',')[1])
    }
    view(sign>0 ? .2 : layout.length-.2)
    for (const f of sign>0 ? layout.flights : layout.flights.toReversed()) {
      const start = f.s+(sign>0 ? 0 : f.run)
      view(start-sign*2.35)
      const ticks = Math.ceil(f.run/f.speed*15)
      const marks = [0,Math.round(ticks*.24),Math.round(ticks*.55),ticks-8]
      for (let i=0;i<=ticks*hz/15;i++) {
        const time = i/hz
        kit.update(time)
        if (marks.includes(i*15/hz)) view(start+sign*time*f.speed)
      }
      view(start+sign*(f.run+1))
    }
    kit.dispose()
    return shots
  }
  return paths.length
}"""


def capture(legacy, *, corridor=None):
    out = OUT/'metro-passage'
    out.mkdir(parents=True, exist_ok=True)
    city=legacy or ROOT/'web'/'city'
    with gzip.open(city/'metro.rc') as source:
        payload = json.load(source)
    with serve(ROOT/'web') as url, chromium() as client:
        page = client.new_page()
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
        page.route(url+'/', lambda route: route.fulfill(content_type='text/html', body=
                   '<script type="importmap">{"imports":{"three":"/vendor/build/three.module.js"}}</script>'))
        page.goto(url+'/')
        print(hardware(page), flush=True)
        # Eight-stop control: 18 public entrances plus two return decks.
        # Ten-stop baseline adds three western entrances. Do not silently
        # accept a missing entrance or fall back to testing a shorter city.
        count=8 if legacy else 10
        if corridor:
            assert not legacy
            count={'keilaniemi':11, 'aalto':12}[corridor]
        assert len(payload['stations'])==count
        paths={8:20,10:23,11:27,12:29}[count]
        assert page.evaluate(SETUP,payload)==paths
        west=['n4107592801-0'] if count>=10 else []
        if count>=11: west+=['n4107557023-0','n4107580282-0','n4107580278-0','n4107581091-0']
        if count>=12: west+=['n4050038154-0','n4104851062-0']
        for quality in ['light', 'high']:
            for name in west+['n2399857026-0','n1721173720-1','n12045265830-0','n733672112-0']:
                for sign in [1, -1]:
                    for hz in [15, 60]:
                        shots = page.evaluate('args=>ride(args)', dict(name=name, quality=quality, sign=sign, hz=hz))
                        for i, data in enumerate(shots):
                            path = out/f'{name}-{quality}-{sign}-{i}.png'
                            if hz == 15:
                                path.write_bytes(b64decode(data))
                            else:
                                assert path.read_bytes() == b64decode(data), path
                    print(name, quality, sign, len(shots), flush=True)
            for index in range(paths):
                print(quality, page.evaluate('args=>check(args)', dict(index=index, quality=quality)), flush=True)
        assert not errors, errors


if __name__ == '__main__':
    parser=ArgumentParser(description=__doc__)
    parser.add_argument('--legacy-city',type=Path,help='check an eight-stop archive instead of the ten-stop baseline')
    capture(parser.parse_args().legacy_city)
