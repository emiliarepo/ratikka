import {Vector3,type RenderTarget,type Scene,type PerspectiveCamera} from 'three'
import type {Display} from '../gpu/display.js'
import {copyEye} from '../depth.js'

const direction=new Vector3()
/** The street, deck or ground right below the eye. A bridge overhead does not count. */
export function floorBelow(ground:{surface(x:number,z:number,y:number):{y:number}},{x,y,z}:{x:number;y:number;z:number}){
  // The ground knows a deck by a height up to 1.65 m away from it.
  let near=y-1.3,floor=ground.surface(x,z,near).y
  while(floor<near-1.65&&near>y-36)floor=ground.surface(x,z,near-=3).y
  return floor
}

export function reflectFloor(camera:PerspectiveCamera,eye:PerspectiveCamera,floor:number){
  copyEye(eye,camera)
  eye.position.y=2*floor-camera.position.y
  camera.getWorldDirection(direction)
  direction.y*=-1
  eye.up.set(0,1,0).applyQuaternion(camera.quaternion)
  eye.up.y*=-1
  eye.lookAt(direction.add(eye.position))
  const m=eye.projectionMatrix.elements
  m[0]*=.89;m[5]*=.89;m[8]*=-1
  eye.projectionMatrixInverse.copy(eye.projectionMatrix).invert()
}

export function drawReflection(display:Pick<Display,'shadowMap'|'getRenderTarget'|'getActiveCubeFace'|'getActiveMipmapLevel'|'setRenderTarget'|'render'>,pass:Scene,eye:PerspectiveCamera,target:RenderTarget){
  const previous=display.getRenderTarget(),face=display.getActiveCubeFace(),mip=display.getActiveMipmapLevel()
  const shadow=display.shadowMap,auto=shadow.autoUpdate,needs=shadow.needsUpdate
  try{
    shadow.autoUpdate=shadow.needsUpdate=false
    display.setRenderTarget(target)
    display.render(pass,eye)
  }finally{
    pass.children.length=0
    display.setRenderTarget(previous,face,mip)
    shadow.autoUpdate=auto
    shadow.needsUpdate=needs
  }
}
