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
const lacquer=(straight:number,along:number,pane=false,curved=false):Shape=>seen(sum=>{
  // A pane is flat. The round corners of its frame would squeeze the whole sky into one strip of it.
  const normal=pane&&!curved?normalFlat:normalView
  const face=normalize(cameraWorldMatrix.mul(vec4(normal,0)).xyz).toVar()
  const eye=normalize(positionWorld.sub(cameraPosition)).toVar()
  const away=float(1).sub(clamp(dot(eye,face).negate(),0,1)).toVar()
  const ray=reflect(eye,face).toVar()
  const smoothness:F=pane?float(1):mix(.15,1,smoothstep(.015,.045,max(diffuseColor.r,max(diffuseColor.g,diffuseColor.b))))
  const share=away.mul(away).mul(away).mul(away).mul(along).add(straight).mul(smoothness).mul(openSky).toVar()
  sum.assign(mix(sum,surroundings(ray,pane?.16:.03),share))
  if(pane)diffuseColor.a.assign(mix(diffuseColor.a,1,share))
})
/** What each point of an instanced car is made of, from 0 to 1. */
export interface Finish {pane:F;occupant:F;enamel:F;lamp:F;/** Metal flakes under the clear coat. */flake:F;/** Dirt over it. */film:F;tint:V3;wet:F}
/** Colour under a clear coat, with glass, lamps and people in the same mesh. */
export const bodyPaint=({pane,occupant,enamel,lamp,flake,film,tint,wet}:Finish)=>seen(sum=>{
  const face=normalize(cameraWorldMatrix.mul(vec4(mix(normalView,normalFlat,pane),0)).xyz).toVar()
  const eye=normalize(positionWorld.sub(cameraPosition)).toVar()
  const facing=clamp(dot(eye,face).negate(),0,1).toVar(),away=facing.oneMinus().toVar(),clean=film.oneMinus().toVar()
  const street=surroundings(reflect(eye,face),.03).toVar(),steep=away.mul(away).mul(away).mul(away).toVar()
  // Flakes throw the street back in the colour of the paint, most of it where one looks straight at them.
  sum.assign(mix(sum,street.mul(tint).mul(1.5),flake.mul(facing.mul(.3).add(.16)).mul(clean)))
  // A lamp is a bowl behind glass. It is bright from the front and dark from the side.
  sum.mulAssign(mix(float(1),facing.pow(3).mul(.9).add(.16),lamp))
  // Skin and cloth have no clear coat. The instrument panel returns a little light into the shadow of the roof.
  sum.addAssign(diffuseColor.rgb.mul(vec3(.24,.22,.21)).mul(occupant))
  const varnish=steep.mul(away).mul(.86).add(.045).add(wet.mul(.05)).mul(clean)
  const glass=steep.mul(.69).add(.05).mul(film.mul(-.5).add(1))
  const plastic=steep.mul(.09).mul(clean).add(wet.mul(.03))
  const share=mix(mix(plastic,varnish,enamel),glass,max(pane,lamp)).mul(occupant.oneMinus()).mul(openSky)
  sum.assign(mix(sum,street,share))
})
export const clearGlass=lacquer(.044,.69,true)
/** The same with the gentle bend of a windscreen, for shapes whose normals are those of the glass alone. */
export const bentGlass=lacquer(.044,.69,true,true)
export const carPaint=lacquer(.115,.54),carGlass=lacquer(.26,.64,true)

/** Two last words on the light of one material, in this order. */
export const both=(first:Shape|undefined,then:Shape):Shape=>first?light=>{first(light);then(light)}:then
