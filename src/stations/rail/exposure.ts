import {Float32BufferAttribute,type BufferGeometry} from 'three'
import {Fn,If,attribute,float,floor,instanceColor,materialColor,mix,normalWorldGeometry,positionLocal,positionWorld,smoothstep,varyingProperty,vec3} from 'three/tsl'
import type {Node} from 'three/webgpu'
import type {MeshLambertMaterial} from 'three'
import {dress,painted} from '../../render/dress.js'
import {grain} from '../../render/gpu/grain.js'
import {initialLevel} from '../../render/levels.js'
import {lying} from '../../render/materials.js'
import {rainFalls} from '../../render/optics/cover.js'
import {deepened,dulled,rainedOn,streetWet} from '../../render/soak.js'

type F=Node<'float'>
type V3=Node<'vec3'>
/** Whether a place on the railway lies in a tunnel or in a station below the ground. */
export type Covered=(at:{x:number;y:number;z:number})=>boolean

/** Tell each corner of a mesh whether the sky is open above it. The map of roofs holds no ground and ends 36 m from the eye. */
export function underSky(g:BufferGeometry,covered:Covered){
  const p=g.attributes.position,open=new Float32Array(p.count)
  for(let i=0;i<p.count;i++)open[i]=covered({x:p.getX(i),y:p.getY(i),z:p.getZ(i)})?0:1
  g.setAttribute('open',new Float32BufferAttribute(open,1))
}
/** How much of the rain and snow comes to a place: none in a tunnel, and none below what the map of roofs holds, which is the one that keeps the
 * platforms dry. Dry days do not ask it. */
export const exposed=(open:F)=>Fn(()=>{
  const share=float(0).toVar()
  If(streetWet.max(lying).mul(open).greaterThan(.005),()=>{share.assign(open.mul(rainFalls(positionWorld,grain(positionWorld.xz.mul(2.3)).sub(.5))))})
  return share
})().toVar()
export const openCorner=()=>attribute<'float'>('open','float') as unknown as F

/** Added to the colour of a sleeper under a roof. The copies of a mesh have no other room for it. */
export const ROOFED=2
const sky=varyingProperty('float','sleeperSky') as unknown as F
/** Takes that number off again before Three multiplies the colour in. Give it to the material as the place of its corners. */
export const sleeperPlace=()=>Fn(()=>{
  const roofed=floor(instanceColor.r.div(ROOFED)).toVar()
  sky.assign(roofed.oneMinus())
  instanceColor.assign(instanceColor.sub(roofed.mul(ROOFED)))
  return positionLocal
})() as unknown as V3
export const sleeperSky=()=>sky

/** Plain sleepers and gravel in the rain. */
export function inRain(m:MeshLambertMaterial,soaks:number){
  if(initialLevel.compact)return m
  const wet=streetWet.mul(rainedOn(normalWorldGeometry)).mul(exposed(m.vertexColors?openCorner():sky)).mul(soaks),bare=(materialColor as unknown as Node<'vec4'>).rgb
  // Every sleeper has a colour of its own, which Three multiplies in later.
  return m.vertexColors?dress(m,{colorNode:deepened(painted,wet)}):dress(m,{colorNode:bare.mul(dulled(wet)),positionNode:sleeperPlace()})
}

/** How much snow lies `offset` metres from the middle of a track. Trains blow it out from under them and off the rails, and it drifts against
 * the shoulders. `high` is from 0 to 1 how far a stone stands out, as the tops show first. */
export const snowOnTrack=(offset:F,share:F,high:F)=>{
  const patch=grain(positionWorld.xz.mul(.9)).mul(.6).add(grain(positionWorld.xz.mul(5.3)).mul(.4)),rail=smoothstep(.05,.3,offset.sub(.76).abs())
  const deep=mix(float(.5),1.15,smoothstep(1.05,1.6,offset)).mul(rail.mul(.75).add(.25)).add(patch.sub(.5).mul(.8))
  return smoothstep(-.1,.2,deep.sub(high.mul(.75))).mul(lying).mul(share)
}
export const SNOW=vec3(.73,.78,.84)
