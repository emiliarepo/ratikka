"""Capture the same pictures at I and P stations on a pinned regional city.

Run .venv/bin/python -m qa.ring_views STAGE Malmi Puistola --out DIR [--web WEB].
Each station gets the cab on arrival, the platform both ways, an air view and the
platform at night. The tool floods the walkable station surfaces from the train
door, finds every way out, and shoots each one from the street and along the way.
These pictures do not test walking. Use the access checks for that.
"""
import argparse
import base64
import json
from pathlib import Path
from time import monotonic

from qa.immersion import graphics_step, open_game
from qa.regional_selector import ROOT, chromium, pinned_city

SETUP = """async quality=>{
  const a=player,s=a.stage,g=a.game
  a.loading=true;a.playing=false
  Object.assign(a.settings,{quality,season:'summer',weather:'clear',resolution:1,shadows:true,optics:true,reflections:true,reduced:true})
  s.resize()
  await s.prepare({mode:'drive',key:'I-0',index:0,time:46800,view:'cab'})
  window.shot=()=>{
    const gl=s.gl,r=s.display.info
    if(gl.getError()||s.city.failed.size)throw Error('Failed scene')
    return {calls:r.render.drawCalls,triangles:r.render.triangles,geometries:r.memory.geometries,textures:r.memory.textures,
      pixels:s.display.domElement.toDataURL('image/jpeg',.86).split(',')[1]}
  }
  const [run]=[g.table.next('I-0',0,28800)[0].run]
  return g.routes['I-0'].stops.map((t,i)=>({name:t.name,i,time:run.arrive[i]}))
}"""

CAB = """async ([i,hour])=>{
  const s=player.stage,g=player.game,stop=g.routes['I-0'].stops[i]
  s.lens.free=null
  await s.prepare({mode:'drive',key:'I-0',index:i,time:hour*3600,s:Math.max(stop.s-95,g.routes['I-0'].first),view:'cab'})
  for(let k=0;k<4;k++)s.frame(1/60,{})
  return shot()
}"""

# Breadth first over half-metre cells. A cell belongs to the station while the
# railway supplies its floor. It is a way out once plain ground takes over.
FLOOD = """async i=>{
  const s=player.stage,g=player.game,route=g.routes['I-0'],stop=route.stops[i],p=route.pose(stop.s)
  await s.city.prepare({x:p.x,z:p.z,tx:p.tx,tz:p.tz},()=>{},true)
  const ground=s.city.ground,side=stop.side
  const at=(r,k)=>[p.x-p.tz*r+p.tx*k,p.z+p.tx*r+p.tz*k]
  let first
  for(const r of [3.2,2.7,4])for(const k of [0,5,-5]){
    const [x,z]=at(side*r,k),hit=ground.surface(x,z,p.y+.55)
    if(!first&&hit.kind==='platform'&&!hit.blocked)first=[x,z,hit.y]
  }
  if(!first)return {pose:p,side,exits:[]}
  const bed=[]
  for(const k of ['I-0','P-0']){
    const r=g.routes[k],near=r.stops.find(t=>t.name===stop.name)
    if(near)for(let d=-190;d<190;d+=2)if(near.s+d>r.first&&near.s+d<r.last){const q=r.pose(near.s+d);bed.push([q.x,q.z])}
  }
  const step=.5,key=(x,z,y)=>Math.round(x/step)+','+Math.round(z/step)+','+Math.round(y/2)
  const cells=[{x:first[0],z:first[1],y:first[2],from:-1,n:0}],seen=new Set([key(...first)]),outs=[]
  for(let j=0;j<cells.length&&cells.length<90000;j++){
    const c=cells[j]
    for(const [u,w] of [[step,0],[-step,0],[0,step],[0,-step]]){
      const x=c.x+u,z=c.z+w,k=key(x,z,c.y)
      if(seen.has(k))continue
      seen.add(k)
      const own=ground.rata.surface(x,z,c.y),hit=own??ground.surface(x,z,c.y)
      if(!hit||hit.blocked||Math.abs(hit.y-c.y)>.55)continue
      if(!own&&hit.kind!=='platform'){outs.push({x:c.x,z:c.z,y:c.y,cell:j,n:c.n,kind:hit.kind,way:c.way,next:[x,hit.y,z]});continue}
      cells.push({x,z,y:hit.y,from:j,n:c.n+1,way:c.way||hit.kind!=='platform'})
    }
  }
  // Walk on over open ground. Track beds and lawns between rails lead nowhere.
  function outside({next}){
    const row=[{p:next,n:0}],known=new Set([key(next[0],next[2],next[1])])
    let best=null,far=0
    for(let j=0;j<row.length&&row.length<2600;j++){
      const {p:[x,y,z],n}=row[j],d=Math.hypot(x-next[0],z-next[2])
      if(d>far){far=d;best=row[j].p}
      if(d>13)return best
      for(const [u,w] of [[step,0],[-step,0],[0,step],[0,-step]]){
        const a=x+u,b=z+w,k=key(a,b,y)
        if(known.has(k))continue
        known.add(k)
        const hit=ground.surface(a,b,y)
        if(hit.blocked||Math.abs(hit.y-y)>.4||hit.kind==='water'||ground.rata.surface(a,b,y)||onTrack(a,b))continue
        row.push({p:[a,hit.y,b],n:n+1})
      }
    }
    return far>5?best:null
  }
  function onTrack(a,b){
    for(const [px,pz] of bed)if((a-px)**2+(b-pz)**2<7.5)return true
    return false
  }
  const exits=[]
  // Stepping off a platform edge onto soil is not a way out.
  for(const o of outs.filter(o=>o.way||!/ground|soil|grass|bed/.test(o.kind)).sort((a,b)=>a.n-b.n)){
    const near=exits.find(e=>Math.hypot(e.x-o.x,e.z-o.z)<16&&Math.abs(e.y-o.y)<3)
    if(near)continue
    const street=outside(o)
    if(!street)continue
    const path=[]
    for(let j=o.cell;j>=0;j=cells[j].from)path.push([cells[j].x,cells[j].y,cells[j].z])
    exits.push({...o,street,path:path.reverse()})
  }
  return {pose:p,side,start:first,cells:cells.length,exits:exits.map(({x,y,z,kind,street,path})=>({x,y,z,kind,street,path:path.filter((_,k)=>k%4===0||k===path.length-1)}))}
}"""

WALK = """async ([eye,aim,hour])=>{
  const s=player.stage,g=player.game,dx=aim[0]-eye[0],dz=aim[2]-eye[2],d=Math.hypot(dx,dz)||1
  s.lens.free=null
  await s.city.prepare({x:eye[0],z:eye[2],tx:dx/d,tz:dz/d},()=>{},true)
  let y=eye[1]
  if(eye[3]==='ground')y=s.city.ground.surface(eye[0],eye[2],y).y
  if(eye[3]==='air'){
    s.lens.fly({x:eye[0],y,z:eye[2],pitch:Math.atan2(aim[1]-y,d),yaw:Math.atan2(-dx,-dz),fov:55})
  }else g.startOnFoot(hour*3600,{x:eye[0],y,z:eye[2],bearing:Math.atan2(dx,-dz),pitch:Math.atan2(aim[1]-y-1.65,d)})
  s.lens.reset()
  g.clock=hour*3600
  for(let k=0;k<4;k++)s.frame(1/60,{})
  // The walking eye eases between floors. A lagging eye shows the outside of a passage.
  if(eye[3]!=='air'&&Math.abs(s.camera.position.y-g.walker.y-1.65)>.15)throw Error('Eye '+(s.camera.position.y-g.walker.y))
  return shot()
}"""


def ahead(path, i, metres):
    j = i
    while j < len(path)-1 and sum((a-b)**2 for a, b in zip(path[j], path[i])) < metres**2:
        j += 1
    return path[j]


def plan(site):
    """Yield name, eye, target and hour for one station."""
    p, side = site['pose'], site['side']
    x, y, z, tx, tz = (p[k] for k in ('x', 'y', 'z', 'tx', 'tz'))

    def at(r, h, s):
        return [x-tz*r+tx*s, y+h, z+tx*r+tz*s]
    r = side*3.1
    yield '2-ahead', at(r, .55, -45), at(r*1.35, 1.9, 40), 13
    yield '3-back', at(r, .55, 45), at(r*1.35, 1.9, -40), 13
    yield '4-air', at(side*48, 34, -62)+['air'], at(0, 0, 10), 13
    yield '5-night', at(r, .55, -30), at(r*1.35, 1.9, 40), 23.5
    for n, e in enumerate(site['exits'][:5]):
        path = e['path']
        yield f'6-exit{n}-street', e['street'], [e['x'], e['y']+1.7, e['z']], 13
        # The way in, seen from just inside the street, then half way up to the train.
        inward = path[::-1]
        for name, part in (('in', .06), ('way', .45)):
            i = int(part*(len(inward)-1))
            to = ahead(inward, i, 9)
            if to != inward[i]:
                yield f'6-exit{n}-{name}', inward[i], [to[0], to[1]+1.5, to[2]], 13


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('stage', type=Path)
    parser.add_argument('stations', nargs='*', help='Finnish names, all when empty')
    parser.add_argument('--web', type=Path, default=ROOT/'web')
    parser.add_argument('--out', type=Path, default=ROOT/'.local/ring-views')
    parser.add_argument('--quality', type=int, default=2)
    parser.add_argument('--phone', action='store_true', help='Portrait touch page at quality 0')
    parser.add_argument('--only', default='', help='Keep views whose name contains this text')
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    errors = []
    with pinned_city(args.stage.resolve(), args.web.resolve()) as url, chromium() as browser:
        page = open_game(browser, url, errors, 960, phone=args.phone, level=graphics_step(args.quality, args.phone))
        stops = {}
        for row in page.evaluate(SETUP, 0 if args.phone else args.quality):
            stops.setdefault(row['name'], row)
        wanted = [r for n, r in stops.items() if not args.stations or
                  any(n.lower() == w.lower() for w in args.stations)]
        assert wanted, f'No station among {sorted(stops)}'
        for row in wanted:
            def save(name, data):
                (args.out/f"{row['name']}-{name}.jpg").write_bytes(base64.b64decode(data.pop('pixels')))
                print(row['name'], name, json.dumps(data), flush=True)
            began = monotonic()
            site = page.evaluate(FLOOD, row['i'])
            print(row['name'], 'exits', json.dumps([[e['kind'], *(round(e[k], 1) for k in 'xyz')] for e in site['exits']]),
                  'cells', site.get('cells'), f'{monotonic()-began:.1f} s', flush=True)
            if args.only in '1-cab':
                save('1-cab', page.evaluate(CAB, [row['i'], 13]))
            for name, eye, aim, hour in plan(site):
                if args.only in name:
                    save(name, {**page.evaluate(WALK, [eye, aim, hour]), 'eye': eye, 'aim': aim})
            print(row['name'], f'{monotonic()-began:.1f} s', flush=True)
    assert not errors, errors[:5]


if __name__ == '__main__':
    main()
