import type {MeshBasicMaterial,Texture} from 'three'
import type {Node} from 'three/webgpu'
import {Fn,abs,cameraPosition,dot,float,fract,length,max,mix,positionWorld,sign,smoothstep,modelWorldMatrixInverse,positionLocal,select,uv,varying,vec2,vec3,vec4} from 'three/tsl'
import {initialLevel} from '../../../render/levels.js'
import {dress,painted} from '../../../render/dress.js'
import {number,steady,triple} from '../../../render/gpu/nodes.js'

/** What a finish of floor, wall or ceiling can start from. */
export interface Sight {
  /** The place in the picture of the surface. Most rooms count it in metres along and across them. */
  readonly place:Node<'vec2'>
  /** From the eye to the surface: along the room, up and across it. */
  readonly eyeRay:Node<'vec3'>
  readonly map:Texture
  /** The surface with its paint and baked light, before any gleam. */
  readonly plain:Node<'vec3'>
}
/** The colour of a surface as this eye sees it, with the lamps and signs that it mirrors. */
export type Finish=(sight:Sight)=>Node<'vec3'>|Node<'vec4'>

/** Turn a direction of the station into the axes of a room. */
export const turned=([u,v]:readonly number[],p:Node<'vec3'>)=>vec3(dot(p.xz,vec2(u,v)),p.y,dot(p.zx,vec2(u,-v)))
export const fromEye=()=>positionLocal.sub(modelWorldMatrixInverse.mul(vec4(cameraPosition,1)).xyz)

/** Change a value only where `when` holds. */
export const within=<T>(when:Node<'bool'>,value:Node<T>,change:(value:Node<T>)=>Node<T>):Node<T>=>select(when,change(value),value)

/** One while the picture for a polished floor is drawn. The lamps are as bright there as real ones, so that they leave long
 * streaks in the stone. Everywhere else the picture could not show the difference. */
export const mirroring=number()
/** The face of a lamp, `shown` as bright as the eye sees it. */
export const lampFace=(shown:Node<'vec3'>)=>initialLevel.reflections?shown.mul(mirroring.mul(5).add(1)):shown

export function gleam(material:MeshBasicMaterial,axis:readonly number[],finish:Finish,plain=painted){
  const {map}=material
  if(map)steady(dress(material,{colorNode:Fn(()=>finish({place:uv(),eyeRay:varying(turned(axis,fromEye())),map,plain}))() as Node<'vec3'>}))
}

/** The first and last car centres of the closest train on either track.
 * Metro platforms are straight. Extend the lit length to the two cabs. */
export const platformTrains=[0,1].map(()=>({front:triple(),rear:triple()}))
export function carriageLight(){
  // Project the stepped orange body, dark window band and saloon light
  // onto polished floors. Both trains move independently of the observer.
  const image=vec3(0).toVar()
  const ray=positionWorld.sub(cameraPosition).toVar()
  let glow:Node<'float'>=float(0)
  for(const {front,rear} of platformTrains){
    const axis=front.xz.sub(rear.xz),span=length(axis).toVar()
    const along=axis.div(max(1,span)),offset=positionWorld.sub(rear).toVar()
    const u=dot(offset.xz,along).toVar()
    const side=length(offset.xz.sub(along.mul(u)))
    const end=smoothstep(8,13,max(u.sub(span),u.negate())).oneMinus()
    const spill=smoothstep(1.6,4.7,side).oneMinus().mul(smoothstep(2,4,abs(offset.y)).oneMinus())
    const present=smoothstep(1,2,span)
    glow=glow.add(spill.mul(end).mul(present))
    if(initialLevel.stations==='high'){
      const across=vec2(along.y,along.x.negate())
      const inward=dot(ray.xz,across).mul(sign(dot(offset.xz,across))).negate().toVar()
      const travel=max(0,side.sub(1.59)).div(max(.01,inward)).toVar()
      const x=u.add(dot(ray.xz,along).mul(travel)).toVar()
      const y=offset.y.sub(ray.y.mul(travel)).toVar()
      const fine=smoothstep(.04,.44,inward).mul(smoothstep(1.37,1.69,side))
      const face=smoothstep(9.4,11.3,max(x.sub(span),x.negate())).oneMinus()
      const body=smoothstep(.41,1.16,y).mul(smoothstep(3.29,3.98,y).oneMinus())
      const glass=smoothstep(1.45,1.96,y).mul(smoothstep(2.53,3.08,y).oneMinus())
      const pillar=smoothstep(.29,.48,abs(fract(x.div(3.52)).sub(.5)))
      const band=mix(vec3(.94,.146,.025),vec3(.31,.245,.178),glass.mul(pillar.oneMinus()))
      const angle=ray.xz.length().div(max(.2,ray.y.negate()))
      image.addAssign(band.mul(body).mul(fine).mul(face).mul(present).mul(smoothstep(.32,4,angle)).mul(.38))
    }
  }
  return vec3(.34,.26,.15).mul(glow).add(image)
}
