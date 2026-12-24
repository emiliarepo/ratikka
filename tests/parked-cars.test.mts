import test from 'node:test'
import assert from 'node:assert/strict'
import {InstancedMesh,Vector3,Matrix4} from 'three'
import {coachwork,coachworks} from '../web/vehicles/cars/coachwork.js'
import {parkedCars} from '../web/town/streets/parked.js'
import type {Tile} from '../web/town/ground/spatial.js'

test('every body stands on its wheels and stays inside its length and width',()=>{
  for(const car of coachworks){
    const g=coachwork(car)
    g.computeBoundingBox()
    const {min,max}=g.boundingBox!
    assert(Math.abs(min.y)<.05&&max.y<car.roof+.08&&max.y>car.roof-.05)
    assert(-min.z<car.l+.08&&max.z<car.l+.08)
    assert(max.x<car.w+.22&&-min.x<car.w+.22)
    assert(g.index!.count/3<3000,'a car stays cheap')
    // The body is closed from outside: its paint looks away from the middle of the car.
    const {position:p,normal:n,color:c}=g.attributes
    let out=0,all=0
    for(let i=0;i<p.count;i++)if(c.getX(i)>.99&&Math.abs(p.getX(i))>car.w-.02&&p.getY(i)<car.belt-.1){all++;if(p.getX(i)*n.getX(i)>0)out++}
    assert(all>50&&out/all>.9,`${out} of ${all}`)
  }
})

test('a parked car points along the yaw of the city data and lies on the slope',()=>{
  // The ground rises by a tenth to the east.
  const dim=194,h=new Float32Array(193*193).map((_,i)=>i%193*10)
  const tile={key:'0_0',x:0,z:0,h,dim,factor:1,ground:new Uint8Array(dim*dim),blocked:new Uint8Array(8000),
    props:[['parked_car',50,5,50,0,1,'bay:1:0'],['bin',20,2,20,0,1,'b']]} as unknown as Tile
  const group=parkedCars(tile)
  assert(group)
  const drawn=()=>group.children.filter(c=>c.visible)
  // Far away it is a light shape, and close by a round body in the same place.
  assert.deepEqual(drawn().map(c=>c.name),['parked cars far'])
  group.approach(50+58,50)
  assert.deepEqual(drawn().map(c=>c.name),['parked cars'])
  group.approach(50+64,50)
  assert.deepEqual(drawn().map(c=>c.name),['parked cars'],'it does not change to and fro')
  group.approach(50+70,50)
  assert.deepEqual(drawn().map(c=>c.name),['parked cars far'])
  const [mesh]=drawn()
  assert(mesh instanceof InstancedMesh&&mesh.count===1&&mesh.geometry.attributes.position.count<600)
  const m=new Matrix4()
  mesh.getMatrixAt(0,m)
  const nose=new Vector3(0,0,-1).transformDirection(m)
  assert(nose.x>.99&&Math.abs(nose.z)<1e-6)
  assert(Math.abs(nose.y/nose.x-.1)<.01,`the slope is ${nose.y/nose.x}`)
  assert.equal(parkedCars({...tile,props:[]}),null)
})
