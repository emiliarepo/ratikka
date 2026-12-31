import {Float32BufferAttribute,type BufferGeometry} from 'three'
import {Fn,If,attribute,float,floor,instanceColor,materialColor,mix,normalWorldGeometry,positionLocal,positionWorld,smoothstep,varyingProperty,vec2,vec3} from 'three/tsl'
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
/** How many metres a place on the railway lies inside a tunnel or a station below the ground. Outside it is below zero. */
export type Depth=(at:{x:number;y:number;z:number})=>number

/** Tell each corner of a mesh how deep in a tunnel it lies. The map of roofs holds no ground and ends 36 m from the eye. */
export function underSky(g:BufferGeometry,depth:Depth){
  const p=g.attributes.position,deep=new Float32Array(p.count)
  for(let i=0;i<p.count;i++)deep[i]=depth({x:p.getX(i),y:p.getY(i),z:p.getZ(i)})
  g.setAttribute('deep',new Float32BufferAttribute(deep,1))
}
/** Snow blows this many metres into a tunnel and rain hardly any. */
const DRIFT=8
/** How much of the rain and of the snow comes to a place `deep` metres in a tunnel, and none below what the map of roofs holds, which is the one that
 * keeps the platforms dry. Dry days do not ask it. */
export function exposed(deep:F){
  const at=positionWorld.xz
  const both=Fn(()=>{
    const share=vec2(0).toVar()
    If(streetWet.max(lying).greaterThan(.005).and(deep.lessThan(DRIFT+5)),()=>{
      const edge=grain(at.mul(2.3)).sub(.5),above=rainFalls(positionWorld)
      const blown=initialLevel.passes===3?smoothstep(0,DRIFT,deep.add(grain(at.mul(.55)).sub(.5).mul(6)).add(grain(at.mul(3.7)).sub(.5).mul(3))).oneMinus():float(0)
      share.assign(vec2(smoothstep(-.5,.9,deep.add(edge)).oneMinus(),blown).mul(above))
    })
    return share
  })().toVar()
  return {rain:both.x,snow:both.y}
}
/** How much dust of brakes and rails has stayed where no rain ever washes it off. */
export const unwashed=(deep:F)=>smoothstep(0,9,deep)
export const cornerDepth=()=>attribute<'float'>('deep','float') as unknown as F

/** The depth of a sleeper in whole metres is added to its colour in steps of this. The copies of a mesh have no other room for it. */
export const STEP=2
/** So many metres before the mouth the count begins. */
const BEFORE=6
/** What to add to the colour of a sleeper that lies `deep` metres in a tunnel. */
export const depthMark=(deep:number)=>STEP*Math.round(Math.min(DRIFT+BEFORE+6,Math.max(0,deep+BEFORE)))
const sky=varyingProperty('float','sleeperDepth') as unknown as F
/** Takes that number off again before Three multiplies the colour in. Give it to the material as the place of its corners. */
export const sleeperPlace=()=>Fn(()=>{
  const steps=floor(instanceColor.r.div(STEP)).toVar()
  sky.assign(steps.sub(BEFORE))
  instanceColor.assign(instanceColor.sub(steps.mul(STEP)))
  return positionLocal
})() as unknown as V3
export const sleeperDepth=()=>sky

/** Plain sleepers and gravel in the rain. */
export function inRain(m:MeshLambertMaterial,soaks:number){
  if(initialLevel.compact)return m
  const wet=streetWet.mul(rainedOn(normalWorldGeometry)).mul(exposed(m.vertexColors?cornerDepth():sky).rain).mul(soaks),bare=(materialColor as unknown as Node<'vec4'>).rgb
  // Every sleeper has a colour of its own, which Three multiplies in later.
  return m.vertexColors?dress(m,{colorNode:deepened(painted,wet)}):dress(m,{colorNode:bare.mul(dulled(wet)),positionNode:sleeperPlace()})
}

/** How much snow lies `offset` metres from the middle of a track. Trains blow it out from under them and off the rails, and it drifts against
 * the shoulders. `high` is from 0 to 1 how far a stone stands out, as the tops show first. */
export const snowOnTrack=(offset:F,share:F,high:F)=>{
  const patch=grain(positionWorld.xz.mul(.9)).mul(.6).add(grain(positionWorld.xz.mul(5.3)).mul(.4)),rail=smoothstep(.05,.3,offset.sub(.76).abs())
  const deep=mix(float(.5),1.15,smoothstep(1.05,1.6,offset)).mul(rail.mul(.75).add(.25)).add(patch.sub(.5).mul(.8))
  // Where less of it comes, it goes from the tops first and stays in patches.
  return smoothstep(-.1,.2,deep.sub(high.mul(.75)).sub(share.oneMinus().mul(1.5))).mul(lying)
}
export const SNOW=vec3(.73,.78,.84)
