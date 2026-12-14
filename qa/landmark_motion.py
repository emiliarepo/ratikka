"""Sample a 0.4 second pan at 60 Hz and every fourth frame at 15 Hz."""
import argparse
import base64
from io import BytesIO

import numpy as np
from PIL import Image

from browser import ROOT, OUT, chromium, serve, hardware
from building_depth import VIEWS
from stage import CAMERAS, INIT, PAGE

MODELS = {
    'asema': CAMERAS['asema'][:3],
    'teatteri': CAMERAS['teatteri'][:3],
    'stage-roof': ([-65, 53, -265], [-115, 25, -266], 42),
    'stage-wall': ([-93, 21, -274], [-104.5, 19.2, -277.2], 23),
    'redi': VIEWS['redi'],
    'redi-west': ([1733, 5, -1941], [1717, 6, -1959], 59),
    'redi-roof': ([1716, 117, -1862], [1754, 91, -1880], 38),
    'valmet': None,
    'valmet-step': ([.22, 2.45, -5.35], [1, .4, -5.35], 56),
    'valmet-joint': ([0, 2.43, -4.37], [0, .91, -3.48], 50),
    '12-0': None, '12-1': None,
}

SETUP = """async ([name, view]) => {
  const {eye, display, routes, T} = r
  let scene = r.scene
  eye.near = .065
  if (name.startsWith('12-')) {
    const route = routes[name]
    const stop = name === '12-0' ? route.stops[0] : route.stops.at(-1)
    const p = route.pose(stop.s + (name === '12-0' ? 32 : -32))
    view = [[p.x,p.y+2,p.z],[-197,32,-132],32]
  }
  display.shadowMap.autoUpdate = true
  window.car?.dispose()
  window.car = null
  if (name.startsWith('valmet')) {
    scene = new T.Scene()
    const {cameraInCar} = await import('./view/fleet.js')
    const car = window.car = (await import('./valmet/index.js')).createValmet()
    scene.add(car.group, new T.HemisphereLight(0xffffff,0xdddddd,2.4))
    car.group.updateMatrixWorld(true)
    eye.fov = view ? view[2] : 66
    eye.updateProjectionMatrix()
    if (view) {
      eye.position.set(...view[0])
      eye.lookAt(...view[1])
    } else cameraInCar(eye,car,'cab',{pitch:-.15,yaw:.12})
  } else await capture([...view,12,'summer','clear'])
  display.shadowMap.autoUpdate = false
  const materials = new Set()
  scene.traverseVisible(o => {
    if (o.material) for (const m of [o.material].flat())
      if (!m.transparent && m.depthTest && m.depthWrite && m.depthFunc === T.LessEqualDepth)
        materials.add(m)
  })
  const heading = eye.quaternion.clone()
  window.frame = i => {
    eye.quaternion.copy(heading)
    eye.rotateY((i-12)*.0004)
    function draw(depth) {
      for (const m of materials) m.depthFunc = depth
      display.render(scene,eye)
      if (display.getContext().getError()) throw Error('WebGL draw failed')
      return display.domElement.toDataURL().split(',')[1]
    }
    const strict = draw(T.LessDepth)
    return [draw(T.LessEqualDepth),strict]
  }
  return view
}"""


def measure():
    parser = argparse.ArgumentParser()
    parser.add_argument('--models', action='store_true')
    parser.add_argument('--label', default='')
    args = parser.parse_args()
    out = OUT/'landmark-motion'/args.label
    out.mkdir(exist_ok=True, parents=True)
    with serve(ROOT/'web') as url, chromium() as browser:
        page = browser.new_page(viewport={'width': 880, 'height': 510})
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
        page.route(url+'/kit', lambda route: route.fulfill(body=PAGE, content_type='text/html'))
        page.goto(url+'/kit')
        print(hardware(page))
        page.evaluate(INIT.replace('antialias:true', 'antialias:true,logarithmicDepthBuffer:true'))
        views = MODELS if args.models else {k: VIEWS.get(k) for k in ('clock','12-0','12-1','cathedral','square')}
        for name, view in views.items():
            print(name, page.evaluate(SETUP, [name, view]), flush=True)
            frames, ties = [], []
            for i in range(25):
                images = [base64.b64decode(data) for data in page.evaluate('i=>frame(i)', i)]
                normal, strict = [np.asarray(Image.open(BytesIO(data)).convert('RGB'), dtype=np.int16)
                                  for data in images]
                (out/f'{name}-{i:02}.png').write_bytes(images[0])
                mask = np.max(np.abs(normal - strict), axis=2) >= 4
                if i == 12:
                    Image.fromarray(mask.astype(np.uint8)*255).save(out/f'{name}-ties.png')
                frames.append(normal)
                ties.append(mask.sum())
                assert not errors, errors
            for hz, step in [(15, 4), (60, 1)]:
                samples = frames[::step]
                changes = [np.sum(np.max(np.abs(a-b), axis=2)>32) for a,b in zip(samples,samples[1:])]
                print(hz, 'Hz mean tied pixels', round(np.mean(ties[::step]),1),
                      'mean moving pixels', round(np.mean(changes),1), flush=True)


if __name__ == '__main__':
    measure()
