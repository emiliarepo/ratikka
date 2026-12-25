import test from 'node:test'
import assert from 'node:assert/strict'
import {Group,InstancedMesh,Matrix4} from 'three'
import {complete} from '../web/core/works.js'
import {PASILA_LOW,PASILA_TOP,doorsOf,footOf,pasilaTubes} from '../web/stations/rail/pasila-plan.js'
import {pasilaLanes,pasilaStairs} from '../web/stations/rail/pasila-stairs.js'
import {StationBatch} from '../web/stations/rail/station-batch.js'
import {xyz} from '../web/render/mesh.js'

const pen:object=new Proxy({},{get:()=>()=>undefined,set:()=>true})
Object.defineProperty(globalThis,'document',{configurable:true,value:{createElement:()=>({getContext:()=>pen})}})
const c=Math.cos(.233),s=Math.sin(.233),frame={x:-700,y:0,z:-3133,tx:-s,tz:-c}
const build=()=>{
  const root=new Group(),m=new StationBatch()
  return {root,m,stairs:complete(pasilaStairs(pasilaTubes,root,m,frame,(u,v,h)=>xyz(frame,u,h,-v),[]))}
}
const at=(u:number,v:number,y:number)=>({x:-700+u*c+v*s,y,z:-3133-u*s+v*c})
const local=(p:{x:number,z:number})=>({u:(p.x+700)*c-(p.z+3133)*s,v:(p.x+700)*s+(p.z+3133)*c})

for(const hz of [15,60])test('every platform of Pasila has a way up on the escalator and a way down on the stairs, at '+hz+' Hz',()=>{
  const {stairs}=build()
  for(const tube of pasilaTubes){
    const {up,down}=pasilaLanes(tube),dt=1/hz,doors=doorsOf(tube)
    // Walk in at a door and stand still. The escalator does the rest.
    const p=at(up,doors-.3,PASILA_LOW)
    const step=(dv:number)=>{
      const x=p.x+dv*s,z=p.z+dv*c,hit=stairs.surface(x,z,p.y)
      assert.ok(hit&&!hit.blocked,tube.tracks+' at '+JSON.stringify([local({x,z}),p.y]))
      assert.ok(Math.abs(hit.y-p.y)<.3)
      Object.assign(p,{x,z,y:hit.y})
    }
    for(let i=0;i<4*hz&&local(p).v<footOf(tube)+.3;i++)step(1.4*dt)
    let seconds=0
    for(;local(p).v<tube.head-.05&&seconds<60;seconds+=dt)stairs.ride(p,dt)
    assert.ok(Math.abs(p.y-PASILA_TOP)<.05&&seconds>15&&seconds<40,tube.tracks+' '+p.y+' after '+seconds)
    // Down the stairs beside it, and out.
    Object.assign(p,at(down,tube.head,PASILA_TOP))
    while(local(p).v>doors-.1){step(-1.4*dt);stairs.ride(p,dt)}
    assert.ok(Math.abs(p.y-PASILA_LOW)<.01)
  }
  stairs.dispose()
})

test('nobody walks through the sides, the front or the middle of the doors, and people pass under the high end',()=>{
  const {stairs}=build()
  for(const tube of pasilaTubes){
    const {step,width}=tube,foot=footOf(tube),blocked=(u:number,v:number)=>{const p=at(u,v,PASILA_LOW);return stairs.surface(p.x,p.z,p.y)?.blocked}
    for(const side of [-1,1])for(const v of [-3.8,-1,2,4])assert.equal(blocked(step+side*(width/2+.1),foot+v),true)
    assert.equal(blocked(step,doorsOf(tube)),true)
    for(const v of [7,11,16])assert.equal(blocked(step,foot+v),undefined)
    assert.equal(blocked(step+width/2+.6,foot-1),undefined)
  }
  stairs.dispose()
})

test('the doors open for who comes near, and close behind them',()=>{
  const {root,stairs}=build(),leaf=root.children.find(o=>o instanceof InstancedMesh&&o.name==='Pasilan laituriovet')
  assert.ok(leaf instanceof InstancedMesh)
  const turn=(i:number)=>{const m=new Matrix4();leaf.getMatrixAt(i,m);return Math.atan2(-m.elements[2],m.elements[0])}
  const closed=[...Array(12)].map((_,i)=>turn(i)),{step}=pasilaTubes[3],p=at(step-.8,doorsOf(pasilaTubes[3])-2,PASILA_LOW)
  for(let t=100;t<102;t+=.1){stairs.approach(p.x,p.z,p.y);stairs.update(t)}
  const moved=[...Array(12)].map((_,i)=>Math.abs(Math.sin(turn(i)-closed[i]))>.9)
  assert.deepEqual(moved,[...Array(12)].map((_,i)=>i===6||i===7))
  for(let t=102;t<106;t+=.1)stairs.update(t)
  assert.ok([...Array(12)].every((_,i)=>Math.abs(turn(i)-closed[i])<1e-6))
  // Somebody on another floor opens nothing.
  stairs.approach(p.x,p.z,PASILA_TOP);stairs.update(106.1);stairs.update(106.5)
  assert.ok(Math.abs(turn(6)-closed[6])<1e-6)
  stairs.dispose()
})
