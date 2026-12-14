import test from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Raycaster,Vector2,Vector3} from 'three'
import {Session} from '../web/core/session.js'
import {Lens} from '../web/view/lens.js'
import {createTram} from '../web/tram/index.js'
import {createValmet} from '../web/valmet/index.js'
import {aisleCamera,cameraInCar} from '../web/view/fleet.js'
import {interiorPose} from '../web/valmet/interior.js'

const ctx=new Proxy({},{get:(target,key)=>target[key]??(()=>ctx)})
globalThis.document={createElement:()=>({getContext:()=>ctx})}
globalThis.innerWidth=1200
globalThis.innerHeight=750
const close=(a,b,tol=1e-6)=>assert.ok(Math.abs(a-b)<tol,`${a} vs ${b}`)
const direction=c=>c.getWorldDirection(new Vector3())

function setup(t,stock){
  const car=stock==='x54'?createTram():createValmet()
  t.after(()=>car.dispose())
  car.stock=stock
  const g=Object.assign(Object.create(Session.prototype),{
    mode:'ride',view:'saloon',fixed:{},routes:{},stock,elapsed:0,number:stock==='valmet'?109:648,
    train:{s:0,doors:0,speed:0,doorSide:1},seat:stock==='valmet'?6:0})
  for(const [i,s] of car.sections.entries())s.group.position.set(0,0,g.interior.centres[i])
  car.group.updateMatrixWorld()
  const cam=new PerspectiveCamera(66,1.6,.065,8000),lens=new Lens(cam,{})
  const step=(dt=0,reduced=false)=>lens.update(g,{player:car},dt,{reduced,touch:false,fov:66},{})
  step()
  return {car,cam,g,lens,step}
}

for(const stock of ['x54','valmet']){
  test(stock+' • every cushion retains its anchor and facing, window rays clear the actual frame',t=>{
    const {g,car,cam,step}=setup(t,stock)
    const ray=new Raycaster()
    for(const [i,s] of g.interior.seats.entries()){
      g.seat=i
      step(0,true)
      assert.equal(g.seat,i)
      const dir=direction(cam)
      close(cam.position.x,s.x+(s.fold?.055:0))
      close(cam.position.y,s.eyeY??1.56)
      if(s.fold)assert.ok(dir.x>.99)
      else assert.ok(dir.z*s.facing<0,'seat '+i)
      if(stock==='valmet'){
        const original=cam.clone()
        cameraInCar(original,car,'saloon',{yaw:0,pitch:0},false,i)
        close(original.position.distanceTo(cam.position),0)
      }
      if(s.fold||Math.abs(s.x)<.7&&i>2)continue
      ray.setFromCamera(new Vector2(),cam)
      ray.far=1.5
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
    const frames=[]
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
        const height=stock==='valmet'?interiorPose({...g.rider,x:local.x,z:local.z}).y:1.98
        if(Math.abs(local.x-original.x)>.05)assert.ok(local.y>=height-.09)
        if(n<=hz/6)assert.ok(local.y>original.y&&local.y<height)
        if(n===hz)close(local.x,g.rider.x)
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
    assert.ok(Math.abs(cam.position.z-initial.z)<.01)
    g.fixed={}
    step()
    assert.ok(cam.position.z>8)
    g.stand()
    step(.08,true)
    const expected=cam.clone()
    aisleCamera(expected,car,g.rider)
    close(cam.position.distanceTo(expected.position),0)
    close(cam.quaternion.angleTo(expected.quaternion),0)
  })
  test(stock+' • seat plan from one end to the other stays in the articulated aisle',t=>{
    const {g,car,cam,lens,step}=setup(t,stock)
    g.seat=car.seats.length-1
    lens.choose(g,'saloon')
    let previous=cam.position.clone(),centre=false
    for(let i=0;i<15*15;i++){
      step(1/15)
      const p=cam.position
      assert.ok(p.distanceTo(previous)<.36)
      if(Math.abs(p.z)<7){
        centre=true
        close(p.x,stock==='x54'?0:.19)
      }
      previous.copy(p)
    }
    assert.ok(centre)
    close(cam.position.x,g.interior.seats.at(-1).x)
    assert.ok(cam.position.z>8)
  })
}

for(const [stock,number] of [['x54',654],['valmet',108]]){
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
    g.routes.test={sections:()=>g.interior.centres.map((z,i)=>({
      x:0,y:0,z:stock==='valmet'?z-(i-1)*1.83:z,yaw:0,pitch:0}))}
    g.key='test'
    g.meters=0
    g.velocity={x:0,z:0}
    g.train.doors=1
    for(const side of stock==='valmet'?[1]:[-1,1]){
      g.train.doorSide=side
      for(const d of g.interior.portals(g.route,g.train)){
        g.mode='ride'
        g.view='aisle'
        g.rider=g.interior.aisle(d.z+(d.entryOffset??0),side*Math.PI/2,0,side*.99)
        step(0,true)
        const z=g.rider.z
        const follow=(seconds)=>{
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
