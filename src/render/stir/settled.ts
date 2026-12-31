import {BufferGeometry,DoubleSide,Float32BufferAttribute,Mesh,OrthographicCamera,Scene} from 'three'
import {NodeMaterial,type Node,type Texture as GpuTexture,type TextureNode} from 'three/webgpu'
import {cameraPosition,clamp,float,fract,length,positionGeometry,smoothstep,texture,varying,vec2,vec4} from 'three/tsl'
import type {Display} from '../gpu/display.js'
import {number} from '../gpu/nodes.js'
import {SPARE,SPARE_SIDE,sheet,showing,smooth} from '../rainlight/around.js'
import {SPAN,airSheet} from './air.js'

type F=Node<'float'>
type V2=Node<'vec2'>
/** Powder that the wind of passing vehicles has laid down around the eye, from 0 to 1, and how deep it is at 1, in metres. */
export const DEEPEST=.05
/** 1 while there may be any. */
export const lies=number()
/** Seconds between two looks at the field. It fills slowly. */
const LOOK=.2
/** The field forgets what is far away. The powder thins out long before that, over 24 m, or its end would show as a ring around the eye. */
const near=(p:V2)=>smoothstep(SPAN/2-28,SPAN/2-4,length(p.sub(cameraPosition.xz))).oneMinus()

/** For the ground, which has no room for another picture: from the spare corner of the sheet of mirrors. In summer tyres use that corner. */
export const settledAt=(mirrors:TextureNode,p:V2)=>{
  const at=vec2(fract(p.x.div(SPAN)),fract(p.y.div(SPAN)).oneMinus()).mul(SPARE_SIDE)
  return smooth(mirrors,clamp(at,.5,SPARE_SIDE-.5).add(vec2(...SPARE))).r.mul(near(p)).mul(lies)
}
/** For things that stand in the street, with their place in the world. What stands higher than a person gets none. */
export const settledOn=(place:Node<'vec3'>)=>
  (texture(airSheet() as unknown as GpuTexture,place.xz.div(SPAN)).level(float(0)) as unknown as Node<'vec4'>).w.mul(near(place.xz)).mul(lies).mul(smoothstep(-.2,.5,place.y.sub(cameraPosition.y)).oneMinus()) as F

/** Copies the powder to where the ground can read it. */
export function createSettled(){
  const g=new BufferGeometry()
  g.setAttribute('position',new Float32BufferAttribute([-1,-1,0,1,-1,0,-1,1,0,1,1,0],3))
  g.setIndex([0,1,2,2,1,3])
  const material=new NodeMaterial(),at=varying(positionGeometry.xy) as unknown as V2,scene=new Scene(),eye=new OrthographicCamera()
  const field=texture(airSheet() as unknown as GpuTexture,at.mul(.5).add(.5)).level(float(0)) as unknown as Node<'vec4'>
  Object.assign(material,{name:'Settled powder',vertexNode:vec4(positionGeometry.xy,0,1),fragmentNode:vec4(field.w,0,0,1),depthTest:false,depthWrite:false,fog:false,lights:false,side:DoubleSide})
  const mesh=new Mesh(g,material)
  Object.assign(mesh,{frustumCulled:false,matrixAutoUpdate:false})
  scene.add(mesh)
  let wait=0
  return {
    /** Once a picture, after the mirrors have been drawn. */
    update(display:Display,seconds:number,winter:boolean){
      lies.value=winter&&showing.value?1:0
      wait-=seconds>=0?seconds:LOOK
      if(!lies.value){wait=0;return}
      if(wait>0)return
      wait=LOOK
      const {autoClear}=display,before=display.getRenderTarget()
      sheet.viewport.set(...SPARE,SPARE_SIDE,SPARE_SIDE)
      display.autoClear=false
      try{
        display.setRenderTarget(sheet)
        display.render(scene,eye)
      }finally{
        display.autoClear=autoClear
        display.setRenderTarget(before)
      }
    },
    dispose(){g.dispose();material.dispose()}
  }
}
