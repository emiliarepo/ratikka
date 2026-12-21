"""Run with python -m qa.west_vantaa PATH_TO_PRIVATE_PREVIEW after building."""
from argparse import ArgumentParser
from pathlib import Path

from qa.browser import chromium
from qa.metro_east_through import eastern_city


WALK = """([name,hz,key])=>{
  const g=ratikka.game,w=g.walker,ground=g.ground
  const origin=[w.x,w.z],top=w.y
  function go([x,z]){
    let n=Math.ceil(Math.hypot(w.x-x,w.z-z)*hz/2.2)
    while(n>0){
      if(!ground.move(w,(x-w.x)/n,(z-w.z)/n))throw Error('Blocked at '+[w.x,w.y,w.z]+' toward '+[x,z])
      n--
    }
  }
  function frame(x,z,tx,tz){return (r,s)=>[x-tz*r+tx*s,z+tx*r+tz*s]}
  function wait(seconds){
    for(let i=0;i<hz*seconds;i++)g.stride(1/hz,{})
  }
  function lift(){
    const upper=w.y
    for(const level of [0,1]){
      if(!ground.rata.lift(w,true)?.handled)throw Error('Lift unavailable at '+[w.x,w.y,w.z])
      wait(8)
      if(level===0?upper-w.y<4:Math.abs(upper-w.y)>.01)throw Error('Wrong lift level '+w.y)
    }
  }
  if(name==='Myyrmäki'){
    const exit=frame(-5040.6935,-10213.5925,.03426,.999413)
    const [side,x,z,ax,az,nx,nz]=key==='P-0'?
      [1,-5052.757,-10213.179,-5052.377,-10199.764,-5048.585,-10302.142]:
      [-1,-5028.63,-10214.006,-5029.161,-10226.698,-5039.13,-10303.362]
    const len=Math.hypot(ax-x,az-z),at=frame(x,z,(ax-x)/len,(az-z)/len)
    const spine=z=>[nx+(z-nz)*.043+side*.37,z]
    const bx=side>0?-5053.5:-5034.5
    go(spine(w.z));go([nx,nz]);go([bx,-10338]);go([bx,-10340]);go([bx,-10338]);go([nx,nz])
    go(spine(z));go(at(-4.3,-.55));go(at(0,-.55));go(at(0,-2.61))
    lift()
    go(at(0,-.55));go(at(-4.3,-.55));go(spine(z))
    go(spine(az));go(at(-2.98,len));go(at(-2.98,len-1.14))
    wait(25)
    if(w.y>29.2)throw Error('Escalator did not descend')
    go(at(-2.98,0));go(exit(0,0));go(exit(0,32));go(exit(0,0));go(at(-1.74,0));go(at(-1.74,1.93))
    wait(25)
    if(w.y<34.7)throw Error('Escalator did not ascend')
    go(at(-1.74,len));go(spine(az));go(spine(origin[1]));go(origin)
  }else{
    const [x,z,dx]=name==='Louhela'?[-5097.1054,-11196.415,-.244]:[-5163.4,-11942,.121]
    const dz=-Math.sqrt(1-dx*dx),at=frame(x,z,dx,dz)
    const s=(w.x-x)*dx+(w.z-z)*dz,r=Math.sign((w.z-z)*dx-(w.x-x)*dz)*2
    go(at(r,s));go(at(r,1));go(at(1.48,1));go(at(1.48,-2.1))
    lift()
    go(at(1.48,1));go(at(-1.27,1));go(at(-1.27,-16));go(at(22,-16));go(at(-22,-16))
    go(at(-1.27,-16));go(at(-1.27,1));go(at(-2,1))
    const [nx,nz,tx,len]=name==='Louhela'?[-5144.056,-11372.226,-.245,74]:[-5139.441,-12176.46,.062,40]
    const north=frame(nx,nz,tx,-Math.sqrt(1-tx*tx))
    go(at(-2,75));go(north(0,0));go(north(0,len));go(north(4,len));go(north(-4,len))
    go(north(0,len));go(north(0,0));go(at(-2,75));go(at(-2,1));go(at(r,1));go(at(r,s));go(origin)
  }
  if(Math.abs(w.y-top)>.1)throw Error('Wrong return height '+w.y)
  if(!g.board())throw Error('Could not board after returning to the train')
  ratikka.stage.frame(1/hz,{})
  return [ratikka.stage.gl.getError(),ratikka.stage.city.failed.size]
}"""


def check(preview):
    with eastern_city(preview, 'kivenlahti') as url, chromium() as browser:
        page = browser.new_page(viewport={'width': 960, 'height': 600})
        errors = []
        page.on('pageerror', lambda error: errors.append(error.stack))
        page.goto(url, wait_until='commit')
        page.wait_for_function('window.__ratikkaSmoke', timeout=240000)
        for key in ('12-0', '12-1'):
            control = page.evaluate("""async key=>{
              const a=ratikka,g=a.game,run=g.table.next(key,0,28800)[0].run
              await a.start({key,mode:'drive',time:run.start-20,number:36})
              for(const hz of [15,60])for(let i=0;i<5;i++)a.stage.frame(1/hz,{})
              return [g.key,a.stage.gl.getError(),a.stage.city.failed.size]
            }""", key)
            assert control == [key, 0, 0], control
        for name in ('Louhela', 'Martinlaakso', 'Myyrmäki'):
            for key in ('I-0', 'P-0'):
                for hz in (15, 60):
                    print(name, key, hz, flush=True)
                    call = page.evaluate("""async ([name,hz,key])=>{
                      const a=ratikka,g=a.game,index=g.routes[key].stops.findIndex(s=>s.name===name)
                      const {run,offset}=g.table.next(key,0,28800)[0]
                      await a.start({key,mode:'ride',time:run.arrive[index]+3+offset,rideId:run.uid,
                        offset,index,s:g.routes[key].stops[index].s,view:'aisle'})
                      a.stage.frame(1/hz,{})
                      return [g.alight(),g.board(),g.alight()]
                    }""", [name, hz, key])
                    assert call == [True, True, True], call
                    result = page.evaluate(WALK, [name, hz, key])
                    assert result == [0, 0], result
                    assert not errors, errors


if __name__ == '__main__':
    parser = ArgumentParser(description=__doc__)
    parser.add_argument('preview', type=Path)
    check(parser.parse_args().preview)
