"""Stand in front of the advertising frames of Metro stations, and look along the platform.

    python -m qa.adverts STAGE --out DIR [--station ID,ID] [--each 3] [--phone]

Every station gives one picture of a whole platform and a few of single frames. The posters
come from the station's own mesh, so a frame that moves is found again.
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
    s.scene.traverse(o=>{if(o.name==='adverts'){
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
  const side=(f,k,d,along=0)=>[f.c.x+k*f.n.x*d+f.n.z*along,f.c.y-1.6,f.c.z+k*f.n.z*d-f.n.x*along]
  for(let i=0;i<frames.length;i+=Math.max(1,Math.ceil(frames.length/each))){
    const f=frames[i]
    for(const [name,d,along] of [['near',2.1,0],['far',6.5,3.5]]){
      // Behind the wall there is little to see, so the bigger picture is the one in front.
      const both=[]
      for(const k of [1,-1])both.push(await take(...side(f,k,d,along),f.c.x,f.c.z))
      shots.push([i+'-'+name,both.sort((a,b)=>b.length-a.length)[0]])
    }
  }
  return {name:st.fi,frames:frames.length,cells:frames.map(f=>f.cell),shots,error:s.display.getContext().getError(),
    sheet:[...new Set(frames.map(f=>f.cell))].length,textures:s.display.info.memory.textures}
}"""


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('stage', type=Path)
    parser.add_argument('--out', type=Path, default=ROOT/'.local/advert-views')
    parser.add_argument('--station', default='1000101,1000102,1000103,1000104,1000109')
    parser.add_argument('--each', type=int, default=4)
    parser.add_argument('--phone', action='store_true')
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    errors = []
    with pinned_city(args.stage.resolve(), ROOT/'web') as url, chromium() as browser:
        page = open_game(browser, url, errors, 1280, phone=args.phone)
        for station in args.station.split(','):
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
