"""Frozen High game frames at both step rates, including the Nihti site ends."""
from base64 import b64decode
from io import BytesIO

import numpy as np
from PIL import Image

from browser import ROOT, OUT, chromium, serve
from routebook import TAKE, SHOTS


def views():
    for key, distance in [('12-0', 2200), ('12-1', 5220), ('13-0', 37)]:
        yield key, [key, distance, 0, 0, 0, 0, 0, 65, 12], 'cab', None
    for name, eye, aim in [
        ('hut', [1445, 5.2, -917], [1456, 5, -915]),
        ('bin', [1474, 5, -919], [1463, 4.5, -915]),
        ('yard', [1485, 5, -1083], [1494, 4, -1078]),
    ]:
        fixed = dict(eye=dict(zip('xyz', eye)), aim=dict(zip('xyz', aim)))
        yield name, ['12-0', 2200, 0, 0, 0, 0, 0, 60, 12], None, fixed
    yield 'juno', SHOTS['juno'], None, None


# Keep the entire High optics pass, including its depth attachment. Reuse
# the same material set, shadow map, animated objects and resident tiles.
PROBE = """async ([name,args]) => {
  const {x,y,z}=await (""" + TAKE + """)(args)
  const T=await import('three'),s=ratikka.stage
  const {scene,display,optics}=s
  if(!optics.supported||s.city.quality!==2)throw Error('High optics required')
  const materials=new Set()
  scene.traverseVisible(o=>{
    if(o.material)for(const m of [o.material].flat())
      if(!m.transparent&&m.depthTest&&m.depthWrite&&m.depthFunc===T.LessEqualDepth)materials.add(m)
  })
  const auto=display.shadowMap.autoUpdate
  display.shadowMap.autoUpdate=false
  function draw(depth){
    for(const m of materials)m.depthFunc=depth
    optics.render(s.ctx,2)
    if(s.gl.getError()||s.gl.isContextLost())throw Error('WebGL draw failed')
    return display.domElement.toDataURL().split(',')[1]
  }
  try{
    draw(T.LessEqualDepth)
    const images=[draw(T.LessEqualDepth),draw(T.LessDepth),draw(T.LessEqualDepth)]
    // Nine positions 1 mm apart as in building_depth, keeping the sun and simulation still.
    if(name==='hut')for(let i=-4;i<=4;i++){
      s.camera.position.x=x+i*.001
      images.push(draw(T.LessEqualDepth))
    }
    return [[x,y,z],...images]
  }finally{
    s.camera.position.x=x
    for(const m of materials)m.depthFunc=T.LessEqualDepth
    display.shadowMap.autoUpdate=auto
  }
}"""


def measure():
    out = OUT/'nihti-depth'
    out.mkdir(exist_ok=True, parents=True)
    with serve(ROOT/'web') as url, chromium() as client:
        page = client.new_page(viewport=dict(width=880, height=510))
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.goto(url+'/?qa')
        page.wait_for_function('window.__ratikkaSmoke?.startsWith("PASS")', timeout=100000)
        for name, shot, view, fixed in views():
            positions = []
            for hz in (15, 60):
                pos, *images = page.evaluate(PROBE, [name, [shot, 'clear', 'summer', view, 2, hz, fixed]])
                positions.append(pos)
                normal, strict, repeat, *motion = [np.asarray(Image.open(BytesIO(b64decode(data)))
                                          .convert('RGB'), dtype=np.int16) for data in images]
                assert not errors, errors
                if motion:
                    # Stay inside the end panel to exclude silhouette motion.
                    patch = np.stack([frame[200:310, 420:525] for frame in motion])
                    changed = np.max(np.abs(np.diff(patch, axis=0)), axis=3) > 32
                    print('hut motion', hz, changed.sum(axis=(1, 2)).tolist(), flush=True)
                stable = np.all(normal == repeat, axis=2)
                mask = np.max(np.abs(normal - strict), axis=2) >= 4
                mask &= stable
                print(name, hz, pos, int(mask.sum()), 'unstable', int((~stable).sum()), flush=True)
                (out/f'{name}-{hz}.png').write_bytes(b64decode(images[0]))
                normal[mask] = (255, 0, 170)
                Image.fromarray(normal.astype(np.uint8)).save(out/f'{name}-{hz}-ties.png')
            assert positions[0] == positions[1], positions


if __name__ == '__main__':
    measure()
