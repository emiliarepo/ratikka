"""Look for grass, bushes and snow banks on track beds under a roof, at every Metro and train station.

    .venv/bin/python -m qa.roofed_plants STAGE [names] [--web WEB]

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
  const T=await import('three'),{sow,CELL}=await import('./town/flora/blades.js'),{layBanks,railMap,CELL:SNOW}=await import('./life/winter/banks.js')
  const s=player.stage,c=s.city,route=lines[p.key],at=route.pose(p.s)
  await c.prepare({x:at.x,z:at.z,tx:at.tx??0,tz:at.tz??1},()=>{},true)
  const y=c.ground.surface(at.x,at.z,at.y).y
  player.game.startOnFoot(13*3600,{x:at.x,y,z:at.z,bearing:0,pitch:0})
  player.title=false;s.hold.end();s.frame(1/60,{})
  s.scene.updateMatrixWorld(true)
  const skip=/taivas|itämeri|aurinko|trees|grass|lumi|pilv|sade/i,solid=[]
  s.scene.traverseVisible(o=>{if(o.isMesh&&!o.isSkinnedMesh&&!skip.test(o.name)&&!skip.test(o.parent?.name??''))solid.push(o)})
  const ray=new T.Raycaster(),up=new T.Vector3(0,1,0),tileAt=(x,z)=>c.active.get(Math.floor(x/192)+'_'+Math.floor(z/192))?.tile
  const roofed=(x,y,z)=>{
    ray.set(new T.Vector3(x,y+1.6,z),up);ray.near=0;ray.far=14
    const near=solid.filter(o=>{o.geometry.boundingSphere??o.geometry.computeBoundingSphere();const q=o.geometry.boundingSphere;if(!q)return false
      const m=q.center.clone().applyMatrix4(o.matrixWorld);return o.isInstancedMesh||Math.hypot(m.x-x,m.z-z)<=q.radius*o.matrixWorld.getMaxScaleOnAxis()+1})
    return ray.intersectObjects(near,false).find(h=>h.distance>1)?.object??null
  }
  const wrong=[],seen=new Set(),walked=(x,z,y)=>c.ground.surface(x,z,y),cellsDone=new Map(),banks=new Map()
  const routes=c.paths?.routes??s.routes,rails=railMap(routes)
  let tufts=0,cut=0,spent=0,snow=0
  for(let d=-100;d<=100;d+=5){
    if(p.s+d<0||p.s+d>(route.length??Infinity))continue
    const a=route.pose(p.s+d),tile=tileAt(a.x,a.z)
    if(!tile)continue
    const i=Math.floor(a.x/CELL),k=Math.floor(a.z/CELL),id=i+'_'+k
    if(!seen.has(id)){
      seen.add(id)
      const home=tileAt((i+.5)*CELL,(k+.5)*CELL)
      if(home){
        const removed=c.terrain.removed(home),raw=sow(home,i,k,[],walked),t=performance.now(),now=sow(home,i,k,[],walked,removed)
        spent=Math.max(spent,performance.now()-t);cut+=raw.n-now.n;tufts+=now.n
        const roofs=new Map()
        for(let j=0;j<now.n;j+=5){
          const [x,y,z]=now.root.slice(4*j),q=Math.round(x/2)+'_'+Math.round(z/2)
          if(Math.abs(y-a.y)>2.5||Math.hypot(x-a.x,z-a.z)>9)continue
          if(!roofs.has(q))roofs.set(q,roofed(x,y,z))
          const roof=roofs.get(q)
          if(roof){wrong.push(['grass',+x.toFixed(1),+y.toFixed(2),+z.toFixed(1),roof.name||roof.parent?.name||roof.parent?.parent?.name||'?']);break}
        }
      }
    }
    const u=Math.floor(a.x/SNOW),v=Math.floor(a.z/SNOW),bank=u+'_'+v
    if(!banks.has(bank)){
      const home=tileAt((u+.5)*SNOW,(v+.5)*SNOW)
      banks.set(bank,home?layBanks(home,u,v,rails,(x,z,y)=>c.ground.levels.at(x,z,y)??c.ground.levels.secondary(x,z,y),c.terrain.removed(home)):[])
      snow+=banks.get(bank).length
      const under=banks.get(bank).filter(h=>Math.abs(h.y-a.y)<2.5&&Math.hypot(h.x-a.x,h.z-a.z)<9).filter((h,i)=>i%2===0).map(h=>[h,roofed(h.x,h.y,h.z)]).find(([,r])=>r)
      if(under){const [h,roof]=under;wrong.push(['snow',+h.x.toFixed(1),+h.y.toFixed(2),+h.z.toFixed(1),roof.name||roof.parent?.name||'?'])}
    }
  }
  const lost=[]
  for(const [key,{tile}] of c.active){
    const gone=c.terrain.removed(tile)
    for(const [x,y,z,high,kind] of tile.plants)if(Math.hypot(x-at.x,z-at.z)<170&&gone(x,y,z))lost.push([kind,high,x,y,z])
  }
  return {tufts,cut,snow,ms:+spent.toFixed(1),wrong,lost}
}"""


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument('stage', type=Path)
    parser.add_argument('names', nargs='*')
    parser.add_argument('--web', type=Path, default=ROOT/'web')
    args = parser.parse_args()
    faults, errors = 0, []
    with pinned_city(args.stage.resolve(), args.web.resolve()) as url, chromium() as browser:
        page = open_game(browser, url, errors, 960)
        page.evaluate(SETUP, 2)
        stops = page.evaluate(STOPS)
        print(len(stops), "stops", flush=True)
        for stop in stops:
            if args.names and not any(n in stop['name'] for n in args.names):
                continue
            try:
                found = page.evaluate(LOOK, stop)
            except Exception as e:
                print(stop['name'], 'FAILED', str(e)[:300], flush=True)
                faults += 1
                continue
            faults += len(found['wrong'])
            print(f"{stop['name']}: {found['tufts']} tufts, {found['cut']} gone with the ground, {found['snow']} heaps, {found['ms']} ms a cell"
                  + ''.join(f'\n  under a roof: {w}' for w in found['wrong'][:6]) + ''.join(f'\n  plant without ground: {w}' for w in found['lost'][:8]), flush=True)
    assert not errors, errors[:5]
    raise SystemExit(1 if faults else 0)


if __name__ == '__main__':
    main()
