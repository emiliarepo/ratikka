import {BufferGeometry,DoubleSide,Float32BufferAttribute,Mesh,OrthographicCamera,Scene,type RenderTarget} from 'three'
import {NodeMaterial,type Node} from 'three/webgpu'
import {Fn,floor,positionGeometry,select,varying,vec2,vec4} from 'three/tsl'
import type {Display} from '../gpu/display.js'
import type {Field} from './field.js'
import {PLOT} from './seen.js'

type V2=Node<'vec2'>
const square=()=>{
  const g=new BufferGeometry()
  g.setAttribute('position',new Float32BufferAttribute([-1,-1,0,1,-1,0,-1,1,0,1,1,0],3))
  g.setIndex([0,1,2,2,1,3])
  return g
}
/** Lays the water around the eye into a picture, for shaders that have room for no more than that. Each place of the city always comes to the same
 * texel. The first part holds how deep the water is, how its surface leans and how it foams, the second how its waves lean. */
export function createSheet(field:Field){
  const shape=square(),at=varying(positionGeometry.xy) as unknown as V2,eye=new OrthographicCamera()
  const part=(name:string,grid:{side:number;cell:number;corner:Field['wide']['corner']},paint:(p:V2)=>Node<'vec4'>)=>{
    const span=grid.side*grid.cell,from=grid.corner.mul(grid.cell)
    const material=Object.assign(new NodeMaterial(),{name,vertexNode:vec4(positionGeometry.xy,0,1),fragmentNode:Fn(()=>{const off=at.mul(.5).add(.5).mul(span).sub(from).toVar();return paint(from.add(off.sub(floor(off.div(span)).mul(span))).toVar() as unknown as V2)})(),depthTest:false,depthWrite:false,fog:false,lights:false,side:DoubleSide})
    const scene=new Scene(),mesh=new Mesh(shape,material)
    Object.assign(mesh,{frustumCulled:false,matrixAutoUpdate:false})
    scene.add(mesh)
    return {scene,material}
  }
  const {wide,fine}=field
  const parts=[part('Water of the street',wide,p=>{
    const {water,lean}=field.surface(p)
    return vec4(water.x,lean,water.w)
  }),...fine?[part('Waves of the street',fine,p=>vec4(fine.slope(p),select(p.x.lessThan(-1e8),1,0),1))]:[]]
  return {
    /** `corners` are the upper left ones of both parts, in texels. */
    draw(display:Display,target:RenderTarget,corners:readonly (readonly [number,number])[]){
      const {autoClear}=display,before=display.getRenderTarget()
      display.autoClear=false
      try{
        parts.forEach(({scene},i)=>{
          target.viewport.set(...corners[i],PLOT,PLOT)
          display.setRenderTarget(target)
          display.render(scene,eye)
        })
      }finally{
        display.autoClear=autoClear
        display.setRenderTarget(before)
      }
    },
    dispose(){shape.dispose();for(const {material} of parts)material.dispose()}
  }
}
