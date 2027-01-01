import test,{type TestContext} from 'node:test'
import assert from 'node:assert/strict'
import {saloon} from '../web/vehicles/commuter/saloon.js'
import {centres,seats,floorAt} from '../web/vehicles/commuter/interior.js'
import {Group,PerspectiveCamera,Raycaster,Vector2,Vector3} from 'three'
import {Session} from '../web/travel/session.js'
import {DutyTable} from '../web/travel/duties.js'
import {Route} from '../web/core/route.js'
import {FixedClock} from '../web/travel/drive.js'
import type {Stock} from '../web/vehicles/stock.js'
import {Lens} from '../web/scene/lens.js'
import {Fleet,aisleCamera,cameraInCar,makeCar,loadValmet} from '../web/scene/fleet.js'
import {x34Spec,sectionPoint} from '../web/vehicles/x34/spec.js'
import {lining,occupied} from '../web/vehicles/saloon/layout.js'
import {valmet} from '../web/vehicles/valmet/interior.js'

const ctx:Record<PropertyKey,unknown>=new Proxy({},{get:(target:Record<PropertyKey,unknown>,key)=>target[key]??(()=>ctx)})
Object.defineProperty(globalThis,'document',{value:{createElement:()=>({getContext:()=>ctx})},configurable:true})
await loadValmet()
globalThis.innerWidth=1200
globalThis.innerHeight=750
const close=(a:number,b:number,tol=1e-6)=>assert.ok(Math.abs(a-b)<tol,`${a} vs ${b}`)
/** Metres that whoever sits here moves back from the window. Nobody's head may be nearer than a seat's width to the eye. */
function back({interior:{seats},number}:Session,i:number,x:number){
  const s=seats[i],moved=(s.x-x)*Math.sign(s.x),folds='fold' in s&&s.fold===true
  if(folds)return
  assert.ok(Math.abs(moved)<1e-6||Math.abs(s.x)>.7&&Math.abs(moved-.42)<1e-6,`seat ${i} moves ${moved}`)
  for(const [n,other] of seats.entries())
    if(n!==i&&occupied(number,n)&&other.section===s.section&&Math.abs(other.z-s.z)<.2)assert.ok(Math.abs(other.x-x)>.4,`seat ${i} looks out of the head on ${n}`)
}
const direction=(c:PerspectiveCamera)=>c.getWorldDirection(new Vector3())

function setup(t:TestContext,stock:Exclude<Stock,'sparakoff'>){
  const route=new Route('test',{line:stock==='x34'?'4':stock==='valmet'?'13':'12',length:100,first:0,last:100,
    stops:[{s:0,side:1},{s:100,side:1}],speed:[10,10],points:[[0,0,0],[0,0,-100]]})
  const number=stock==='x34'?441:stock==='valmet'?109:648
  const car=makeCar(route,'high',number,stock)
  t.after(()=>car.dispose())
  const g=new Session({test:route},new DutyTable({},{week:'2026-12-14',routes:{}},{}))
  g.key='test'
  g.mode='ride';g.view='saloon';g.stock=stock;g.number=number
  g.train.s=0;g.seat=stock==='valmet'?6:0
  for(const [i,s] of car.sections.entries())s.group.position.set(0,0,g.interior.centres[i])
  car.group.updateMatrixWorld()
  const cam=new PerspectiveCamera(66,1.6,.065,8000),lens=new Lens(cam,{surface:(x,z)=>({x,y:0,z,blocked:false,kind:'street',tile:'0_0'})})
  const step=(dt=0,reduced=false)=>lens.update(g,{player:car},dt,{reduced,touch:false,fov:66},{})
  step()
  return {car,cam,g,lens,step}
}

for(const stock of ['x54','valmet'] as const){
  test(stock+' • every cushion retains its anchor and facing, window rays clear the actual frame',t=>{
    const {g,car,cam,step}=setup(t,stock)
    const ray=new Raycaster()
    for(const [i,s] of g.interior.seats.entries()){
      g.seat=i
      step(0,true)
      assert.equal(g.seat,i)
      const dir=direction(cam)
      const fold='fold' in s&&s.fold===true
      const eyeY='eyeY' in s&&typeof s.eyeY==='number'?s.eyeY:1.56
      if(fold)close(cam.position.x,s.x+.055)
      else back(g,i,cam.position.x)
      close(cam.position.y,eyeY)
      if(fold)assert.ok(dir.x>.99)
      else assert.ok(dir.z*s.facing<0,'seat '+i)
      if(stock==='valmet'){
        const original=cam.clone()
        cameraInCar(original,car,'saloon',{yaw:0,pitch:0},false,i)
        close(original.position.z,cam.position.z)
      }
      if(fold||Math.abs(s.x)<.7&&i>2)continue
      ray.setFromCamera(new Vector2(),cam)
      ray.far=2.6
      const hits=ray.intersectObject(car.sections[s.section].group,true)
      assert.ok(hits.some(h=>h.object.name==='glass'),`seat ${i} missed glazing`)
      assert.ok(hits.every(h=>h.object.name==='glass'),`seat ${i} faces frame`)
    }
    // Facing the articulation, leave the central sightline in the gangway.
    if(stock==='x54')for(const i of [17,18,29,30]){
      g.seat=i
      step(0,true)
      assert.ok(direction(cam).x*cam.position.x<0)
    }
  })
  test(stock+' • stand and sit clear of occupied seats at 15/60 Hz and turn with the car',t=>{
    const {g,car,cam,lens,step}=setup(t,stock)
    const original=cam.position.clone(),seat=g.seat
    const frames:Vector3[]=[]
    for(const hz of [15,60]){
      const stride=hz/15
      g.stand()
      lens.reset()
      for(let n=1;n<=hz*2;n++){
        const time=n/hz
        if(n===hz+1)lens.choose(g,'saloon')
        car.group.rotation.y=time*.43
        car.group.position.set(21*time,0,6*time)
        step(1/hz)
        const local=car.group.worldToLocal(cam.position.clone())
        let height=1.98
        if(stock==='valmet'){
          const pose=valmet.pose({x:local.x,z:local.z,bearing:g.rider?.bearing??0,pitch:g.rider?.pitch??0})
          assert.ok(pose)
          height=pose.y
        }
        if(Math.abs(local.x-original.x)>.05)assert.ok(local.y>=height-.09)
        if(n<=hz/6)assert.ok(local.y>original.y&&local.y<height)
        if(n===hz){assert.ok(g.rider);close(local.x,g.rider.x)}
        if(n===hz*2)close(local.distanceTo(original),0)
        if(hz===15)frames.push(local)
        else if(n%stride===0)close(local.distanceTo(frames[n/stride-1]),0)
        assert.equal(g.seat,seat)
      }
    }
  })
  test(stock+' • pointer look, interruption, reduced motion and restore during a move',t=>{
    const {g,car,cam,lens,step}=setup(t,stock)
    const initial=cam.position.clone()
    lens.choose(g,'aisle')
    step(.12)
    const previous=cam.position.clone(),q=cam.quaternion.clone()
    lens.look(g,.13,.04)
    step()
    close(previous.distanceTo(cam.position),0)
    assert.ok(q.angleTo(cam.quaternion)>.12)
    lens.choose(g,'saloon')
    step()
    close(previous.distanceTo(cam.position),0)
    step(1/15,true)
    close(cam.position.distanceTo(initial),0)
    g.seat=stock==='x54'?67:48
    lens.choose(g,'saloon')
    step(.2)
    const moving=cam.position.clone()
    g.fixed=new FixedClock()
    step()
    assert.ok(cam.position.z>8)
    assert.ok(cam.position.distanceTo(moving)>.3,'a restore ends the move')
    g.stand()
    step(.08,true)
    const expected=cam.clone()
    assert.ok(g.rider)
    aisleCamera(expected,car,g.rider)
    close(cam.position.distanceTo(expected.position),0)
    close(cam.quaternion.angleTo(expected.quaternion),0)
  })
  test(stock+' • seat plan from one end to the other comes up the nearby aisle within a second',t=>{
    const {g,car,cam,lens,step}=setup(t,stock)
    const seat=g.seat=car.seats.length-1
    const {z}=g.interior.seats[seat]
    for(const hz of [15,60]){
      g.seat=0
      step(0,true)
      g.seat=seat
      lens.choose(g,'saloon')
      step(1/hz)
      const previous=cam.position.clone()
      close(previous.x,stock==='x54'?0:.19,.05)
      assert.ok(Math.abs(previous.z-z)<2.6)
      let settled=0
      for(let i=1;i<2*hz;i++){
        step(1/hz)
        const moved=cam.position.distanceTo(previous)
        assert.ok(moved<9/hz,'moves '+moved)
        if(Math.abs(cam.position.z-z)>.6)close(cam.position.x,stock==='x54'?0:.19,.05)
        if(moved>1e-6)settled=(i+1)/hz
        previous.copy(cam.position)
      }
      assert.ok(settled<=.7+1/hz,'settles after '+settled)
      back(g,seat,cam.position.x)
    }
    const last=g.interior.seats.at(-1)
    assert.ok(last)
    back(g,g.interior.seats.length-1,cam.position.x)
    assert.ok(cam.position.z>8)
  })
}

for(const [stock,number] of [['x54',654],['valmet',108]] as const){
  test(stock+' • first two windows occupied, retain the actual free cushion',t=>{
    const {g,car,cam,step}=setup(t,stock)
    g.number=number
    g.seat=g.interior.freeSeat(number,3)
    assert.equal(g.seat,1)
    step(0,true)
    close(cam.position.x,g.interior.seats[1].x)
    const ray=new Raycaster(cam.position,direction(cam),.065,1.5)
    const hits=ray.intersectObject(car.sections[0].group,true)
    assert.equal(hits[0]?.object.name,'glass')
    const s=g.interior.seats[0]
    const head=new Vector3(s.x,cam.position.y,s.z-.1)
    assert.ok(ray.ray.distanceToPoint(head)>.15)
  })
  test(stock+' • both ways through each open door, including a misaligned approach',t=>{
    const {g,car,cam,lens,step}=setup(t,stock)
    g.routes.test.sections=()=>g.interior.centres.map((z,i)=>({
      x:0,y:0,z:stock==='valmet'?z-(i-1)*1.83:z,yaw:0,pitch:0}))
    g.key='test'
    g.meters=0
    g.velocity={x:0,z:0}
    g.train.doors=1
    for(const side of stock==='valmet'?[1] as const:[-1,1] as const){
      g.train.doorSide=side
      for(const d of g.interior.portals(g.route,g.train)){
        g.mode='ride'
        g.view='aisle'
        g.rider=g.interior.aisle(d.z+('entryOffset' in d&&typeof d.entryOffset==='number'?d.entryOffset:0),side*Math.PI/2,0,side*.99)
        step(0,true)
        const z=g.rider.z
        const follow=(seconds:number)=>{
          let crossed=false
          const last=cam.position.clone()
          for(let n=0;n<60*seconds;n++){
            step(1/60)
            assert.ok(last.distanceTo(cam.position)<.09,JSON.stringify([d.z,n,last,cam.position]))
            if(cam.position.x*side>1.04&&cam.position.x*side<1.38){
              assert.ok(Math.abs(cam.position.z-z)<.001)
              crossed=true
            }
            last.copy(cam.position)
          }
          assert.ok(crossed)
        }
        g.mode='walk'
        g.view='walk'
        g.walker={x:side*1.73,z,y:.27,bearing:side*Math.PI/2,pitch:0}
        lens.reset()
        follow(.6)
        close(cam.position.x,side*1.73)
        close(cam.fov,66)
        g.walker.z+=1.3
        step()
        g.mode='ride'
        g.view='aisle'
        lens.reset()
        follow(1.2)
        close(cam.position.x,side*.99)
        close(cam.fov,71)
        assert.equal(car.stock,stock)
      }
    }
  })
}

test('X34 fleet, collector, driver and rider cameras share the three section transforms',t=>{
  const {g,car,cam,step}=setup(t,'x34')
  const fleet=new Fleet(g.routes)
  t.after(()=>fleet.carriages.dispose())
  const low=makeCar(g.route,'low',441,'x34')
  t.after(()=>low.dispose())
  for(const tram of [car,low]){
    assert.deepEqual(tram.sections.map(s=>s.length),x34Spec.lengths)
    assert.equal(tram.fleetNumber,441)
    const contact=new Vector3()
    const parts=tram.pose(50,{s:50,speed:0,doors:1,doorSide:1,traction:0,brake:0},
      {clock:36000,night:0,weather:'rain',time:1,contactHeight:p=>{contact.copy(p);return 5.2}})
    close(contact.distanceTo(new Vector3().copy(sectionPoint(parts[0],0,x34Spec.collector.z))),0)
  }
  assert.equal(low.seats.length,0)
  assert.equal(car.seats.length,74)
  for(const i of g.interior.seats.keys()){
    g.seat=i
    step(0,true)
    const expected=cam.clone()
    cameraInCar(expected,car,'saloon',{yaw:0,pitch:0},false,i)
    back(g,i,cam.position.x)
    close(cam.position.y,expected.position.y)
    const seat=g.interior.seats[i],ray=new Raycaster()
    if(Math.abs(seat.x)<.7||'fold' in seat&&seat.fold)continue
    ray.setFromCamera(new Vector2(),cam)
    ray.far=2.6
    const hits=ray.intersectObject(car.sections[seat.section].group,true)
    assert.ok(hits.length&&hits.every(h=>h.object.name==='glass'),`seat ${i} faces ${hits.map(h=>h.object.name).join()}`)
  }
  fleet.addPassengers(car)
  const [driver,...seated]=fleet.passengers
  assert.ok(seated.length>0)
  const head=new Vector3(driver.x,driver.y+1.18,driver.z)
  for(const reverse of [false,true]){
    cameraInCar(cam,car,'cab',{yaw:0,pitch:0},reverse)
    close(cam.position.distanceTo(head),0)
  }
  fleet.passengers.length=0
  fleet.addPassengers(car,null,false)
  assert.deepEqual(fleet.passengers,seated)
})

test('Sm5 cushion sides stop at the upholstery on both facing banks',t=>{
  const sections=centres.map(()=>({group:new Group()}))
  const rooms=saloon(sections)
  t.after(()=>rooms.dispose())
  for(const seat of seats.filter(s=>s.x===.745)){
    const z=seat.z-centres[seat.section]
    const ray=new Raycaster(new Vector3(seat.x-.3,floorAt(seat.z)+.44,z),new Vector3(1,0,0),0,.15)
    const group=sections[seat.section].group
    assert.equal(ray.intersectObject(group).length,1)
    ray.ray.origin.y+=.09
    assert.equal(ray.intersectObject(group).length,0)
  }
})

test('readers and sleepers are spaced by occupied seats, even when a rider takes a seat',t=>{
  for(const stock of ['x54','x34','valmet','sm5'] as const){
    const {g,car}=setup(t,stock),fleet=new Fleet(g.routes)
    t.after(()=>fleet.carriages.dispose())
    for(const seat of [undefined,0,9,23]){
      fleet.passengers.length=0
      fleet.addPassengers(car,seat,false)
      const riders=fleet.passengers
      for(const rider of riders){
        const place=car.seats[rider.id-car.fleetNumber*101-315]
        assert.equal(rider.windowGap,lining[stock]-Math.abs(place.x))
      }
      const down=riders.map((p,i)=>p.reads||p.drowsy||p.routine==='book'?i:-1).filter(i=>i>=0)
      assert.ok(down.length<=riders.length/8)
      for(let i=1;i<down.length;i++)assert.ok(down[i]-down[i-1]>=8)
    }
  }
})
