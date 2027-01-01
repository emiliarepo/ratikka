import {readFileSync} from 'node:fs'
import {initialLevel,levels,startGraphics} from '../web/render/levels.js'
import {prepareSculptor} from '../web/life/people/crowd.js'
import {lookOf} from '../web/life/people/body/look.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {seed} from '../web/life/people/kit.js'
import {bodyOf,coachGlass,coachwork,coachworks} from '../web/vehicles/cars/coachwork.js'
import {bus,busGlass,riders} from '../web/vehicles/cars/heavy.js'
import {createFleet} from '../web/life/traffic/flow/fleet.js'
import {lightCar} from '../web/vehicles/cars/hull.js'
import {bends,blinker,rolling,springs,type Springy} from '../web/life/traffic/flow/rolling.js'
import {underfoot} from '../web/life/traffic/flow/underfoot.js'
import {Points} from '../web/core/survey.js'
import {SIZE,cellKey} from '../web/town/ground/spatial.js'
import {Flow} from '../web/life/traffic/flow/index.js'
import type {Way} from '../web/life/traffic/flow/map.js'
import {build} from '../web/life/traffic/flow/net.js'
import type {Site} from '../web/life/traffic/flow/lanes.js'
import {createTraffic} from '../web/life/traffic/index.js'
import {createHold,shapeKey} from '../web/render/hold.js'
import {Sending,type Books} from '../web/render/gpu/sending.js'

type Point=[number,number,number]

const eye={x:0,y:1.7,z:0},place=new T.Matrix4()
type Fleet=ReturnType<typeof createFleet>
const row=(fleet:Fleet,name:string)=>fleet.group.children.flatMap(m=>{
  if(!(m instanceof T.InstancedMesh)||!m.name.match(name))return []
  return Array.from({length:m.count},(_,i)=>{
    m.getMatrixAt(i,place)
    const ink=new T.Color()
    m.getColorAt(i,ink)
    return {at:new T.Vector3().setFromMatrixPosition(place),z:new T.Vector3().setFromMatrixColumn(place,2).normalize(),x:new T.Vector3().setFromMatrixColumn(place,0).normalize(),ink}
  })
})
const car=(more={})=>({id:4,type:'car',x:3,y:0,z:-12,yaw:0,speed:8,d:153,...more})
const show=(fleet:Fleet,time:number,a:ReturnType<typeof car>,night=0)=>{fleet.reset(time);fleet.add(a,eye,night);fleet.flush()}

test('within ten metres a driver on Ultra has one moving head below the roof',async t=>{
  const previous=levels.indexOf(initialLevel),document=Object.getOwnPropertyDescriptor(globalThis,'document')
  t.after(()=>{
    startGraphics(previous)
    if(document)Object.defineProperty(globalThis,'document',document)
    else Reflect.deleteProperty(globalThis,'document')
  })
  const data=readFileSync(new URL('../web/people.mesh',import.meta.url))
  Object.defineProperty(globalThis,'document',{configurable:true,value:{}})
  t.mock.method(globalThis,'fetch',async()=>new Response(Uint8Array.from(data)))
  for(const level of [5,4]){
    startGraphics(level)
    let ready=false
    const fleet=createFleet(undefined,parts=>ready||!parts.some(m=>m.name.startsWith('driver ')))
    t.after(()=>fleet.dispose())
    const picture=(id:number,d:number,time:number)=>{
      show(fleet,time,car({id,x:0,y:0,z:0,d:d*d}))
      const shown=fleet.group.children.filter((m):m is T.InstancedMesh=>m instanceof T.InstancedMesh&&m.count>0)
      const bodies=shown.filter(m=>m.name.startsWith('car '))
      assert.equal(bodies.length,1)
      const heads=shown.filter(m=>m.name.startsWith('driver '))
      assert.equal(heads.length,Number(level===5&&ready&&d<=10))
      return {head:heads[0],car:bodies[0]}
    }
    const plain=picture(1,2,0).car
    await prepareSculptor()
    assert.equal(picture(1,2,1).car,plain)
    ready=true
    assert.equal(picture(1,10.01,2).car,plain)
    const close=picture(1,10,3).car
    if(level===4){assert.equal(close,plain);continue}
    assert.equal(close.geometry.index,plain.geometry.index)
    assert.ok(close.geometry.drawRange.count<plain.geometry.index!.count)
    const checked=new Set<number>()
    for(const id of [1,2,3,5,11,22,37]){
      const shape=bodyOf(seed(id+311)>>>9),{roof,belt}=coachworks[shape]
      checked.add(shape)
      const head=picture(id,2,4).head
      head.getMatrixAt(0,place)
      head.geometry.computeBoundingBox()
      const box=head.geometry.boundingBox!.clone().applyMatrix4(place)
      assert.ok(box.max.y<roof-.04&&box.min.y>belt&&box.max.x<-.2)
      const forward=new T.Vector3(0,0,-1).transformDirection(place)
      picture(id,2,5).head.getMatrixAt(0,place)
      assert.ok(forward.distanceTo(new T.Vector3(0,0,-1).transformDirection(place))>.001)
    }
    assert.equal(checked.size,coachworks.length)
  }
})

test('a driven car has the size of the parked one, open windows and somebody inside',()=>{
  for(const shape of coachworks){
    const parked=coachwork(shape),driven=coachwork(shape,true),panes=coachGlass(shape)
    for(const g of [parked,driven,panes])g.computeBoundingBox()
    const a=parked.boundingBox!,b=driven.boundingBox!,c=panes.boundingBox!
    // Mirrors fold in at the kerb. The roof and both bumpers stay put.
    assert.ok(b.max.x-a.max.x>.1&&b.max.x-a.max.x<.16)
    assert.ok(a.min.x-b.min.x>.1&&a.min.x-b.min.x<.16)
    assert.ok(Math.abs(a.max.y-b.max.y)<.02&&Math.abs(a.min.y-b.min.y)<.2)
    assert.ok(Math.abs(a.max.z-b.max.z)<.02&&Math.abs(a.min.z-b.min.z)<.02)
    assert.ok(b.containsBox(c.expandByScalar(-.05)))
    assert.ok(driven.index!.count/3<2600,`${driven.index!.count/3} triangles`)
    // The driver sits under the roof on the left, hands on the wheel.
    const p=driven.attributes.position,ink=driven.attributes.color,skin=new T.Color(0xaa836b),head=new T.Box3(),hands=new T.Box3()
    for(let i=0;i<p.count;i++)if(Math.abs(ink.getX(i)-skin.r)+Math.abs(ink.getY(i)-skin.g)<1e-3){
      const point=new T.Vector3().fromBufferAttribute(p,i)
      const seat=Math.max(shape.foot+.98,shape.front+.4)
      if(point.z<seat-.4)hands.expandByPoint(point)
      else head.expandByPoint(point)
    }
    assert.ok(hands.min.y>shape.belt&&hands.max.y<shape.roof&&hands.max.x<0)
    assert.ok(hands.max.x-hands.min.x>.3&&hands.max.z<head.min.z)
    assert.ok(head.max.x<-.2&&head.max.y<shape.roof-.04&&head.min.y>shape.belt&&head.min.z>shape.front-.2&&head.max.z<shape.back,JSON.stringify(head))
  }
})

test('a driver is visible through the windscreen above the dash',()=>{
  const material=new T.MeshBasicMaterial({side:T.DoubleSide})
  for(const car of coachworks){
    const body=new T.Mesh(coachwork(car,true),material),glass=new T.Mesh(coachGlass(car),material)
    const eye=car.belt+.05+Math.min(.42,car.roof-car.belt-.14)*.71
    const ray=new T.Raycaster(new T.Vector3(-car.w*.44+.024,eye,-4),new T.Vector3(0,0,1))
    const [pane]=ray.intersectObject(glass),[face]=ray.intersectObject(body)
    assert.ok(pane&&face&&pane.distance<face.distance)
    const seat=Math.max(car.foot+.98,car.front+.4)
    assert.ok(Math.abs(face.point.z-(seat-.31))<.035)
    body.geometry.dispose()
    glass.geometry.dispose()
  }
  material.dispose()
})

test('a cab-height view sees the driver through the glass from both lanes',()=>{
  const material=new T.MeshBasicMaterial({side:T.DoubleSide})
  for(const car of coachworks){
    const body=new T.Mesh(coachwork(car,true),material),glass=new T.Mesh(coachGlass(car),material)
    const seat=Math.max(car.foot+.98,car.front+.4)
    const target=new T.Vector3(-car.w*.44,car.belt+.05+Math.min(.42,car.roof-car.belt-.14)*.71,seat-.3)
    for(const x of [-2,2]){
      const cab=new T.Vector3(x,2.1,-8)
      const ray=new T.Raycaster(cab,target.clone().sub(cab).normalize())
      const [pane]=ray.intersectObject(glass),[face]=ray.intersectObject(body)
      assert.ok(pane&&face&&pane.distance<face.distance&&face.point.distanceTo(target)<.05)
    }
    body.geometry.dispose()
    glass.geometry.dispose()
  }
  material.dispose()
})

test('only the front wheels follow a bend, to the side the car turns to',()=>{
  for(const side of [-1,1]){
    const fleet=createFleet(),R=12,v=6
    let yaw=0
    for(let i=0;i<40;i++){
      yaw=side*v*i*.05/R
      show(fleet,1+i*.05,car({yaw,speed:v}))
    }
    const wheels=row(fleet,'alloy wheels'),axle=new T.Vector3(Math.cos(yaw),0,-Math.sin(yaw)),nose=new T.Vector3(-Math.sin(yaw),0,-Math.cos(yaw))
    assert.equal(wheels.length,4)
    for(const w of wheels){
      const ahead=w.at.clone().sub(new T.Vector3(3,0,-12)).dot(nose)>0
      // An axle that turns to the left points forward on the right.
      const turned=Math.asin(w.x.dot(nose)*Math.sign(w.x.dot(axle)))
      if(ahead)assert.ok(Math.abs(turned-side*.22)<.05,`${side}: turned by ${turned}`)
      else assert.ok(Math.abs(turned)<1e-3,'a rear wheel turned by '+turned)
    }
    fleet.dispose()
  }
})

test('a car dips its nose under the brake, leans out of a bend and comes to rest, on wheels that stay on the road',()=>{
  for(const hz of [15,60]){
    const fleet=createFleet()
    let time=1,yaw=0
    const drive=(seconds:number,speed:(t:number)=>number,turn=0)=>{
      const seen:{nose:number;left:number}[]=[]
      for(let t=1/hz;t<seconds+1e-6;t+=1/hz){
        time+=1/hz;yaw+=turn/hz
        show(fleet,time,car({yaw,speed:speed(t)}))
        const [body]=row(fleet,'^car . close$')
        // The nose points along -z and the left side along -x.
        seen.push({nose:-body.z.y,left:-body.x.y})
        assert.ok(row(fleet,'alloy wheels').every(w=>Math.abs(w.at.y-row(fleet,'alloy wheels')[0].at.y)<1e-6))
      }
      return seen
    }
    const steady=drive(3,()=>9).slice(-hz),brake=drive(3,t=>9-3*t),rest=drive(4,()=>0).at(-1)!
    assert.ok(steady.every(s=>Math.abs(s.nose)<.008&&Math.abs(s.left)<.008))
    const low=Math.min(...brake.map(s=>s.nose))
    assert.ok(low<-.012&&low>-.03,`${hz} Hz: the nose dips by ${low}`)
    assert.ok(Math.abs(rest.nose)<1e-3&&Math.abs(rest.left)<1e-3,'still moving at rest')
    // Six metres a second through a bend of twelve metres to the left lifts the left side.
    const bend=drive(3,()=>6,.5).at(-1)!
    assert.ok(bend.left>.018&&bend.left<.036,`${hz} Hz: leans by ${bend.left}`)
    fleet.dispose()
  }
})

/** How a body moves while its car drives like this, with the traffic changing speed ten times a second. */
function ride(hz:number,seconds:number,speed:(t:number)=>number,kind:Springy='car',turn=0,under?:Parameters<typeof rolling>[0]){
  const near=rolling(under),seen:{t:number;dive:number;lean:number;bob:number;stop:number;steer:number}[]=[]
  let x=0,z=0,yaw=0
  for(let i=0;i<=seconds*hz;i++){
    const t=i/hz,v=speed(Math.floor(t*10+1e-6)/10)
    x-=Math.sin(yaw)*v/hz;z-=Math.cos(yaw)*v/hz;yaw+=turn/hz
    const a=near.advance({id:1,x,z,yaw,speed:v,d:9},2.8,100+t,undefined,kind,true)!
    seen.push({t,dive:a.dive,lean:a.lean,bob:a.bob,stop:a.stop,steer:a.steer})
    near.finish()
  }
  return seen
}
test('the body swings alike at 15 and 60 pictures a second, a lorry more slowly, and passes its rest once',()=>{
  // Stopping from 32 km/h, seen from the moment it stands.
  const brake=(t:number)=>Math.max(0,9-4*Math.max(0,t-1))
  for(const kind of ['car','van','bus','lorry'] as const){
    const slow=ride(15,8,brake,kind),fast=ride(60,8,brake,kind),low=(s:typeof slow)=>Math.min(...s.map(a=>a.dive))
    assert.ok(low(fast)<-.013&&low(fast)>-.034,`${kind}: ${low(fast)}`)
    for(const a of slow)assert.ok(Math.abs(a.dive-fast[Math.round(a.t*60)].dive)<.0045,`${kind} at ${a.t}: ${a.dive} and ${fast[Math.round(a.t*60)].dive}`)
    const after=fast.filter(a=>a.t>3.3).map(a=>a.dive),up=Math.max(...after),again=Math.min(...after.slice(after.indexOf(up)))
    assert.ok(up>.001&&up<-.35*low(fast),`${kind} rises by ${up}`)
    assert.ok(again>-.2*up-1e-4,`${kind} wobbles by ${again} after ${up}`)
  }
  const settled=(kind:Springy)=>ride(60,8,brake,kind).findLast(a=>Math.abs(a.dive)>.0006)!.t
  assert.ok(settled('lorry')>settled('car')+.25)
  assert.ok(springs.lorry.rate<springs.car.rate)
})
test('the front wheels stand in the bend before the body leans out of it',()=>{
  const seen=ride(60,3,()=>6,'car',.5),share=(key:'steer'|'lean')=>seen.find(a=>Math.abs(a[key])>.6*Math.abs(seen.at(-1)![key]))!.t
  assert.ok(share('steer')<share('lean')-.05,`${share('steer')} and ${share('lean')}`)
})
test('rails jolt a car that crosses them, and not one that drives along them',()=>{
  const line=(p:(i:number)=>Point)=>{const points=Points.of(Array.from({length:101},(_,i)=>p(i)));return {points,length:200}}
  const across=line(i=>[i*2-100,0,-12]),along=line(i=>[0,0,i*2-150]),bare={get:()=>undefined}
  const most=(routes:Record<string,typeof across>,hz=60)=>Math.max(...ride(hz,4,()=>8,'car',0,underfoot(bare,routes)).map(a=>Math.abs(a.bob)))
  assert.equal(most({}),0)
  assert.equal(most({along}),0)
  assert.ok(most({across})>.006&&most({across})<.03,`${most({across})}`)
  assert.ok(Math.abs(most({across})-most({across},15))<.006)
  // Two lines on the same rails are one track.
  assert.equal(most({across,again:line(i=>[i*2-99,0,-12.1])}),most({across}))
  const seen=ride(60,6,()=>8,'car',0,underfoot(bare,{across}))
  assert.ok(seen.filter(a=>a.t>3).every(a=>Math.abs(a.bob)<1e-4),'still shaking')
})
test('setts shake a car and asphalt does not',()=>{
  const tile=(id:number)=>({x:0,z:0,factor:1,dim:SIZE+2,ground:new Uint8Array((SIZE+2)**2).fill(id)})
  const under=(id:number)=>underfoot({get:key=>key===cellKey(1,1)?tile(id):undefined},{})
  assert.deepEqual([under(22).rough(1,1),under(7).rough(1,1),under(22).rough(-SIZE,1)],[1,0,0])
})
test('a bulb glows and grows dark in a tenth of a second, a diode at once, and both blink one and a half times a second',()=>{
  const at=(t:number,bulb:boolean)=>blinker(t*1.5,bulb)
  for(let t=0;t<2;t+=.01)assert.ok(at(t,false)===0||at(t,false)===1)
  assert.ok(at(.02,true)<.5&&at(.1,true)>.85&&at(.333+.02,true)>.5&&at(.333+.11,true)<.15)
  assert.ok(Math.abs(at(.2,true)-at(.2+2/3,true))<1e-6)
  const stop=ride(60,3,t=>t<1?8:Math.max(0,8-4*(t-1)))
  assert.ok(stop.every(a=>a.stop>=0&&a.stop<=1))
  // The lamps go by how hard a car slows down, and not by how fast it is.
  const lit=(by:number)=>ride(60,4,t=>Math.max(0,8-by*Math.max(0,t-1))).filter(a=>a.t>1.5&&a.t<3).every(a=>a.stop>.9)
  assert.deepEqual([lit(1.4),lit(.5),lit(0)],[true,false,false])
})

test('a car changes its body once on its way past, and not to and fro',()=>{
  const fleet=createFleet(),close=(time:number,far:number,within?:number)=>{
    fleet.reset(time,within);fleet.add(car({z:-far,d:far*far}),eye,0);fleet.flush()
    assert.equal(row(fleet,'^car').length,1)
    return row(fleet,'^car . close$').length===1
  }
  assert.deepEqual([64,61,59,61,64,67,64].map((d,i)=>close(1+i*.1,d)),[false,false,true,true,true,false,false])
  assert.equal(close(3,40,35),false)
  assert.equal(close(3.1,34,35),true)
  fleet.dispose()
})

test('the lamps of a car keep their size and place when it changes its body',()=>{
  const fleet=createFleet()
  for(const night of [0,.8])for(const yaw of [0,Math.PI]){
    const sizes=[59.9,60.1].map((d,i)=>{
      fleet.reset(1+i*10);fleet.add(car({z:-d+1,d:d*d,yaw,braking:true}),{x:3,y:1.7,z:1},night);fleet.flush()
      const mesh=fleet.group.children.find(m=>m.name==='lamps')
      assert.ok(mesh instanceof T.InstancedMesh)
      // The two at the end that faces the viewer.
      const at=Array.from({length:mesh.count},(_,k)=>{mesh.getMatrixAt(k,place);return {p:new T.Vector3().setFromMatrixPosition(place),s:new T.Vector3().setFromMatrixScale(place)}})
      return at.filter(l=>l.p.z>-d+1&&l.p.y<1).map(l=>[l.p.x,l.p.y,l.s.x,l.s.y])
    })
    assert.equal(sizes[0].length,2)
    sizes[0].flat().forEach((v,k)=>assert.ok(Math.abs(v-sizes[1].flat()[k])<.03,JSON.stringify(sizes)))
  }
  fleet.dispose()
})
test('indicators blink on their own side, at both ends, and brake lights shine behind',()=>{
  const fleet=createFleet(),amber=({ink}:{ink:T.Color})=>ink.r>.9&&ink.g>.2*ink.r&&ink.g<.5*ink.r&&ink.b<.05*ink.r
  for(const signal of [-1,0,1]){
    let on=0
    for(let i=0;i<40;i++){
      show(fleet,1+i*.05,car({signal,speed:0,braking:true}))
      const lamps=row(fleet,'lamps').filter(amber)
      if(!lamps.length)continue
      on++
      assert.deepEqual(lamps.map(l=>Math.sign(l.at.x-3)),[signal,signal])
      assert.ok(lamps.some(l=>l.at.z< -13.8)&&lamps.some(l=>l.at.z> -10.2))
    }
    assert.ok(signal?on>12&&on<28:!on,`${on} of 40`)
  }
  const red=()=>row(fleet,'lamps').filter(({ink,at})=>ink.r>.9&&ink.g<.1&&at.z> -12).length
  show(fleet,9,car({braking:true}))
  assert.equal(red(),3)
  // The foot leaves the brake a moment later, and the wire of a bulb grows cold.
  show(fleet,9.6,car())
  assert.equal(red(),0)
  fleet.dispose()
})

test('a person at the kerb can see into both halves of each bus door',()=>{
  const material=new T.MeshBasicMaterial({side:T.DoubleSide})
  const body=new T.Mesh(bus(),material),panes=new T.Mesh(busGlass(),material)
  for(const z of [-5,-.3,4.35])for(const offset of [-.3,.3]){
    const ray=new T.Raycaster(new T.Vector3(2,1.65,z+offset),new T.Vector3(-1,0,0),0,1)
    assert.ok(ray.intersectObject(panes).length)
    assert.equal(ray.intersectObject(body).length,0)
    ray.ray.origin.z=z
    assert.ok(ray.intersectObject(body).length,'the centre seal separates the two panes')
  }
})

test('every vehicle near the viewer has its own body, one dark road for each half, and windows',()=>{
  for(const [type,bodies,glass] of [['car',['car . close'],1],['van',['van close'],1],['bus',['bus close'],1],['lorry',['lorry close'],1],['artic',['trailer close','tractor close'],1]] as const){
    const fleet=createFleet()
    show(fleet,1,car({type}))
    const drawn=fleet.group.children.filter(m=>m instanceof T.InstancedMesh&&m.count&&m.name.endsWith(' close')).map(m=>m.name)
    assert.equal(drawn.length,bodies.length,type+': '+drawn)
    for(const name of bodies)assert.equal(row(fleet,'^'+name+'$').length,1,name)
    assert.equal(row(fleet,'^windows$').length,glass)
    assert.equal(row(fleet,'^dark road$').length,bodies.length)
    show(fleet,2,car({type,d:100*100}))
    assert.equal(row(fleet,'^dark road far$').length,bodies.length,'the road stays dark under the light shape')
    show(fleet,3,car({type,d:300*300}))
    assert.equal(row(fleet,'^dark road').length,0)
    fleet.dispose()
  }
})
test('buses are lit inside at night, near and far, and carry passengers',()=>{
  const fleet=createFleet(),look=(night:number,d:number)=>{
    fleet.reset(1);fleet.add(car({type:'bus',d}),eye,night);fleet.flush()
    return {saloon:row(fleet,'^saloon$'),riders:row(fleet,'^riders$').length,far:row(fleet,'^lit windows$').length}
  }
  const day=look(0,400),night=look(.8,400)
  assert.deepEqual([day.saloon.length,day.riders,day.far],[1,1,0])
  assert.ok(night.saloon[0].ink.r>3*day.saloon[0].ink.r)
  assert.deepEqual([look(.8,90*90).far,look(0,90*90).far],[1,0])
  fleet.dispose()
  for(const n of [3,7,13]){
    const g=riders(n,id=>lookOf(id,'autumn'))
    g.computeBoundingBox()
    assert.ok(Math.abs(g.boundingBox!.max.x)<1.2&&g.boundingBox!.max.y<2.3&&g.boundingBox!.min.y>.9)
    assert.ok(g.index!.count/3<2100)
  }
})
test('a turn to the right is one to the right',()=>{
  // The map has its north at -z.
  assert.equal(bends(0,-1,1,0),1)
  assert.equal(bends(0,-1,-1,0),-1)
  assert.equal(bends(0,-1,.2,-1),0)
})

/** Every turn of a car in view, with what it signalled just before. */
function watch(rows:(i:number)=>readonly {id:number;kind:string;x:number;z:number;yaw:number;signal?:number}[],steps:number){
  const past=new Map<number,{yaw:number;signal:number;i:number}[]>(),turns:{by:number;signal:number}[]=[]
  let idle=0,shown=0
  for(let i=0;i<steps;i++)for(const a of rows(i)){
    if(a.kind==='cycle'||Math.hypot(a.x,a.z)>60)continue
    const line=past.get(a.id)??[]
    past.set(a.id,line)
    line.push({yaw:a.yaw,signal:a.signal??0,i})
    const old=line.at(-31)
    if(!old||old.i!==i-30)continue
    const by=Math.atan2(Math.sin(a.yaw-old.yaw),Math.cos(a.yaw-old.yaw))
    if(Math.abs(by)>1.2){
      // Yaw grows to the left.
      turns.push({by:-Math.sign(by),signal:line.at(-20)!.signal})
      line.length=0
    }else if(Math.abs(by)<.02){idle++;if(old.signal)shown++}
  }
  return {turns,idle,shown}
}
test('drivers signal the way they turn at a crossing of the region',()=>{
  const flat:Site={surface:()=>({y:10}),deck:()=>undefined,relief:()=>10,paving:()=>7}
  const way=(p:number[],daily:number):Way=>({p,rank:2,speed:12,daily,oneway:false,forward:1,back:1,bridge:false,ring:false})
  const flow=new Flow(build([way([-900,0,0,0,900,0],6000),way([0,0,0,900],5000),way([0,0,0,-900],5000)],[-1000,-1000,1000,1000]),flat),start=17*3600
  const {turns,idle,shown}=watch(i=>{flow.advance(start+i/10,0,20,[]);return flow.visible(start+i/10,0,20)},2400)
  assert.ok(turns.length>12&&new Set(turns.map(t=>t.by)).size===2,turns.length+' turns')
  for(const {by,signal} of turns)assert.equal(signal,by)
  assert.ok(shown<idle*.5,`${shown} of ${idle}`)
})
test('drivers signal on a tram street, except where it only bends',()=>{
  const from:Point=[-200,10,0],at:Point=[0,10,0],arc=(side:number):Point[]=>[at,[3,10,.5*side],[5,10,2*side],[6,10,6*side]]
  for(const side of [-1,1])for(const fork of [true,false]){
    const p:Point[]=[[6,10,6*side],[6,10,150*side]],home:[number,Point[]]=[0,[p[1],[-400,10,150*side],[-400,10,0],from]]
    const car=[{w:1,v:8,p:[from,at],next:[[1,arc(side)],...fork?[[2,[at,[6,10,0]]]]:[]]},{w:2,v:8,p,next:[home]},
      {w:3,v:8,p:[[6,10,0],[150,10,0]],next:[[0,[[150,10,0],[150,10,-400],[-400,10,-400],from]]]}]
    const sim=createTraffic({version:1,modes:{car}} as never,{surface:()=>({y:10})},{},[{id:3,kind:'car',edge:0,s:150,speed:8},{id:5,kind:'car',edge:0,s:120,speed:8},{id:8,kind:'car',edge:0,s:90,speed:8},{id:9,kind:'car',edge:0,s:60,speed:8}])
    const {turns}=watch(()=>sim.update({dt:.1,focus:{x:0,z:0},limit:20,range:300}),700)
    assert.ok(turns.length,'nobody turned')
    for(const t of turns)assert.deepEqual(t,{by:side,signal:fork?side:0})
  }
})
test('the sides of far cars and buses face sideways, so their paint is lit like that of near ones',()=>{
  const bus=createFleet().group.children.find((m):m is T.InstancedMesh=>m instanceof T.InstancedMesh&&m.name==='bus')
  assert.ok(bus)
  for(const [name,g] of [['car',lightCar(coachworks[0],true)],['bus',bus.geometry]] as const){
    const p=g.attributes.position,n=g.attributes.normal,a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3()
    let sides=0
    for(let i=0;i<p.count;i+=3){
      a.fromBufferAttribute(p,i);b.fromBufferAttribute(p,i+1);c.fromBufferAttribute(p,i+2)
      const real=b.sub(a).cross(c.sub(a))
      if(real.length()<1||Math.abs(real.normalize().x)<.95)continue
      sides++
      assert.ok(Math.abs(n.getZ(i))<.05,`${name}: a side faces ${n.getX(i).toFixed(2)}, ${n.getY(i).toFixed(2)}, ${n.getZ(i).toFixed(2)}`)
    }
    assert.ok(sides>1,name)
  }
})

test('buses share one rider batch at each hour and fill up for both peaks',()=>{
  const fleet=createFleet()
  function count(hour:number){
    fleet.reset(hour*3600)
    for(let id=0;id<6;id++)fleet.add(car({id,type:'bus',d:400}),eye,0)
    fleet.flush()
    const active=fleet.group.children.filter(m=>m.visible&&m.name==='riders')
    assert.equal(active.length,1)
    const [group]=active
    assert(group instanceof T.InstancedMesh)
    assert.equal(group.count,6)
    return group.geometry.index!.count
  }
  const night=count(23),noon=count(12),peak=count(8)
  assert(night<noon&&noon<peak)
  assert.equal(peak,count(16))
  fleet.dispose()
})

const kinds=[...coachworks.map((_,i)=>i),'van','lorry','artic','bus'] as const
/** One of each kind of vehicle, this many metres ahead. */
function traffic(metres:number){
  return kinds.map((kind,i)=>{
    let id=100+i
    while(typeof kind==='number'&&bodyOf(seed(id+311)>>>9)!==kind)id+=kinds.length
    return car({id,type:typeof kind==='number'?'car':kind,x:i*4-20,z:-metres,d:metres**2})
  })
}
const seen=(fleet:Fleet)=>fleet.group.children.filter(m=>m.visible).map(m=>m.name)

test('a car whose body, glass or wheels cannot be drawn yet keeps its light shape, and one without that is not there',()=>{
  let lacks:(name:string)=>boolean
  const fleet=createFleet(undefined,parts=>!parts.some(m=>lacks(m.name)))
  for(const a of traffic(12))for(const missing of [/ close$/,/^windows$/,/ wheels$/]){
    lacks=()=>false
    show(fleet,0,a,1)
    const round=seen(fleet)
    assert.ok(round.some(name=>/ close$/.test(name))&&round.some(name=>/ wheels$/.test(name)),round.join())
    lacks=name=>missing.test(name)
    show(fleet,1,a,1)
    const light=seen(fleet)
    assert.ok(light.some(name=>/^(car \d|van|lorry|artic|bus|tractor)$/.test(name)),light.join())
    assert.deepEqual(light.filter(name=>/ close$|^windows$| wheels$|^saloon$|^riders$/.test(name)),[])
    lacks=()=>true
    show(fleet,2,a,1)
    assert.deepEqual(seen(fleet),[],'no lamps, wheels or shade on their own')
    assert.equal(fleet.pools.length,0)
  }
  fleet.dispose()
})

test('all vehicles of a street share one shader for each material, however many there are',()=>{
  const fleet=createFleet(),places=new Map<T.Material,Set<number>>()
  fleet.reset(0)
  for(let id=0;id<400;id++)fleet.add(car({id,type:['car','van','bus','lorry','artic'][id%5],d:id%2?144:9000}),eye,1)
  fleet.flush()
  for(const m of fleet.group.children)if(m instanceof T.InstancedMesh){
    assert.ok(m.count<=m.instanceMatrix.count)
    const material=m.material as T.Material
    places.set(material,(places.get(material)??new Set()).add(m.instanceMatrix.count))
  }
  for(const [{type},counts] of places)assert.equal(counts.size,1,`${type} has crowds of ${[...counts].join()}`)
  assert.equal(row(fleet,'^(car \\d+|van|bus|lorry|artic)( close| far)?$|^trailer close$').length,400)
  fleet.dispose()
})

/** A renderer that builds a shader in ten pictures, one for each number of places as Three does, and on a phone lets shapes
 * wait while a street arrives. */
function slowly(phone:boolean){
  const scene=new T.Scene(),camera=new T.PerspectiveCamera(),card=new Set<object>(),shaders=new Map<string,number>()
  const books:Books={_attributes:{has:of=>card.has(of),update(of){card.add(of)}},_textures:{has:()=>false,get:()=>({}),updateTexture(){return undefined}},_geometries:{updateForRender(){}}}
  const sending=phone?new Sending(books,()=>Promise.resolve()):undefined
  let picture=0,drawn:T.InstancedMesh[]=[]
  const shader=(o:T.InstancedMesh)=>[(o.material as T.Material).uuid,shapeKey(o),o.instanceMatrix.count].join(' ')
  const sendShape=(g:T.BufferGeometry)=>{for(const list of [...Object.values(g.attributes),...g.index?[g.index]:[]])if(!card.has(list))books._attributes.update(list,1);return 0}
  const display={
    api:'WebGPU',missed:0,preparing:false,patient:false,sending,sendShape,getRenderTarget:()=>null,makeshift(){},holds:()=>true,initTexture(){},
    ahead(_scene:T.Scene,_view:T.Camera,shapes:readonly T.InstancedMesh[]){
      for(const o of shapes)if(!shaders.has(shader(o)))shaders.set(shader(o),picture+10)
      return {ready:Promise.resolve(),dropped:()=>false,get done(){return shapes.every(o=>shaders.get(shader(o))!<=picture)}}
    },
    renderObject(o:T.InstancedMesh){
      if(!shaders.has(shader(o)))shaders.set(shader(o),display.patient?picture+10:picture)
      if(shaders.get(shader(o))!>picture)return
      sendShape(o.geometry)
      drawn.push(o)
    },
    render(root:T.Scene,view:T.Camera){
      root.traverseVisible(o=>{if(o instanceof T.InstancedMesh)(display.renderObject as (...all:unknown[])=>void)(o,root,view,o.geometry,o.material)})
    },
  }
  const hold=createHold(display as unknown as Parameters<typeof createHold>[0],scene,camera,()=>false,phone?undefined:(_,easy)=>easy,()=>picture*16,phone?{standIn:()=>undefined}:undefined)
  return {scene,hold,async picture(){
    // The card confirms what it was sent.
    await new Promise(setImmediate)
    drawn=[]
    picture++
    sending?.step(picture*16)
    // A street arrives.
    if(picture<60)books._attributes.update(new T.BufferAttribute(new Uint8Array(6e5),1),1)
    display.render(scene,camera)
    return drawn
  }}
}
for(const phone of [true,false])test(`cars come into a ${phone?'phone':'computer'}'s first pictures whole or not at all`,async()=>{
  const {scene,hold,picture}=slowly(phone),fleet=createFleet(undefined,parts=>hold.able(parts)),cars=traffic(100)
  scene.add(fleet.group)
  // A van further down the street is there from the start, and its light shape has as many places as there are wheels.
  show(fleet,0,car({type:'van',d:4900}))
  await picture()
  hold.begin(phone?0:undefined)
  let whole=0
  for(let i=0;i<240;i++){
    const metres=Math.max(8,45-i*.4)
    fleet.reset(i/60)
    for(const a of cars)fleet.add({...a,z:-metres,d:metres**2},eye,0)
    fleet.flush()
    const drawn=await picture(),wanted=fleet.group.children.filter(m=>m.visible&&/ close$|^windows$| wheels$|^(car \d|van|bus|lorry|artic|tractor)$/.test(m.name))
    assert.deepEqual(wanted.filter(m=>!drawn.some(o=>o===m)).map(m=>m.name),[],`left out of picture ${i}`)
    // Also in the picture in which it changes its shape, a car is there once. The tractor belongs to its trailer.
    const bodies=drawn.filter(m=>/^(car \d|van|bus|lorry|artic|trailer)( close| far)?$/.test(m.name)).reduce((sum,m)=>sum+m.count,0)
    assert.equal(bodies,cars.length,`${bodies} bodies for ${cars.length} cars in picture ${i}`)
    if(wanted.some(m=>/ close$/.test(m.name)))whole++
  }
  assert.ok(whole>100,`round bodies in ${whole} pictures`)
  assert.equal(seen(fleet).filter(name=>/ close$/.test(name)).length,coachworks.length+5)
  fleet.dispose()
})
