import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Ray,Vector3} from 'three'
import {createTram} from '../web/vehicles/artic/index.js'
import {Cab,instruments} from '../web/vehicles/desk/parts.js'

const noop=()=>{}
Object.defineProperty(globalThis,'document',{configurable:true,value:{
  createElement:()=>({getContext:()=>new Proxy({},{get:(target,key)=>Reflect.get(target,key)??noop})})
}})
const car=createTram()
car.group.position.set(182,6,-430)
car.group.rotation.set(.022,.48,0,'YXZ')
car.group.updateMatrixWorld(true)
const eye=car.sections[0].group.localToWorld(car.driverEye.position.clone())
const cab=car.sections[0].group.children.find(o=>o instanceof Cab)
assert.ok(cab)
function desk(){
  const model=instruments(car.sections[0])
  assert.ok(model)
  return model
}
/** A look from the driver's eye at a place on the desk. */
function look(at:Vector3){
  const to=car.sections[0].group.localToWorld(at.clone().setZ(at.z-car.sections[0].length/2))
  return new Ray(eye.clone(),to.sub(eye).normalize())
}

test('the driver can reach the lever and every key from the seat, and nothing between them',()=>{
  const {parts,pick}=desk()
  assert.deepEqual([...new Set(parts.map(p=>p.action))].sort(),['bell','doors','emergency','lever','reverse','wiper'])
  for(const part of parts){
    // The highest point of the lever is the back of its handle.
    const at=part.bounds.getCenter(new Vector3()),{position}=cab.geometry.attributes
    if(part.action==='lever')for(let i=part.from;i<part.to;i++)if(position.getY(i)>=part.bounds.max.y-1e-6)at.fromBufferAttribute(position,i).setY(at.y-.006)
    assert.equal(pick(look(at))?.action,part.action)
  }
  assert.equal(pick(look(new Vector3(0,1.47,.79))),null)
})

test('a pressed key sinks, a pushed lever leans forward, and both come back exactly',()=>{
  const {parts,update}=desk()
  const all=()=>['position','normal','color'].map(name=>cab.geometry.attributes[name].array.slice()),before=all()
  const key=parts.find(p=>p.action==='doors'),lever=parts.find(p=>p.action==='lever')
  assert.ok(key&&lever)
  const [height,reach]=[key.bounds.max.y,lever.bounds.min.z]
  update(key,1,1)
  assert.ok(key.bounds.max.y<height)
  car.update({traction:1,doors:1})
  assert.ok(lever.bounds.min.z<reach-.02)
  assert.equal(key.lamp,1)
  car.update({brake:1})
  assert.ok(lever.bounds.min.z>reach)
  update(key,0,0)
  car.update()
  assert.deepEqual(all(),before)
})
