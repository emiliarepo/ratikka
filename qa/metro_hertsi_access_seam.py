"""Use the actual native Ground and author-local Herttoniemi shell for the seam.

This proof does not install a 16-stop service. It aborts without the exact
privately composed A/B wall delta and an approved render-study witness.
"""
import argparse
import gzip
from hashlib import sha256
import json
from pathlib import Path
from qa.browser import ROOT, chromium, hardware, serve
from qa.metro_east_dock_art import read_fixture

APERTURE='b4a49053f83238e47244290ca2886a7354828b536dc0ad86f9b79442a1534b75'
CITY='8e7505b4fc7f6c947dd0cfe675021f831aa3c503f678217f23e0c9689bc880e1'
STEP=r"""async({quality,hz,study,trial})=>{
  const {eastRoutes}=await import('/metro/east-access/routes.js')
  const {easternAccessScene}=await import('/metro/east-access/scene.js')
  const {eastDockStudy}=await import('/metro/east-access/dock-study.js')
  const {EastWalk}=await import('/metro/east-access/walk.js')
  const {approachCrossed,HERTSI}=await import('/metro/east-access/geometry.js')
  const atlas=easternAccessScene(quality,eastDockStudy(study,trial),true)
  const app=ratikka,{stage}=app,g=stage.city.ground
  app.frame=()=>{}
  const evidence=[]
  for(const route of eastRoutes(true).filter(r=>r.station===HERTSI)){
    const [x,y,z]=route.street,h=route.outward,ux=Math.sin(h),uz=-Math.cos(h)
    await stage.city.prepare({x,y,z,tx:ux,tz:uz})
    const probe=atlas.walker(route.station,route,g)
    if(!probe)throw Error('Missing Herttoniemi component')
    const p0=g.surface(route.outside[0],route.outside[2],route.outside[1])
    if(p0.blocked||Math.abs(p0.y-route.outside[1])>.11)throw Error('Unproved raw apron '+route.key)
    let apex=0,steps=0
    for(const inbound of [true,false]){
      const leg=route.legs[0]
      const path=(inbound?leg:leg.toReversed())
      const w=new EastWalk(route,inbound,probe)
      const p={x:path[0][0],y:path[0][1],z:path[0][2],bearing:route.outward,pitch:-.1174}
      if(inbound){
        // Cross the real raw sidewalk to the approved aperture, keeping the
        // live pose. A coordinate sampled in the station mesh is not enough.
        Object.assign(p,{x:route.outside[0],y:p0.y,z:route.outside[2],bearing:h+Math.PI})
        let entered=false
        for(let i=0;i<80;i++){
          const before=[p.x,p.y,p.z]
          if(!g.move(p,-ux*.04,-uz*.04))throw Error('Raw outdoor door crossing blocked '+route.key)
          if(approachCrossed(route,before,[p.x,p.y,p.z])){entered=true;break}
        }
        if(!entered||probe.floor([p.x,p.y,p.z],p.x,p.z)===undefined)
          throw Error('Disconnected prepared floor at real threshold '+route.key)
      }
      for(let i=1;i<path.length;i++){
        const [u,,v]=path[i-1],[x,,z]=path[i],n=Math.ceil(Math.hypot(x-u,z-v)*hz/1.76)
        for(let j=1;j<=n;j++){
          const a=u+(x-u)*j/n,b=v+(z-v)*j/n,from=[p.x,p.y,p.z]
          if(!w.move(p,a-p.x,b-p.z))throw Error(JSON.stringify({route:route.key,hz,inbound,i,j,target:[a,b],
              from,foot:probe.floor(from,a,b),blocked:probe.obstructed(from,[a,p.y,b]),detail:probe.debug()}))
          apex=Math.max(apex,Math.abs(p.y-from[1]))
          steps++
        }
      }
      if(inbound){
        const [x,y,z]=route.landing,[tx,,tz]=leg.at(-2),dx=x-tx,dz=z-tz,m=Math.hypot(dx,dz)
        const px=x-.24*dx/m,pz=z-.24*dz/m,py=probe.floor([px,y,pz],px,pz)
        if(py===undefined)throw Error('Missing approach to actual platform')
        const close=new EastWalk(route,true,probe)
        const end={x:px,y:py,z:pz,bearing:Math.atan2(dx,-dz),pitch:p.pitch}
        for(let i=0;i<hz&&!close.finished;i++)close.step(end,{forward:1},1/hz)
        if(close.finished!=='platform'||end.pitch!==p.pitch)throw Error('Wrong platform handoff '+route.key)
      }else{
        // A physically walked native boundary, then continue on the exact
        // raw sidewalk. No menu "exit", route methods, or teleport is used.
        let k=0
        while(!w.finished&&k++<hz)w.step(p,{forward:1},1/hz)
        if(w.finished!=='street'||p.pitch!==-.1174||p.bearing!==h)throw Error('Wrong street handoff '+route.key)
        if(!g.move(p,ux*.16,uz*.16))throw Error('Real city walk after threshold blocked '+route.key)
      }
    }
    const before=[x+.14*ux,y,z+.14*uz],now=[x-.09*ux,y,z-.09*uz]
    if(!approachCrossed(route,before,now)||approachCrossed(route,[before[0],y-4.8,before[2]],[now[0],y-4.8,now[2]]))
      throw Error('Herttoniemi wrong-level capture')
    evidence.push({route:route.key,deck:route.deck,steps,apex})
  }
  atlas.dispose()
  return evidence
}"""

def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('tile',type=Path)
    parser.add_argument('rail',type=Path)
    parser.add_argument('--hz',type=int,choices=(15,60))
    args=parser.parse_args()
    assert sha256((ROOT/'web/city/city.json').read_bytes()).hexdigest()==CITY,'unreviewed raw city'
    raw=args.tile.read_bytes()
    assert sha256(raw).hexdigest()==APERTURE,'unreviewed b743328 aperture'
    tile=gzip.decompress(raw)
    study,routes=read_fixture(args.rail)
    with serve(ROOT/'web') as base,chromium() as c:
      for hz in ([args.hz] if args.hz else [15,60]):
        q='light' if hz==60 else 'high'
        p=c.new_page(viewport=dict(width=390 if hz==60 else 1320,height=844 if hz==60 else 820),
                       is_mobile=hz==60,has_touch=hz==60)
        errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.route('**/city/tiles/24_-15.rc*',lambda r:r.fulfill(body=tile,content_type='application/json'))
        p.goto(base+'/?qa')
        p.wait_for_function('window.__ratikkaSmoke?.startsWith("PASS")',timeout=90000)
        assert p.evaluate('ratikka.subway.data.stations.length')==12
        proof=p.evaluate(STEP,dict(quality=q,hz=hz,study=study,trial=routes))
        assert not errors,errors
        print(json.dumps(dict(width=390 if hz==60 else 1320,hz=hz,hardware=hardware(p),proof=proof)),flush=True)
        p.close()

if __name__=='__main__':
    main()
