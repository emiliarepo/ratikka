"""Walk the stations of northern Vantaa with python -m qa.north_vantaa STAGE [WEB]."""
from pathlib import Path
import sys
from qa.immersion import open_game
from qa.regional_selector import chromium, pinned_city

WALK = """async ([name,key,hz,i])=>{
  const a=player,g=a.game,ground=g.ground,index=g.routes[key].stops.findIndex(s=>s.name===name)
  const {run,offset}=g.table.next(key,0,28800)[0]
  await a.start({key,mode:'ride',time:run.arrive[index]+3+offset,rideId:run.uid,
    offset,index,s:g.routes[key].stops[index].s,view:'aisle'})
  a.stage.frame(1/hz,{})
  if(!g.alight())throw Error('alight')
  const {stations}=await import('/stations/rail/north-vantaa.js')
  const p=stations.find(s=>s.name===name).entries[i],{tx,tz,street}=p,w=g.walker
  const origin=[w.x,w.z],top=w.y
  const at=(r,s)=>[p.x-tz*r+tx*s,p.z+tx*r+tz*s]
  const along=()=>(w.x-p.x)*tx+(w.z-p.z)*tz
  const across=()=>(w.z-p.z)*tx-(w.x-p.x)*tz
  function dodge(x,z){
    const d=Math.hypot(x-w.x,z-w.z),ux=(x-w.x)/d,uz=(z-w.z)/d,from=[w.x,w.y,w.z]
    const steps=(dx,dz,l)=>{for(let j=0;j<l*10;j++)if(!ground.move(w,dx/10,dz/10))return false;return true}
    for(const side of [.6,-.6,1.2,-1.2,1.8,-1.8,2.4,-2.4,3,-3]){
      const way=Math.sign(side)
      if(steps(-uz*way,ux*way,Math.abs(side))&&steps(ux,uz,Math.min(d,1.5)))return true
      ;[w.x,w.y,w.z]=from
    }
  }
  function go([x,z]){
    let n=Math.ceil(Math.hypot(w.x-x,w.z-z)*hz/2.2),turns=0
    while(n>0){
      if(ground.move(w,(x-w.x)/n,(z-w.z)/n)){n--;continue}
      // Columns, benches and the stairs of other entrances stand on Kivistö's long platform.
      if(!hall||w.y>p.y+.2||++turns>40||!dodge(x,z))throw Error('blocked '+[across(),along(),w.y]+' toward '+[x,z])
      n=Math.ceil(Math.hypot(w.x-x,w.z-z)*hz/2.2)
    }
  }
  function wait(){for(let j=0;j<hz*8;j++)g.stride(1/hz,{})}
  const down=street<p.y,hall=name==='Kivistö',shaft=hall?p.lift:down?p.run-2:p.run+4
  const start=along(),lane=Math.sign(across())*(hall?4.4:3.35),stair=hall?0:-1.25
  go(at(lane,start));go(at(lane,hall?-6:-4.5));go(at(stair,hall?-6:-4.5));go(at(stair,p.run+1))
  if(Math.abs(w.y-street)>.2)throw Error('stairs '+w.y)
  const cross=hall?p.door:p.run+(down?15:7)
  const reach=hall?(i===2?17:12):down?26:name==='Leinelä'?(i?39:-25):(i?-31:30)
  go(at(stair,cross));go(at(reach,cross))
  go(at(stair,cross))
  if(name==='Leinelä'&&!i){
    go(at(20,cross));go(at(20,cross+3.6))
    for(const level of [36.3,street]){
      if(!ground.rata.lift(w,true)?.handled)throw Error('street lift')
      wait()
      if(Math.abs(w.y-level)>.01)throw Error('street lift floor')
      if(level===36.3){go(at(20,cross+9));go(at(20,cross+3.6))}
    }
    go(at(20,cross));go(at(stair,cross))
  }
  if(hall){
    go(at(0,p.run+2));go(at(-1.52,p.run+2));go(at(-1.52,p.run-.3))
    for(let j=0;j<hz*42;j++)g.stride(1/hz,{})
    if(Math.abs(w.y-p.y)>.05)throw Error('down escalator')
    go(at(-1.52,-2));go(at(1.52,-2));go(at(1.52,.3))
    for(let j=0;j<hz*42;j++)g.stride(1/hz,{})
    if(Math.abs(w.y-street)>.05)throw Error('up escalator')
    go(at(1.52,p.run+1));go(at(0,p.run+1))
  }
  go(at(stair,hall?-6:-4.5))
  // Kivistö's lifts open to the platform behind the stairs, and to the stairs in the street. The others do the reverse.
  const low=hall?shaft+2.2:shaft-2,high=hall?shaft-2.2:cross
  for(const r of hall?[-1.28,1.28]:[1.35]){
    go(at(hall?Math.sign(r)*4:r,hall?-6:-4.5));go(at(hall?Math.sign(r)*4:r,low));go(at(r,low))
    if(ground.rata.lift(w,true)?.handled)wait()
    go(at(r,shaft))
    for(const level of [street,p.y]){
      if(!ground.rata.lift(w,true)?.handled)throw Error('lift '+[across(),along(),w.y])
      wait()
      if(Math.abs(w.y-level)>.01)throw Error('floor '+w.y)
      if(level===street){
        go(at(r,high));go(at(r,cross));go(at(reach,cross));go(at(r,cross));go(at(r,high));go(at(r,shaft))
      }
    }
    go(at(r,low));go(at(hall?Math.sign(r)*4:r,low));go(at(hall?Math.sign(r)*4:r,hall?-6:-4.5))
  }
  go(at(lane,hall?-6:-4.5));go(at(lane,start));go(origin)
  if(Math.abs(w.y-top)>.1||!g.board())throw Error('reboard')
  a.stage.frame(1/hz,{})
  return [a.stage.gl.getError(),a.stage.city.failed.size]
}"""


def check(stage, web):
    with pinned_city(stage.resolve(), web.resolve()) as url, chromium() as browser:
        errors = []
        page = open_game(browser, url, errors, 960)
        for key in ('12-0', '12-1'):
            for mode in ('drive', 'ride'):
                result = page.evaluate("""async ([key,mode])=>{
                  const a=player,g=a.game,{run,offset}=g.table.next(key,0,28800)[0]
                  await a.start({key,mode,time:run.arrive[0]+offset,number:36,rideId:run.uid,offset,index:0})
                  for(const hz of [15,60])for(let i=0;i<5;i++)a.stage.frame(1/hz,{})
                  return [g.key,g.mode,a.stage.gl.getError(),a.stage.city.failed.size]
                }""", [key, mode])
                assert result == [key, mode, 0, 0], result
        for name in ('Vantaankoski', 'Vehkala', 'Leinelä', 'Kivistö'):
            for i in range(3 if name == 'Kivistö' else 2):
                for key in ('I-0', 'P-0'):
                    for hz in (15, 60):
                        print(name, i, key, hz, flush=True)
                        result = page.evaluate(WALK, [name, key, hz, i])
                        assert result == [0, 0], result
                        assert not errors, errors


if __name__ == '__main__':
    check(Path(sys.argv[1]), Path(sys.argv[2] if len(sys.argv) > 2 else 'web'))
