import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {Route,type Point} from '../web/core/route.js'
import {Suspension,type Jolt} from '../web/core/suspension.js'
import {heavy,parting,Trackbed} from '../web/core/trackbed.js'
import {Balance,driver,Neck} from '../web/core/balance.js'
import {Cab,FixedClock,type DriveInput} from '../web/travel/drive.js'
import {carSpec,metroSpec,pathOf,Springs} from '../web/vehicles/springs.js'
import {stockGeometry} from '../web/vehicles/metro-stock.js'
import {trackbeds} from '../web/travel/trackbeds.js'
import {Head} from '../web/scene/head.js'
import {strap,Straps} from '../web/vehicles/straps.js'
import {loosen,quiver,sway,type Kind} from '../web/vehicles/shiver.js'

/** A straight street, a quarter of a circle of `radius` metres to the right or left, and another street. */
function street(key:string,turn:1|-1=1,radius=25){
  const points:Point[]=[],quarter=radius*Math.PI/2
  for(let s=0;s<=400;s+=1){
    const u=Math.min(Math.max(s-150,0),quarter)/radius,past=Math.max(0,s-150-quarter)
    points.push([turn*(radius*(1-Math.cos(u))+Math.sin(u)*past),0,-(Math.min(s,150)+radius*Math.sin(u)+Math.cos(u)*past)])
  }
  return new Route(key,{length:400,first:0,last:400,points,speed:points.map(()=>14),stops:[{s:0,side:1},{s:400,side:1}]})
}
const x54=carSpec([8.8,5.15,6.1,5.15,8.8],[12.319,5.625,-5.625,-12.319],{axle:.87,weight:1.2,tremble:.016,lumps:.6})
type Pilot=(t:number,cab:Cab)=>DriveInput
const cruise=(speed:number):Pilot=>(_,cab)=>cab.speed<speed?{power:.6}:{}
/** Drive as the game does: whole ticks, and one step of the springs for each picture. */
function drive(hz:number,seconds:number,pilot:Pilot,{from=60,speed=0,route=street('a')}={}){
  const cab=new Cab(route,from,{speed,holding:!speed}),clock=new FixedClock,car=new Suspension(x54),head=new Balance(driver),bed=new Trackbed(route.key)
  car.loads.add(head)
  head.along=15
  let t=0
  const seen=[],path=pathOf(route)
  for(let i=1;i<=seconds*hz;i++){
    clock.add(1/hz,dt=>{t+=dt;cab.step(dt,pilot(t,cab))})
    car.advance(path,bed,{s:cab.s,facing:1,speed:cab.speed,acceleration:cab.acceleration},1/hz)
    const {up,right,pitch,yaw,roll}=car.bodies[0]
    seen.push({t:i/hz,speed:cab.speed,up,right,pitch,yaw,roll,forward:head.forward,aside:head.right,middle:car.bodies[2].roll})
  }
  return seen
}
const degrees=180/Math.PI,most=(values:readonly number[])=>Math.max(...values.map(Math.abs))
const full:Pilot=()=>({brake:1}),soft:Pilot=(_,cab)=>({brake:cab.speed>1.6?.75:Math.max(.12,.4*cab.speed)})

for(const [name,seconds,pilot,start] of [
  ['a start',8,cruise(8),{}],
  ['a bend of 25 m',14,cruise(5),{from:120,speed:5}],
  ['a full stop',12,full,{speed:9}],
] as const)test(`${name} looks the same at 15 and 60 pictures a second`,()=>{
  const slow=drive(15,seconds,pilot,start),fast=drive(60,seconds,pilot,start).filter((_,i)=>i%4===3)
  for(const [i,a] of slow.entries()){
    const b=fast[i]
    for(const k of ['pitch','yaw','roll'] as const)assert.ok(Math.abs(a[k]-b[k])*degrees<.02,`${k} at ${a.t}: ${a[k]*degrees} and ${b[k]*degrees}`)
    for(const k of ['up','right','forward','aside'] as const)assert.ok(Math.abs(a[k]-b[k])<.0015,`${k} at ${a.t}: ${a[k]} and ${b[k]}`)
  }
})

test('a car sits back, nods and leans out, and never far',()=>{
  const start=drive(60,3,()=>({power:1})),bend=(turn:1|-1)=>drive(60,12,cruise(5),{from:120,speed:5,route:street('b',turn)})
  assert.ok(start[80].pitch*degrees>.15&&most(start.map(s=>s.pitch))*degrees<.6)
  assert.ok(start[80].forward<-.004,'the head stays behind')
  for(const turn of [1,-1] as const){
    const lean=bend(turn).map(s=>s.roll*turn*degrees),middle=bend(turn).map(s=>s.middle*degrees)
    assert.ok(Math.max(...lean)>.9&&most(lean)<2.2&&most(middle)<2.6,`${Math.max(...lean)} ${most(middle)}`)
  }
})
test('a stop that lets go early hardly rocks, and every car comes to rest where the track has it',()=>{
  const rebound=(pilot:Pilot)=>{
    const seen=drive(60,22,pilot,{speed:9}),stop=seen.findIndex(s=>!s.speed)
    const last=seen[seen.length-1]
    assert.ok(most([last.up,last.right,last.forward,last.aside])<4e-4&&most([last.pitch,last.roll,last.yaw])*degrees<.02)
    return Math.max(...seen.slice(stop).map(s=>s.pitch))*degrees
  }
  const hard=rebound(full),easy=rebound(soft)
  assert.ok(hard>.12&&easy<hard/4,`${hard} and ${easy}`)
})
/** Ride with a head on its neck, and see its nod and tip in degrees. */
function ride(hz:number,seconds:number,pilot:Pilot,{from=60,speed=0,stock=x54,points=NaN}={}){
  const route=street('neck'),cab=new Cab(route,from,{speed,holding:!speed}),clock=new FixedClock,car=new Suspension(stock),neck=new Neck(driver)
  const bed=new Trackbed(route.key,points?[{s:points,kind:'points'}]:[]),path=pathOf(route),seen=[]
  car.loads.add(neck)
  neck.along=2
  let t=0
  for(let i=1;i<=seconds*hz;i++){
    clock.add(1/hz,dt=>{t+=dt;cab.step(dt,pilot(t,cab))})
    car.advance(path,bed,{s:cab.s,facing:1,speed:cab.speed,acceleration:cab.acceleration},1/hz)
    seen.push({t:i/hz,s:cab.s,speed:cab.speed,nod:neck.nod*degrees,tip:neck.tip*degrees})
  }
  return seen
}
const old=carSpec([10.06,6.4,10.06],[9.8,3.2,-3.2,-9.8])
/** What is left of a movement without its slow part, as a mean. */
const fine=(values:readonly number[],hz=60)=>{
  const w=hz/4,rest=values.slice(w,-w).map((x,i)=>x-values.slice(i,i+2*w+1).reduce((a,b)=>a+b)/(2*w+1))
  return Math.sqrt(rest.reduce((sum,x)=>sum+x*x,0)/rest.length)
}
test('the head lags at a start, nods at the brake and sways back as the wheels stop, enough to be seen and no more',()=>{
  const start=ride(60,3,cruise(9)),stop=ride(60,16,full,{speed:9}),stands=stop.findIndex(s=>!s.speed)
  const back=Math.min(...start.map(s=>s.nod)),nod=Math.max(...stop.map(s=>s.nod))
  assert.ok(back<-.3&&back>-.9,`${back}`)
  assert.ok(nod>.4&&nod<.9,`${nod}`)
  // The horizon is level again within a second, though the tram still pulls away.
  assert.ok(most(ride(60,3.2,cruise(9)).slice(-36).map(s=>s.nod))<.2)
  assert.ok(most(stop.slice(stands+75,stands+240).map(s=>s.nod))<.1)
  assert.ok(stands>0&&Math.min(...stop.slice(stands,stands+90).map(s=>s.nod))<-.1,'sways back')
})
test('the head trembles more with speed and in an old tram, knocks at points, and only breathes at a stop',()=>{
  const tremble=(speed:number,stock=x54)=>fine(ride(60,8,(_,cab)=>cab.speed<speed?{power:.3}:{},{from:30,speed,stock}).map(s=>s.nod))
  const slow=tremble(4),quick=tremble(11),rough=tremble(11,old)
  assert.ok(quick>slow*1.5&&rough>quick*1.2,`${slow} ${quick} ${rough}`)
  assert.ok(rough<.08,`${rough}`)
  // Both wheelsets of the bogie under the seat throw it, one after the other.
  const sharp=(points:number)=>{
    const seen=ride(60,6,cruise(7),{from:60,speed:7,points}),near=seen.filter(s=>Math.abs(s.s+12.3-90)<4)
    return Math.max(...near.map(s=>s.nod))-Math.min(...near.map(s=>s.nod))
  }
  assert.ok(sharp(90)>sharp(NaN)+.08,`${sharp(90)} ${sharp(NaN)}`)
  const rest=ride(60,12,()=>({})).map(s=>s.nod)
  assert.ok(most(rest)<.002,`${most(rest)}`)
})
test('the head moves the same at 15 and 60 pictures a second',()=>{
  for(const [seconds,pilot,start] of [[7,cruise(9),{}],[10,full,{speed:9}],[14,cruise(5),{from:120,speed:5}],[8,cruise(7),{speed:7,points:90}]] as const){
    const slow=ride(15,seconds,pilot,start),fast=ride(60,seconds,pilot,start).filter((_,i)=>i%4===3)
    for(const [i,a] of slow.entries())for(const k of ['nod','tip'] as const)assert.ok(Math.abs(a[k]-fast[i][k])<.08,`${k} at ${a.t}: ${a[k]} and ${fast[i][k]}`)
  }
})
test('a door is heard when it is seen to strike, on points and hardly on a good rail',()=>{
  const body=new T.Group(),door=loosen(new T.Object3D,'door'),route=street('rattle'),path=pathOf(route),bed=new Trackbed('rattle',[{s:75,kind:'points'}])
  body.add(door)
  const springs=new Springs([{group:body,length:8.8}],x54)
  const ride=(speed:number,still=false)=>{
    const heard:number[]=[]
    let far=0
    springs.rest()
    for(let i=0;i<60*70/speed;i++){
      const s=50+i*speed/60
      springs.ride(path,bed,{s,facing:1,speed,acceleration:0},1/60,still)
      const hard=springs.rattled()
      if(hard){
        assert.ok(hard<=1&&(still||Math.abs(quiver(door))>.0005),`${quiver(door)}`)
        heard.push(s)
      }
      assert.equal(springs.rattled(),0,'one blow is heard once')
      far=Math.max(far,Math.abs(quiver(door)))
    }
    return {heard,far}
  }
  assert.equal(ride(9).heard.length,0,'nobody is inside')
  springs.hang(false,true)
  const {heard}=ride(9)
  assert.ok(heard.length>0&&heard.length<4&&heard.every(s=>Math.abs(s-75)<14),heard.join())
  assert.equal(ride(3).heard.length,0)
  // Less motion for the eye is no less sound.
  const calm=ride(9,true)
  assert.ok(calm.heard.length>0&&calm.far===0)
})
test('doors, wipers and curtains tremble on the ride, each in its own way, and rest at a stop and for whoever wants no motion',()=>{
  const body=new T.Group(),things=(['door','door','wiper','curtain'] satisfies Kind[]).map(kind=>loosen(new T.Object3D,kind))
  body.add(...things)
  const springs=new Springs([{group:body,length:8.8}],x54),route=street('loose'),path=pathOf(route),bed=new Trackbed('loose',[{s:75,kind:'points'}])
  springs.hang(false,true)
  const go=(seconds:number,pilot:Pilot,speed:number,still=false)=>{
    const cab=new Cab(route,60,{speed,holding:!speed}),seen:number[][]=[]
    springs.rest()
    for(let i=0;i<60*seconds;i++){
      cab.step(1/60,pilot(i/60,cab))
      body.position.set(0,0,0);body.quaternion.identity()
      springs.ride(path,bed,{s:cab.s,facing:1,speed:cab.speed,acceleration:cab.acceleration},1/60,still)
      seen.push([...things.map(quiver),sway(things[3])])
    }
    return things.map((_,n)=>seen.map(row=>row[n])).concat([seen.map(row=>row[4])])
  }
  const [door,other,wiper,,ahead]=go(9,cruise(9),9)
  assert.ok(most(door)>.0008&&most(door)<=.003,`${most(door)}`)
  assert.ok(most(wiper)>.0008&&most(wiper)<=.006,`${most(wiper)}`)
  assert.ok(door.some((x,i)=>x*other[i]<0),'no two alike')
  assert.ok(most(go(12,full,9)[4])>.012&&most(ahead)<.09)
  // It has stood for some seconds by then.
  for(const values of go(20,full,9))assert.equal(most(values.slice(-60)),0)
  for(const values of go(3,cruise(9),9,true))assert.equal(most(values),0)
  const loads=springs.car.loads.size
  springs.hang(false)
  assert.equal(springs.car.loads.size,loads-things.length)
})
test('the floor of a tram shakes and sways at speed, within what riders bear, and no step aboard kicks it',()=>{
  const rms=(values:readonly number[])=>Math.sqrt(values.reduce((sum,x)=>sum+x*x,0)/values.length)
  const floor=(kmh:number)=>{
    const up:number[]=[],aside:number[]=[],car=new Suspension(x54),speed=kmh/3.6,path={run:()=>({curvature:0,grade:0})},bed=new Trackbed('street')
    car.loads.add({body:0,along:3,high:1.6,push(_dt,_forward,right,high){up.push(high);aside.push(right)}})
    for(let i=0;i<60*40;i++)car.advance(path,bed,{s:50+speed*i/60,facing:1,speed,acceleration:0},1/60)
    return {up:rms(up),aside:rms(aside),first:most(aside.slice(0,30)),later:most(aside)}
  }
  // ISO 2631 calls less than .315 m/s² not uncomfortable, and .5 to 1 fairly uncomfortable.
  const slow=floor(12),usual=floor(30),quick=floor(50)
  assert.ok(usual.up>.12&&usual.up<.4&&quick.up<.8,`${usual.up} ${quick.up}`)
  assert.ok(usual.aside>.05&&usual.aside<.25&&quick.aside<.4,`${usual.aside} ${quick.aside}`)
  assert.ok(slow.up<usual.up*.6&&slow.aside<usual.aside*.6,'it is calm at walking pace')
  assert.ok(usual.first<=usual.later,`${usual.first} ${usual.later}`)
})
test('a place knocks one wheelset after the other, on every ride the same',()=>{
  const route=street('c'),bed=new Trackbed('c',[{s:100,kind:'points'}]),path=pathOf(route)
  const ride=(hz:number)=>{
    const car=new Suspension(x54),felt:(Jolt&{s:number})[]=[]
    for(let i=0;i<=8*hz;i++){
      const s=70+i*8/hz
      car.advance(path,bed,{s,facing:1,speed:8,acceleration:0},1/hz)
      for(const jolt of car.jolts)if(jolt.kind==='points')felt.push({...jolt,s:s-8/hz+jolt.after*8+jolt.along})
    }
    return felt
  }
  const felt=ride(60)
  assert.deepEqual(felt.map(j=>[j.bogie,j.axle]),[0,1,2,3].flatMap(bogie=>[[bogie,0],[bogie,1]]))
  for(const {s,force} of felt)assert.ok(Math.abs(s-100)<.08&&force>.1,`${s} ${force}`)
  assert.deepEqual(ride(15).map(j=>[j.bogie,j.axle,j.force]),felt.map(j=>[j.bogie,j.axle,j.force]))
})
test('a ride in fast motion does not shake more',()=>{
  const route=street('d'),shake=(pace:number)=>{
    const car=new Suspension(x54),bed=new Trackbed('d'),path=pathOf(route),up=[]
    for(let i=0;i<600/pace;i++){
      car.advance(path,bed,{s:30+i*8*pace/60,facing:1,speed:8,acceleration:0},1/60)
      up.push(car.bodies[0].up+car.bodies[0].hop)
    }
    return most(up)
  }
  assert.ok(shake(1)>.001&&shake(4)<shake(1)*1.2)
})
test('two tracks that part have blades, and a crossing where they are a gauge apart',()=>{
  const main=street('e',1),branch=street('f',1,60),[blades,frog]=parting(main,150,1,branch,150)
  assert.equal(blades.s,150)
  const p=main.pose(frog.s),apart=branch.nearest(p.x,p.z).distance
  assert.ok(apart>=1&&apart<1.2)
  assert.deepEqual(parting(main,400,1,branch,390),[],'a line that ends has no points')
})
test('the bodies move and their own bogies stay on the rails',()=>{
  const route=street('g'),sections=[10.06,6.4,10.06].map((length,i)=>{
    const group=new T.Group(),bogie=new T.Group()
    bogie.name='Bogie'
    bogie.position.z=i===1?-3.2:0
    group.add(bogie)
    return {group,length}
  })
  const springs=new Springs(sections,'valmet'),bed=new Trackbed('g'),path=pathOf(route)
  const place=()=>{
    springs.clear()
    for(const {group} of sections){group.position.set(3,1,2);group.rotation.set(.02,.6,0,'YXZ');group.children[0].quaternion.identity()}
  }
  const wheels=()=>sections.map(({group})=>{group.updateMatrixWorld(true);return group.children[0].matrixWorld.toArray()})
  place()
  const still=wheels(),body=sections[0].group.matrixWorld.toArray()
  let lean=0
  for(let i=0;i<420;i++){
    place()
    springs.ride(path,bed,{s:130+i*5/60,facing:1,speed:5,acceleration:0},1/60)
    wheels().forEach((now,k)=>now.forEach((x,j)=>assert.ok(Math.abs(x-still[k][j])<1e-9)))
    lean=Math.max(lean,most(sections[0].group.matrixWorld.toArray().map((x,j)=>x-body[j])))
  }
  assert.ok(lean>.015)
  place()
  assert.deepEqual(wheels(),still)
})

test('no two hand straps swing alike, all of them answer the car, and hidden ones cost nothing',()=>{
  const straps=new Straps(Array.from({length:9},(_,n)=>strap(n%2?.41:-.41,-2+n*.5,n)),2.38),points:number[]=[]
  straps.draw((a,b)=>{points.push(...a,...b)})
  const geometry=new T.BufferGeometry()
  geometry.setAttribute('position',new T.Float32BufferAttribute(points,3))
  straps.add(new T.Mesh(geometry))
  straps.settle()
  const body=new T.Group(),route=street('straps'),bed=new Trackbed('straps'),path=pathOf(route),cab=new Cab(route,60,{speed:9,holding:false})
  body.add(straps)
  const springs=new Springs([{group:body,length:8.8}],x54)
  springs.hang(true)
  const rest=points.slice(),at=geometry.getAttribute('position'),each=at.count/9,ends:number[][]=[],lengths=new Set<string>()
  for(let i=0;i<60*8;i++){
    cab.step(1/60,full(i/60,cab))
    body.position.set(0,0,0);body.quaternion.identity()
    springs.ride(path,bed,{s:cab.s,facing:1,speed:cab.speed,acceleration:cab.acceleration},1/60)
    // The last point of each is the end of its handle.
    ends.push(Array.from({length:9},(_,n)=>at.getZ((n+1)*each-1)-rest[((n+1)*each-1)*3+2]))
  }
  for(let n=0;n<9;n++){
    lengths.add((2.38-rest[((n+1)*each-1)*3+1]).toFixed(3))
    assert.ok(Math.abs(at.getZ(n*each)-rest[n*each*3+2])<1e-6,'the rail holds the upper end')
    const own=ends.map(e=>e[n])
    assert.ok(most(own)>.02&&most(own)<.2,`strap ${n} swings ${most(own)} m`)
  }
  assert.ok(lengths.size>6)
  // At the start all of them swing forward, and some seconds later each goes its own way.
  const going=(i:number)=>ends[i].map((z,n)=>Math.sign(z-ends[i-1][n]))
  assert.equal(new Set(going(12)).size,1)
  const apart=Array.from({length:180},(_,i)=>new Set(going(i+180)).size>1).filter(Boolean).length
  assert.ok(apart>60,`${apart} of 180 pictures`)
  const loads=springs.car.loads.size
  springs.hang(false)
  assert.equal(springs.car.loads.size,loads-9)
  assert.equal(straps.visible,false)
})
/** Ride a straight railway at one speed, and see the first body and the driver's head. */
function trainRide(stock:'sm2'|'sm5'|'sm7'|'M300',speed:number,seconds:number,{points=[],curve=()=>0,stop=Infinity}:{points?:number[];curve?:(s:number)=>number;stop?:number}={}){
  const lengths={sm2:[26.6,26.6],sm5:[20.05,17.55,17.55,20.05],sm7:[27.46,25.74,25.74,27.46],M300:[22.1,22.1,22.1,22.1]}[stock]
  const sections=lengths.map(length=>({group:new T.Group(),length})),springs=new Springs(sections,stock==='M300'?metroSpec(stockGeometry('M300')):stock)
  const bed=new Trackbed('railway',points.map(s=>({s,kind:'points' as const})),heavy),head=new Head(driver),eye=new T.PerspectiveCamera(),seen=[]
  let s=0,v=speed
  for(let i=0;i<seconds*60;i++){
    const next=Math.max(0,speed-Math.max(0,i/60-stop)*.95)
    s+=(v+next)/120
    springs.clear()
    for(const {group} of sections){group.position.set(0,0,0);group.quaternion.identity()}
    springs.ride({run:s=>({curvature:curve(s),grade:0})},bed,{s,facing:1,speed:next,acceleration:(next-v)*60},1/60)
    v=next
    const {group}=sections[0]
    group.updateMatrixWorld(true)
    eye.position.set(0,2.6,-6).applyMatrix4(group.matrixWorld)
    eye.quaternion.copy(group.quaternion)
    head.ride(eye,sections,springs,driver)
    eye.updateMatrixWorld(true)
    // In pixels of a picture of 1080 lines: a place on the desk, and the horizon.
    const see=(p:T.Vector3)=>p.applyMatrix4(eye.matrixWorldInverse.copy(eye.matrixWorld).invert()),desk=see(new T.Vector3(0,2.05,-6.75).applyMatrix4(group.matrixWorld)),far=see(new T.Vector3(0,2.6,-5000))
    const {up,hop,right,roll,rock,pitch}=springs.car.bodies[0]
    seen.push({t:i/60,s,right,up:up+hop,roll:(roll+rock)*degrees,pitch:pitch*degrees,speed:v,desk:desk.x/-desk.z*1158,deep:desk.y/-desk.z*1158,horizon:far.y/-far.z*1158,jolts:springs.jolts.filter(j=>j.kind==='points')})
  }
  return seen
}
const span=(values:readonly number[])=>Math.max(...values)-Math.min(...values)
test('a train sways slowly and wide, a Metro train less, and the desk moves in the picture without making anybody sick',()=>{
  const swings=(values:readonly number[])=>{
    const mean=values.reduce((a,b)=>a+b)/values.length
    return values.filter((x,i)=>i&&(x-mean)*(values[i-1]-mean)<0).length/2/(values.length/60)
  }
  for(const stock of ['sm2','sm5','sm7'] as const){
    const seen=trainRide(stock,22.2,40).slice(240)
    assert.ok(span(seen.map(p=>p.right))>.01&&span(seen.map(p=>p.right))<.03,`${stock} sways ${span(seen.map(p=>p.right))} m`)
    assert.ok(span(seen.map(p=>p.desk))>7&&span(seen.map(p=>p.desk))<20,`${stock} desk ${span(seen.map(p=>p.desk))} px`)
    assert.ok(swings(seen.map(p=>p.right))<.8)
  }
  // The horizon stays, on points at any speed as well.
  for(const stock of ['sm2','sm5','sm7','M300'] as const)for(const speed of [11.1,22.2,38]){
    const seen=trainRide(stock,speed,12,{points:[speed*6,speed*6+30]}).slice(180)
    assert.ok(span(seen.map(p=>p.horizon))<21,`${stock} at ${speed}: horizon ${span(seen.map(p=>p.horizon))} px`)
    assert.ok(span(seen.map(p=>p.deep))<40,`${stock} at ${speed}: desk ${span(seen.map(p=>p.deep))} px`)
  }
})
test('a train leans into a bend, knocks bogie after bogie over points, and nods once as it stops',()=>{
  const bend=trainRide('sm5',22.2,20,{curve:s=>Math.min(1,Math.max(0,s-60)/60)/500}).slice(-60)
  // It leans to the right in a bend to the right, and a tram the other way.
  assert.ok(bend.every(p=>p.roll<-1.2&&p.roll>-2.4),`${bend[0].roll}`)
  const yard=trainRide('sm2',11.1,14,{points:[90]}).flatMap(p=>p.jolts.map(j=>j.bogie))
  assert.deepEqual([...new Set(yard)],[0,1,2,3])
  const stop=trainRide('sm5',11.1,24,{stop:4}),stands=stop.findIndex(p=>!p.speed),after=stop.slice(stands).map(p=>p.pitch)
  assert.ok(Math.min(...stop.slice(0,stands).map(p=>p.pitch))<-.04)
  assert.ok(Math.max(...after)<.05&&most(after.slice(180))<.012,`${Math.max(...after)} ${most(after.slice(180))}`)
})
test('a train meets the turnouts that the map has, blades and crossing, and those of shared lines only where it has none',()=>{
  const line=(key:string,points:Point[]):Route=>new Route(key,{length:600,first:0,last:600,points,speed:points.map(()=>22),stops:[{s:0,side:1},{s:600,side:1}],vehicle:'sm5'})
  const straight=Array.from({length:601},(_,i):Point=>[0,0,-i]),route=line('T-0',straight)
  const railway={lines:[{points:straight.filter((_,i)=>i%20===0)},{points:[[0,0,-300],[1.1,0,-310],[4.4,0,-340]] as Point[]}],points:[[0,0,-300]] as Point[]}
  const places=(railway?:Parameters<typeof trackbeds>[2])=>{
    const found:number[]=[]
    trackbeds({'T-0':route},undefined,railway)('T-0').visit(0,600,knock=>{if(knock.kind==='points')found.push(Math.round(knock.s))})
    return found
  }
  assert.deepEqual(places(),[])
  assert.deepEqual(places(railway),[283,313])
  // The same turnout seen from the other side.
  const back={...railway,lines:[railway.lines[0],{points:[[0,0,-300],[1.1,0,-290],[4.4,0,-260]] as Point[]}]}
  assert.deepEqual(places(back),[287,317])
})
