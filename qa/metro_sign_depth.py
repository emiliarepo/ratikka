"""Check western Metro signs against nearby opaque surfaces with SwiftShader.

After npm ci, run python qa/metro_sign_depth.py path/to/metro.rc (or unpacked
JSON). Platform halls and isolated access models are checked independently.
"""
import argparse
import gzip
import json
from pathlib import Path

from playwright.sync_api import sync_playwright

from browser import ROOT, serve
from stage import PAGE


PROBE = """async data => {
  const T = await import('three')
  const {createStations} = await import('/stations/parts/platforms/index.js')
  const {kaitaaAccess} = await import('/stations/metro/kaitaa/access.js')
  const {createFinnooWest} = await import('/stations/metro/finnoo/west.js')
  const renderer = new T.WebGLRenderer({alpha:true})
  const width = 256, height = 64
  renderer.setSize(width, height)
  const gl = renderer.getContext()
  const pixels = new Uint8Array(width * height * 4)
  const scene = new T.Scene()
  const results = []

  function coverage(camera, layer) {
    camera.layers.set(layer)
    renderer.render(scene, camera)
    gl.readPixels(0, 0, width, height, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
    if (gl.isContextLost() || gl.getError()) throw Error('WebGL readback failed')
    let count = 0
    for (let i=3; i<pixels.length; i+=4) if (pixels[i]) count++
    return count
  }

  function check(name, group, expected, gap=.0005) {
    scene.clear()
    scene.add(group)
    scene.updateMatrixWorld(true)
    const signs = []
    group.traverseVisible(mesh => {
      if (!mesh.isMesh) return
      const {map, transparent, depthWrite} = mesh.material
      // signPanels uses 1024-wide canvas atlases. Finnoo uses single planes.
      if (map?.isCanvasTexture && map.image.width === 1024) {
        mesh.layers.set(1)
        signs.push(mesh)
      } else if (transparent || !depthWrite) mesh.layers.disableAll()
    })
    let faces = 0
    for (const mesh of signs) {
      const {position} = mesh.geometry.attributes
      const index = mesh.geometry.index
      for (let i=0; i<index.count; i+=6) {
        const ids = Array.from({length:6}, (_,j)=>index.getX(i+j))
        if (new Set(ids).size !== 4) throw Error(name+' expected an indexed sign quad')
        const corners = ids.map(j=>new T.Vector3().fromBufferAttribute(position,j)
          .applyMatrix4(mesh.matrixWorld))
        const bounds = new T.Box3().setFromPoints(corners)
        const centre = bounds.getCenter(new T.Vector3())
        const size = bounds.getSize(new T.Vector3())
        const normal = new T.Triangle(...corners.slice(0,3)).getNormal(new T.Vector3())
        // Slice through the sign, inside the narrowest intended gap (1 mm
        // on Finnoo boxes). Crop 1% at each edge to exclude touching trim.
        const x = .49*Math.hypot(size.x,size.z), y = .49*size.y
        const camera = new T.OrthographicCamera(-x,x,y,-y,1-gap,1+gap)
        camera.position.copy(centre).add(normal)
        camera.lookAt(centre)
        const face = coverage(camera,1)
        const conflict = coverage(camera,0)
        // Widen the slice past the deepest recess (WC sign, 13 cm).
        // Double-sided batches can have either winding.
        camera.near = .85
        camera.far = 1.15
        camera.updateProjectionMatrix()
        const backing = coverage(camera,0)
        results.push({name,face:++faces,coverage:face/(width*height),conflict,backing:backing/(width*height)})
      }
    }
    if (faces !== expected) throw Error(name+' expected '+expected+' signs, found '+faces)
  }

  const counts = {'2000111':22,'2000110':24,'2000109':24,'2000108':32,'2000107':32}
  const stations = data.filter(s=>Object.hasOwn(counts,s.id))
  const halls = createStations(stations,'high')
  for (const [id,count] of Object.entries(counts)) {
    const room = halls.group.children.find(g=>g.userData.stationId===id)
    if (!room) throw Error('Missing platform '+id)
    // World-space platform vertices lose millimetres at float32 precision.
    check(room.name,room,count,.003)
  }
  for (const [id,build,count] of [['2000108',kaitaaAccess,5],['2000107',createFinnooWest,25]]) {
    const station = stations.find(s=>s.id===id)
    const access = build(station,'high')
    access.update(1)
    check(station.fi+' access',access.group,count)
  }
  return results
}"""


def measure(path):
    raw = path.read_bytes()
    data = json.loads(gzip.decompress(raw) if raw.startswith(b'\x1f\x8b') else raw)
    with serve(ROOT/'web') as url, sync_playwright() as pw:
        browser = pw.chromium.launch(channel='chromium', args=[
            '--use-angle=swiftshader', '--enable-unsafe-swiftshader'])
        page = browser.new_page()
        page.route(url+'/kit', lambda route: route.fulfill(content_type='text/html', body=PAGE))
        page.goto(url+'/kit')
        results = page.evaluate(PROBE, data['stations'])
        browser.close()
    failures = [r for r in results if r['coverage'] < .99 or r['conflict'] or r['backing'] < .1]
    print(f'{len(results)} signs checked, {len(failures)} failures')
    if failures:
        raise AssertionError(failures)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('metro', type=Path)
    measure(parser.parse_args().metro)
