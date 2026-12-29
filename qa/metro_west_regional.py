"""Replay scheduled M1 lift journeys on the loopback regional city."""
import argparse
from base64 import b64decode, b64encode
from pathlib import Path

from qa.browser import OUT, ROOT, chromium, hardware
from qa.regional_rooms import expose_player
from qa.regional_selector import pinned_city
from qa.metro_planner import launch_metro, select_metro

TRIP = """
async ([n,d,hz,fixture,exit])=>{
 const a=ratikka,{stage,subway}=a,ground=stage.city.ground
 const id=String(2000100+n),room=stage.westRooms.find(r=>r.station===id)
 const j=a.metro.journey,route=j.service.forLine('M1')[d],index=route.stations.findIndex(s=>s.id===id)
 const station=route.stations[index],dt=1/hz
 const {stationFrame}=await import('/stations/parts/platforms/frame.js'),frame=stationFrame(station)
 const pos=()=>a.metro?.journey.person??a.game.walker
 const check=(v,msg)=>{if(!v)throw Error(msg+' '+JSON.stringify(pos()))}
 const label=exit??['A','A','A','B','A','A','D','A'][n-4]
 const door=room.points.find(p=>p.label===label)
 await stage.city.prepare({...door,tx:0,tz:1})
 check(ground.tiles.has(Math.floor(door.x/192)+'_'+Math.floor(door.z/192)),'missing tile')
 j.start({mode:'ride',direction:d,index:index-1,time:43200,line:'M1'})
 a.game.startOnFoot(j.clock,j.person)
 a.metro.reset()
 const before=j.train.run.id,shots={}
 function render(name){
  a.metro.render(stage.display,dt,false)
  check(!stage.gl.isContextLost()&&!stage.gl.getError()&&!stage.city.failed.size,name)
  shots[name]=stage.display.domElement.toDataURL('image/jpeg',.82).split(',')[1]
 }
 a.metro.choose('cab')
 for(let i=0;i<300*hz&&!j.walking;i++){
  j.advance(dt,{})
  if(!shots.approach&&j.train&&route.stops[index].s-j.train.s<120)render('approach')
  if(j.station.id===id&&j.canAlight()){render('cab');j.alight()}
 }
 check(j.walking&&shots.approach,'arrival')
 render('platform')
 const start={...j.person}
 const walk=([x,,z])=>{
  const count=Math.ceil(Math.hypot(x-pos().x,z-pos().z)*hz/1.6)
  for(let i=count;i>0;i--){
   const k=a.metro?.journey,p=pos(),from=[p.x,p.y,p.z],dx=(x-p.x)/i,dz=(z-p.z)/i
   p.bearing=Math.atan2(dx,-dz)
   if(k){
    check(k.move(p,dx,dz),'metro to '+[x,z])
    k.advance(dt,{})
    subway.leaveStation(from,a.metro)
   }else{
    check(ground.move(p,dx,dz),'ground to '+[x,z])
    if(n===10&&label==='A')check(p.y>18&&Math.abs(p.y-from[1])<.25,'Solmutori grade')
    subway.surface()
   }
  }
 }
 const views=new Map()
 const legs=[],go=p=>legs.push(p),lift=()=>legs.push(null,legs.at(-1))
 const deck=(u,v)=>go(frame.world([u,0,v]))
 const [edge,,side]=frame.local([start.x,start.y,start.z])
 const lane=Math.sign(side)*4
 const end=(east,v=lane)=>{deck(edge,v);deck(east?frame.length-4:4,v)}
 if(n===4&&label==='C'){
  end(true)
  for(const [x,z] of [[-9084.8,-537.38],[-9074.29,-537.38]])go([x,0,z])
  lift();go([-9076,0,-537.38]);go([-9076,0,-535.3]);go([-9074.35,0,-535.3]);lift()
  go([-9073.15,0,-535.3]);go([-9072.585,0,-535.092]);go([-9069.563,0,-534.013])
 }else if(n===4){
  end(false)
  go([-9173.2,0,-540.507])
  for(const [x,z] of [[-9174,-545.67],[-9218.514,-545.67]])go([x,0,z])
  lift();go([-9231,0,-545.67]);go([-9231,0,-558.37]);go([door.x-1,0,door.z])
 }else if(n===5){
  const {niittykumpuRoute}=await import('/stations/metro/niittykumpu/access.js')
  const path=niittykumpuRoute('A',[0,0])
  deck(edge,lane);deck(72.3,lane)
  for(const l of [...path.legs].reverse().slice(1)){go(l.b);if(l.mode==='lift')lift()}
  go([door.x+Math.sin(door.bearing)*1.5,0,door.z-Math.cos(door.bearing)*1.5])
 }else if(n===6){
  const {itinerary}=await import(fixture),{eastWorld}=await import('/stations/metro/matinkyla/east.js')
  end(true,d?-4:4)
  for(const l of itinerary('A',true,true,d?-1.3:-3.6))if(typeof l==='number')lift();else go(eastWorld([l[0],0,l[1]]))
  go([door.x+Math.sin(door.bearing)*2,0,door.z-Math.cos(door.bearing)*2])
 }else if(n===7){
  const {finnooWestPlan}=await import('/stations/metro/finnoo/west.js'),{meritiePlan}=await import('/stations/metro/finnoo/meritie.js')
  const plan=finnooWestPlan(station),{world,local}=plan,{hall,long,run}=meritiePlan(plan)
  const [u,v]=local(start.x,start.z),w=Math.sign(v)*2.95,k=d?3.95:1.45
  for(const [x,z] of [[u,w],[2,w],[2,k],[18.3,k]])go(world(x,0,z))
  lift()
  for(const [x,z] of [[22.5,k],[22.5,-15],[26,-24]])go(world(x,0,z))
  go(long.world(-3,0,4.5));go(long.world(.97,0,4.5));legs.push(null);go(long.world(run-.97,0,4.5));go(long.world(70,0,4.5))
  for(const [x,z] of [[-6,11],[0,5],[0,-3],[0,-8]])go(hall.world(x,0,z))
 }else if(n===8){
  const {kaitaaAccess}=await import('/stations/metro/kaitaa/access.js'),r=kaitaaAccess(station,'light')
  const at=(u,v)=>go(r.world(u,0,v))
  end(true)
  at(-5.33,-4.55);at(9.35,-4.55);at(11.1,-4.55);lift();at(12.85,-4.55);at(14,-4.55);at(19,-3.85);at(31.94,-5.25);at(35,-12)
  go(r.streetPoint(-.6));go(r.streetPoint(6));r.dispose()
 }else if(n===9){
  const {soukkaPlan}=await import('/stations/metro/soukka/plan.js'),{east,doors}=soukkaPlan(station)
  end(true)
  for(const [u,v] of [[-5,3],[9.3,3],[9.3,1.7],[9.3,0]])go(east.world(u,0,v))
  lift()
  for(const [u,v] of [[9.3,-1.7],[9.3,-3],[4,-3],[0,-6]])go(east.world(u,0,v))
  go(doors[0].at(-.7));go(doors[0].at(doors[0].length))
 }else if(n===10){
  const {espoonlahtiAccess}=await import('/stations/metro/espoonlahti/access.js'),r=espoonlahtiAccess(station,'light')
  const west=label==='C'||label==='D'||label==='E',upper=label==='C'||label==='A'
  const {world,layout:{low,high,lift:u}}=west?r.west:r.east
  const sill=upper?high:low
  end(!west)
  const at=(u,v)=>go(world(u,0,v))
  for(const [x,z] of [[-3,1.9],[2,1.9],[u-1.8,1.9],[u,1.9]])at(x,z)
  lift();at(u+1.8,1.9);at(56,1.9)
  if(label==='A'){
   at(56,6);at(66,10);at(80,10);at(82.2,10);at(84,10);lift()
   at(85.8,10);at(89,10);at(95,6)
  }else if(upper){
   at(56,-4);at(68,-25);at(68,-27);at(68,-28.8);lift()
   at(68,-30.6);at(68,-33);at(75,-43);at(79,-44)
  }else{
   at(56,west?6:8);at(west?47.5:35.6,36)
  }
  if(label==='E'){
   for(const [x,z] of [[-16217,2142],[-16226.179,2121.214],[-16233.308,2108.82],[-16229.958,2105.674],
                       [-16218.897,2095.749],[-16216.32,2093.38]])go([x,0,z])
  }else for(const distance of [-3.5,-1,3.5])at(...sill.at(distance))
  if(label==='A'){
   for(const [d,v] of [[5.6,.3],[10,8.5],[14,6],[15,4],[17.6,2.9],[21.7,-8.4],[25.3,-13.4],[27,-14.5],[30.3,-13.4],[35,-13.4]]){
    at(...high.at(d,v))
    if(d===5.6||d===17.6)views.set(legs.at(-1),d===5.6?'Solmutori':'ramp')
   }
   const point=(d,v)=>{const [u,w]=high.at(d,v);return world(u,high.y,w)}
   const [x,y,z]=point(5,0)
   check(ground.surface(x,z,y).y===y&&ground.surface(x,z,10).y<14,'Solmutori levels')
   const [a,,b]=point(9,0),[c,,e]=point(11,0)
   check(!ground.move({x:a,y,z:b},c-a,e-b),'Solmutori barrier')
  }
  r.dispose()
 }else if(n===11){
  const {kivenlahtiAccess}=await import('/stations/metro/kivenlahti/access.js'),r=kivenlahtiAccess(station,'light')
  const at=(u,v)=>go(r.world(u,0,v))
  at(-5,-6);at(-5,4.6);at(20.5,4.6);at(22.4,4.6);lift();at(26,4.6);at(27,32)
  go(r.streetPoint(-3.6));go(r.streetPoint(18));r.dispose()
 }
 let lifts=0
 function step(p){
  if(p){
   walk(p)
   const view=views.get(p)
   if(view){
    check(!a.metro&&a.game.walking,'Solmutori street')
    stage.lens.reset();stage.frame(0,{})
    shots[view+(shots[view]?'-return':'')]=stage.display.domElement.toDataURL('image/jpeg',.82).split(',')[1]
   }
   return
  }
  const k=a.metro.journey,from=k.person.y
  render('lift-'+(++lifts))
  check(k.lift(true)?.handled,'lift '+JSON.stringify(k.lift()))
  for(let i=0;i<110*hz;i++)k.advance(dt,{})
  check(Math.abs(from-k.person.y)>1,'lift did not move')
 }
 legs.forEach(step)
 check(!a.metro&&a.game.walking,'street')
 const street={...pos()}
 check(!ground.surface(street.x,street.z,street.y).blocked,'blocked street')
 pos().bearing+=Math.PI
 stage.lens.reset();stage.frame(0,{})
 check(!stage.gl.isContextLost()&&!stage.gl.getError()&&!stage.city.failed.size,'WebGL')
 shots.street=stage.display.domElement.toDataURL('image/jpeg',.82).split(',')[1]
 legs.slice(0,-1).reverse().forEach(step)
 const k=a.metro.journey,dir=n===11?0:d
 if(n===11){
  const {m300DoorFrame}=await import('/vehicles/m300/geometry.js'),{stockGeometry}=await import('/vehicles/metro-stock.js')
  const route=k.service.forLine('M1')[0],stop=route.stops[0],stock=stockGeometry(k.next(0).run.stock)
  const door=m300DoorFrame(route,stop.s,stock.doors.length-1,stop.side,1,stock)
  walk(door.sill.clone().addScaledVector(door.out,1.12).toArray())
 }else walk([start.x,start.y,start.z])
 check(k.wait(dir)&&k.board(true),'boarding')
 for(let i=0;i<5*hz;i++)k.advance(dt,{})
 check(k.mode==='ride'&&k.direction===dir&&k.train.run.id!==before,'return')
 render('reboard')
 return {trip:[station.fi,hz,d,label,street.y,before,k.train.run.id],shots}
}
"""


def check_western_city(url, output, stations):
    fixture = ROOT / 'tests/fixtures/matinkyla-route.mjs'
    module = 'data:text/javascript;base64,' + b64encode(fixture.read_bytes()).decode()
    output.mkdir(parents=True, exist_ok=True)
    with chromium() as browser:
        page = browser.new_page(viewport={'width': 800, 'height': 480})
        page.set_default_timeout(120_000)
        errors = []
        page.on('response', lambda r: errors.append(r.url) if r.status >= 400 else None)
        page.on('pageerror', lambda error: errors.append(str(error)))
        page.on('console', lambda msg: errors.append(msg.text) if 'Shader Error' in msg.text else None)
        expose_player(page)
        page.goto(url, wait_until='commit')
        page.wait_for_function('window.player?.subway?.cityJourney')
        page.evaluate('()=>{window.ratikka=window.player}')
        print(hardware(page), flush=True)
        for key in ('12-0', '12-1'):
            poses = []
            for hz in (15, 60):
                result = page.evaluate('''async ([key,hz])=>{
                  const {stage}=ratikka
                  ratikka.loading=true
                  await stage.prepare({mode:'drive',key,time:43200,s:100,view:'cab'})
                  for(let i=0;i<2*hz/15;i++)stage.frame(1/hz,{})
                  if(stage.game.key!==key||stage.gl.isContextLost()||stage.gl.getError()||stage.city.failed.size)
                    throw Error('Line 12 render failed')
                  return {pose:stage.camera.position.toArray(),pixels:stage.display.domElement.toDataURL().split(',')[1]}
                }''', [key, hz])
                poses.append(result['pose'])
                (output / f'{key}-{hz}.png').write_bytes(b64decode(result['pixels']))
            assert poses[0] == poses[1], poses
            print(key, poses[0], flush=True)
        page.reload(wait_until='commit')
        page.wait_for_function('window.player?.subway?.cityJourney')
        page.evaluate('()=>{window.ratikka=window.player}')
        select_metro(page, 'ride', 5, 1, 'M1', time='12:00')
        launch_metro(page, 'ride', 'M1')
        page.locator('#load').wait_for(state='hidden')
        page.evaluate('ratikka.frame=()=>{}')
        for n in stations:
            for label in ('A', 'B', 'C', 'D', 'E') if n == 10 else ('A', 'C') if n == 4 else (None,):
                for hz in (15, 60):
                    for direction in (1,) if n == 11 else (0, 1):
                        result = page.evaluate(TRIP, [n, direction, hz, module, label])
                        print(*result['trip'], flush=True)
                        for view, pixels in result['shots'].items():
                            name = f"{n}-{result['trip'][3]}-{direction}-{hz}-{view}.jpg"
                            (output / name).write_bytes(b64decode(pixels))
                        if errors:
                            raise RuntimeError(errors)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('candidate', type=Path)
    parser.add_argument('--output', type=Path, default=OUT / 'metro-west-regional')
    parser.add_argument('--stations', type=int, nargs='+', choices=range(4, 12), default=range(4, 12))
    args = parser.parse_args()
    with pinned_city(args.candidate.resolve(), ROOT / 'web') as url:
        check_western_city(url, args.output, args.stations)
