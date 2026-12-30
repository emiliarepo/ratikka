import {Vector3,type BufferGeometry,type Material,type Object3D,type RenderTarget,type Scene,type PerspectiveCamera} from 'three'
import type {Display} from '../gpu/display.js'
import {copyEye} from '../depth.js'
import {missing} from '../hold.js'

/** Visible above a station floor. Exclude the surface that samples this picture. */
export interface PolishedHall {floor:number;objects:readonly Object3D[]}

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

/** Milliseconds of script that a reflection may spend on new shaders in one picture. */
const SCRIPT=8
/** Draws a reflection of many new shapes over several pictures. The script for the shaders of a street that comes into view
 * can take a quarter of a second. `seen` holds what this reflection has drawn. On a phone, what the card lacks waits for
 * room like everything else, and `eye` tells how large its sheets have to be. */
export function spread(display:Pick<Display,'getRenderObjectFunction'|'setRenderObjectFunction'|'renderObject'|'missed'>&Partial<Pick<Display,'holds'|'sending'|'sheets'|'idlePictures'>>,eye:PerspectiveCamera,seen:WeakMap<Object3D,Material>,draw:()=>void,now=()=>performance.now()){
  const before=display.getRenderObjectFunction()
  let spent=0
  const waits=(object:Object3D,geometry:BufferGeometry,material:Material)=>{
    const {sending,sheets}=display
    if(!sending||!display.holds)return false
    const maps=missing({holds:map=>display.holds!(map)},material)
    if(maps.length)sheets?.meet(object,eye)
    return maps.some(map=>sending.paint(map)||sending.picture(map))||sending.shape(object,geometry)
  }
  display.setRenderObjectFunction((...drawing)=>{
    const [object,,,geometry,material]=drawing
    if(seen.get(object)===material&&!display.idlePictures?.gone(material))return display.renderObject(...drawing)
    if(spent>SCRIPT||waits(object,geometry,material)){
      display.missed++
      return
    }
    const from=now()
    display.renderObject(...drawing)
    seen.set(object,material)
    spent+=now()-from
  })
  try{draw()}finally{display.setRenderObjectFunction(before)}
}
