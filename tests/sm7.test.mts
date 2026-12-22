import test from 'node:test'
import assert from 'node:assert/strict'
import {DoubleSide,Group,Mesh,Raycaster,Vector3} from 'three'
import {Route,type Point} from '../web/core/route.js'
import {DutyTable} from '../web/travel/duties.js'
import {Session} from '../web/travel/session.js'
import {trainLength,trainStock,trains} from '../web/vehicles/train-type.js'
import {interior} from '../web/vehicles/stock.js'
import {trainBody} from '../web/life/traffic/clearance.js'
import {createTrain} from '../web/vehicles/commuter/index.js'
import {saloon} from '../web/vehicles/commuter/saloon.js'
import {trainTypes} from '../web/vehicles/commuter/index.js'
import {runningTrain} from '../web/vehicles/commuter/service.js'

const drawing:Record<PropertyKey,unknown>=new Proxy({},{get:(target:Record<PropertyKey,unknown>,key)=>target[key]??(()=>drawing)})
Object.defineProperty(globalThis,'document',{value:{createElement:()=>({getContext:()=>drawing,width:1,height:1})},configurable:true})

const key='R-0',week='2026-12-14'
const route=new Route(key,{vehicle:'sm5',line:'R',first:60,last:3060,length:3120,
  points:Array.from({length:1561},(_,i):Point=>[0,0,-2*i]),speed:Array(1561).fill(120),
  stops:[{s:60,side:-1,code:'H0001'},{s:3060,side:1,code:'H0082'}]})
const table=new DutyTable({[key]:route},{week,routes:{[key]:[
  {date:week,trip_id:'riihimäki',arrivals:[28800,29040],departures:[28800,29040]}]}},{})
const sm7=interior('sm7'),plan=trains.sm7

test('R, Z and D trains are 106.4 m Sm7s, and the other lines keep their Sm5s',()=>{
  for(const line of ['R','Z','D'])assert.equal(trainStock(line),'sm7')
  for(const line of ['I','P','K','A','E','L','U','Y','T'])assert.equal(trainStock(line),'sm5')
  assert.ok(Math.abs(trainLength({line:'R'})-106.4)<1e-9)
  assert.ok(Math.abs(trainLength({line:'I'})-75.2)<1e-9)
  const body=trainBody(route,1500,'sm7')
  assert.equal(body.parts.length,4)
  assert.ok(Math.abs(body.spec.lengths.reduce((a,b)=>a+b)-106.4)<1e-9)
})

test('an R train is an Sm7 that opens all eight doors on the platform side',()=>{
  const game=new Session({[key]:route},table)
  game.start({mode:'drive',key,time:28786})
  assert.equal(game.stock,'sm7')
  assert.ok(game.number>=1&&game.number<=41)
  const at={...game.train,doors:1,speed:0,stop:0}
  const doors=sm7.portals(route,at)
  assert.equal(doors.length,8)
  for(const door of doors){
    assert.equal(sm7.entrance(route,at,{...door.point(2.4),y:.55})?.d.z,door.z)
    assert.equal(sm7.entrance(route,at,{...door.point(-2.4),y:.55}),null)
  }
})

test('the Sm7 aisle is clear from end to end, and its floor is level at doors, seats and joints',()=>{
  for(const {z,side} of sm7.doors){
    for(const d of [-.65,0,.65])assert.equal(plan.floorAt(z+d),.6)
    const p=sm7.aisle(z),v={x:0,z:0}
    for(let i=0;i<60;i++)sm7.stride(p,v,{right:side},1/60)
    assert.equal(p.x,1.27*side)
  }
  for(const z of [...plan.joints,-47,47])assert.ok(Math.abs(plan.floorAt(z)-1.12)<.001)
  for(const hz of [15,60]){
    const p=sm7.aisle(sm7.maxZ),v={x:0,z:0}
    for(let i=0;i<50*hz;i++){
      sm7.stride(p,v,{forward:1},1/hz)
      assert.ok(sm7.seats.every(s=>Math.abs(s.z-p.z)>.3||Math.abs(p.x-s.x)>.47))
    }
    assert.equal(p.z,sm7.minZ)
  }
  for(const s of sm7.seats){
    assert.ok(plan.doorCentres.every(z=>Math.abs(s.z-z)>1))
    assert.ok(Math.abs(plan.floorAt(s.z)-plan.floorAt(s.z-.22*s.facing))<.001,'level under the seat at '+s.z)
  }
})

const meshes=(root:Group)=>{
  const out:Mesh[]=[]
  root.traverse(o=>{if(o instanceof Mesh){for(const m of [o.material].flat())m.side=DoubleSide;out.push(o)}})
  return out
}

test('the door leaves of the Sm7 stand where passengers walk in, and uncover the way',t=>{
  const train=createTrain({stock:'sm7',detail:1})
  t.after(()=>train.dispose())
  const parts=meshes(train.group),ray=new Raycaster()
  const depth=(z:number,side:number)=>{
    ray.set(new Vector3(side*3,1.7,z),new Vector3(-side,0,0))
    const hit=ray.intersectObjects(parts,false)[0]
    return 3-(hit?.distance??9)
  }
  for(const {z,side} of sm7.doors){
    const [lo,hi]=[z-.48,z+.48]
    train.update({doors:0,side})
    train.group.updateMatrixWorld(true)
    for(const at of [lo,z-.1,z+.1,hi])assert.ok(depth(at,side)>1.5,'closed at '+at)
    train.update({doors:1,side})
    train.group.updateMatrixWorld(true)
    for(const at of [lo,z-.1,z+.1,hi])assert.ok(depth(at,side)<1.3,'open at '+at)
    for(const at of [lo,hi])assert.ok(depth(at,-side)<-9||depth(at,-side)>1.5,'the far side stays shut')
  }
})

test('an Sm7 needs as many draw calls as an Sm5',t=>{
  const count=(stock:'sm5'|'sm7',detail:'high'|'low')=>{
    const train=runningTrain({line:'R',destination:'Riihimäki',number:7,detail},stock)
    t.after(()=>train.dispose())
    let triangles=0
    const parts=meshes(train.group)
    for(const {geometry} of parts)triangles+=geometry.index!.count/3
    return {draws:parts.length,triangles}
  }
  for(const detail of ['low','high'] as const){
    const old=count('sm5',detail),fresh=count('sm7',detail)
    t.diagnostic(`${detail}: Sm5 ${old.draws} draws, ${old.triangles} triangles; Sm7 ${fresh.draws} draws, ${fresh.triangles} triangles`)
    assert.equal(fresh.draws,old.draws)
    assert.ok(fresh.triangles<=old.triangles)
  }
})

test('every window with seats in the Sm7 can be seen through from the seat',t=>{
  const sections=plan.lengths.map((_,i)=>{
    const group=new Group()
    group.position.z=plan.centres[i]
    return {group}
  })
  const rooms=saloon(sections,plan,trainTypes.sm7.trim)
  t.after(()=>rooms.dispose())
  const parts=sections.flatMap(({group})=>{group.updateMatrixWorld(true);return meshes(group)})
  assert.ok(typeof plan.windows!=='number')
  const ray=new Raycaster()
  for(const {at} of plan.windows)for(const side of [-1,1]){
    // The toilet stands before two of them.
    if(side<0&&at>10.4&&at<15.2)continue
    if(!sm7.seats.some(s=>Math.abs(s.z-at)<.7&&s.x*side>0))continue
    ray.set(new Vector3(side*.4,plan.floorAt(at)+1.2,at),new Vector3(side,0,0))
    assert.equal(ray.intersectObjects(parts,false).length,0,'window at '+at)
  }
})
