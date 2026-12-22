"""Use the actual station kit to prove Siilitie's physical moving floor and gates."""
from argparse import ArgumentParser
import json
from pathlib import Path

from qa.browser import OUT, ROOT, chromium, hardware, serve

PAGE = """<meta charset=utf-8><style>body{margin:0;overflow:hidden}</style>
<script type="importmap">{"imports":{"three":"/vendor/build/three.module.js","three/webgpu":"/vendor/build/three.webgpu.js","three/tsl":"/vendor/build/three.tsl.js"}}</script>"""

GAME = r"""async (quality)=>{
  const T=await import('three')
  const {createSiilitieStudy}=await import('/metro/siilitie/model.js')
  const {siiliWorld,siiliStudyLevels:levels}=await import('/metro/siilitie/survey.js')
  const {siiliLiftCar:c,siiliLiftMotion}=await import('/metro/siilitie/lift.js')
  const study=createSiilitieStudy(quality),scene=new T.Scene(),eye=new T.PerspectiveCamera(59,1.6,.035,175)
  const screen=new T.WebGLRenderer({antialias:true,preserveDrawingBuffer:true})
  screen.setSize(innerWidth,innerHeight)
  screen.setClearColor(0x9ca8a7)
  document.body.appendChild(screen.domElement)
  scene.add(study.group)
  const ray=new T.Raycaster(),p=v=>new T.Vector3(...siiliWorld(v))
  const floor=v=>v==='street'?levels.b:levels.platform
  const pose=(y,s,h)=>{study.lift.update({y,doors:{street:s,hall:h}});scene.updateMatrixWorld(true)}
  const intersects=(a,b)=>{
    const from=p(a),dv=p(b).sub(from)
    ray.set(from,dv.clone().normalize());ray.far=dv.length();ray.near=0
    return ray.intersectObject(study.group,true)
  }
  let bodies=0,support=0,barriers=0,states=0
  function guard(landing,open){
    const y=floor(landing),street=landing==='street'
    const a=street?[c.lowerThreshold+1.62,y,c.z]:[c.x,y,c.upperThreshold+.78]
    const b=[c.x,y,c.z]
    for(const l of [-.31,0,.31])for(const h of [.26,1.66,2.14]){
      const q=([x,y,z])=>[x+(street?0:l),y+h,z+(street?l:0)]
      for(const path of [[q(a),q(b)],[q(b),q(a)]]){
        const hits=intersects(...path)
        const found=!!hits.length
        if(found===open)throw Error(JSON.stringify({quality,landing,expectedOpen:open,ray:path,
          blockers:hits.slice(0,3).map(hit=>({distance:hit.distance,point:hit.point.toArray()}))}))
        if(open)bodies++
        else barriers++
      }
    }
  }
  function contact(y){
    for(const dx of [-.30,0,.30])for(const dz of [-.27,0,.27]){
      const a=[c.x+dx,y+.035,c.z+dz],b=[c.x+dx,y-.04,c.z+dz]
      const hits=intersects(a,b).filter(hit=>Math.abs(hit.point.y-y)<.003)
      if(!hits.length)throw Error('Missing moving lift floor '+JSON.stringify([quality,y,dx,dz]))
      support++
    }
  }
  for(const start of ['street','hall']){
    const end=start==='street'?'hall':'street'
    for(const hz of [15,60]){
      const startFloor=floor(start),endFloor=floor(end)
      pose(startFloor,+(start==='street'),+(start==='hall'))
      guard(start,true);guard(end,false);contact(startFloor)
      if(intersects([c.x,endFloor+.028,c.z],[c.x,endFloor-.032,c.z]).length)
        throw Error('Station slab still seals the empty shaft at '+end)
      // State and model share the exact same height; verify full occupancy,
      // not merely where the car looks as if it ends up.
      const m=siiliLiftMotion(levels,start)
      if(!m.ride(end,true))throw Error('Failed to start lift ride')
      for(let t=0;t<16*hz;t++){
        const s=m.step(1/hz)
        pose(s.y,s.doors.street,s.doors.hall);states++
        if(s.passengerY!==s.y)throw Error('Passenger height differs from car contact')
        if(t%(hz===60?13:3)===0||s.available===end)contact(s.y)
        if(s.phase==='moving'&&t%(hz===60?47:11)===0){guard(start,false);guard(end,false)}
        if(s.available===end)break
      }
      const s=m.state()
      if(s.available!==end||s.y!==endFloor)throw Error('Incomplete lift cycle')
      guard(start,false);guard(end,true)
      if(!m.leave()||!m.summon(start))throw Error('Vacated car did not answer an empty call')
      for(let t=0;t<16*hz;t++){
        const s=m.step(1/hz)
        pose(s.y,s.doors.street,s.doors.hall);states++
        if(s.passengerY!==undefined)throw Error('Empty call moved a rider')
        if(t%(hz===60?43:10)===0)contact(s.y)
        if(s.phase==='moving'&&t%(hz===60?151:37)===0){guard(start,false);guard(end,false)}
        if(s.available===start)break
      }
      if(m.state().available!==start)throw Error('Empty car did not arrive')
      guard(start,true);guard(end,false)
    }
  }
  window.drawB=(landing,open)=>{
    const floorY=floor(landing),street=landing==='street'
    pose(floorY,+(street&&open),+(!street&&open))
    const offset=street?[c.lowerThreshold+2.06,floorY+1.61,c.z+.13]:[c.x+.1,floorY+1.64,c.upperThreshold+2.16]
    eye.position.copy(p(offset))
    eye.lookAt(p([c.x,floorY+1.55,c.z]))
    screen.render(scene,eye)
    if(screen.getContext().getError())throw Error('lift WebGL error')
    return screen.info.render.calls
  }
  return {quality,bodies,support,barriers,states}
}"""

def main():
    parser=ArgumentParser(description=__doc__)
    parser.add_argument('--out',type=Path,default=OUT/'siilitie-lift-view')
    ns=parser.parse_args()
    ns.out.mkdir(parents=True,exist_ok=True)
    with serve(ROOT/'web') as base, chromium() as client:
        for quality in ('high','light'):
            page=client.new_page(viewport=dict(width=960,height=600))
            errors=[]
            page.on('pageerror',lambda error: errors.append(str(error)))
            page.route(base+'/',lambda route:route.fulfill(content_type='text/html',body=PAGE))
            page.goto(base+'/')
            print(hardware(page),flush=True)
            print(json.dumps(page.evaluate(GAME,quality)),flush=True)
            for level in ('street','hall'):
                for opened in (True,False):
                    page.evaluate('([level,open])=>drawB(level,open)',[level,opened])
                    page.screenshot(path=ns.out/f'{quality}-{level}-{"open" if opened else "closed"}.png')
            assert not errors,errors

if __name__=='__main__':
    main()
