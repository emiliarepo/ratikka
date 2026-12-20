import assert from 'node:assert/strict'
import {Group} from 'three'
import {Batch,xyz} from '../web/view/mesh.js'
import type {Myyrmaki} from '../web/rata/myyrmaki.js'
import {westVantaa,islands} from '../web/rata/west-vantaa.js'

// Sign labels need a canvas in the browser. The walking fixture only exercises geometry.
Object.defineProperty(globalThis,'document',{configurable:true,value:{
  createElement:()=>({getContext:()=>({fillRect(){},fillText(){}})})
}})
for(const a of islands){
  const root=new Group(),m=new Batch()
  const make=(ids:string[])=>westVantaa(new Set(ids),undefined,m,root,(_x,_z,y)=>y,undefined)
  assert.deepEqual(make([a.id]).roofs,[])
  const station=make([a.id,a.other])
  assert.deepEqual(station.roofs,[a.roof])
  assert.ok(m.p.every(Number.isFinite))
  const p={...a,tx:a.dx,tz:-Math.sqrt(1-a.dx*a.dx)}
  for(const hz of [15,60]){
    const [x,y,z]=xyz(p,1.48,0,-2.1),walker={x,y,z}
    assert.equal(station.canSave(walker),false)
    for(const to of [a.street,a.y]){
      assert.ok(station.lift(walker,true)?.handled)
      for(let i=0;i<hz*8;i++)station.advanceStreetLifts(walker,1/hz)
      assert.ok(Math.abs(walker.y-to)<.01)
    }
    let h=a.y
    for(let i=0;i<=150;i++){
      const [x,,z]=xyz(p,-1.27,0,-1-i*.1)
      const hit=station.surface(x,z,h)
      assert.ok(hit&&Math.abs(hit.y-h)<.21)
      h=hit.y
    }
    assert.ok(Math.abs(h-a.street)<.01)
  }
  station.dispose()
}
// The mirrored pavilions share a passage but have separate lift clocks.
const hall:Myyrmaki['hall']={id:'hall',center:[0,29,0],dir:[0,-1],width:18,length:29,bottom:0,top:5}
const my:Myyrmaki={hall,one:hall,two:hall,
  west:{...hall,id:'west',deck:34.8,stairs:[[-12,13],[-12,0]]},
  east:{...hall,id:'east',deck:34.9,stairs:[[12,-13],[12,0]]}}
const station=westVantaa(new Set(),my,new Batch(),new Group(),(_x,_z,y)=>y,undefined)
for(const side of [-1,1]){
  const walker={x:side*12,y:side<0?34.8:34.9,z:side*2.61}
  const top=walker.y
  for(const [hz,target] of [[15,29],[60,top]]){
    assert.ok(station.lift(walker,true)?.handled)
    for(let i=0;i<hz*8;i++)station.advanceStreetLifts(walker,1/hz)
    assert.equal(walker.y,target)
  }
  for(const hz of [15,60]){
    for(const direction of [1,-1]){
      const x=side*(12-2.36+direction*.62)
      const rider={x,y:direction>0?29:top,z:-side*(direction>0?1.9:11.9)}
      for(let i=0;i<hz*25;i++){
        station.advanceStreetLifts(rider,1/hz)
        const floor=station.surface(x,rider.z,rider.y)
        assert.ok(floor&&!floor.blocked&&Math.abs(floor.y-rider.y)<.01)
      }
      assert.equal(rider.y,direction>0?top:29)
      assert.ok(Math.abs(rider.z+side*(direction>0?11.92:1.86))<.05)
    }
    const stairs={x:side*12,y:32,z:-side*6.5}
    station.advanceStreetLifts(stairs,1/hz)
    assert.equal(stairs.z,-side*6.5)
  }
  assert.equal(station.surface(side*9,side*.55,top)?.y,top)
}
assert.equal(station.surface(0,29,29)?.kind,'passage')
assert.equal(station.surface(0,29,34),undefined)
station.dispose()
Reflect.deleteProperty(globalThis,'document')
