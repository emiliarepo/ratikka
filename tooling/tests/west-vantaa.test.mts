import assert from 'node:assert/strict'
import {Group} from 'three'
import {Batch,xyz} from '../web/view/mesh.js'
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
Reflect.deleteProperty(globalThis,'document')
