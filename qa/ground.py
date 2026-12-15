"""Capture matched ground materials and passing views without GPU timers."""
import argparse
import base64
import json
from browser import ROOT, OUT, serve, chromium, hardware
from routebook import TAKE
from daylight import VIEWS as DAYLIGHT, fixed_camera

VIEWS = {
    'forest': DAYLIGHT['forest'],
    'square': ('12-0', 245, 29, 6, 1.65, 17, .3, 60, 13),
    'road': ('12-1', 1400, 35, 7, 1.65, 20, .5, 58, 13),
    'garden': ('12-1', 1400, 35, -48, 7, 16, 3, 62, 13),
    'concrete': ('12-0', 5318, 25, 4.35, 1.75, 11, .45, 58, 13),
    'tori': ('12-0', 40, 0, 0, 0, 0, 0, 58, 13),
    'dusk': ('12-0', 245, 29, 6, 1.65, 17, .3, 60, 22.5),
}

PASS = """([key,station,hz])=>{
  const s=ratikka.stage,r=s.routes[key],frames=[]
  for(let n=0;n<6;n++){
    const p=r.pose(station+n*6/hz,5),q=r.pose(station+n*6/hz+14,4)
    s.lens.fly({...p,y:p.y+1.8,pitch:-.23,yaw:Math.atan2(p.x-q.x,p.z-q.z),fov:64})
    s.frame(1/hz,{})
    if(s.gl.getError()||s.city.failed.size)throw Error(key)
    frames.push(document.querySelector('#world').toDataURL().split(',')[1])
  }
  return frames
}"""

COUNTS = """()=>{
  const s=ratikka.stage,{render,memory}=s.display.info
  const gl=s.gl
  const materials=[]
  for(const {program} of s.display.info.programs){
    const high=gl.getUniformLocation(program,'rcHigh')
    if(high && gl.getUniformLocation(program,'rlImage'))materials.push(gl.getUniform(program,high))
  }
  if(!materials.includes(s.city.quality===2))throw Error('Missing ground or rain shader for quality '+s.city.quality)
  let vertices=0,patches=0
  for(const row of s.city.active.values())row.field.traverse(m=>{
    if(m.isMesh){vertices+=m.geometry.attributes.position.count;patches++}
  })
  return {vertices,patches,calls:render.calls,triangles:render.triangles,textures:memory.textures}
}"""


def main(label, quick):
    out = OUT/'ground'/label
    out.mkdir(exist_ok=True, parents=True)
    with serve(ROOT/'web') as url, chromium() as client:
        for quality in ([2] if quick else [2, 0]):
            page = client.new_page(viewport=dict(width=960, height=600))
            errors = []
            page.on('pageerror', lambda e: errors.append(str(e)))
            page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
            page.add_init_script(f"localStorage.setItem('ratikka.v1.preferences',JSON.stringify({{quality:{quality}}}))")
            page.goto(url+'/?qa')
            page.wait_for_function('window.__ratikkaSmoke', timeout=90000)
            assert page.evaluate('window.__ratikkaSmoke').startswith('PASS'), errors
            assert not errors, errors[:3]
            print(hardware(page), flush=True)
            for name, shot in VIEWS.items():
                fixed = {'garden': dict(side=-48),
                         'tori': dict(eye=dict(x=-86,y=4.4,z=-148), aim=dict(x=-68,y=2.2,z=-128))}.get(name, fixed_camera(name))
                for weather, season in [('clear','summer'), ('rain','summer'), ('snow','winter')]:
                    for hz in ([15,60] if not quick and name in ('road','square') and season=='summer' else [60]):
                        key = f'{quality}-{name}-{weather}-{hz}'
                        try:
                            data = page.evaluate(TAKE, [shot,weather,season,None,quality,hz,fixed])
                        except Exception:
                            print(errors[:3])
                            raise
                        (out/f'{key}.png').write_bytes(base64.b64decode(data.pop('pixels')))
                        data.update(page.evaluate(COUNTS))
                        assert data['vertices'] and data['calls'] and data['textures'], data
                        (out/f'{key}.json').write_text(json.dumps(data))
                        print(key, data, flush=True)
                        if not quick and name in ('road','square') and season=='summer':
                            for n, frame in enumerate(page.evaluate(PASS, [*shot[:2],hz])):
                                (out/f'{key}-{n}.png').write_bytes(base64.b64decode(frame))
                        assert not errors, errors[:3]
            page.close()


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('label')
    parser.add_argument('--quick', action='store_true')
    main(**vars(parser.parse_args()))
