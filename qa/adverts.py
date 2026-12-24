"""Stand in front of the advertising frames of Metro stations, and look along the platform.

    python -m qa.adverts STAGE --out DIR [--station ID,ID] [--each 2] [--phone]
    python -m qa.adverts STAGE --out DIR --stops 12-0:4,12-0:8

Every station gives a few frames of each height, close by and from an angle. The posters
come from the station's own mesh, so a frame that moves is found again. With --stops it looks
at the glass shelters of tram stops, by route and number of the stop, by day and by night.
A platform under 3.23 m has no poster case.
"""
import argparse
import json
from pathlib import Path

from qa.immersion import open_game
from qa.pictures import save
from qa.regional_selector import ROOT, chromium, pinned_city

VISIT = """async ([id,each])=>{
  const a=player,b=a.subway,s=a.stage,j=b.cityJourney,st=s.metro.stations.find(st=>st.id===id)
  if(b.world){j.leaveControl?.();b.world=undefined}
  const mid=[0,1,2].map(i=>st.platform.reduce((n,p)=>n+p[i],0)/st.platform.length)
  const index=j.routes[0].stations.findIndex(st=>st.id===id)
  j.start({mode:'walk',index,direction:0,time:43200})
  await b.preparePosition();b.occupy(false);await b.settle()
  a.loading=true
  const w=b.world,sleep=ms=>new Promise(done=>setTimeout(done,ms))
  let papers
  for(let i=0;i<200&&!papers;i++){
    w.render(s.display,0,false)
    // The nearest sheet, for a neighbour can be built already.
    // A poster at a tram stop has the same name, but no parts.
    s.scene.traverse(o=>{if(o.name==='adverts'&&o.children.length){
      const box=o.children[0].geometry;box.computeBoundingSphere()
      const c=box.boundingSphere.center.clone().applyMatrix4(o.matrixWorld)
      if(Math.hypot(c.x-mid[0],c.z-mid[2])<160)papers=o.children[0]
    }})
    await sleep(50)
  }
  if(!papers)throw Error('No adverts at '+st.fi)
  const p=papers.geometry.attributes.position,uv=papers.geometry.attributes.uv,frames=[]
  const at=i=>papers.localToWorld(papers.position.clone().fromBufferAttribute(p,i))
  // Four strips of card and then the poster.
  for(let i=16;i<p.count;i+=20){
    const [l,r,,t]=[0,1,2,3].map(k=>at(i+k)),c=l.clone().add(at(i+2)).multiplyScalar(.5)
    const right=r.clone().sub(l).normalize(),n={x:right.z*-1,z:right.x}
    frames.push({c,n,h:t.y-l.y,cell:[uv.getX(i),uv.getY(i)].map(n=>n.toFixed(2)).join()})
  }
  const take=async(x,y,z,tx,tz)=>{
    const pose={x,y,z,bearing:Math.atan2(tx-x,z-tz),pitch:0}
    for(let i=0;i<14;i++){Object.assign(j.person,pose);w.render(s.display,0,false);await sleep(15)}
    // The browser clears the canvas while the page sleeps.
    w.render(s.display,0,false)
    return s.display.domElement.toDataURL('image/jpeg',.9)
  }
  const shots=[]
  // The first and last frame of every height, each from the side where its text reads the right way.
  // A frame that was given from right to left then shows the back of its wall.
  const kinds=Map.groupBy(frames.keys(),i=>frames[i].h.toFixed(2))
  const few=[...kinds.values()].flatMap(all=>all.filter((_,i)=>i%Math.max(1,Math.ceil((all.length-1)/(each-1||1)))===0))
  for(const i of few){
    const {c,n}=frames[i]
    for(const [name,d,along] of [['near',2.1,0],['far',4.5,2.5]])
      shots.push([i+'-'+name,await take(c.x+n.x*d+n.z*along,c.y-1.6,c.z+n.z*d-n.x*along,c.x,c.z)])
  }
  return {name:st.fi,frames:frames.length,cells:frames.map(f=>f.cell),shots,error:s.display.getContext().getError(),
    sheet:[...new Set(frames.map(f=>f.cell))].length,textures:s.display.info.memory.textures}
}"""

STOP = """async ([key,index,hour])=>{
  const a=player,s=a.stage,g=a.game
  a.loading=true;a.playing=false
  Object.assign(a.settings,{season:'autumn',weather:'clear',resolution:1})
  const stop=g.routes[key].stops[index]
  await s.prepare({mode:'drive',key,time:hour*3600,s:stop.s,view:'exterior'})
  const sleep=ms=>new Promise(done=>setTimeout(done,ms)),shots=[],pose=g.routes[key].pose(stop.s)
  for(let i=0;i<30;i++){s.frame(1/60,{});await sleep(60)}
  const found=[]
  s.scene.traverse(o=>{if(o.name==='adverts'&&o.parent.name.startsWith('Pysäkki'))found.push(o)})
  const near=found.map(o=>{
    const p=o.geometry.attributes.position,at=i=>o.localToWorld(o.position.clone().fromBufferAttribute(p,i))
    const c=at(0).add(at(2)).multiplyScalar(.5),r=at(1).sub(at(0)).normalize()
    return {name:o.parent.name,c,n:[-r.z,r.x],r:[r.x,r.z],d:Math.hypot(c.x-pose.x,c.z-pose.z)}
  }).sort((a,b)=>a.d-b.d)[0]
  if(!near)throw Error('No shelter at '+stop.name)
  const {c,n,r}=near
  for(const [name,d,along,fov] of [['out',-3.2,.5,50],['in',2.6,.2,50],['street',-9,-4,50]]){
    const x=c.x-n[0]*d+r[0]*along,z=c.z-n[1]*d+r[1]*along,y=c.y+.35
    s.lens.fly({x,y,z,pitch:-.05,yaw:Math.atan2(x-c.x,z-c.z),fov})
    for(let i=0;i<4;i++){s.frame(1/60,{});await sleep(20)}
    s.frame(0,{})
    shots.push([name,s.display.domElement.toDataURL('image/jpeg',.9)])
  }
  return {name:near.name,shots,calls:s.display.info.render.calls,error:s.display.getContext().getError()}
}"""


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('stage', type=Path)
    parser.add_argument('--out', type=Path, default=ROOT/'.local/advert-views')
    parser.add_argument('--station', default='1000101,1000102,1000103,1000104,1000109')
    parser.add_argument('--each', type=int, default=2, help='Frames of every height')
    parser.add_argument('--phone', action='store_true')
    parser.add_argument('--stops', help='Tram stops, such as 12-0:3')
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    errors = []
    with pinned_city(args.stage.resolve(), ROOT/'web') as url, chromium() as browser:
        page = open_game(browser, url, errors, 1280, phone=args.phone)
        for stop in args.stops.split(',') if args.stops else ():
            key, index = stop.split(':')
            for hour in (13, 22):
                try:
                    result = page.evaluate(STOP, [key, int(index), hour])
                except Exception as error:
                    print('FAIL', stop, str(error)[:400], flush=True)
                    break
                for name, data in result.pop('shots'):
                    save(args.out/f'{key}-{index}-{hour}-{name}.jpg', data)
                print(json.dumps(result, ensure_ascii=False), flush=True)
        for station in () if args.stops else args.station.split(','):
            try:
                result = page.evaluate(VISIT, [station, args.each])
            except Exception as error:
                print('FAIL', station, str(error)[:400], flush=True)
                continue
            for name, data in result.pop('shots'):
                save(args.out/f"{result['name']}-{name}.jpg", data)
            print(json.dumps(result, ensure_ascii=False), flush=True)
    assert not errors, errors[:5]


if __name__ == '__main__':
    main()
