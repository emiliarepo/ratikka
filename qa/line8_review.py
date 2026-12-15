"""Headless street replay. Run with .venv/bin/python qa/line8_review.py."""
import base64
from itertools import combinations

from shapely import Polygon, union_all
from browser import ROOT, OUT, chromium, serve

# Monday and Saturday service seconds. Each replay starts on foot.
CASES = {
    'pass': ('8-0', 0, 507250, 20),
    'yard': ('8-1', 14, 500800, 24),
    'arabia': ('8-1', 0, 39794, 20),
    'six-in': ('8-1', 0, 500295, 20),
    'six-out': ('8-0', 14, 514155, 20),
    'station': ('12-0', 0, 39980, 20),
    'return': ('12-1', 10, 39635, 25),
}

SETUP = """async () => {
  const a=window.ratikka,s=a.stage,g=s.game,r=g.routes
  a.loading=true
  Object.assign(a.settings,{quality:0,shadows:false,optics:false,resolution:1})
  s.resize()
  const {valmetSections,valmetSpec,sectionPoint}=await import('/valmet/spec.js')
  const {x34Sections,x34Spec}=await import('/x34/spec.js')
  const {bodySections}=await import('/core/duties.js')
  const {lengths}=await import('/interior/layout.js')
  const {cameraInCar}=await import('/view/fleet.js')
  const {stopPoint}=await import('/core/session.js')
  const {Route}=await import('/core/route.js')
  const raw=await new Response((await fetch('/city/paths.rc')).body.pipeThrough(new DecompressionStream('gzip'))).json()
  function car({uid,key,s,speed,stock='x54',flip},route=r[key]){
    const spec={valmet:valmetSpec,x34:x34Spec,x54:{lengths,width:2.45}}[stock]
    const parts=stock==='valmet'?valmetSections(route,s):stock==='x34'?x34Sections(route,s):bodySections(route,s,lengths,flip)
    const boxes=parts.map((p,i)=>[[1,1],[1,-1],[-1,-1],[-1,1]].map(([u,v])=>{
      const {x,z}=sectionPoint(p,u*spec.width/2,v*spec.lengths[i]/2)
      return [x,z]
    }))
    return {uid,key,s,speed,stock,boxes}
  }
  let base
  window.begin=async ([key,index,time])=>{
    g.roads.begin()
    await s.prepare({mode:'walk',key,index,time})
    base=stopPoint(r[key],index)
  }
  window.near=()=>g.traffic.filter(e=>{
    const p=r[e.key].pose(e.s)
    return Math.hypot(p.x-base.x,p.z-base.z)<150
  }).map(e=>car(e))
  window.staticTail=()=>[['8-0',47],['8-1',5931]].map(([key,i])=>{
    const route=new Route(key,raw.routes[key]),[x,,z]=raw.routes[key].points[i]
    return car({key,s:route.nearest(x,z).s,stock:'valmet',uid:'camera'},route)
  })
  window.scan=([hz,n])=>{
    const rows=[near()]
    for(let i=0;i<n;i++){g.advance(1/hz);rows.push(near())}
    return rows
  }
  // Project the visible section meshes at the closest sampled body pose.
  // Convex hulls include fittings, and fill the space between them.
  window.meshes=ids=>{
    s.frame(0,{})
    return ids.map(id=>{
      const {train}=s.fleet.visible.find(v=>v.entry.uid===id)
      train.group.updateMatrixWorld(true)
      return train.sections.map(({group})=>{
        const pts=[],v=s.camera.position.clone()
        group.traverseVisible(o=>{
          if(!o.isMesh)return
          if(o.isInstancedMesh||o.isSkinnedMesh)throw Error('Unsupported body mesh')
          const pos=o.geometry.attributes.position
          for(let i=0;i<pos.count;i++){
            v.fromBufferAttribute(pos,i).applyMatrix4(o.matrixWorld)
            pts.push([v.x,v.z])
          }
        })
        pts.sort(([a,b],[c,d])=>a-c||b-d)
        function chain(points){
          const hull=[]
          for(const [x,y] of points){
            while(hull.length>1){
              const [a,b]=hull.at(-2),[c,d]=hull.at(-1)
              if((c-a)*(y-b)>(d-b)*(x-a))break
              hull.pop()
            }
            hull.push([x,y])
          }
          return hull.slice(0,-1)
        }
        return chain(pts).concat(chain(pts.reverse()))
      })
    })
  }
  window.shot=([uids,view])=>{
    s.lens.free=null
    s.frame(0,{})
    const trains=uids.map(id=>s.fleet.visible.find(v=>v.entry.uid===id))
    const {pos:p,train}=trains[0]
    if(view==='street'||view==='platform'){
      const q=trains.at(-1).pos,u=(q.x+p.x)/2,v=(q.z+p.z)/2
      const x=view==='platform'?base.x:u-4*p.tz
      const z=view==='platform'?base.z:v+4*p.tx
      const y=view==='platform'?s.city.ground.surface(x,z).y+1.65:p.y+26
      s.lens.fly({x,y,z,yaw:Math.atan2(x-u,z-v),pitch:Math.atan2(p.y+1.5-y,Math.hypot(x-u,z-v)),fov:74})
    }else{
      cameraInCar(s.camera,train,view,{yaw:0,pitch:0},false,6)
      s.lens.fly()
    }
    s.frame(0,{})
    if(s.gl.getError()||s.city.failed.size)throw Error('WebGL or tile failure')
    return s.display.domElement.toDataURL().split(',')[1]
  }
}"""


def footprint(car):
    return union_all([Polygon(box) for box in car['boxes']])


def measure(pair):
    a, b = map(footprint, pair)
    return a.distance(b), a.intersection(b).area


def summary(pair):
    return [{k: v for k, v in car.items() if k != 'boxes'} for car in pair]


def review(page, output):
    page.evaluate(SETUP)
    page.evaluate('begin', ['8-0', 0, 46800])
    for camera in page.evaluate('staticTail()'):
        for other in page.evaluate('near()'):
            if other['key'] != '8-0':
                continue
            print('static', measure([camera, other]), summary([camera, other]), flush=True)
    for name, case in CASES.items():
        for hz in (15, 60):
            page.evaluate('begin', case[:3])
            rows = page.evaluate('scan', [hz, hz * case[3]])
            best = None
            for i, row in enumerate(rows):
                for pair in combinations(row, 2):
                    if case[0] not in [c['key'] for c in pair]:
                        continue
                    distance, area = measure(pair)
                    if best is None or (distance, -area) < best[:2]:
                        best = distance, -area, i, pair
            assert best, name
            distance, negative_area, i, pair = best
            print(name, hz, i, distance, -negative_area, summary(pair), flush=True)
            page.evaluate('begin', case[:3])
            assert page.evaluate('scan', [hz, i])[-1] == rows[i]
            ids = [c['uid'] for c in pair]
            hulls = page.evaluate('meshes', ids)
            print('mesh hulls', name, hz, measure([{'boxes': h} for h in hulls]), flush=True)
            for view in ('street', 'platform', 'cab', 'saloon', 'other'):
                shot = [ids[::-1], 'cab'] if view == 'other' else [ids, view]
                data = page.evaluate('shot', shot)
                (output / f'{name}-{hz}-{view}.png').write_bytes(base64.b64decode(data))


if __name__ == '__main__':
    output = OUT / 'line8'
    output.mkdir(parents=True, exist_ok=True)
    with serve(ROOT / 'web') as url, chromium() as client:
        page = client.new_page(viewport=dict(width=850, height=510))
        page.goto(url + '/?qa')
        page.wait_for_function('window.__ratikkaSmoke', timeout=150000)
        assert page.evaluate('window.__ratikkaSmoke').startswith('PASS')
        review(page, output)
