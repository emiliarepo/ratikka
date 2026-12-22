"""Probe the largest exposed Tripla and Ateneum cross-draw examples in WebGL 2."""
import json
import subprocess

from browser import ROOT, chromium, serve

PROBE = """async ([site,h])=>{
  const T=await import('three'),mod=await import('/landmarks/'+site+'/index.js')
  const m=site==='tripla'?mod.createTripla():mod.createAteneum(),scene=new T.Scene()
  scene.add(m.group,new T.AmbientLight(0xffffff,2))
  m.update({night:.7})
  const r=new T.WebGLRenderer(),gl=r.getContext(),c=new T.PerspectiveCamera(35,1,.05,2000)
  r.setSize(256,256)
  const target=new T.Vector3(...h.point)
  c.position.copy(target).addScaledVector(new T.Vector3(...h.openNormals[0]),2)
  c.lookAt(target)
  const pixels=[]
  for(const order of [-1,1,-1]){
    m.group.children[h.faces[0][0]].renderOrder=order
    r.render(scene,c)
    const p=new Uint8Array(4)
    gl.readPixels(128,128,1,1,gl.RGBA,gl.UNSIGNED_BYTE,p)
    pixels.push([...p])
  }
  r.dispose()
  return pixels
}"""


def main():
    report = json.loads(subprocess.check_output(
        ['node', 'qa/overlaps.mjs', 'tripla', 'ateneum'], cwd=ROOT))
    results = {}
    with serve(ROOT / 'web') as base, chromium() as browser:
        page = browser.new_page()
        page.route('**/probe', lambda route: route.fulfill(content_type='text/html', body=(
            '<link rel="icon" href="data:,">'
            '<script type="importmap">{"imports":{"three":"/vendor/build/three.module.js","three/webgpu":"/vendor/build/three.webgpu.js","three/tsl":"/vendor/build/three.tsl.js"}}</script>')))
        page.goto(base + '/probe')
        for site, data in report['sites'].items():
            bucket = data['overlaps'].get('coincident/cross/same', {})
            hit = next((h for h in bucket.get('largest', []) if h['openNormals']), None)
            if hit is None:
                results[site] = None
                continue
            pixels = page.evaluate(PROBE, [site, hit])
            results[site] = dict(hit=hit, rgba=pixels, orderSensitive=pixels[0] != pixels[1] and pixels[0] == pixels[2])
    print(json.dumps(results, indent=2))


if __name__ == '__main__':
    main()
