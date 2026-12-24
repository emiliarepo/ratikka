"""Look for grass, bushes and snow banks on track beds under a roof, at every Metro and train station.

    .venv/bin/python -m qa.roofed_plants STAGE [names] [--web WEB] [--from N]

STAGE holds a prepared city and is only read. For each stop the ground beside its rails is asked every few metres:
does a lawn or a bank stand there, and is something built above it? Any such place fails the run. It also lists
plants of the map that stand where a station took the ground away.
"""
import argparse
from pathlib import Path

from .immersion import open_game
from .regional_selector import ROOT, chromium, pinned_city
from .ring_views import SETUP

STOPS = """()=>{
  const s=player.stage,out=new Map(),metro=player.subway.cityJourney.routes
  window.lines=Object.fromEntries([...Object.entries(s.routes).filter(([key])=>/^[A-Z]/.test(key)),...metro.map((r,i)=>['metro-'+i,r])])
  for(const [key,r] of Object.entries(lines))for(const [i,stop] of r.stops.entries()){
    const name=(r.stations?'Metro ':'')+(r.stations?.[i].fi??stop.name)
    if(!out.has(name))out.set(name,{name,key,s:stop.s})
  }
  return [...out.values()]
}"""

LOOK = """async p=>{
  const T=await import('three'),{sow,trackMap,CELL}=await import('./town/flora/blades.js'),{layBanks,railMap}=await import('./life/winter/banks.js')
  const s=player.stage,c=s.city,route=lines[p.key],at=route.pose(p.s)
  await c.prepare({x:at.x,z:at.z,tx:at.tx??0,tz:at.tz??1},()=>{},true)
  const y=c.ground.surface(at.x,at.z,at.y).y
  player.game.startOnFoot(13*3600,{x:at.x,y,z:at.z,bearing:0,pitch:0})
  player.title=false;s.hold.end();s.frame(1/60,{})
  s.scene.updateMatrixWorld(true)
  // Leaves are no roof.
  const skip=/taivas|itämeri|aurinko|trees|grass|lumi|pilv|sade/i,solid=[]
  s.scene.traverseVisible(o=>{if(o.isMesh&&!o.isSkinnedMesh&&![o.name,o.parent?.name,o.parent?.parent?.name].some(n=>n&&skip.test(n)))solid.push(o)})
  const ray=new T.Raycaster(),up=new T.Vector3(0,1,0),tileAt=(x,z)=>c.active.get(Math.floor(x/192)+'_'+Math.floor(z/192))?.tile
  // Every track near the stop, so that a place knows how far it is from the closest rails.
  const legs=[]
  for(const r of Object.values(lines))for(let i=0;i+1<(r.points?.length??0);i++){
    const [ax,,az]=r.points[i],[bx,,bz]=r.points[i+1]
    if(Math.hypot(ax-at.x,az-at.z)<250)legs.push([ax,az,bx,bz])
  }
  const offset=(x,z)=>Math.min(...legs.map(([a,b,c,d])=>{const u=c-a,v=d-b,t=Math.max(0,Math.min(1,((x-a)*u+(z-b)*v)/(u*u+v*v||1)));return Math.hypot(x-a-u*t,z-b-v*t)}))
  const roofed=(x,y,z)=>{
    ray.set(new T.Vector3(x,y+.05,z),up);ray.near=0;ray.far=14
    const near=solid.filter(o=>{o.geometry.boundingSphere??o.geometry.computeBoundingSphere();const q=o.geometry.boundingSphere;if(!q)return false
      const m=q.center.clone().applyMatrix4(o.matrixWorld);return o.isInstancedMesh||Math.hypot(m.x-x,m.z-z)<=q.radius*o.matrixWorld.getMaxScaleOnAxis()+1})
    const h=ray.intersectObjects(near,false)[0]
    // Below a platform or inside a wall nobody sees it.
    return h&&h.distance>1.6?{name:h.object.name||h.object.parent?.name||h.object.parent?.parent?.name||'?',high:+h.distance.toFixed(1),off:+offset(x,z).toFixed(1)}:null
  }
  const wrong=[],beside=[],seen=new Set(),walked=(x,z,y)=>c.ground.surface(x,z,y),cellsDone=new Map(),banks=new Map()
  const routes=c.paths?.routes??s.routes,rails=railMap(routes),tracks=trackMap(routes)
  let tufts=0,cut=0,spent=0,before=0,snow=0
  for(let d=-100;d<=100;d+=5){
    if(p.s+d<0||p.s+d>(route.length??Infinity))continue
    const a=route.pose(p.s+d),tile=tileAt(a.x,a.z)
    if(!tile)continue
    const i=Math.floor(a.x/CELL),k=Math.floor(a.z/CELL),id=i+'_'+k
    if(!seen.has(id)){
      seen.add(id)
      const home=tileAt((i+.5)*CELL,(k+.5)*CELL)
      if(home){
        const removed=c.terrain.removed(home),near=tracks(i,k),raw=sow(home,i,k,near,walked),now=sow(home,i,k,near,walked,removed)
        // The best of three, because another program may be busy.
        const cost=ask=>Math.min(...[0,1,2].map(()=>{const t=performance.now();sow(home,i,k,near,walked,ask);return performance.now()-t}))
        spent=Math.max(spent,cost(removed));before=Math.max(before,cost());cut+=raw.n-now.n;tufts+=now.n
        const roofs=new Map()
        for(let j=0;j<now.n;j+=5){
          const [x,y,z]=now.root.slice(4*j),q=Math.round(x/2)+'_'+Math.round(z/2)
          if(Math.abs(y-a.y)>2.5||Math.hypot(x-a.x,z-a.z)>9)continue
          if(!roofs.has(q))roofs.set(q,roofed(x,y,z))
          const roof=roofs.get(q)
          // Well below the rails it stands under a bridge, not on the bed.
          if(roof)(roof.off<2.2&&y-a.y>-1.5?wrong:beside).push(['grass',+x.toFixed(1),+y.toFixed(2),+z.toFixed(1),+(y-a.y).toFixed(2),roof])
        }
      }
    }
    if(!banks.has(tile)){
      banks.set(tile,layBanks(tile,rails,(x,z,y)=>c.ground.levels.at(x,z,y)??c.ground.levels.secondary(x,z,y),c.terrain.removed(tile)))
      snow+=banks.get(tile).length
    }
    const under=banks.get(tile).filter(h=>Math.abs(h.y-a.y)<2.5&&Math.hypot(h.x-a.x,h.z-a.z)<9).filter((h,i)=>i%2===0).map(h=>[h,roofed(h.x,h.y,h.z)]).find(([,r])=>r)
    if(under){const [h,roof]=under;(roof.off<2.2?wrong:beside).push(['snow',+h.x.toFixed(1),+h.y.toFixed(2),+h.z.toFixed(1),+(h.y-a.y).toFixed(2),roof])}
  }
  const lost=[]
  for(const [key,{tile}] of c.active){
    const gone=c.terrain.removed(tile)
    // Only the plants that the game keeps.
    let {plants}=tile
    for(const station of c.scenery)plants=station.plants?.({key,plants})??plants
    if(c.rata)plants=plants.filter(c.rata.keepPlant)
    for(const [x,y,z,high,kind] of plants)if(Math.hypot(x-at.x,z-at.z)<170&&gone(x,y,z))lost.push([kind,high,x,y,z])
  }
  return {tufts,cut,snow,ms:+spent.toFixed(1),before:+before.toFixed(1),wrong,beside,lost}
}"""


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('stage', type=Path)
    parser.add_argument('names', nargs='*')
    parser.add_argument('--web', type=Path, default=ROOT/'web')
    parser.add_argument('--from', dest='first', type=int, default=0, help='begin at this stop, to go on after a run that was stopped')
    args = parser.parse_args()
    faults, errors = 0, []
    with pinned_city(args.stage.resolve(), args.web.resolve()) as url, chromium() as browser:
        page = open_game(browser, url, errors, 960)
        page.evaluate(SETUP, 2)
        stops = page.evaluate(STOPS)
        print(len(stops), "stops", flush=True)
        for i, stop in enumerate(stops):
            if i < args.first or (args.names and not any(n in stop['name'] for n in args.names)):
                continue
            try:
                found = page.evaluate(LOOK, stop)
            except Exception as e:
                print(i, stop['name'], 'FAILED', str(e)[:300], flush=True)
                faults += 1
                continue
            faults += len(found['wrong'])
            print(f"{i} {stop['name']}: {found['tufts']} tufts, {found['cut']} gone with the ground, {found['snow']} heaps, {found['ms']} ms a cell ({found['before']} without the question), {len(found['wrong'])} on a roofed track, {len(found['beside'])} roofed beside it"
                  + ''.join(f'\n  on the track: {w}' for w in found['wrong'][:6]) + ''.join(f'\n  beside: {w}' for w in found['beside'][:40:7]) + ''.join(f'\n  plant without ground: {w}' for w in found['lost'][:8]), flush=True)
    assert not errors, errors[:5]
    raise SystemExit(1 if faults else 0)


if __name__ == '__main__':
    main()
