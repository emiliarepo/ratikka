"""Find potential depth conflicts in assembled regional Metro stations."""
from argparse import ArgumentParser
from collections import Counter
from pathlib import Path
from base64 import b64decode
import json

from qa.regional_selector import ROOT, chromium, pinned_city
from qa.regional_rooms import expose_player

SETUP = """async()=>{
  const {stage:s,subway:b}=player,w=b.network,j=w.journey
  const {stationFrame,platformFor}=await import('/stations/parts/platforms/frame.js')
  const T=await import('three'),display=s.display,gl=display.getContext()
  player.loading=true
  player.playing=true
  const {sceneOverlaps}=await import('/coplanar.mjs')
  const sites=new Map()
  for(const line of ['M1','M2']){
    const route=j.service.forLine(line)[0]
    route.stations.forEach((station,index)=>sites.set(station.fi,{line,index}))
  }
  window.inspectStation=async name=>{
    const route=sites.get(name)
    j.start({mode:'walk',...route,direction:0,time:36000})
    const station=j.station
    if(station.fi!==name)throw Error('wrong station '+station.fi)
    const {length,half,world}=stationFrame(platformFor(station,0))
    const [x,y,z]=world([length/2,0,0])
    await s.prepareEmergence({x,z,tx:1,tz:0})
    player.game.startOnFoot(j.clock,j.person)
    return (side,fraction)=>{
      const u=length*fraction,v=side*Math.max(1,half(u)-1.5)
      const [x,y,z]=world([u,0,v]),target=world([u+(fraction<.5?-1:1)*9,4.1,0])
      Object.assign(j.person,{x,y,z,bearing:Math.atan2(target[0]-x,z-target[2]),pitch:.24})
      w.render(display,0,true)
      const camera=s.camera,scene=s.scene
      if(!side){
        const bounds=new T.Box3()
        for(const x of [-4,length+4])for(const z of [-14,14])for(const h of [-2,9])
          bounds.expandByPoint(new T.Vector3(...world([x,h,z])))
        const hits=sceneOverlaps(scene,bounds,1e-4,mesh=>{
          for(let o=mesh;o;o=o.parent)if(/^M[123]00$/.test(o.name)||o.name==='Escalator treads')return false
          return true
        })
        function face({mesh,i,instance,material,p}){
          const names=[]
          for(let o=mesh;o;o=o.parent)if(o.name)names.push(o.name)
          return {names,mesh:mesh.id,instance,triangle:i,material:material.type,
            points:p.map(v=>v.toArray().map(x=>+x.toFixed(5)))}
        }
        return JSON.stringify(hits.map(pair=>pair.map(face)))
      }
      const materials=new Set()
      scene.traverseVisible(o=>{
        if(!o.isMesh)return
        for(const m of Array.isArray(o.material)?o.material:[o.material])
          if(m.depthWrite&&m.depthTest&&!m.transparent&&m.depthFunc===T.LessEqualDepth)materials.add(m)
      })
      const width=gl.drawingBufferWidth,height=gl.drawingBufferHeight
      function draw(depth){
        for(const m of materials)m.depthFunc=depth
        display.render(scene,camera)
        const pixels=new Uint8Array(width*height*4)
        gl.readPixels(0,0,width,height,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
        if(gl.isContextLost()||gl.getError()||s.city.failed.size)throw Error('render failed')
        return pixels
      }
      try{
        const a=draw(T.LessEqualDepth),b=draw(T.LessDepth),c=draw(T.LessEqualDepth)
        let ties=0,unstable=0
        for(let i=0;i<a.length;i+=4){
          if(a[i]!==c[i]||a[i+1]!==c[i+1]||a[i+2]!==c[i+2])unstable++
          else if(Math.max(Math.abs(a[i]-b[i]),Math.abs(a[i+1]-b[i+1]),Math.abs(a[i+2]-b[i+2]))>=4)ties++
        }
        return {ties,unstable,eye:camera.position.toArray(),image:gl.canvas.toDataURL('image/jpeg',.9).split(',')[1]}
      }finally{for(const m of materials)m.depthFunc=T.LessEqualDepth}
    }
  }
  return [...sites.keys()]
}"""


def signature(pair):
    return tuple(sorted((face['material'], tuple(sorted(map(tuple, face['points'])))) for face in pair))


def sweep(args):
    if args.baseline and (args.render or args.out.resolve() == args.baseline.resolve()):
        raise ValueError('Compare geometry in separate output directories')
    added = 0
    args.out.mkdir(parents=True, exist_ok=True)
    with pinned_city(args.stage.resolve(), args.web.resolve()) as url, chromium() as browser:
        page = browser.new_page(viewport=dict(width=960, height=540))
        page.route('**/coplanar.mjs', lambda route: route.fulfill(
            path=ROOT/'qa/coplanar.mjs', content_type='text/javascript'))
        expose_player(page)
        page.goto(url, wait_until='commit')
        page.wait_for_function('window.player?.subway?.network', timeout=120000)
        stations = page.evaluate(SETUP)
        if len(stations) != 30 or set(args.names) - set(stations):
            raise ValueError(f'Unexpected regional stations {stations}')
        for name in args.names or stations:
            probe = page.evaluate_handle('name=>inspectStation(name)', name)
            if not args.render:
                hits = json.loads(probe.evaluate('fn=>fn(0,.5)'))
                (args.out / (name+'.json')).write_text(json.dumps(hits))
                delta = []
                if args.baseline:
                    prior = json.loads((args.baseline / (name+'.json')).read_text())
                    remaining = Counter(map(signature, prior))
                    for pair in hits:
                        key = signature(pair)
                        if remaining[key]:
                            remaining[key] -= 1
                        else:
                            delta.append(pair)
                    (args.out / (name+'.new.json')).write_text(json.dumps(delta))
                    added += len(delta)
                print(name, len(hits), f'{len(delta)} new' if args.baseline else '', flush=True)
                probe.dispose()
                continue
            for side in (-1, 1):
                for f in (.15, .4, .6, .85):
                    row = probe.evaluate('(fn,p)=>fn(...p)', [side, f])
                    tag = f'{name}-{side}-{f}'
                    (args.out / (tag+'.jpg')).write_bytes(b64decode(row.pop('image')))
                    print(json.dumps(dict(tag=tag, **row), ensure_ascii=False), flush=True)
            probe.dispose()
    if added:
        raise SystemExit(f'{added} new overlapping triangle pairs require review')


if __name__ == '__main__':
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('stage', type=Path)
    parser.add_argument('names', nargs='*')
    parser.add_argument('--web', type=Path, default=ROOT/'web')
    parser.add_argument('--out', type=Path, default=ROOT/'.local/regional-depth')
    parser.add_argument('--baseline', type=Path, help='Fail on new pairs since an earlier geometry scan')
    parser.add_argument('--render', action='store_true', help='Verify depth sensitivity with fixed viewpoints')
    sweep(parser.parse_args())
