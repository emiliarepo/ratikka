"""Look for visible depth ties along both sides of every installed station."""
from base64 import b64decode
from io import BytesIO
import argparse
import gzip
import json

import numpy as np
from PIL import Image

from browser import ROOT, OUT, chromium, hardware, serve
from stage import PAGE


PROBE = """async ([stations,quality])=>{
  const T=await import('three')
  const {createStations}=await import('/stations/parts/platforms/index.js')
  const {stationFrame,platformFor}=await import('/stations/parts/platforms/frame.js')
  const {createKalasatama}=await import('/stations/metro/kalasatama/index.js')
  const {createKulosaari}=await import('/stations/metro/kulosaari/index.js')
  const renderer=new T.WebGLRenderer({antialias:true,logarithmicDepthBuffer:true,preserveDrawingBuffer:true})
  renderer.toneMapping=T.NeutralToneMapping
  renderer.setSize(960,540)
  renderer.setClearColor(0x101217)
  document.body.replaceChildren(renderer.domElement)
  const camera=new T.PerspectiveCamera(60,16/9,.065,8000)
  const halls=createStations(stations,quality)
  // The tiled floor and the island roof each cover the entire hall.
  // A second horizontal face there can flicker even between camera samples.
  for(const room of halls.group.children){
    const station=stations.find(s=>s.fi===room.name)
    const floor=station.platform[0][1]
    const levels=[Math.fround(floor)]
    if(['1000118','1000119'].includes(station.id))levels.push(Math.fround(floor+5.8))
    for(const {geometry,material} of room.children){
      if(material.map)continue
      const {position}=geometry.attributes,indices=geometry.index.array
      for(let j=0;j<indices.length;j+=3){
        const y=position.getY(indices[j])
        if(levels.includes(y)&&position.getY(indices[j+1])===y&&position.getY(indices[j+2])===y)
          throw Error(room.name+' duplicate horizontal surface at '+y)
      }
    }
  }
  const scene=new T.Scene()
  scene.add(halls.group)
  for(const s of stations){
    if(s.platforms)scene.add(createKalasatama(quality).group)
    if(s.id==='1000108')scene.add(createKulosaari(s,quality).group)
  }
  const opaque=new Set()
  scene.traverse(o=>{
    if(o.isMesh&&!o.material.transparent && o.material.depthWrite && o.material.depthFunc===T.LessEqualDepth)
      opaque.add(o.material)
  })
  function draw(depth){
    for(const material of opaque)material.depthFunc=depth
    renderer.render(scene,camera)
    const gl=renderer.getContext()
    if(gl.isContextLost() || gl.getError())throw Error('WebGL draw failed')
    return renderer.domElement.toDataURL().split(',')[1]
  }
  return ([i,side,view,hz,time=1])=>{
    const station=platformFor(stations[i],side===1?0:1)
    const {world,length,half}=stationFrame(station)
    const wide=half(length/2)>9
    camera.fov=view==='name'?35:60
    camera.updateProjectionMatrix()
    for(let frame=0;frame<=Math.round(hz*time);frame++){
      const dz=wide?5.3:1.55
      const x=side>0?length*.6:length*.4
      const foot=x+side*(frame/hz-1)*1.5
      const y=view==='soffit'?3.55:1.6
      camera.position.set(...world([foot,1.63,side*(half(foot)-dz)]))
      if(view==='oblique')camera.lookAt(...world([foot+side*9,3.8,0]))
      else if(view==='name')camera.lookAt(...world([foot+side*7,2.68,side*(half(foot)+4.64)]))
      else camera.lookAt(...world([foot+side*(view==='soffit'?5:15),y,side*(half(foot)-dz-(view==='soffit'?2:0))]))
    }
    halls.update(camera.position)
    return [draw(T.LessEqualDepth),draw(T.LessDepth),draw(T.LessEqualDepth)]
  }
}"""


def measure(out, only, moving, oblique, limit):
    failures = []
    out.mkdir(exist_ok=True, parents=True)
    data = json.loads(gzip.decompress((ROOT/'web/city/metro.rc').read_bytes()))
    with serve(ROOT/'web') as url, chromium() as client:
        for quality in ('light', 'high'):
            page = client.new_page(viewport=dict(width=960, height=540))
            page.route(url+'/kit', lambda route: route.fulfill(content_type='text/html', body=PAGE))
            page.goto(url+'/kit')
            print(hardware(page)['renderer'], flush=True)
            probe = page.evaluate_handle(PROBE, [data['stations'], quality])
            for i, station in enumerate(data['stations']):
                name = station['fi']
                if only and name not in only:
                    continue
                counts = []
                for side in (-1, 1):
                    poses = [('aisle', 15), ('soffit', 15), ('name', 15)]
                    if oblique:
                        poses.append(('oblique', 15))
                    if moving:
                        poses.extend(('aisle', f) for f in range(15))
                    for view, frame in poses:
                        tag = f'{name}-{quality}-{side}-{view}-{frame:02d}'
                        for hz in (15, 60):
                            images = probe.evaluate('(fn, args)=>fn(args)', [i, side, view, hz, frame/15])
                            normal, strict, repeat = [np.asarray(Image.open(BytesIO(b64decode(x)))
                                                                 .convert('RGB'), dtype=np.int16) for x in images]
                            assert np.array_equal(normal, repeat), tag
                            if hz == 15:
                                original = normal
                                mask = np.max(np.abs(normal - strict), axis=2) >= 4
                                counts.append(int(mask.sum()))
                                if limit is not None and counts[-1] > limit:
                                    failures.append((tag, counts[-1]))
                                (out/f'{tag}.png').write_bytes(b64decode(images[0]))
                                overlay = normal.copy()
                                overlay[mask] = (255, 0, 170)
                                Image.fromarray(overlay.astype(np.uint8)).save(out/f'{tag}-ties.png')
                            else:
                                assert np.array_equal(original, normal), tag
                print(name, quality, counts, sum(counts), flush=True)
            page.close()
    if failures:
        raise AssertionError(f'Depth changes above {limit} pixels per view: {failures}')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--out', default=OUT/'station-depth', type=type(ROOT))
    parser.add_argument('station', nargs='*')
    parser.add_argument('--moving', action='store_true', help='also sample one second of platform walking')
    parser.add_argument('--oblique', action='store_true', help='also look across the aisle at the central beams')
    parser.add_argument('--limit', type=int, help='fail on any view with more depth-sensitive pixels')
    args = parser.parse_args()
    measure(args.out, args.station, args.moving, args.oblique, args.limit)
