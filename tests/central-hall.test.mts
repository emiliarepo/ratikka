import test from 'node:test'
import assert from 'node:assert/strict'
import {Group,MeshBasicMaterial,Raycaster,Vector3} from 'three'
import type {Point} from '../web/render/mesh.js'
import type {Lamp} from '../web/render/optics/lamps.js'
import {centralHall} from '../web/stations/rail/central-hall.js'
import {createAsema} from '../web/town/landmarks/asema/index.js'
import {porch} from '../web/town/landmarks/asema/hall-frontage.js'
import {doors,dryHalls,floorHeight,hallFloorAt,hallLocal,hallWorld,lobbies,lobby,onStall,outdoors,screens,sheltered,stalls,well} from '../web/town/landmarks/asema/hall-plan.js'

const context={fillRect(){},fillText(){},beginPath(){},arc(){},stroke(){},fill(){},moveTo(){},lineTo(){},save(){},restore(){},translate(){},rotate(){},closePath(){}}
function withHall(run:(hall:ReturnType<typeof centralHall>,root:Group,lamps:Lamp[])=>void){
  Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({getContext:()=>context})}})
  const root=new Group(),lamps:Lamp[]=[],hall=centralHall(root,new MeshBasicMaterial(),lamps,{})
  try{run(hall,root,lamps)}finally{hall.dispose();Reflect.deleteProperty(globalThis,'document')}
}
type Spot=readonly [u:number,v:number]
/** Walk straight from place to place, as a player does. */
function walk(hall:ReturnType<typeof centralHall>,places:readonly Spot[],start:number,hz:number){
  let {x,z}=hallWorld(...places[0]),y=start
  for(const place of places.slice(1)){
    const to=hallWorld(...place)
    for(let i=0;Math.hypot(to.x-x,to.z-z)>.02;i++){
      const d=Math.hypot(to.x-x,to.z-z),step=Math.min(d,1.4/hz)
      const nx=x+(to.x-x)*step/d,nz=z+(to.z-z)*step/d,next=hall.contact([x,y,z],nx,nz)
      const {u,v}=hallLocal(nx,nz)
      assert.ok(typeof next==='number',`stopped at ${u.toFixed(2)} ${v.toFixed(2)} on the way to ${place.join(' ')}`)
      assert.ok(Math.abs(next-y)<.2)
      x=nx;z=nz;y=next
    }
  }
  return y
}
const main=doors.filter(d=>d.along==='v')
const across=(gate:number,side:number):Spot[]=>[[-47.5,-12],[-47.5,-44.5],[lobbies[gate]+side,-46.8],[lobbies[gate]+side,-59.2]]

for(const hz of [15,60])test(`every main door leads through the halls to every lobby and back at ${hz} Hz`,()=>withHall(hall=>{
  for(const {at} of main)for(const gate of [0,1,2])for(const side of [-2.4,2.4]){
    // The stairs to the Metro open behind the doors. People go round them on the side of their door.
    const round=at<-47?-51.5:-41.2
    const way:Spot[]=[[at,.2],[at,-1.95],[round,-2.15],[round,-10.6],...across(gate,side)]
    assert.equal(walk(hall,way,4.15,hz),4.15)
    assert.equal(walk(hall,[...way].reverse(),4.15,hz),4.15)
  }
}))

test('the doors to Asema-aukio and Rautatientori lead to the trains as well',()=>withHall(hall=>{
  for(const door of doors.filter(d=>d.along==='u')){
    const west=door.at&&door.from<-50,far=west?-96:-1,v=-45
    const way:Spot[]=[[door.outside+(west?-.6:.6),door.at],[far,door.at],[west?-79:-14.5,v],[west?-77:-16.5,-48.2],[west?-66.2:-29.2,-48.2],[west?-66.2:-29.2,-59.2]]
    assert.equal(walk(hall,way,door.floor,15),4.15)
    assert.equal(walk(hall,[...way].reverse(),4.15,60),door.floor)
  }
}))

test('nobody walks through walls, kiosks or shut doors, or into the stairwell',()=>withHall(hall=>{
  const stops=(from:Spot,to:Spot)=>{
    const a=hallWorld(...from),b=hallWorld(...to)
    return hall.contact([a.x,floorHeight(from[0]),a.z],b.x,b.z)===false
  }
  assert.ok(stops([-46.2,-10.3],[-46.2,-9.4]),'the stairs belong to the Metro')
  assert.ok(stops([-50.5,-5],[-50.2,-5]),'the parapet of the stairs')
  assert.ok(stops([-57.6,-14],[-58.1,-14]),'the restaurant is closed')
  assert.ok(stops([-48,-2.1],[-48,-1.6]),'a shut leaf between the main doors')
  for(const {u0,u1,v0,v1,kind} of stalls)assert.ok(stops([(u0+u1)/2,v0-.35],[(u0+u1)/2,v0+.1])||stops([u0-.35,(v0+v1)/2],[u0+.1,(v0+v1)/2]),kind+' at '+u0)
  for(const u of lobbies)assert.ok(stops([u,-51.9],[u,lobby.back-.35]),'the fixed glass')
}))

test('the plan keeps ways, kiosks and the stairs apart',()=>{
  for(const s of stalls){
    for(const [u,v] of [[s.u0,s.v0],[s.u1,s.v0],[s.u0,s.v1],[s.u1,s.v1]])
      assert.ok(!outdoors(u,v)&&(u<well.u0||u>well.u1||v<well.v0),s.kind+' stands in the hall')
    assert.ok(onStall((s.u0+s.u1)/2,(s.v0+s.v1)/2))
  }
  assert.equal(hallFloorAt(-46,-6),undefined)
  for(const s of screens)assert.ok(s.y-s.height/2>7.8,'the screens hang over the doors')
})

test('rain stops at the doors',()=>{
  const dry=(u:number,v:number,y=6)=>{const {x,z}=hallWorld(u,v);return sheltered(x,z,y)}
  assert.ok(dry(-47,-20)&&dry(-47,-20,21)&&dry(-100,-45)&&dry(3,-45)&&dry(-63.8,-55))
  assert.ok(!dry(-47,1)&&!dry(-105.5,-45)&&!dry(7,-45)&&!dry(-63.8,-60)&&!dry(-47,-20,30))
  for(const {u0,u1,v0,v1} of dryHalls.boxes)for(const {along,at,outside} of doors){
    const u=along==='u'?outside:at,v=along==='u'?at:outside+1
    assert.ok(u<u0||u>u1||v<v0||v>v1,'it rains outside every door')
  }
})

test('the drawn halls leave every way open to the eye and close the rest',()=>withHall((hall,root,lamps)=>{
  const asema=createAsema(true),all=new Group()
  hall.contact([-250,4.15,-125],-250,-125.1)
  all.add(root,asema.group)
  all.updateMatrixWorld(true)
  const clear=(from:Spot,to:Spot,y=5.75)=>{
    const a=hallWorld(...from),b=hallWorld(...to),start=new Vector3(a.x,y,a.z),way=new Vector3(b.x,y,b.z).sub(start)
    return new Raycaster(start,way.clone().normalize(),0,way.length()).intersectObject(all,true).filter(h=>h.object.visible)
  }
  const name=(h:ReturnType<typeof clear>)=>h[0]&&`${h[0].object.name} at ${JSON.stringify(hallLocal(h[0].point.x,h[0].point.z))}`
  try{
    for(const {at} of main)assert.equal(name(clear([at,1.5],[at,-9])),undefined,'main door')
    assert.equal(name(clear([-47.5,-3],[-47.5,-51.5])),undefined,'entrance hall to long hall')
    for(const u of lobbies)for(const s of [-2.4,2.4])assert.equal(name(clear([u+s,-50],[u+s,-61])),undefined,'lobby')
    assert.equal(name(clear([-80,-45],[-15,-45])),undefined,'along the long hall')
    for(const d of doors.filter(d=>d.along==='u'))assert.equal(name(clear([d.outside*1.02,d.at],[d.from<-50?-90:-3,d.at])),undefined,d.id)
    assert.ok(clear([-47.5,-20],[-60,-20]).length&&clear([-47.5,-20],[-30,-20]).length)
    // A roof, so that no sky shows from any place where people stand.
    for(let u=-103.03;u<5;u+=.9)for(let v=-58;v<-2;v+=.9){
      if(hallFloorAt(u,v)===undefined)continue
      const {x,z}=hallWorld(u,v)
      assert.ok(new Raycaster(new Vector3(x,5.8,z),new Vector3(0,1,0),0,30).intersectObject(root,true).length,`open to the sky at ${u.toFixed(1)} ${v.toFixed(1)}`)
      assert.ok(new Raycaster(new Vector3(x,5,z),new Vector3(0,-1,0),0,1.6).intersectObject(root,true).length,`no floor at ${u.toFixed(1)} ${v.toFixed(1)}`)
    }
    assert.ok(lamps.length>8)
  }finally{asema.dispose()}
}))

test('the landing before the doors to Asema-aukio carries people from the square into the hall and along the front',()=>withHall(hall=>{
  const {u0,u1,v0,v1,floor}=porch
  for(const v of [v0+.3,-47,-44.8,-42.7,v1-.3]){
    const from=hallWorld(u0-.1,v),to=hallWorld(u0+.1,v)
    assert.equal(hall.contact([from.x,floor-.3,from.z],to.x,to.z),floor)
    // A step down to the paving is no wall.
    assert.equal(hall.contact([to.x,floor,to.z],from.x,from.z),undefined)
  }
  assert.equal(walk(hall,[[u0+.4,v0+.4],[u0+.4,v1-.4]],floor,15),floor)
  assert.ok(outdoors((u0+u1)/2,-44.8)&&!sheltered(...Object.values(hallWorld(u0+.4,-44.8)) as [number,number],floor))
}))
