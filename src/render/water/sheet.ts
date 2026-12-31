import {BufferGeometry,DoubleSide,Float32BufferAttribute,Mesh,OrthographicCamera,Scene,type RenderTarget,type Texture} from 'three'
import {NodeMaterial,type Node} from 'three/webgpu'
import {Fn,abs,float,floor,fract,length,positionGeometry,select,smoothstep,texture,varying,vec2,vec4} from 'three/tsl'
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
/** Steps that a ripple lives, and metres a second from which on running water has some and all of them. */
const LIFE=90,RUNS=[.05,.3] as const
/** How the ripples of running water lean. The street is rough, so thin water runs over it in ripples that travel with it, and by them an eye sees that
 * it runs and which way. Two sets take turns, and each begins anew while it cannot be seen, or the flow would draw them out into threads. */
function running(field:Field,noise:Texture,p:V2){
  const water=field.read(p).toVar(),way=water.yz.toVar(),grains=texture(noise),lean=vec2(0).toVar(),d=.014
  const share=smoothstep(RUNS[0],RUNS[1],length(way)).mul(smoothstep(.001,.004,water.x)).toVar()
  for(const turn of [0,.5]){
    const t=field.beat.div(LIFE).add(turn).toVar(),age=fract(t).toVar(),seen=abs(age.mul(2).sub(1)).oneMinus()
    const at=p.sub(way.mul(age.sub(.5).mul(LIFE/60))).add(floor(t).mul(3.7).add(turn*11)).toVar()
    const high=(x:number,z:number)=>{const q=at.add(vec2(x,z)).toVar(),one=(scale:number)=>grains.sample(q.mul(scale/256)).level(float(0)).x;return one(19).add(one(43).mul(.4))}
    lean.addAssign(vec2(high(d,0).sub(high(-d,0)),high(0,d).sub(high(0,-d))).mul(seen))
  }
  return lean.mul(share).mul(.27)
}
/** Lays the water around the eye into a picture, for shaders that have room for no more than that. Each place of the city always comes to the same
 * texel. The first part holds how deep the water is, how its surface leans and how it foams, the second how its waves lean. */
export function createSheet(field:Field,noise:Texture){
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
  }),...fine?[part('Waves of the street',fine,p=>vec4(fine.slope(p).add(running(field,noise,p)),select(p.x.lessThan(-1e8),1,0),1))]:[]]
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
