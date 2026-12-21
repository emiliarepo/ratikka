"""Replay the private Ring Rail stations with python -m qa.north_vantaa PREVIEW."""
from pathlib import Path
import sys
from qa.browser import chromium
from qa.metro_east_through import eastern_city

WALK = """async ([name,key,hz,i])=>{
  const a=ratikka,g=a.game,ground=g.ground,index=g.routes[key].stops.findIndex(s=>s.name===name)
  const {run,offset}=g.table.next(key,0,28800)[0]
  await a.start({key,mode:'ride',time:run.arrive[index]+3+offset,rideId:run.uid,
    offset,index,s:g.routes[key].stops[index].s,view:'aisle'})
  a.stage.frame(1/hz,{})
  if(!g.alight())throw Error('alight')
  const {stations}=await import('/rata/north-vantaa.js')
  const p=stations.find(s=>s.name===name).entries[i],{tx,tz,street}=p,w=g.walker
  const origin=[w.x,w.z],top=w.y
  const at=(r,s)=>[p.x-tz*r+tx*s,p.z+tx*r+tz*s]
  const along=()=>(w.x-p.x)*tx+(w.z-p.z)*tz
  const across=()=>(w.z-p.z)*tx-(w.x-p.x)*tz
  function go([x,z]){
    let n=Math.ceil(Math.hypot(w.x-x,w.z-z)*hz/2.2)
    while(n>0){
      if(!ground.move(w,(x-w.x)/n,(z-w.z)/n))throw Error('blocked '+[across(),along(),w.y]+' toward '+[x,z])
      n--
    }
  }
  function wait(){for(let j=0;j<hz*8;j++)g.stride(1/hz,{})}
  const down=street<p.y,hall=name==='Kivistö',shaft=down?p.run-2:p.run+4
  const start=along(),lane=Math.sign(across())*3.35,stair=hall?0:-1.25
  go(at(lane,start));go(at(lane,-4.5));go(at(stair,-4.5));go(at(stair,p.run+1))
  if(Math.abs(w.y-street)>.2)throw Error('stairs '+w.y)
  const cross=p.run+(down?15:7)
  const reach=hall?(i===2?17:12):down?26:name==='Leinelä'?(i?39:-25):(i?-31:30)
  if(hall)go(at(3.1,p.run+1))
  go(at(hall?3.1:stair,cross));go(at(reach,cross))
  go(at(hall?3.1:stair,cross))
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
    go(at(3.1,p.run+1));go(at(-1.52,p.run+1));go(at(-1.52,p.run-.3))
    for(let j=0;j<hz*42;j++)g.stride(1/hz,{})
    if(Math.abs(w.y-p.y)>.05)throw Error('down escalator')
    go(at(-1.52,-2));go(at(1.52,-2));go(at(1.52,.3))
    for(let j=0;j<hz*42;j++)g.stride(1/hz,{})
    if(Math.abs(w.y-street)>.05)throw Error('up escalator')
    go(at(1.52,p.run+1));go(at(0,p.run+1))
  }
  go(at(stair,-4.5))
  for(const r of hall?[-1.28,1.28]:[1.35]){
    go(at(hall?Math.sign(r)*3.1:r,-4.5));go(at(hall?Math.sign(r)*3.1:r,shaft-2));go(at(r,shaft-2))
    if(ground.rata.lift(w,true)?.handled)wait()
    go(at(r,shaft))
    for(const level of [street,p.y]){
      if(!ground.rata.lift(w,true)?.handled)throw Error('lift '+[across(),along(),w.y])
      wait()
      if(Math.abs(w.y-level)>.01)throw Error('floor '+w.y)
      if(level===street){
        go(at(r,cross));go(at(reach,cross));go(at(r,cross));go(at(r,shaft))
      }
    }
    go(at(r,shaft-2));go(at(hall?Math.sign(r)*3.1:r,shaft-2));go(at(hall?Math.sign(r)*3.1:r,-4.5))
  }
  go(at(lane,-4.5));go(at(lane,start));go(origin)
  if(Math.abs(w.y-top)>.1||!g.board())throw Error('reboard')
  a.stage.frame(1/hz,{})
  return [a.stage.gl.getError(),a.stage.city.failed.size]
}"""


def check(preview):
    with eastern_city(preview, 'kivenlahti') as url, chromium() as browser:
        page = browser.new_page(viewport={'width': 960, 'height': 600})
        errors = []
        page.on('pageerror', lambda e: errors.append(e.stack))
        page.goto(url, wait_until='commit')
        page.wait_for_function('window.__ratikkaSmoke', timeout=180000)
        for key in ('12-0', '12-1'):
            for mode in ('drive', 'ride'):
                result = page.evaluate("""async ([key,mode])=>{
                  const a=ratikka,g=a.game,{run,offset}=g.table.next(key,0,28800)[0]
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
    check(Path(sys.argv[1]))
