"""Render both Ring Rail interchanges and walk the four HSL exit routes."""
from argparse import ArgumentParser
from base64 import b64decode
from pathlib import Path
from qa.browser import OUT
from qa.immersion import expose_player
from qa.regional_selector import ROOT, chromium, pinned_city


def check(page, url, output):
    output.mkdir(parents=True, exist_ok=True)
    errors = []
    page.on('pageerror', lambda e: errors.append(e.stack))
    page.on('console', lambda m: errors.append(m.text) if m.type == 'error' else None)
    expose_player(page)
    page.goto(url, wait_until='commit')
    page.wait_for_function('window.player?.subway?.cityJourney', timeout=180000)
    print(page.evaluate("""async()=>{
      const a=player,s=a.stage,g=a.game,gl=s.gl
      a.loading=true
      for(const key of ['12-0','12-1'])for(const hz of [15,60]){
        await s.prepare({mode:'drive',key,index:0,time:30600,view:'cab'})
        for(let i=0;i<5;i++)s.frame(1/hz,{})
        if(g.key!==key||gl.getError()||s.city.failed.size)throw Error('Line 12 '+key)
      }
      return '12-0, 12-1 at 15 and 60 Hz'
    }"""))
    for hz in (15, 60):
        for key in ('I-0', 'P-0'):
            for door in range(4):
                result = page.evaluate("""async ([key,hz,door])=>{
                  const {stage:s,game:g}=player,gl=s.gl
                  const {entrances,end}=await import('/stations/rail/airport-plan.js'),{xyz}=await import('/render/mesh.js')
                  const e=entrances[door],f=e.platform
                  const index=g.routes[key].stops.findIndex(v=>v.name===e.station)
                  const {run,offset}=g.table.next(key,0,28800)[0]
                  await s.prepare({key,mode:'ride',time:run.arrive[index]+3+offset,rideId:run.uid,
                    offset,index,s:g.routes[key].stops[index].s,view:'aisle'})
                  s.frame(1/hz,{})
                  for(const d of g.interior.portals(g.route,g.train)){
                    const v=d.point(2.39),hit=g.ground.surface(v.x,v.z,d.y+.55)
                    if(hit.kind!=='platform'||hit.blocked)throw Error('Door '+JSON.stringify(hit))
                  }
                  if(!g.alight())throw Error('Alight '+key)
                  const p=g.walker,origin=[p.x,p.y,p.z],shots={}
                  async function view(label,bearing,pitch=0){
                    p.bearing=bearing;p.pitch=pitch;s.lens.adoptSharedWalkFloor(p)
                    await s.city.prepare(g.pose)
                    s.frame(1/hz,{})
                    if(gl.getError()||s.city.failed.size)throw Error('Render '+label)
                    if(hz===15)shots[label]=s.display.domElement.toDataURL('image/jpeg',.9).split(',')[1]
                  }
                  const look=Math.atan2(f.tx,-f.tz)
                  await view('platform',look)
                  function walk([x,y,z]){
                    if(!g.ground.move(p,x-p.x,z-p.z)||Math.abs(y-p.y)>.25)
                      throw Error(JSON.stringify([key,e.name,p,[x,y,z]]))
                  }
                  const lane=e.station==='Aviapolis'?1.6:1,toe=xyz(f,lane,0,-6),axis=s.paths.rata.airportTunnel[e.station==='Aviapolis'?'aviapolis':'airport']
                  const closest=([x,,z])=>axis.reduce((best,a,i)=>Math.hypot(x-a[0],z-a[2])<
                    Math.hypot(x-axis[best][0],z-axis[best][2])?i:best,0)
                  // Benches, shelters and cabinets stand along the middle of both platforms. Keep to the side of the train.
                  const a=closest(origin),b=closest(toe),step=Math.sign(b-a),route=[],near=axis[a],next=axis[a+1]
                  const aside=3.5*Math.sign((origin[2]-near[2])*(next[0]-near[0])-(origin[0]-near[0])*(next[2]-near[2]))
                  for(let j=a;j!==b+step;j+=step){
                    const [x,,z]=axis[j],[u,,v]=axis[j+1],length=Math.hypot(u-x,v-z)
                    route.push([x-(v-z)/length*aside,f.y,z+(u-x)/length*aside])
                  }
                  route.forEach(walk)
                  walk(toe)
                  await view('bank',look,.23)
                  const via=[end(f,lane,1.5),end(f,0,2.4),...e.hall.slice(1,-1)]
                  for(const [i,point] of via.entries()){
                    walk(point)
                    if(i===1){
                      const next=via[2]
                      await view('transfer',Math.atan2(next[0]-p.x,p.z-next[2]))
                    }
                  }
                  const stairs=[]
                  for(const flight of e.flights){
                    const start=xyz(flight,lane,0,-3.6),finish=end(flight,lane,2)
                    walk(start)
                    await view(stairs.length?'flight'+stairs.length/2:'hall',Math.atan2(flight.tx,-flight.tz),.28)
                    walk(finish)
                    stairs.push(start,finish)
                  }
                  const street=e.street.slice(1)
                  if(door===3)await view('travel-centre',Math.atan2(street[1][0]-p.x,p.z-street[1][2]))
                  street.forEach(walk)
                  const q=e.street.at(-2)
                  await view('entrance',Math.atan2(q[0]-p.x,p.z-q[2]))
                  const length=Math.hypot(p.x-q[0],p.z-q[2])
                  if(!g.ground.move(p,(p.x-q[0])*2/length,(p.z-q[2])*2/length))
                    throw Error('Street threshold '+e.name+' '+JSON.stringify(p))
                  ;[...street].reverse().forEach(walk)
                  const rail=g.ground.rata
                  function ride(entry,cabin,target,exit){
                    walk(entry)
                    const tick=()=>{for(let j=0;j<hz*82;j++)rail.advanceStreetLifts(p,1/hz)}
                    if(g.railLift(true)?.handled)tick()
                    walk(cabin)
                    if(!g.railLift(true)?.handled)throw Error('Lift '+JSON.stringify(p))
                    tick()
                    if(Math.hypot(p.x-target[0],p.y-target[1],p.z-target[2])>.1)throw Error('Arrival '+e.name)
                    walk(exit)
                  }
                  const u=e.flights[0],h=e.street[0][1]
                  const r=[2.4,-2.4,-2.4,2.4][door]
                  const lower=[xyz(f,r,0,f.length+7.8),xyz(f,r,0,f.length+5.8),end(f,r,5.8),end(f,r,3.8)]
                  const d=door===2?-6.8:-5.4,v=door===2?0:1
                  const upper=door<2?[xyz(u,3.7,0,-.8),xyz(u,3.7,0,.97),end(u,3.7,-.97),end(u,3.7,.8)]:
                    [xyz(u,v,0,d+2),xyz(u,v,0,d),xyz(u,v,h-u.y,d),xyz(u,v,h-u.y,d-2)]
                  const hall=[end(f,0,2.4),...e.hall.slice(1,-1),xyz(u,0,0,-3.6)]
                  const side=Math.sign(r)*4.3
                  const bypass=[toe,xyz(f,side,0,-3),xyz(f,side,0,f.length+7.8)]
                  walk(stairs.at(-1))
                  if(door>=2)walk(end(e.flights.at(-1),door===2?1:-1,8.9))
                  ride(...upper.slice().reverse())
                  hall.slice().reverse().forEach(walk)
                  ride(...lower.slice().reverse())
                  bypass.slice().reverse().forEach(walk)
                  bypass.forEach(walk)
                  ride(...lower)
                  hall.forEach(walk)
                  ride(...upper)
                  if(door>=2)walk(end(e.flights.at(-1),door===2?1:-1,8.9))
                  ;[...route,toe,...via,...stairs].reverse().forEach(walk)
                  walk(origin)
                  if(!g.wait()||!g.board()||!g.key.startsWith(key))throw Error('Board '+key+' '+e.name)
                  s.frame(1/hz,{})
                  return {name:e.name,shots}
                }""", [key, hz, door])
                print(key, hz, result['name'])
                for view, data in result['shots'].items():
                    (output / f'{key}-{door}-{view}.jpg').write_bytes(b64decode(data))
    print(page.evaluate("""async()=>{
      const {entrances,end}=await import('/stations/rail/airport-plan.js'),{xyz}=await import('/render/mesh.js')
      const g=player.game,rail=g.ground.rata
      let rides=0
      // A station far away is not built.
      const near=({x,z})=>player.stage.city.prepare({x,z,tx:0,tz:1},()=>{},true)
      for(const hz of [15,60])for(const [i,e] of entrances.entries()){
        await near(e.platform)
        const a=e.platform,b=e.flights[0],h=e.street[0][1]
        const r=[2.4,-2.4,-2.4,2.4][i]
        function ride(bottom,top,lower,upper){
          const p={x:bottom[0],y:bottom[1],z:bottom[2]}
          const tick=()=>{for(let j=0;j<hz*82;j++)rail.advanceStreetLifts(p,1/hz)}
          function walk([x,y,z]){
            if(!g.ground.move(p,x-p.x,z-p.z)||Math.abs(y-p.y)>.12)
              throw Error('Lift door '+JSON.stringify([e.name,p,[x,y,z]]))
          }
          function call(){
            // A car that already waits here needs no call.
            if(rail.lift(p,true)?.handled)tick()
          }
          call()
          for(const [from,to,exit] of [[lower,upper,top],[upper,lower,bottom]]){
            walk(from)
            if(rail.canSave(p)||!rail.lift(p,true)?.handled)throw Error('Cabin '+JSON.stringify(p))
            tick()
            if(Math.hypot(p.x-to[0],p.y-to[1],p.z-to[2])>.1)throw Error('Travel '+JSON.stringify([p,to]))
            walk(exit)
            rides++
          }
        }
        ride(xyz(a,r,0,a.length+7.8),end(a,r,3.8),xyz(a,r,0,a.length+5.8),end(a,r,5.8))
        if(i<2){
          for(const offset of [3.7,5.83])ride(xyz(b,offset,0,-.8),end(b,offset,.8),xyz(b,offset,0,.97),end(b,offset,-.97))
        }else{
          const d=i===2?-6.8:-5.4,u=i===2?0:1
          ride(xyz(b,u,0,d+2),xyz(b,u,h-b.y,d-2),xyz(b,u,0,d),xyz(b,u,h-b.y,d))
        }
      }
      const {escalatorSpeed}=await import('/stations/parts/escalator/index.js')
      let belts=0
      for(const hz of [15,60])for(const e of entrances)for(const f of [e.platform,...e.flights]){
        await near(f)
        for(const side of [-1,1]){
          const [x,y,z]=xyz(f,side*(e.station==='Aviapolis'?1.6:1),f.rise/2,f.length/2),p={x,y,z}
          for(let j=0;j<hz;j++)rail.advanceStreetLifts(p,1/hz)
          if((p.y-y)*side<.15||Math.abs(Math.hypot(p.x-x,p.z-z)-escalatorSpeed(f.length,f.rise))>.001)
            throw Error('Escalator '+JSON.stringify([e.name,hz,p]))
          belts++
        }
      }
      return {rides,belts}
    }"""))
    assert not errors, errors


if __name__ == '__main__':
    parser = ArgumentParser()
    parser.add_argument('candidate', type=Path)
    parser.add_argument('--web', type=Path, default=ROOT/'web')
    args = parser.parse_args()
    with pinned_city(args.candidate.resolve(), args.web.resolve()) as url, chromium() as browser:
        check(browser.new_page(viewport={'width': 880, 'height': 550}), url, OUT / 'airport')
