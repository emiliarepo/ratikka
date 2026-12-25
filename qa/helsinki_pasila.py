"""Scheduled I/P journeys via both Helsinki banks and Pasila, on an isolated city."""
from argparse import ArgumentParser
from base64 import b64decode
from pathlib import Path
from qa.browser import OUT, ROOT, chromium
from qa.regional_selector import pinned_city


JOURNEY = """async ([key,hz,stop])=>{
  const {stage:s,game:g}=ratikka,gl=s.gl,shots={}
  const index=stop<0?g.routes[key].stops.length+stop:stop
  const {run,offset}=g.table.next(key,0,28800)[0]
  await s.prepare({key,mode:'ride',time:run.arrive[index]+3+offset,rideId:run.uid,
    offset,index,s:g.routes[key].stops[index].s,view:'aisle'})
  s.frame(1/hz,{})
  const track=g.route.stops[index].platform,central=g.route.stops[index].name==='Helsinki'
  const angle=central?.052:.233,c=Math.cos(angle),t=Math.sin(angle)
  const X=central?-200:-700,Z=central?-100:-3133
  const local=({x,y,z})=>[(x-X)*c-(z-Z)*t,(x-X)*t+(z-Z)*c,y]
  for(const d of g.interior.portals(g.route,g.train)){
    const v=d.point(2.39),hit=g.ground.surface(v.x,v.z,d.y+.55)
    if(hit.kind!=='platform'||hit.blocked)throw Error('Door '+JSON.stringify([track,local(v),hit.kind]))
  }
  if(!g.alight())throw Error('Alight '+key)
  const p=g.walker,origin=local(p)
  async function view(label,bearing,pitch=0){
    p.bearing=bearing-angle;p.pitch=pitch;s.lens.adoptSharedWalkFloor(p)
    await s.city.prepare(g.pose)
    s.frame(1/hz,{})
    if(gl.getError()||s.city.failed.size)throw Error('Render '+label)
    if(hz===15)shots[label]=s.display.domElement.toDataURL('image/jpeg',.88).split(',')[1]
  }
  function walk([u,v,h]){
    const x=X+u*c+v*t,z=Z-u*t+v*c
    const n=Math.ceil(Math.hypot(x-p.x,z-p.z)/.2),dx=(x-p.x)/n,dz=(z-p.z)/n
    for(let i=0;i<n;i++)if(!g.ground.move(p,dx,dz))
      throw Error(JSON.stringify([key,track,local(p),'to',u,v]))
    if(h!==undefined&&Math.abs(p.y-h)>.25)throw Error('Height '+JSON.stringify(local(p)))
  }
  await view('platform',Math.PI)
  let outbound=key
  if(central){
    const east=Number(track)<=2,u=({'1':2.9,'2':-2,'17':-125.5,'18':-130.5})[track]
    const path=east?[[u,-282],[u,-237],[23,-237,2.95]]:
      [[u,-202],[-103,-202],[-103,-190],[-115,-190,4.05]]
    path.forEach(walk)
    await view('street',east?-Math.PI/2:Math.PI/2)
    if(!stop){
      const cross=[[-17,-237],[-17,-61],[-78,-61],[-78,-190]]
      walk(east?path[1]:path[2])
      if(!east)cross.reverse()
      for(const q of cross){
        walk(q)
        if(q===cross[1])await view('concourse',east?-Math.PI/2:Math.PI/2)
      }
      walk(east?[-115,-190,4.05]:[23,-237,2.95])
      cross.reverse().forEach(walk)
      const tunnel=[[1,-237],[1,-241.7],[-13,-241.7,.37],[-18,-243.5],[-24,-243.5],
        [-31.1,-245],[-39,-244],[-47.1,-241.7],[-55,-240.5],[-62.9,-238.6],
        [-69,-238.8],[-69,-235.84],[-87.5,-199],[-87.5,-196.5],[-88,-195.55],[-103,-195.55,4.1],[-103,-190]]
      if(!east)tunnel.reverse()
      const tick=()=>{for(let j=0;j<hz*15;j++)g.ground.rata.advanceStreetLifts(p,1/hz)}
      function lift(x,z){
        walk([x,z-2])
        for(const [from,to,dir] of [[.37,4.1,1],[4.1,.37,-1]]){
          if(g.railLift(true)?.handled)tick()
          walk([x,z,from])
          if(!g.railLift(true)?.handled)throw Error('Central lift '+JSON.stringify(local(p)))
          tick()
          walk([x,z+dir*2,to])
        }
      }
      for(const q of tunnel){
        walk(q)
        if(q[1]===-241.7&&q[0]===1)await view('east-stair',-Math.PI/2,-.32)
        if(q[0]===-103&&q[1]===-195.55)await view('west-stair',Math.PI/2,-.3)
        if(q[0]===-18)await view('passage',-Math.PI/2)
        if(q[1]===-235.84)await view('link',-2.68)
        if(q[0]===-88){
          walk([-88,-193])
          walk([-95,-193])
          lift(-95,-185)
          walk([-95,-193])
          walk([-88,-193])
          walk(q)
        }
        for(const [x,z,end,stair] of [[-31.1,-241.1,-261.9,-31.1],[-47.1,-237.7,-262.1,-49.17],[-62.9,-234.6,-253.3,-65.18]]){
          if(q[0]!==x)continue
          lift(x,z)
          walk(q)
          walk([stair,q[1]])
          if(x===-47.1)await view('transfer',0,.23)
          walk([stair,end-1,4.1])
          await view('island'+x,Math.PI,-.25)
          walk([stair,q[1]])
          walk(q)
        }
      }
      tunnel.reverse().forEach(walk)
    }
    path.slice(0,-1).reverse().forEach(walk)
    walk(origin)
    if(stop===-1){
      outbound=east?'I-0':'P-0'
      walk(east?[3.58,-316.79]:[-124.79,-276.34])
    }
  }else{
    const [lane,step,down,car,north,door]=({
      '1':[66.2,63.7,64.44,60.35,62.6,53.5],'2':[59,63.7,64.44,60.35,62.6,53.5],
      '10':[-16.7,-14,-13.26,-10.52,-11,-4.4],'11':[-29.7,-25.8,-25.06,-29.35,-25,-4.4]
    })[track]
    const side=({'1':65,'2':60,'10':-13.6,'11':-28})[track]
    const northPath=[[lane,origin[1]],[lane,-202],[side,-211],[north+(side<north?-2:2),-315],
      [north,-325],[north,-371.8,18],[north<0?-45:84,-371.8,north<0?17.85:17.73]]
    for(const q of northPath){
      walk(q)
      if(q[1]===-325)await view('ramp',0,-.17)
      if(q[1]===-371.8)await view(q[0]===north?'tunnel':'north',north<0?-Math.PI/2:Math.PI/2)
    }
    northPath.reverse().forEach(walk)
    walk(origin)
    const path=[[lane,origin[1]],[lane,-166],[down,-165.5],[down,-161]]
    path.forEach(walk)
    await view('stairs',Math.PI,.28)
    walk([down,-138,31.94])
    walk([step,-137])
    await view('window',door>step?Math.PI/2:-Math.PI/2)
    const west=step<0,middle=west?-19.4:64,way=west?14.4:35
    const hall=[[middle,-137],[middle,-125],[middle,-109],[way,-108.5],[way,-84],[door,-74],[door,-65],[door,-54,31.94]]
    for(const q of hall){
      walk(q)
      if(q[1]===-125)await view('corridor',0)
      if(q[1]===-84)await view('hall',Math.PI)
    }
    await view('square',0)
    hall.reverse().forEach(walk)
    const tick=()=>{for(let j=0;j<hz*15;j++)g.ground.rata.advanceStreetLifts(p,1/hz)}
    function ride(from,to,x=car,front=-141.2){
      if(g.railLift(true)?.handled)tick()
      walk([x,front-1.24,from])
      if(!g.railLift(true)?.handled)throw Error('Lift '+JSON.stringify(local(p)))
      tick()
      if(Math.abs(p.y-to)>.12)throw Error('Lift arrival '+JSON.stringify(local(p)))
    }
    if(track==='2'){
      for(const q of [[64,-137],[64,-109]])walk(q)
      for(const [x,stair] of [[41.7,45.3],[22.98,25.7],[2.6,5.8]]){
        walk([x,-109.5])
        walk([x,-116.44])
        ride(31.94,24,x,-117.2)
        walk([x,-120.44])
        ride(24,31.94,x,-117.2)
        walk([x,-116.44])
        walk([x,-109.5])
        for(const v of [-109.5,-138,-109.5])walk([stair+.74,v,v===-138?24.02:31.94])
      }
      for(const q of [[5.4,-109.5],[5.4,-86,23.82]])walk(q)
      await view('south',Math.PI)
      for(const q of [[5.4,-109.5,31.94],[64,-109],[64,-137],[step,-138]])walk(q)
    }
    walk([car,-138])
    await view('lift',0)
    walk([car,-140.44])
    ride(31.94,24)
    walk([car,-144.44])
    const bypass=[[car,-150],[lane,-150],[lane,-166]]
    bypass.forEach(walk)
    bypass.reverse().forEach(walk)
    walk([car,-144.44])
    ride(24,31.94)
    walk([car,-140.44])
    walk([car,-138])
    walk([down,-138])
    path.reverse().forEach(walk)
    walk(origin)
  }
  // A train of the same line may run a variant of the route, such as P-0b.
  if(!g.wait()||!g.board()||!g.key.startsWith(outbound))throw Error('Board '+JSON.stringify([key,track,g.key,local(p)]))
  s.frame(1/hz,{})
  return {track,shots,outbound}
}"""


def check(page, url, stops):
    output = OUT / 'helsinki-pasila'
    output.mkdir(parents=True, exist_ok=True)
    errors = []
    page.on('pageerror', lambda e: errors.append(e.stack))
    page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    page.goto(url, wait_until='commit')
    page.wait_for_function('window.ratikka?.subway', timeout=90000)
    page.evaluate("""async()=>{
      const a=ratikka,s=a.stage,g=a.game,gl=s.gl
      a.loading=true
      for(const key of ['12-0','12-1'])for(const hz of [15,60]){
        await s.prepare({mode:'drive',key,index:0,time:30600,view:'cab'})
        for(let i=0;i<5;i++)s.frame(1/hz,{})
        if(g.key!==key||gl.getError()||s.city.failed.size)throw Error('Line 12 '+key)
      }
    }""")
    print('Line 12 both directions at 15 and 60 Hz')
    for hz in (15, 60):
        for key in ('I-0', 'P-0'):
            for stop in stops:
                result = page.evaluate(JOURNEY, [key, hz, stop])
                print(hz, key, stop, result['track'], result['outbound'])
                for view, data in result['shots'].items():
                    (output / f'{key}-{stop}-{view}.jpg').write_bytes(b64decode(data))
    assert not errors, errors


if __name__ == '__main__':
    parser = ArgumentParser()
    parser.add_argument('candidate', type=Path)
    args = parser.parse_args()
    with pinned_city(args.candidate, ROOT / 'web') as url, chromium() as browser:
        check(browser.new_page(viewport={'width': 880, 'height': 550}), url + '/?qa', (1, -2, 0, -1))
