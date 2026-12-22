"""Find visible depth ties with a frozen camera in cab and city scenes."""
import argparse
import base64
from io import BytesIO

import numpy as np
from PIL import Image
from scipy.ndimage import label

from browser import ROOT, OUT, chromium, serve, hardware
from building_depth import VIEWS
from stage import INIT, PAGE

# Probe more than the default heading. A tie can vanish from a single frame
# when the rasteriser rounds two nearly identical depth values differently.
CABS = {
    'valmet': [0, 0],
    'valmet-lever': [-.025, .01],
    'valmet-left': [-.15, .12],
    'x54': [0, 0],
    'artic': [0, 0],
    'sparakoff': [0, 0],
}
FLEET = {
    f'{stock}-{view}': [stock, view]
    for stock in ('M100', 'M200', 'M300', 'sm5', 'sm7', 'x34', 'x54', 'artic', 'valmet', 'sparakoff')
    for view in ('left', 'right', 'front', 'aisle')
}
CITY = {
    **VIEWS,
    'baltic-bridge': ([2874.32, 31.97, -596.63], [2967, 33, -585], 51),
    'baltic-quay': ([1838, 4.637, -1221], [1851, 4.1, -1245], 60),
    'kallio': ([186, 44, -1528], [189, 47, -1594], 54),
    'koirasaarentie-west': ([3827.19, 6.64, 77.46], [3844.14, 6, 59.86], 64),
    'koirasaarentie-east': ([3859.17, 7.08, 78.50], [3844.14, 6, 59.86], 60),
}

# Keep one camera, actual game meshes and the same lighting across all three
# draws. Only opaque, depth-writing materials change how equal depths resolve.
PROBE = """async ([name, view, look, vehicle]) => {
  const {T, display, eye} = r
  eye.near = .065
  let scene, car
  if (view) {
    scene = r.scene
    display.shadowMap.autoUpdate = true
    await capture([...view, 12, 'summer', 'clear'])
  } else {
    scene = new T.Scene()
    eye.fov = 66
    eye.updateProjectionMatrix()
    if (name === 'control') {
      // The left stack shares its plane. The right pair is separated by 1 cm.
      eye.position.set(0,0,0)
      eye.quaternion.identity()
      for (const x of [-.5,.5]) for (const i of [0,1]) {
        const panel = new T.Mesh(new T.PlaneGeometry(.4,.4),
          new T.MeshBasicMaterial({color:i ? 0x00ff00 : 0xff0000}))
        panel.position.set(x,0,-1 - (x>0 ? i*.01 : 0))
        panel.renderOrder = i
        scene.add(panel)
      }
    } else {
      const {cameraInCar} = await import('./scene/fleet.js')
      const [stock, angle] = vehicle ?? [name]
      if (stock.startsWith('M')) {
        car = (await import('./vehicles/m300/index.js')).createMetroTrain({stock})
        car.update({pose:s=>({x:0,y:0,z:-s,tx:0,tz:-1})},0)
      } else if (stock === 'sm5' || stock === 'sm7') {
        const {centres} = (await import('./vehicles/train-type.js')).trains[stock]
        car = (await import('./vehicles/commuter/service.js')).runningTrain({
          number:36,line:'I',destination:'Lentoasema',detail:'high'
        }, stock)
        car.sections.forEach(({group},i)=>group.position.z=centres[i])
        car.inside(angle === 'aisle')
      } else if (stock === 'x34') car = (await import('./vehicles/x34/index.js')).createX34()
      else car = stock.startsWith('valmet') ? (await import('./vehicles/valmet/index.js')).createValmet()
          : stock === 'sparakoff' ? (await import('./vehicles/sparakoff/index.js')).createTram()
          : (await import('./vehicles/artic/index.js')).createTram({variant:stock === 'artic' ? 'Artic' : 'X54'})
      scene.add(car.group, new T.HemisphereLight(0xffffff,0xdddddd,2.4))
      car.group.updateMatrixWorld(true)
      if (!vehicle) cameraInCar(eye,car,'cab',{pitch:look[0],yaw:look[1]})
      else {
        const front = new T.Box3().setFromObject(car.group,true).min.z
        if (angle === 'front') {
          eye.position.set(.35,1.9,front-3.5)
          eye.lookAt(0,2.3,front)
        } else if (angle === 'aisle') {
          eye.position.set(0,2,front+4)
          eye.lookAt(.45,1.65,front+9)
        } else {
          const side = angle === 'left' ? -1 : 1
          const target = stock.startsWith('M') ? front/2 : front+1.3
          eye.position.set(side*3.1,2.4,target+3.7)
          eye.lookAt(side*1.5,2.3,target)
        }
      }
    }
  }
  display.shadowMap.autoUpdate = false
  const materials = new Set()
  scene.traverseVisible(o => {
    if (!o.material) return
    for (const m of [o.material].flat())
      if (!m.transparent && m.depthTest && m.depthWrite && m.depthFunc === T.LessEqualDepth)
        materials.add(m)
  })
  // Building surfaces copy this value in onBeforeRender.
  const plaster = view && r.city.buildings?.plaster
  if (plaster && plaster.depthFunc === T.LessEqualDepth) materials.add(plaster)
  function draw() {
    display.render(scene,eye)
    const gl = display.getContext()
    if (gl.isContextLost() || gl.getError()) throw Error('WebGL draw failed')
    return display.domElement.toDataURL().split(',')[1]
  }
  try {
    const normal = draw()
    for (const m of materials) m.depthFunc = T.LessDepth
    const strict = draw()
    for (const m of materials) m.depthFunc = T.LessEqualDepth
    return [normal, strict, draw()]
  } finally {
    for (const m of materials) m.depthFunc = T.LessEqualDepth
    display.shadowMap.autoUpdate = true
    car?.dispose()
  }
}"""


def measure(names, limit=None, cluster_limit=None):
    failures = []
    out = OUT/'depth-ties'
    out.mkdir(exist_ok=True, parents=True)
    with serve(ROOT/'web') as url, chromium() as browser:
        page = browser.new_page(viewport={'width': 880, 'height': 510})
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.route(url+'/kit', lambda route: route.fulfill(body=PAGE, content_type='text/html'))
        page.goto(url+'/kit')
        print(hardware(page), flush=True)
        if any(name in CITY for name in names):
            page.evaluate(INIT.replace('antialias:true', 'antialias:true,logarithmicDepthBuffer:true'))
        else:
            page.evaluate("""async()=>{
              const T=await import('three')
              const display=new T.WebGLRenderer({antialias:true,logarithmicDepthBuffer:true,preserveDrawingBuffer:true})
              display.setSize(innerWidth,innerHeight)
              display.toneMapping=T.NeutralToneMapping
              window.r={T,display,eye:new T.PerspectiveCamera(54,innerWidth/innerHeight,.065,8000)}
            }""")
        assert page.evaluate('r.display.capabilities.logarithmicDepthBuffer')
        for name in ['control', *names]:
            images = page.evaluate(PROBE, [name, CITY.get(name), CABS.get(name), FLEET.get(name)])
            normal, strict, repeat = [np.asarray(Image.open(BytesIO(base64.b64decode(data)))
                                      .convert('RGB'), dtype=np.int16) for data in images]
            assert not errors, errors
            assert np.array_equal(normal, repeat), f'{name} changed with depth state restored'
            mask = np.max(np.abs(normal - strict), axis=2) >= 4
            if name == 'control':
                mid = mask.shape[1]//2
                assert mask[:, :mid].sum() > 1000 and not mask[:, mid:].any(), 'depth control failed'
                continue
            components, count = label(mask, np.ones((3, 3)))
            largest = int(np.bincount(components.ravel())[1:].max()) if count else 0
            print(name, int(mask.sum()), 'pixels affected, largest cluster', largest, flush=True)
            (out/(name+'-normal.png')).write_bytes(base64.b64decode(images[0]))
            if limit is not None and mask.sum() > limit:
                failures.append((name, 'pixels', int(mask.sum()), limit))
            if cluster_limit is not None and largest > cluster_limit:
                failures.append((name, 'cluster', largest, cluster_limit))
            normal[mask] = (255, 0, 170)
            Image.fromarray(normal.astype(np.uint8)).save(out/(name+'.png'))

    if failures:
        raise AssertionError(f'Depth changes exceeding limits: {failures}')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    choices = [*CABS, *CITY, *FLEET]
    parser.add_argument('--fleet', action='store_true', help='check all rolling stock from four angles')
    parser.add_argument('--limit', type=int, help='fail above this many depth-sensitive pixels per view')
    parser.add_argument('views', nargs='*', metavar='VIEW', help=', '.join(choices))
    parser.add_argument('--cluster-limit', type=int, help='fail above this many touching pixels in a single patch')
    args = parser.parse_args()
    for view in args.views:
        if view not in choices:
            parser.error('unknown view '+view)
    measure(args.views or (FLEET if args.fleet else choices), args.limit, args.cluster_limit)
