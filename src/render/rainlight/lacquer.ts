import type {Node} from 'three/webgpu'
import {atan,cameraPosition,cameraWorldMatrix,clamp,diffuseColor,dot,float,max,mix,normalFlat,normalView,normalize,positionWorld,reflect,sin,smoothstep,vec3,vec4} from 'three/tsl'
import {openSky,seen,type Shape} from '../gpu/lit.js'
import {skyAt,tones} from './shaders.js'

type F=Node<'float'>
type V3=Node<'vec3'>

/** What a car stands among: the sky, a row of roofs, the walls below it and the road.
 * `soft` blurs the roofs. A flat pane close by would show them as one hard line. */
export function surroundings(ray:V3,soft:number){
  // Whole turns, so that the row closes behind the car. It slides along as the car moves.
  const turn=atan(ray.x,ray.z),slide=positionWorld.x.add(positionWorld.z).mul(.09)
  const roofs=sin(turn.mul(5).add(slide)).mul(.045).add(sin(turn.mul(13).sub(slide.mul(1.7))).mul(.022)).add(.2)
  const walls=mix(tones.horizon.mul(vec3(.25,.24,.235)),tones.horizon.mul(vec3(.47,.445,.42)),smoothstep(-.02,.16,ray.y))
  const road=tones.skyMid.mul(.17)
  return mix(mix(road,walls,smoothstep(-.04-soft,-.04+soft,ray.y)),skyAt(tones,ray),smoothstep(-soft,soft,ray.y.sub(roofs)))
}

/**
 * Lacquer over the colour of a car. The view along the surface shows the street,
 * and the view straight at it shows the paint. Tyres and bumpers stay dull.
 */
const lacquer=(straight:number,along:number,pane=false,window?:F,occupant?:F):Shape=>seen(sum=>{
  // A pane is flat. The round corners of its frame would squeeze the whole sky into one strip of it.
  const normal=window?mix(normalView,normalFlat,window):pane?normalFlat:normalView
  const face=normalize(cameraWorldMatrix.mul(vec4(normal,0)).xyz).toVar()
  const eye=normalize(positionWorld.sub(cameraPosition)).toVar()
  const away=float(1).sub(clamp(dot(eye,face).negate(),0,1)).toVar()
  const ray=reflect(eye,face).toVar()
  const smoothness:F=pane?float(1):mix(.15,1,smoothstep(.015,.045,max(diffuseColor.r,max(diffuseColor.g,diffuseColor.b))))
  const share=away.mul(away).mul(away).mul(away).mul(along).add(straight).mul(smoothness).mul(openSky).toVar()
  if(window)share.assign(mix(share,away.mul(away).mul(.42).add(.39).mul(openSky),window))
  // Skin and cloth share the body mesh, but have no clear coat. The
  // instrument panel returns a little light into the shadow of the roof.
  if(occupant){
    share.mulAssign(occupant.oneMinus())
    sum.addAssign(diffuseColor.rgb.mul(vec3(.24,.22,.21)).mul(occupant))
  }
  sum.assign(mix(sum,surroundings(ray,pane?.16:.03),share))
  if(pane)diffuseColor.a.assign(mix(diffuseColor.a,1,share))
})
/** Instanced cars have opaque panes in the body mesh. */
export const bodyPaint=(glass:F,occupant:F)=>lacquer(.16,.54,false,glass,occupant)
export const clearGlass=lacquer(.044,.69,true)
export const carPaint=lacquer(.115,.54),carGlass=lacquer(.26,.64,true)

/** Two last words on the light of one material, in this order. */
export const both=(first:Shape|undefined,then:Shape):Shape=>first?light=>{first(light);then(light)}:then
