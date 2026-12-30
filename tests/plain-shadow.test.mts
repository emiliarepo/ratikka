import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {createTram} from '../web/vehicles/artic/index.js'
import {joinCasters,joinSteps} from '../web/render/shadows.js'

const DETAIL=.075
// The signs of a tram are painted on a canvas.
Object.defineProperty(globalThis,'document',{configurable:true,value:{
  createElement:()=>({
    getContext:()=>new Proxy({createLinearGradient:()=>({addColorStop(){}})},{get:(target,key)=>Reflect.get(target,key)??(()=>{})}),
  }),
}})

const triangles=(cast:NonNullable<ReturnType<typeof joinCasters>>)=>cast.mesh.geometry.index!.count/3

test('the shadow of an X54 loses details that no map shows, and keeps its size',()=>{
  const cars=[createTram(),createTram()],[full,plain]=cars.map((car,i)=>{
    car.group.updateMatrixWorld(true)
    return joinCasters(car.group,i*DETAIL)!
  })
  try{
    assert.ok(triangles(plain)<triangles(full)*.5,`${triangles(plain)} of ${triangles(full)}`)
    const box=(cast:typeof full)=>{cast.mesh.geometry.computeBoundingBox();return cast.mesh.geometry.boundingBox!}
    const a=box(full),b=box(plain)
    for(const side of ['min','max'] as const)assert.ok(a[side].distanceTo(b[side])<DETAIL,side)
    console.log(`${triangles(plain)} of ${triangles(full)} triangles`)
  }finally{
    for(const cast of [full,plain])cast.dispose()
    for(const car of cars)car.dispose()
  }
})

test('a part thinner than the detail still throws a shadow',()=>{
  const group=new T.Group(),material=new T.MeshBasicMaterial({side:T.DoubleSide})
  for(const x of [0,1]){
    const leaf=new T.Mesh(new T.BoxGeometry(.01,2,.8),material)
    leaf.position.x=x
    leaf.castShadow=true
    group.add(leaf)
  }
  group.updateMatrixWorld(true)
  assert.ok(triangles(joinCasters(group,DETAIL)!)>=4)
})

test('the second tram of a type takes the shadow of the first, and a different part gets its own',()=>{
  const box=(width:number)=>{
    const group=new T.Group(),material=new T.MeshBasicMaterial({side:T.DoubleSide})
    for(const w of [1.5,width]){
      const part=new T.Mesh(new T.BoxGeometry(w,1,2),material)
      part.castShadow=true
      group.add(part)
    }
    return group
  }
  const steps=(group:T.Object3D)=>{
    const work=joinSteps(group,DETAIL)
    for(let n=0;;n++){
      const {done,value}=work.next()
      if(!done)continue
      value!.mesh.geometry.computeBoundingBox()
      return [n,value!.mesh.geometry.boundingBox!.max.x]
    }
  }
  assert.deepEqual(steps(box(3)),[2,1.5])
  assert.deepEqual(steps(box(3)),[0,1.5])
  assert.deepEqual(steps(box(5)),[1,2.5])
})
