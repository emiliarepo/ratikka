import {Vector3,type RenderTarget,type Scene,type PerspectiveCamera} from 'three'
import type {Display} from '../gpu/display.js'
import {copyEye} from '../gpu/passes.js'

const direction=new Vector3()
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
