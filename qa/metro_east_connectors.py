"""Loopback-only tests of authored eastern connectors; not a 16-pack service claim."""
from argparse import ArgumentParser
import json

from qa.browser import ROOT, chromium, hardware, serve
from qa.metro_east_dock_art import read_fixture

PAGE='<meta name="viewport" content="width=device-width, initial-scale=1"><script type="importmap">{"imports":{"three":"/vendor/build/three.module.js","three/webgpu":"/vendor/build/three.webgpu.js","three/tsl":"/vendor/build/three.tsl.js"}}</script>'
TEST=r"""async({quality,hz,key,trial,study})=>{
  const {eastRoutes}=await import('/metro/east-access/routes.js')
  const {easternAccessScene}=await import('/metro/east-access/scene.js')
  const {EastWalk}=await import('/metro/east-access/walk.js')
  const {siiliLiftMotion}=await import('/metro/siilitie/lift.js')
  const {siiliStudyLevels}=await import('/metro/siilitie/survey.js')
  const fit=trial?(await import('/metro/east-access/dock-study.js')).eastDockStudy(study,trial):undefined
  const scene=easternAccessScene(quality,fit), routes=eastRoutes(),results=[]
  const tuple=p=>[p.x,p.y,p.z]
  for(const settings of routes){
    if(key&&settings.key!==key)continue
    for(const inbound of [true,false]){
      const route=settings, shape=scene.walker(route.station)
      const lift=route.lift?siiliLiftMotion(siiliStudyLevels,inbound?'hall':'street'):undefined
      const w=new EastWalk(route,inbound,shape,lift)
      const start=inbound?route.street:route.landing
      const p={x:start[0],y:start[1],z:start[2],bearing:route.outward,pitch:-.11}
      const original=tuple(p)
      let steps=0,maxY=0
      function follow(leg){
        for(let i=1;i<leg.length;i++){
          const [a,,b]=leg[i-1],[x,,z]=leg[i],dx=x-a,dz=z-b,count=Math.ceil(Math.hypot(dx,dz)*hz/1.76)
          for(let t=1;t<=count;t++){
            const start=tuple(p),u=a+dx*t/count,v=b+dz*t/count
            if(!w.move(p,u-p.x,v-p.z))throw Error(JSON.stringify({quality,hz,key:route.key,deck:route.deck,inbound,i,t,start,
              target:[u,v],foot:shape.floor(start,u,v),blocked:shape.obstructed(start,[u,p.y,v]),detail:shape.debug()}))
            maxY=Math.max(maxY,Math.abs(p.y-start[1]));steps++
          }
        }
      }
      if(lift){
        const s=inbound?0:1, d=1-s
        const legs=route.legs
        const begin=inbound?legs[0]:legs[1].slice().reverse()
        const finish=inbound?legs[1]:legs[0].slice().reverse()
        // Reach the lobby without entering an empty shaft.
        const lobby=begin.slice(0,-1)
        follow(lobby)
        const wait=tuple(p),prior=p.bearing
        if(w.prompt(p)!=='Call lift'||!w.useLift(p))throw Error('No empty call at real '+route.key+' lobby '+JSON.stringify(wait))
        for(let i=0;i<16*hz&&lift.state().available!==w.level;i++)w.step(p,{},1/hz)
        if(lift.state().available!==w.level||tuple(p).some((v,i)=>Math.abs(v-wait[i])>1e-8)||prior!==p.bearing)
          throw Error('An empty ride moved its caller')
        follow([lobby.at(-1),begin.at(-1)])
        const cabin=tuple(p)
        if(!w.prompt(p)?.startsWith('Ride lift')||!w.useLift(p))throw Error('No admitted ride '+JSON.stringify(cabin))
        for(let i=0;i<16*hz&&lift.state().available!== (d===0?'street':'hall');i++){
          if(w.checkpoint('a'.repeat(64),p))throw Error('Lift is mid-trip, not a stable checkpoint')
          w.step(p,{},1/hz)
        }
        w.step(p,{},1/hz)
        if(Math.hypot(p.x-cabin[0],p.z-cabin[2])>.0001||Math.abs(p.y-finish[0][1])>.00001||w.leg!==d)
          throw Error('Lift teleported or landed on wrong side '+JSON.stringify(tuple(p)))
        // Normal stepping out, including the ninety-degree upper doorway.
        follow(finish)
      }else follow(inbound?route.legs[0]:route.legs[0].slice().reverse())
      const target=inbound?route.landing:route.street
      const drift=Math.hypot(...tuple(p).map((v,i)=>v-target[i]))
      if(drift>.19)throw Error('Unexpected deck/street destination '+JSON.stringify({route:route.key,p,target,drift}))
      if(maxY>.2031)throw Error('Step exceeds authored treads')
      // Exercise the real frame-driven threshold transition separately from
      // the long trace replay. Approach geometrically; do not call a private
      // or synthetic getter to mark the street/platform as reached.
      const lastLeg=route.legs[inbound?route.legs.length-1:0]
      const entry=inbound?lastLeg.at(-2):lastLeg[1]
      const front=inbound?route.landing:route.outside
      const dx=target[0]-entry[0],dz=target[2]-entry[2],m=Math.hypot(dx,dz)
      const frac=Math.min(.26/m,.9)
      const q=target.map((v,i)=>v+(entry[i]-v)*frac)
      const floor=shape.floor(q,q[0],q[2])
      if(floor===undefined)throw Error('Missing start foot of actual handoff '+route.key+' '+JSON.stringify(q))
      const face=Math.atan2(front[0]-q[0],q[2]-front[2])
      const walker={x:q[0],y:floor,z:q[2],bearing:face,pitch:-.1174}
      const lift2=route.lift?siiliLiftMotion(siiliStudyLevels,inbound?'hall':'street'):undefined
      const h=new EastWalk(route,inbound,shape,lift2,inbound&&route.lift?1:0)
      let handoff=0
      while(!h.finished&&handoff<hz*2){
        h.step(walker,{forward:1},1/hz)
        handoff++
      }
      if(h.finished!==(inbound?'platform':'street')||walker.bearing!==face||walker.pitch!==-.1174)
        throw Error('Disconnected final handoff '+JSON.stringify({route:route.key,hz,inbound,walker,q,value:h.finished}))
      results.push({route:route.key,deck:route.deck,inbound,steps,maxY,drift,original,handoff})
    }
  }
  scene.dispose()
  return results
}"""

def main():
    parser=ArgumentParser(description=__doc__)
    parser.add_argument('--key')
    parser.add_argument('--hz',type=int,choices=(15,60))
    parser.add_argument('--rail-study',help='also sample the separate offline boarding edge fit')
    args=parser.parse_args()
    study,trial=read_fixture(args.rail_study) if args.rail_study else (None,None)
    with serve(ROOT/'web') as base, chromium() as client:
        for hz in ([args.hz] if args.hz else [15,60]):
            w,h=(390,844) if hz==60 else (1320,820)
            quality='light' if hz==60 else 'high'
            page=client.new_page(viewport=dict(width=w,height=h),has_touch=hz==60,is_mobile=hz==60)
            page.route(base+'/',lambda r:r.fulfill(content_type='text/html',body=PAGE))
            page.goto(base+'/')
            print(hardware(page),flush=True)
            data=page.evaluate(TEST,dict(quality=quality,hz=hz,key=args.key,trial=trial,study=study))
            assert data
            print(json.dumps(dict(width=w,quality=quality,hz=hz,fitted=trial is not None,scope='authored local connectors only',paths=data)),flush=True)
            page.close()

if __name__=='__main__':
    main()
