import test from 'node:test'
import assert from 'node:assert/strict'
import {BufferAttribute,BufferGeometry,Group,Mesh,MeshBasicMaterial,PerspectiveCamera,PlaneGeometry,Texture} from 'three'
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js'
import {createBehind} from '../web/render/behind.js'
import {drawnPicture} from '../web/render/drawn.js'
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

/** The signs of one station: one at the street door 60 m along, one in the hall and one on the platform. */
function signs(map:Texture){
  const at=(x:number,y:number)=>new PlaneGeometry(2,.5).translate(x,y,0)
  return new Mesh(mergeGeometries([at(60,2.5),at(0,-5),at(-20,-20)]),new MeshBasicMaterial({map}))
}

test('one sign at a street door does not keep the painted signs under the street in view of a tram, and everybody else sees them all',()=>{
  const {document,matchMedia}=globalThis
  Object.assign(globalThis,{document:{createElement:()=>({width:0,height:0,getContext:()=>({})})},matchMedia:()=>({matches:false})})
  try{
    const root=new Group(),piece=signs(drawnPicture(1024,1024,()=>{})),plain=signs(new Texture())
    root.add(piece,plain)
    splitStoreys(root,-1.5)
    assert.equal(plain.children.length,0,'a few triangles without a painted sheet stay whole')
    const [under]=piece.children as Mesh[]
    assert.deepEqual([piece,under].map(o=>o.geometry.index!.count/3),[2,4])
    root.updateMatrixWorld(true)
    const camera=new PerspectiveCamera(),behind=createBehind(new Map(),()=>0,[root],()=>0)
    const hidden=(x:number,y:number,aboard:boolean)=>{
      camera.position.set(x,y,4)
      camera.updateMatrixWorld()
      behind.begin(camera,true,aboard)
      return [piece,under].map(o=>behind.hides(o))
    }
    assert.deepEqual(hidden(20,3.8,true),[false,true],'from a tram over the hall')
    assert.deepEqual(hidden(58,1.7,false),[false,false],'on foot, looking down the open entrance')
    assert.deepEqual(hidden(50,-1,false),[false,false],'on the stairs')
    assert.deepEqual(hidden(0,-18,true),[false,false],'in a Metro train at the platform')
  }finally{Object.assign(globalThis,{document,matchMedia})}
})
