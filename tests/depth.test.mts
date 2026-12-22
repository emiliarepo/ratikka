import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Mesh,PerspectiveCamera,Plane,Scene,ShaderMaterial,Vector3,Vector4} from 'three'
import {copyEye,reverseEye} from '../web/render/depth.js'
import {createSky,tiltNear,type SkyRenderer} from '../web/render/weather.js'

function eye(reversed:boolean){
  const camera=reverseEye(new PerspectiveCamera(54,16/9,.065,8000),reversed)
  camera.updateProjectionMatrix()
  return camera
}
const clip=(p:Vector3,camera:PerspectiveCamera)=>new Vector4(p.x,p.y,p.z,1).applyMatrix4(camera.projectionMatrix)

test('a copied eye keeps its kind of depth and its own projection',()=>{
  const from=eye(true),copy=copyEye(new PerspectiveCamera(),from)
  assert.equal(copy.reversedDepth,true)
  assert.deepEqual(copy.projectionMatrix.elements,from.projectionMatrix.elements)
})

test('a tilted view starts at the plane with either kind of depth',()=>{
  const normal=new Vector3(.1,.8,-.6).normalize(),plane=new Plane(normal,2)
  for(const reversed of [false,true]){
    const camera=eye(reversed)
    tiltNear(camera,plane)
    const across=new Vector3(1,0,0).cross(normal).normalize()
    for(const d of [-3,0,4]){
      const on=normal.clone().multiplyScalar(-2).addScaledVector(across,d).add(new Vector3(0,-6,-8).projectOnPlane(normal))
      const p=clip(on,camera)
      assert.ok(Math.abs(p.z/p.w-(reversed?1:-1))<1e-6)
    }
  }
})

test('the sea recovers the distance of what it mirrors from a reversed depth',()=>{
  const scene=new Scene(),seen:PerspectiveCamera[]=[]
  const renderer:SkyRenderer={
    capabilities:{reversedDepthBuffer:true},
    toneMappingExposure:1,
    shadowMap:{enabled:true,autoUpdate:true,needsUpdate:false},
    getRenderTarget:()=>null,
    setRenderTarget(){},
    render(_,camera){if(camera instanceof PerspectiveCamera)seen.push(camera)},
  }
  const sky=createSky(scene,renderer),camera=eye(true)
  camera.position.set(1000,12,0)
  camera.lookAt(1300,3,80)
  camera.updateMatrixWorld()
  sky.reflect(camera,true,true)
  const water=scene.getObjectByName('Itämeri')
  assert.ok(water instanceof Mesh&&water.material instanceof ShaderMaterial&&seen.length===1)
  const {x,y,z,w}=water.material.uniforms.mirrorView.value
  for(const [px,py,pz] of [[1050,3,0],[1200,40,50],[2600,25,300]]){
    const p=new Vector4(px,py,pz,1).applyMatrix4(seen[0].matrixWorldInverse).applyMatrix4(seen[0].projectionMatrix)
    const depth=p.z/p.w,distance=w/(depth+x*p.x/p.w+y*p.y/p.w+z)
    assert.ok(depth>0&&depth<1)
    assert.ok(Math.abs(distance/p.w-1)<1e-6,`${distance} for ${p.w}`)
  }
})
