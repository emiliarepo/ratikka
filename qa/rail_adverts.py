"""Look at the wide screens of Helsinki Central and the poster cases of the railway stations.

    python -m qa.rail_adverts STAGE --out DIR

Every case is found in the drawn mesh and seen from the front, near and far. The reader's place
and the way past the case must be free, and the case itself must stop people.
"""
import argparse
import json
from pathlib import Path

from qa.immersion import open_game
from qa.pictures import save
from qa.regional_selector import ROOT, chromium, pinned_city

HELP = """(()=>{
  const a=player,s=a.stage,g=a.game,sleep=ms=>new Promise(done=>setTimeout(done,ms))
  a.loading=true;a.playing=false
  Object.assign(a.settings,{season:'autumn',weather:'clear',resolution:1})
  window.settle=async n=>{for(let i=0;i<n;i++){s.frame(1/60,{});await sleep(30)}}
  window.go=async(name,hour)=>{
    for(const key of Object.keys(g.routes)){
      const index=g.routes[key].stops.findIndex(p=>p.name===name)
      if(index<0||!g.routes[key].stops[index].platform)continue
      const [next]=g.table.next(key,index,hour*3600)
      // Nothing leaves from the last stop of a route.
      if(!next)continue
      const {run,offset}=next
      await s.prepare({key,mode:'ride',time:run.arrive[index]+3+offset,rideId:run.uid,offset,index,s:g.routes[key].stops[index].s,view:'aisle'})
      await settle(20)
      return key
    }
    throw Error('No train calls at '+name)
  }
  window.look=async(x,y,z,tx,ty,tz,fov=55)=>{
    const flat=Math.hypot(tx-x,tz-z)
    s.lens.fly({x,y,z,pitch:Math.atan2(ty-y,flat),yaw:Math.atan2(x-tx,z-tz),fov})
    await settle(5)
    s.frame(0,{})
    return s.display.domElement.toDataURL('image/jpeg',.9)
  }
})()"""

CENTRAL = """async hour=>{
  const s=player.stage,shots=[]
  const key=await go('Helsinki',hour)
  let group
  s.scene.traverse(o=>{if(o.name==='Asemahallin näytöt')group=o})
  if(!group)throw Error('No screens at Helsinki Central')
  await settle(60)
  group.updateWorldMatrix(true,true)
  const at=(x,y,z)=>{const p=group.position.clone().set(x,y,z);return group.localToWorld(p).toArray()}
  for(const [name,eye,to] of [
    ['doors',[-47,5.7,-60],[-39.6,10.8,-65]],['doors-far',[-63,5.7,-60],[-39.6,10.8,-65]],
    ['left',[-39.6,5.7,-78],[-39.6,10,-65]],['right',[-71.6,5.7,-78],[-71.6,10,-65]],
    ['trains',[-55.6,5.7,-86],[-55.6,10,-65]],['board',[-55.6,5.7,-75],[-55.6,10.8,-65]],
    ['side',[-28,5.7,-74],[-60,9.5,-65]]])
    shots.push([name,await look(...at(...eye),...at(...to))])
  const count=on=>{group.visible=on;s.frame(0,{});return s.display.info.render.calls}
  const without=count(false),calls=count(true)-without
  return {key,shots,calls,error:s.display.getContext().getError()}
}"""

CASES = """async ([name,hour])=>{
  const s=player.stage,g=player.game,shots=[]
  const key=await go(name,hour),faults=[]
  const here=g.routes[key].stops.find(p=>p.name===name),pose=g.routes[key].pose(here.s)
  let papers
  for(let i=0;i<100&&!papers;i++){
    s.scene.traverse(o=>{
      if(o.name!=='Mainokset'||!o.children.length)return
      const mesh=o.getObjectByProperty('isMesh',true),p=mesh.geometry.attributes.position
      const c=mesh.localToWorld(mesh.position.clone().fromBufferAttribute(p,0))
      if(Math.hypot(c.x-pose.x,c.z-pose.z)<400)papers=mesh
    })
    if(!papers)await settle(1)
  }
  if(!papers)throw Error('No cases at '+name)
  const p=papers.geometry.attributes.position,frames=[]
  const at=i=>papers.localToWorld(papers.position.clone().fromBufferAttribute(p,i))
  for(let i=16;i<p.count;i+=20){
    const l=at(i),r=at(i+1),c=l.clone().add(at(i+2)).multiplyScalar(.5),e=r.clone().sub(l).normalize()
    frames.push({c,n:[-e.z,e.x],low:l.y})
  }
  // The benches of a shelter stand from about two metres.
  for(const [i,{c,n,low}] of frames.entries()){
    const y=low-.2
    for(let d=.6;d<=1.8;d+=.4){
      const hit=g.ground.surface(c.x+n[0]*d,c.z+n[1]*d,y)
      if(hit.kind!=='platform'||hit.blocked)faults.push([i,'front',+d.toFixed(1),hit.kind,!!hit.blocked])
    }
    for(const side of [-1.2,1.2]){
      const hit=g.ground.surface(c.x-n[1]*side,c.z+n[0]*side,y)
      // Beside the platform there can be a lawn.
      if(hit.blocked)faults.push([i,'past',side,hit.kind])
    }
    if(!g.ground.surface(c.x-n[0]*.1,c.z-n[1]*.1,y).blocked)faults.push([i,'walk through'])
  }
  for(const i of frames.keys())for(const [far,d,side] of [['near',2.3,0],['far',9,1.4]]){
    if(far==='far'&&i>1&&i<frames.length-1)continue
    const {c,n,low}=frames[i],e=[n[1],-n[0]]
    shots.push([i+'-'+far,await look(c.x+n[0]*d+e[0]*side,low+1.15,c.z+n[1]*d+e[1]*side,c.x,low+.9,c.z)])
  }
  return {key,shots,cases:frames.length,faults,error:s.display.getContext().getError()}
}"""


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('stage', type=Path)
    parser.add_argument('--out', type=Path, default=ROOT/'.local/rail-adverts')
    args = parser.parse_args()
    args.out.mkdir(parents=True, exist_ok=True)
    errors, failed = [], False
    with pinned_city(args.stage.resolve(), ROOT/'web') as url, chromium() as browser:
        page = open_game(browser, url, errors, 1280)
        page.evaluate(HELP)
        for name, script, value in (('Helsinki-13', CENTRAL, 13), ('Helsinki-22', CENTRAL, 22),
                                    ('Pasila', CASES, ['Pasila', 13]), ('Leppävaara', CASES, ['Leppävaara', 13]),
                                    ('Leppävaara-22', CASES, ['Leppävaara', 22]),
                                    ('Pasila-22', CASES, ['Pasila', 22])):
            try:
                result = page.evaluate(script, value)
            except Exception as error:
                print('FAIL', name, str(error)[:400], flush=True)
                failed = True
                continue
            for view, data in result.pop('shots'):
                save(args.out/f'{name}-{view}.jpg', data)
            print(name, json.dumps(result, ensure_ascii=False), flush=True)
            failed |= bool(result.get('faults') or result['error'])
    assert not errors, errors[:5]
    raise SystemExit(failed)


if __name__ == '__main__':
    main()
