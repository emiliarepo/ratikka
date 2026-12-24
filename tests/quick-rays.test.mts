import assert from 'node:assert/strict'
import {test} from 'node:test'
import {BoxGeometry,DoubleSide,Group,InstancedMesh,Matrix4,Mesh,MeshBasicMaterial,Raycaster,SphereGeometry,TorusKnotGeometry,Vector3} from 'three'
import {everyTriangle} from './fixtures/quick-rays.mjs'

const proto=Mesh.prototype as unknown as {_computeIntersections:typeof everyTriangle}
const quick=proto._computeIntersections
/** The same numbers on every run. */
function dice(seed:number){
  return ()=>{
    seed=seed*48271%2147483647
    return seed/2147483647
  }
}

test('rays through the tree hit what rays through every triangle hit, in the same order',()=>{
  const scene=new Group(),twoSided=new MeshBasicMaterial({side:DoubleSide}),oneSided=new MeshBasicMaterial()
  const knot=new Mesh(new TorusKnotGeometry(4,1.2,90,12),twoSided),ball=new Mesh(new SphereGeometry(3,24,16).toNonIndexed(),oneSided)
  knot.scale.set(1.5,.5,-2)
  knot.rotation.set(.4,1,.2)
  ball.position.set(5,1,-3)
  const boxes=new Mesh(new BoxGeometry(3,9,4,5,5,5),[twoSided,oneSided,twoSided,oneSided,twoSided,oneSided])
  boxes.position.x=-6
  const steps=new InstancedMesh(new BoxGeometry(2,.2,.5,4,4,4),oneSided,9)
  for(let i=0;i<9;i++)steps.setMatrixAt(i,new Matrix4().makeRotationY(i).setPosition(i-4,i/2,6))
  scene.add(knot,ball,boxes,steps)
  scene.updateMatrixWorld(true)
  const next=dice(7),spot=()=>new Vector3(next()*24-12,next()*14-5,next()*24-12)
  let hits=0
  function compare(){
    const from=spot(),along=next()<.3?new Vector3(0,next()<.5?1:-1,0):spot().sub(from).normalize()
    const ray=new Raycaster(from,along,next(),next()<.5?.5+3*next():Infinity)
    const rows=[quick,everyTriangle].map(compute=>{
      proto._computeIntersections=compute
      return ray.intersectObject(scene,true).map(h=>[h.object.id,h.instanceId,h.faceIndex,h.distance,h.point.toArray(),h.face?.materialIndex,h.face?.normal.toArray()])
    })
    assert.deepEqual(rows[0],rows[1])
    hits+=rows[0].length
  }
  try{
    for(let i=0;i<3000;i++)compare()
    // A mesh that changes gets a new tree, and only the drawn part counts.
    ball.geometry.translate(-4,2,3)
    ball.geometry.getAttribute('position').needsUpdate=true
    knot.geometry.setDrawRange(300,900)
    for(let i=0;i<1000;i++)compare()
  }finally{proto._computeIntersections=quick}
  assert.ok(hits>2000,hits+' hits')
})
