import {test} from 'node:test'
import assert from 'node:assert/strict'
import {BufferGeometry,Float32BufferAttribute,Group,Mesh,Ray,Vector3} from 'three'
import {instruments} from '../web/vehicles/desk/parts.js'

test('Cab lever picking respects the body transform and restores position and colour',()=>{
  const geometry=new BufferGeometry()
  geometry.setAttribute('position',new Float32BufferAttribute([-.52,1.35,-3.93,-.42,1.35,-3.93,-.47,1.35,-3.84],3))
  geometry.setAttribute('color',new Float32BufferAttribute(Array(9).fill(.5),3))
  geometry.setIndex([0,1,2])
  geometry.computeVertexNormals()
  const mesh=new Mesh(geometry)
  mesh.name='paint'
  const body=new Group(),group=new Group()
  body.add(mesh)
  group.add(body)
  group.position.set(1,0,10)
  body.rotation.y=Math.PI
  group.updateMatrixWorld()
  const model=instruments({group,length:10})
  const ray=new Ray(new Vector3(1.47,2,13.9),new Vector3(0,-1,0))
  const lever=model.pick(ray)
  assert.equal(lever?.action,'lever')
  assert(lever)
  const {position,color,normal}=geometry.attributes
  const before=[position,color,normal].map(a=>a.array.slice())
  model.update(lever,1,1)
  assert.notDeepEqual(position.array,before[0])
  assert.ok(color.getX(0)>.5)
  assert.notDeepEqual(normal.array,before[2])
  model.update(lever,0,0)
  assert.deepEqual([position.array,color.array,normal.array],before)
  assert.equal(model.pick(ray),lever)
  ray.origin.x+=.2
  assert.equal(model.pick(ray),null)
})
