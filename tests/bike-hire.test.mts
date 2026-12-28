import {isSessionSave} from '../web/travel/session.js'
import assert from 'node:assert/strict'
import {test} from 'node:test'
import {BikeHire} from '../web/travel/bike-hire.js'
import {tramSession} from './fixtures/tram-session.mjs'
import {journeyCommand} from '../web/ui/journey-command.js'
import {surfacePrompt} from '../web/ui/prompt.js'
import {occupied,stations} from '../web/travel/city-bikes.js'

test('take, walk the bike, ride and return at the far end of another rack',()=>{
  const a={...stations[0],x:0,z:0,yaw:0,docks:24,bikes:16}
  const b={...a,x:200,bikes:23}
  const hire=new BikeHire([a,b])
  const p={x:-8,y:0,z:1.55,bearing:0}
  const ground={surface:()=>({y:0,blocked:false})}
  function use(label:string){
    const offer=hire.offer(p,ground)
    assert.ok(offer)
    assert.equal(offer.label,label)
    return hire.use(offer,p)
  }
  use('Take a bike')
  assert.equal(a.bikes,15)
  p.x=100
  use('Get off')
  assert.equal(hire.pushing,true)
  use('Ride bike')
  p.x=208
  use('Return bike')
  assert.equal(b.bikes,24)
  assert.equal(hire.ride,undefined)
  use('Take a bike')
  hire.reset()
  p.y=6
  assert.equal(hire.offer(p,ground),undefined)
})

test('empty stations, full racks, abandoned trips and repeated taps conserve bikes',()=>{
  const a={...stations[0],x:0,z:0,yaw:0,docks:6,bikes:0}
  const b={...a,x:30,bikes:6}
  const hire=new BikeHire([a,b])
  const p={x:0,y:0,z:1,bearing:0}
  const ground={surface:()=>({y:0,blocked:false})}
  assert.equal(hire.offer(p,ground),undefined)
  p.x=30
  const offer=hire.offer(p,ground)
  assert.ok(offer)
  hire.use(offer,p)
  hire.use(offer,p)
  assert.equal(b.bikes,5)
  a.bikes=6
  p.x=0
  assert.equal(hire.offer(p,ground)?.label,'Get off')
  hire.reset()
  assert.equal(b.bikes,6)
  assert.equal(hire.ride,undefined)
})

test('the street prompt and transfer action move only the bike nearest the player',()=>{
  const game=tramSession('walk'),row=stations.find(s=>s.name==='Karhupuisto')!
  const before=Array.from({length:row.docks},(_,i)=>occupied(row,i))
  const p=game.walker!
  p.x=row.x-row.docks*.375*Math.cos(row.yaw)
  p.z=row.z+row.docks*.375*Math.sin(row.yaw)
  const prompt=()=>surfacePrompt(game,{served:false,departing:false})
  assert.deepEqual(prompt(),{action:'transfer',label:'Take a bike'})
  game.elapsed=60
  assert.deepEqual(journeyCommand('transfer',game),{transition:true})
  assert.ok(game.bicycle)
  assert.deepEqual(before.map((_,i)=>occupied(row,i)),before.map((full,i)=>full&&i!==before.indexOf(true)))
  p.x+=30
  assert.deepEqual(prompt(),{action:'transfer',label:'Get off'})
  game.elapsed+=5
  assert.match(prompt()?.detail??'',/^Free dock/)
  journeyCommand('transfer',game)
  assert.ok(game.hire.pushing)
  game.stride(1/60,{forward:1})
  assert.equal(prompt()?.label,'Ride bike')
  journeyCommand('transfer',game)
  p.x-=30
  assert.equal(prompt()?.label,'Return bike')
  assert.deepEqual(journeyCommand('transfer',game),{transition:true})
  assert.equal(game.bicycle,undefined)
  assert.deepEqual(before.map((_,i)=>occupied(row,i)),before)
})

test('one press after a fall restores the same heading',()=>{
  const game=tramSession('walk'),row=stations[0],p=game.walker!
  Object.assign(p,{x:row.x,z:row.z,bearing:.7})
  journeyCommand('transfer',game)
  const bike=game.bicycle!
  bike.speed=5
  for(let i=0;i<70;i++)game.stride(1/60,{forward:1})
  bike.slip()
  assert.equal(surfacePrompt(game,{served:false,departing:false})?.label,'Get up')
  const heading=bike.heading
  journeyCommand('transfer',game)
  assert.equal(bike.fallen,false)
  assert.equal(p.bearing,heading)
  assert.equal(bike.speed,0)
  game.hire.reset()
})

test('passing a tram door cannot board the rider or take a bike aboard',()=>{
  const game=tramSession('walk'),p=game.walker!
  assert.ok(game.wait())
  const entry=game.boardable()
  assert.ok(entry)
  const station={...stations[0],x:p.x,z:p.z,bikes:2}
  game.hire.use({label:'Take a bike',station,near:0},p)
  assert.equal(game.boardable(),null)
  assert.equal(game.board(entry),false)
  game.hire.use({label:'Get off'},p)
  assert.equal(game.boardable(),null)
  game.hire.use({label:'Return bike',station,near:0},p)
  assert.ok(game.board())
})

test('the nearest return skips full racks and keeps dismount available at one',()=>{
  const a={...stations[0],x:0,z:0,docks:6,bikes:4}
  const b={...a,x:90,bikes:6}
  const c={...a,x:120,bikes:5}
  const hire=new BikeHire([a,b,c]),p={x:90,z:0,y:0,bearing:0}
  const ground={surface:()=>({y:0,blocked:false})}
  assert.equal(hire.destination(p),undefined)
  hire.use({label:'Take a bike',station:a,near:0},p)
  assert.deepEqual(hire.destination(p),{station:c,metres:30})
  const full=hire.offer(p,ground)
  assert.deepEqual(full,{label:'Get off',full:true})
  hire.use(full!,p)
  assert.deepEqual(hire.offer(p,ground),{label:'Ride bike',full:true})
  b.bikes--
  assert.equal(hire.destination(p)?.station,b)
  hire.use(hire.offer(p,ground)!,p)
  assert.equal(hire.destination(p),undefined)
})

test('a glancing wheel coasts along a bench, a frontal hit stops and a stopped rider can turn away',()=>{
  for(const angle of [0,Math.PI/9,-Math.PI/9]){
    const game=tramSession('walk'),p=game.walker!
    const side=angle<0?-1:1
    Object.assign(p,{x:angle?side*.5+Math.sin(angle)*.5:0,z:.55+Math.cos(angle)*.5,bearing:-angle})
    game.hire.use({label:'Take a bike',station:{...stations[0]},near:0},p)
    game.solids!.stand([{x:0,y:p.y,z:0,r:.25,dz:angle?.68:0,dx:angle?0:.68}])
    const bike=game.bicycle!
    bike.speed=4
    for(let i=0;i<120;i++){
      game.stride(1/120,{})
      if(angle)assert.ok(side*p.x>=.5-1e-6)
      else assert.ok(p.z>=.5-1e-6)
    }
    if(angle){
      assert.ok(bike.speed>3.4&&p.z<-1.5)
      assert.ok(Math.abs(bike.heading)<1e-6)
    }else{
      assert.equal(bike.speed,0)
      assert.equal(p.x,0)
      for(let i=0;i<120;i++)game.stride(1/120,{right:1})
      for(let i=0;i<120;i++)game.stride(1/120,{forward:1})
      assert.ok(p.x>.6)
    }
  }
})

test('brushing a bin deflects the wheel without crossing its edge',()=>{
  const game=tramSession('walk'),p=game.walker!
  Object.assign(p,{x:.42,z:2,bearing:0})
  game.hire.use({label:'Take a bike',station:{...stations[0]},near:0},p)
  game.solids!.stand([{x:0,y:p.y,z:0,r:.2}])
  const bike=game.bicycle!
  bike.speed=4
  for(let i=0;i<120;i++){
    game.stride(1/120,{})
    assert.ok(Math.hypot(p.x,p.z)>=.45-1e-6)
  }
  assert.ok(p.x>.45&&p.z<-1&&bike.speed>3)
  assert.ok(bike.heading>0&&bike.heading<=Math.PI/6)
})

for(const speed of [2.2,7.4])for(const angle of [0,Math.PI/4,Math.PI/2,Math.PI]){
  test(`at ${speed} m/s the front tyre clears a car approached at ${angle} radians`,()=>{
    for(const parked of [true,false]){
      const game=tramSession('walk'),p=game.walker!
      const car={x:24,y:p.y,z:24,h:2.43,w:.95,tx:1,tz:0}
      const dx=Math.cos(angle),dz=Math.sin(angle)
      Object.assign(p,{x:24+6*dx,z:24+6*dz,bearing:Math.atan2(-dx,dz)})
      if(parked)game.solids!.stand([{...car,car,r:0}])
      else game.roads={stopped:[car],room:()=>Infinity,advance(){}}
      game.hire.use({label:'Take a bike',station:{...stations[0]},near:0},p)
      const bike=game.bicycle!
      bike.speed=speed
      for(let i=0;i<240&&bike.speed;i++)game.stride(1/60,{run:true,forward:bike.speed>speed?0:speed===2.2?.08:1})
      const distance=Math.hypot(p.x-car.x,p.z-car.z)
      const edge=Math.min(car.h/Math.abs(dx),car.w/Math.abs(dz))
      assert.equal(bike.speed,0)
      assert.ok(distance>=edge+.884&&distance<edge+1.25)
    }
  })
}

test('the front tyre stops at a wall and the rider can turn and leave',()=>{
  const game=tramSession('walk'),p=game.walker!
  Object.assign(p,{x:0,z:4,bearing:0})
  game.ground!.move=(q,dx,dz)=>{
    if(q.z+dz<.32)return false
    q.x+=dx;q.z+=dz;return true
  }
  game.hire.use({label:'Take a bike',station:{...stations[0]},near:0},p)
  for(let i=0;i<180;i++)game.stride(1/60,{forward:1})
  assert.ok(p.z>.9&&p.z<1)
  assert.equal(game.bicycle!.speed,0)
  for(let i=0;i<90;i++)game.stride(1/60,{right:1})
  for(let i=0;i<90;i++)game.stride(1/60,{forward:1})
  assert.ok(p.z>2)
})

test('only a shallow approach follows the wall tangent',()=>{
  for(const angle of [.2,1.1]){
    const game=tramSession('walk'),p=game.walker!
    const heading=Math.PI/2-angle
    Object.assign(p,{x:0,z:.32+.6*Math.sin(angle),bearing:heading})
    game.ground!.move=(q,dx,dz)=>{
      q.x+=dx;q.z=Math.max(.32,q.z+dz);return true
    }
    game.hire.use({label:'Take a bike',station:{...stations[0]},near:0},p)
    game.bicycle!.speed=4
    game.stride(1/60,{forward:1})
    if(angle<.3){
      assert.ok(Math.abs(game.bicycle!.heading-Math.PI/2)<1e-6)
      assert.ok(game.bicycle!.speed>3)
    }else assert.equal(game.bicycle!.speed,0)
  }
})

test('Continue keeps the hired bike through riding, a fall and pushing without taking another bike',()=>{
  const game=tramSession('walk'),row=stations[0],count=row.bikes
  const resume=()=>{
    const saved:unknown=JSON.parse(JSON.stringify(game.save()))
    assert.ok(isSessionSave(saved,game.routes))
    game.start(saved)
    assert.equal(row.bikes,count-1)
  }
  try{
    Object.assign(game.walker!,{x:row.x,z:row.z,bearing:.7})
    journeyCommand('transfer',game)
    for(let i=0;i<180;i++)game.stride(1/60,{forward:1})
    const {heading,speed}=game.bicycle!
    assert.ok(speed>2.1)
    resume()
    assert.equal(game.bicycle?.heading,heading)
    assert.equal(game.bicycle?.speed,speed)
    for(let i=0;i<70;i++)game.stride(1/60,{forward:1})
    game.bicycle!.slip()
    resume()
    assert.equal(game.bikeOffer()?.label,'Get up')
    journeyCommand('transfer',game)
    journeyCommand('transfer',game)
    resume()
    assert.equal(game.bikeOffer()?.label,'Ride bike')
    Object.assign(game.walker!,{x:row.x,z:row.z})
    journeyCommand('transfer',game)
    assert.equal(row.bikes,count)
    assert.equal(game.hire.active,false)
  }finally{game.hire.reset()}
})

test('a fresh session restores a single hire and rejects damaged bike saves',()=>{
  const game=tramSession('walk'),row=stations[0],count=row.bikes
  Object.assign(game.walker!,{x:row.x,z:row.z})
  journeyCommand('transfer',game)
  const saved=game.save()
  game.hire.reset()
  assert.ok(saved?.mode==='walk'&&saved.bike)
  for(const patch of [{station:''},{index:-1},{ride:{heading:0,speed:5,down:1}},{ride:{}}])
    assert.equal(isSessionSave({...saved,bike:{...saved.bike,...patch}},game.routes),false)
  const fresh=tramSession()
  try{
    fresh.start(saved)
    assert.equal(fresh.bikeOffer()?.label,'Return bike')
    assert.equal(row.bikes,count-1)
    fresh.start({mode:'drive',key:fresh.key,time:100})
    assert.equal(row.bikes,count)
    assert.equal(fresh.hire.active,false)
  }finally{fresh.hire.reset()}
})
