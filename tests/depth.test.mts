import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Frustum,PerspectiveCamera,Plane,Vector3,Vector4,WebGLCoordinateSystem,WebGPUCoordinateSystem} from 'three'
import {copyEye,frustumOf} from '../web/render/depth.js'
import {tiltNear} from '../web/render/weather.js'

const kinds=[WebGLCoordinateSystem,WebGPUCoordinateSystem].flatMap(system=>[false,true].map(reversed=>({system,reversed})))
function eye({system,reversed}:(typeof kinds)[number]){
  const camera=Object.assign(new PerspectiveCamera(54,16/9,.065,8000),{_reversedDepth:reversed,coordinateSystem:system})
  camera.updateProjectionMatrix()
  return camera
}
const clip=(p:Vector3,camera:PerspectiveCamera)=>new Vector4(p.x,p.y,p.z,1).applyMatrix4(camera.projectionMatrix)

test('a copied eye keeps its kind of depth and its own projection',()=>{
  for(const kind of kinds){
    const from=eye(kind),copy=copyEye(new PerspectiveCamera(),from)
    assert.equal(copy.reversedDepth,kind.reversed)
    assert.equal(copy.coordinateSystem,kind.system)
    assert.deepEqual(copy.projectionMatrix.elements,from.projectionMatrix.elements)
  }
})

test('a tilted view starts at the plane with any kind of depth',()=>{
  const normal=new Vector3(.1,.8,-.6).normalize(),plane=new Plane(normal,2)
  for(const kind of kinds){
    const camera=eye(kind)
    tiltNear(camera,plane)
    const across=new Vector3(1,0,0).cross(normal).normalize()
    for(const d of [-3,0,4]){
      const on=normal.clone().multiplyScalar(-2).addScaledVector(across,d).add(new Vector3(0,-6,-8).projectOnPlane(normal))
      const p=clip(on,camera)
      assert.ok(Math.abs(p.z/p.w-(kind.reversed?1:kind.system===WebGLCoordinateSystem?-1:0))<1e-6)
    }
  }
})

test('an eye sees what lies in front of it, from near to far, with any kind of depth',()=>{
  for(const kind of kinds){
    const camera=eye(kind),seen=frustumOf(new Frustum(),camera.projectionMatrix,camera)
    const sees=(z:number,x=0)=>seen.containsPoint(new Vector3(x,0,z))
    assert.deepEqual([sees(-1),sees(-7900),sees(1),sees(-.03),sees(-8200),sees(-10,20)],[true,true,false,false,false,false])
  }
})
