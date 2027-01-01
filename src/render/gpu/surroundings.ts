import {HalfFloatType,LinearFilter,NoColorSpace,RGBAFormat,RepeatWrapping,type Data3DTexture} from 'three'
import {Storage3DTexture as Grid,type Node,type NodeBuilder} from 'three/webgpu'
import {Fn,If,clamp,float,floor,max,min,mix,select,smoothstep,texture3D,vec3,vec4} from 'three/tsl'
import {number,triple} from './nodes.js'

type F=Node<'float'>
type V3=Node<'vec3'>
type V4=Node<'vec4'>
/** Points across, up and along, for each of the two grids. */
export const WIDE=64,HIGH=16
/** Metres between the points of the near and the far grid. */
export const GAPS=[2.5,10] as const
/** Each grid keeps six layers, and each layer repeats its top and bottom row on the other side. */
export const LAYER=HIGH+2,LAYERS=12
/** Row where the light of shops begins, see `shop-air.ts`. */
export const SHOPS_FROM=LAYER*LAYERS

/** The light that comes from all around, held at points in the air: how much sky they see, and what the ground and the walls
 * send back. Each point keeps six colours, one for each way that a surface can face. The materials read it in place of an
 * even light from above. optics/bounce.ts fills it in.
 *
 * A point keeps its place in the grid for as long as it is in reach, and the grid wraps around. So nothing moves when the
 * eye does: points that fall behind make room for new ones ahead. */
export class Surroundings {
  readonly grid
  /** How far this light replaces the even light, from 0 to 1. */
  readonly share=number()
  /** Is the near grid in use? */
  readonly fine=number()
  /** The lowest corner of each grid, counted in its own points. */
  readonly corners=[triple(),triple()] as const
  private readonly map:{sample(at:V3):{level(l:F):V4}}
  /** All rows of the grid, with so many `spare` ones. */
  readonly rows
  constructor(spare=0){
    this.rows=SHOPS_FROM+spare
    this.grid=new Grid(WIDE,this.rows,WIDE)
    this.map=texture3D(this.grid as unknown as Data3DTexture) as unknown as typeof this.map
    Object.assign(this.grid,{name:'Surroundings',type:HalfFloatType,format:RGBAFormat,colorSpace:NoColorSpace,generateMipmaps:false,
      minFilter:LinearFilter,magFilter:LinearFilter,wrapS:RepeatWrapping,wrapR:RepeatWrapping})
  }
  /** What reaches a surface at `p` that faces `n`, and in W how far the points know it. */
  at(p:V3,n:V3){
    const sum=vec4(0).toVar(),share=n.mul(n).toVar(),size=vec3(WIDE,HIGH,WIDE)
    GAPS.forEach((gap,k)=>{
      const corner=this.corners[k],g=p.div(gap).add(n.mul(.45)).toVar(),low=g.sub(corner).toVar(),edge=min(low,size.sub(low)).toVar()
      const inside=min(edge.x,min(edge.y.add(2),edge.z)).toVar(),use=inside.greaterThan(.5).and(sum.w.lessThan(.999))
      If(k?use:use.and(this.fine.greaterThan(.5)),()=>{
        const y=clamp(g.y,corner.y.add(.5),corner.y.add(HIGH-.5)).toVar(),row=y.sub(floor(y.div(HIGH)).mul(HIGH)).add(1).toVar()
        const face=(v:F,first:number)=>this.map.sample(vec3(g.x.div(WIDE),row.add(select(v.lessThan(0),first+1,first).add(k*6).mul(LAYER)).div(this.rows),g.z.div(WIDE))).level(float(0))
        const own=face(n.x,0).mul(share.x).add(face(n.y,2).mul(share.y)).add(face(n.z,4).mul(share.z)).toVar()
        // Points inside walls hold nothing, so weigh by those that are free.
        const sure=smoothstep(.02,.25,own.w).mul(smoothstep(.5,k?2:5,inside)).mul(sum.w.oneMinus()).toVar()
        sum.addAssign(vec4(own.rgb.div(max(own.w,.001)).mul(sure),sure))
      })
    })
    return sum
  }
  light(p:V3,n:V3,even:V3){
    const out=even.toVar()
    If(this.share.greaterThan(0),()=>{
      const seen=this.at(p,n)
      out.assign(mix(even,even.mul(seen.w.oneMinus()).add(seen.rgb),this.share))
    })
    return out
  }
}

/** The light that comes to `p` from the way `n`, spread wide as rough stone mirrors it, and in W how far it is known. */
export const lightFrom=Fn(([p,n]:[V3,V3],{renderer}:NodeBuilder)=>{
  const around='surroundings' in renderer&&renderer.surroundings
  if(!(around instanceof Surroundings))return vec4(0)
  const seen=around.at(p,n).toVar()
  return vec4(seen.rgb.div(max(seen.w,.05).mul(Math.PI)),seen.w.mul(around.share))
})
