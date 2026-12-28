import test from 'node:test'
import assert from 'node:assert/strict'
import {BufferAttribute,BufferGeometry,Group,Mesh,MeshBasicMaterial,PlaneGeometry} from 'three'
import {splitStoreys} from '../web/render/storeys.js'

/** A wall of small squares from y = -10 to 10. */
function wall(){
  const shape=new PlaneGeometry(20,20,30,30)
  shape.setAttribute('color',new BufferAttribute(Uint8Array.from({length:shape.attributes.position.count*3},(_,i)=>i%251),3,true))
  return shape
}
const triangles=(shape:BufferGeometry)=>{
  const {position,color}=shape.attributes,out:string[]=[]
  for(let i=0;i<shape.index!.count;i+=3)out.push([0,1,2].map(k=>{
    const v=shape.index!.getX(i+k)
    return [position.getX(v),position.getY(v),color.getX(v)].join()
  }).join(' '))
  return out
}

test('a hall is split at the height of the street without losing a triangle',()=>{
  const root=new Group(),whole=wall(),piece=new Mesh(whole,new MeshBasicMaterial())
  root.position.y=5
  root.add(piece)
  const before=triangles(whole)
  splitStoreys(root,3)
  const under=piece.children[0] as typeof piece
  assert.deepEqual([...triangles(piece.geometry),...triangles(under.geometry)].sort(),before.sort())
  for(const shape of [under.geometry])for(let i=0;i<shape.attributes.position.count;i++)assert.ok(shape.attributes.position.getY(i)+5<3)
  assert.ok(under.geometry.attributes.position.count+piece.geometry.attributes.position.count<whole.attributes.position.count+80)
  const finish=new MeshBasicMaterial()
  piece.material=finish
  assert.equal(under.material,finish,'both take a new finish')
})

test('small, shared and one-storey pieces stay whole',()=>{
  const root=new Group(),shared=wall(),twice=[new Mesh(shared),new Mesh(shared)],small=new Mesh(new PlaneGeometry(1,20)),high=new Mesh(wall())
  high.position.y=50
  root.add(...twice,small,high)
  splitStoreys(root,0)
  assert.ok([...twice,small,high].every(o=>!o.children.length))
  assert.equal(twice[0].geometry,shared)
})
