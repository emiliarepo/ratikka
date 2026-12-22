import assert from 'node:assert/strict'
import {Mesh} from 'three'
import {equipment} from '../web/stations/rail/equipment.js'
import {group} from '../web/render/mesh.js'

const root=group('test')
equipment(undefined,root)(0,0)
assert.equal(root.children.length,0)
const data={
  gantries:[[0,5,-4000,1,0,-3.4,3.4,0,0]],
  wires:[Array.from({length:7},(_,i)=>[0,5,-4000-i*8]).flat()],
  signals:[{id:'n1',pose:[3,5,-4020,0,-1]}]
}
assert.throws(()=>equipment({...data,wires:[[1,2,3]]},root))
assert.throws(()=>equipment({...data,gantries:[[0,5,0,1,0,0,1e9,0,0]]},root))
const update=equipment(data,root),layer=root.children[0]
update(0,-4000)
const mesh=layer.children[0]
assert.ok(mesh instanceof Mesh)
assert.ok(mesh.geometry.attributes.position.array.every(Number.isFinite))
let disposed=false
mesh.geometry.addEventListener('dispose',()=>{disposed=true})
update(0,0)
assert.ok(disposed)
assert.equal(layer.children.length,0)
update(0,-4000)
assert.notEqual(layer.children[0],mesh)
root.userData.dispose()
