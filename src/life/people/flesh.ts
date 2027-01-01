import {LightsNode,type Node,type NodeBuilder} from 'three/webgpu'
import {cross,dFdx,dFdy,diffuseColor,dot,exp,float,max,min,mix,normalView,normalWorldGeometry,normalize,positionView,positionViewDirection,select,smoothstep,sqrt,step,varyingProperty,vec3} from 'three/tsl'
import {personSun} from '../../render/people-sun.js'
import {initialLevel} from '../../render/levels.js'
import {smallCrowd} from './budget.js'
import {ShapedSheen,type Shape} from '../../render/gpu/lit.js'
import {plainHere,roaming,tracedHere} from '../../render/optics/rooms.js'

/** Metres across the strands of hair, and the share of the hair that is missing or how thin the skin is. */
export const strands=varyingProperty('vec2','personStrands')
/** How near the floor is, from 1 on it to 0 from the ankle up. */
export const contact=varyingProperty('float','personFloor')
/** The parts of a person that take light in their own way, from 0 to 1: skin, hair, and how light this strand is. */
export interface Flesh {legCloth?:Node<'float'>;darkHair?:Node<'float'>;extraRoll?:Node<'float'>;complexion?:Node<'float'>;bare?:Node<'float'>;warmth?:Node<'float'>;mouth?:Node<'float'>;skin:Node<'float'>;hair:Node<'float'>;strand:Node<'float'>}

type Direct=Parameters<ShapedSheen['direct']>[0]&{lightDirection:Node<'vec3'>;lightColor:Node<'vec3'>;reflectedLight:Record<'directDiffuse'|'directSpecular',Node<'vec3'>>}

export const skinTint=(skin:Node<'float'>)=>skin.mul(vec3(-.12,-.17,-.18)).add(1)

/** The broad reflection of the sky can be brighter than the light that
 * returns through dark skin. Keep a little of its colour in the diffuse
 * light, and let the small reflection of the sun stand out against it. */
export function skinLight(skin:Node<'float'>,red:Node<'float'>,deep:boolean){
  const dark=smoothstep(.04,.44,red).oneMinus().mul(skin).toVar()
  // Ultra also shades the skin under a brim and beside glasses in
  // the contact pass. Keep more of the indirect light from the street
  // there, especially on downward-facing planes lit by paving.
  return {
    sky:mix(vec3(1),deep?vec3(1.79,1.72,1.57):vec3(1.33,1.04,.83),dark),
    sheen:skin.mul(.76).add(dark.mul(deep?.08:.19)).oneMinus(),
    sun:skin.mul(deep?.52:.37).add(dark.mul(deep?.18:.28)).oneMinus(),
  }
}

// The corrections for dark and light skin must see one complexion.
// Otherwise each one brightens a darker fold and dims a lighter cheek.
export function skinRed(base:Node<'float'>|undefined,red:Node<'float'>,bare?:Node<'float'>){
  if(!base)return red
  const corrected=select(base.greaterThan(.025),base.mul(.88),red)
  return (bare?mix(red,corrected,bare):corrected).toVar()
}

// A downward plane under the brow, nose or chin sees less of an open
// sky. The ceiling lamps and low indirect light keep their own falloff.
export function skyPlane(skin:Node<'float'>,up:Node<'float'>,fill:Node<'float'>,red:Node<'float'>){
  const above=smoothstep(-.46,.51,up)
  const bounce=smoothstep(.32,.54,red).oneMinus().mul(.225)
  return mix(float(1),above.mul(.37).add(.65).add(bounce),skin.mul(smoothstep(.22,.54,fill)))
}

// A passenger sees light from strips overhead and a weaker return
// from the seats and floor. Leave the low daytime fill alone.
export function ceilingLight(level:Node<'float'>,up:Node<'float'>,skin:Node<'float'>,height:Node<'float'>){
  const above=smoothstep(-.86,.94,up).toVar()
  // The head and shoulders shade the hands from part of the strip.
  // Use the rest pose so lifting a phone keeps the same light on the fingers.
  const arms=skin.mul(smoothstep(1.26,1.4,height).oneMinus())
  const shade=max(above.sub(.5),0).mul(.96).mul(arms)
  return mix(float(1),above.mul(1.08).add(.3).sub(shade),smoothstep(.2,.7,level))
}

// The ceiling lights the face already. At night, keep the light from
// outside as fill. Pale skin reaches the shoulder of the film first,
// while dark skin still needs the return from the street.
export function riderLight(level:Node<'float'>,up:Node<'float'>,skin:Node<'float'>,height:Node<'float'>,strip:Node<'float'>,red:Node<'float'>){
  const face=skin.mul(smoothstep(1.43,1.52,height)).mul(smoothstep(.01,.04,red)).toVar()
  const night=face.mul(smoothstep(.2,.7,level)).toVar()
  const pale=smoothstep(.1,.74,red).toVar()
  const ceiling=ceilingLight(level,up.add(strip.mul(face)),skin,height)
  return {
    ceiling:ceiling.mul(mix(float(1),mix(1.38,.9,pale),night)),
    window:mix(float(1),mix(.96,.24,pale),night).toVar(),
  }
}

// Light passing through a cheek travels further in red than blue.
// The upper lip receives some of that light from both sides.
export function warmShade(plane:Node<'float'>,warmth:Node<'float'>,mouth:Node<'float'>){
  const lost=max(plane.oneMinus(),0).mul(warmth)
  return vec3(.37,.25,.18).add(mouth.mul(vec3(.25,.32,.38))).mul(lost).add(plane)
}

// Use the same plateau for the cheek, neck, ears and hands, including
// the parts turned away from the sun. The lower ramp leaves dim
// interiors and the weak light of the sky at night alone.
export function skyFill(skin:Node<'float'>,red:Node<'float'>,green:Node<'float'>){
  return smoothstep(.06,.12,green).mul(smoothstep(.25,.43,red)).mul(skin).mul(-.17).add(1)
}

// Green is close to the brightness of flaxen hair. Use the squared
// vertex colour, before the surface texture goes on.
export const hairRoll=(green:Node<'float'>,hair:Node<'float'>)=>green.mul(green).mul(hair).mul(.84)

// The long folds of a skirt or trouser leg catch broad streaks of sky.
// Fade out before the shoes and the waist, in the unposed body.
export const legCloth=(cloth:Node<'float'>,height:Node<'float'>)=>
  cloth.mul(smoothstep(.10,.19,height)).mul(smoothstep(.79,.95,height).oneMinus())

// Pale cloth and fluorescent yellow reach the shoulder of the film
// before the folds show up. Roll off the sun on the dye, leaving
// dark fabric alone. Use one factor for all three colour channels.
export const clothRoll=(green:Node<'float'>,worn:Node<'float'>)=>max(green.mul(green).sub(.11),0).mul(worn).mul(.78)

// The dye can still reach the bloom pass on a shoulder lit by both
// the sky and the sun. Above middle tones, let the reflected yellow
// approach 1.18 on the film, below the daytime bloom knee of 1.58.
export function workwear(light:Node<'vec3'>,ink:Node<'vec3'>,worn:Node<'float'>,exposure:Node<'float'>){
  const dye=smoothstep(.15,.37,min(ink.r,ink.g).sub(ink.b)).mul(smoothstep(.43,.64,ink.g)).mul(worn)
  const level=dot(light,vec3(.2126,.7152,.0722)).mul(exposure)
  // Fluorescent yellow leans towards green in daylight.
  const day=smoothstep(.36,.9,level).mul(dye)
  return light.mul(vec3(-.105,0,.08).mul(day).add(1)).div(max(level.sub(.36),0).mul(dye).mul(.85).add(1))
}

// The narrow lid shades the eye even when the sun clears the brow.
// Only people have wet surfaces this high in the unscaled rest pose.
// Leave the sky reflection and the pinprick of light on the iris.
export const eyeRoll=(wet:Node<'float'>,height:Node<'float'>)=>wet.mul(step(1.3,height)).mul(.76)

// The white reflection of the sky overwhelms dark strands on the crown.
// Use the pigment before combing, so light and dark strands share a band.
export const darkHair=(green:Node<'float'>,hair:Node<'float'>)=>hair.mul(smoothstep(.02,.24,green.mul(green)).oneMinus())

// Use the base pigment, before individual strands and wrinkles, so
// that adjacent light and dark marks keep their contrast in sunlight.
// Thin skin passes a little more of the sunlight through.
export function sunDivisor(skin:Node<'float'>,red:Node<'float'>,green:Node<'float'>,close:boolean,warmth?:Node<'float'>,extraRoll?:Node<'float'>){
  const roll=close?smoothstep(.35,.68,red).mul(.11).add(.42):float(.42)
  const strength=warmth?roll.mul(warmth.mul(-.53).add(1)):roll
  const over=max(green.sub(1),0)
  return extraRoll?skin.mul(strength).add(extraRoll).mul(over).add(1):skin.mul(over).mul(strength).add(1)
}

/** Soften the turn from light to shade on skin. Over the middle
 * third of the cosine range, join the two slopes of max(facing,0)
 * with a quadratic. Leave the fully lit and unlit planes alone. */
export function sunSpread(facing:Node<'float'>){
  const reach=max(float(.32).sub(facing.abs()),0)
  return reach.mul(reach).div(4*.32)
}

/** A street lamp also lights the underside of a cheek through the
 * surrounding skin. Spread its light around the terminator without
 * making a surface that faces the lamp any brighter. */
export function lampSpread(facing:Node<'float'>){
  return smoothstep(-.6,.12,facing).sub(max(facing,0)).mul(.34)
}

/** The share of the sky that a surface mirrors when it faces the floor from close by. `contact` is 1 on the floor and 0 from the ankle up.
 * Seen from above, the lower edge of a sole mirrors at its strongest, and it drew a pale line around every shoe. */
export const aboveFloor=(contact:Node<'float'>,up:Node<'float'>)=>smoothstep(-.35,.25,up).oneMinus().mul(contact).oneMinus()

/** Light goes a little way into skin and comes out red beside the edge of the shade, and through thin ears.
 * On hair it runs in a band across the strands. One look at each lamp does it all. */
export class FleshLight extends ShapedSheen {
  readonly glows=true
  get lampEdge(){return initialLevel.crowd===2&&!smallCrowd()?this.of.skin.mul(-.6):undefined}
  constructor(private readonly of:Flesh,shape?:Shape,window?:Node<'float'>){
    super(initialLevel.crowd===2&&!smallCrowd()?light=>{
      // Skin stays skin in a room whose light is traced.
      const traced=initialLevel.passes===3?tracedHere():undefined
      if(traced)plainHere(light)
      const red=skinRed(of.complexion,diffuseColor.r,of.bare)
      const {sky,sheen,sun}=skinLight(of.skin,red,initialLevel.deep)
      if(initialLevel.deep){
        if(of.legCloth){
          const reflection=of.legCloth.mul(-.65).add(1).toVar()
          light.indirectSpecular.mulAssign(reflection)
          light.directSpecular.mulAssign(reflection)
        }
        if(of.darkHair){
          light.indirectSpecular.mulAssign(of.darkHair.mul(-.87).add(1))
          light.directSpecular.mulAssign(of.darkHair.mul(-.68).add(1))
        }
        const fill=light.indirectDiffuse.g.div(max(diffuseColor.g,.018)).toVar()
        const plane=skyPlane(of.complexion&&of.bare?of.skin.mul(of.bare).mul(smoothstep(.01,.04,of.complexion)):of.skin,normalWorldGeometry.y,fill,red)
        const tint=of.warmth&&of.mouth?warmShade(plane,of.warmth,of.mouth):vec3(plane)
        light.indirectDiffuse.mulAssign(tint.mul(skyFill(of.skin,red,light.indirectDiffuse.g)))
      }
      light.indirectDiffuse.mulAssign(sky)
      light.indirectSpecular.mulAssign(sheen.mul(aboveFloor(contact,normalWorldGeometry.y)))
      light.directSpecular.mulAssign(sun)
      if(!shape)return
      const {directDiffuse,indirectDiffuse}=light,found=traced&&[directDiffuse.toVar(),indirectDiffuse.toVar()] as const
      shape(light)
      if(window){
        light.indirectDiffuse.mulAssign(window)
        light.directDiffuse.mulAssign(window)
        light.indirectSpecular.mulAssign(window)
        light.directSpecular.mulAssign(window)
      }
      // The guess of the hall gives way there.
      if(traced&&found)[directDiffuse,indirectDiffuse].forEach((part,i)=>{part.assign(mix(part,found[i],traced))})
    }:roaming(shape))
  }
  override direct(input:Direct,builder:NodeBuilder){
    const {lightDirection:to,reflectedLight}=input,{skin,hair,strand}=this.of
    // Roll off strong direct light on skin. Keep the sky contribution
    // and the colour of the cheeks in shade, at dusk and under lamps.
    const close=initialLevel.deep&&!smallCrowd()
    const direct=input.lightColor
    const portrait=initialLevel.crowd===2&&!smallCrowd()
    // The local lamps already roll off together in lampPool. Applying
    // the sun curve to each of them too left the face dark at night.
    const lamp=portrait&&input.lightNode instanceof LightsNode
    const incident=close&&!lamp?direct.mul(personSun(skin,direct.g)):direct
    const pigment=skinRed(this.of.complexion,diffuseColor.r,this.of.bare)
    const lightColor=portrait&&!lamp?incident.div(sunDivisor(skin,pigment,direct.g,close,this.of.warmth,this.of.extraRoll)).toVar():direct
    // In full sun keep the warmth of the sky bounce from doubling
    // the red tint of the transmitted light on medium and dark skin.
    if(close&&!lamp){
      const sun=skin.mul(smoothstep(1,3,direct.g)).mul(smoothstep(.22,.48,pigment).oneMinus())
      lightColor.mulAssign(vec3(-.134,.038,.135).mul(sun).add(1))
    }
    super.direct({...input,lightColor},builder)
    const facing=dot(normalView,to).toVar(),lit=max(facing,0)
    const grazing=exp(lit.mul(-4.5)).mul(lit)
    const spread=lamp?vec3(.94,1.05,1.14).mul(lampSpread(facing)):
      close?vec3(1.09,1,.94).mul(sunSpread(facing)):
      portrait?vec3(.62,.21,.095).mul(grazing.sub(lit.mul(.093))):vec3(1.15,.36,.16).mul(grazing)
    const soft=spread.mul(skin).add(hair.mul(.7).mul(grazing)).toVar()
    const transmitted=close?vec3(.21,.105,.075):portrait?vec3(.32,.08,.04):vec3(.55,.13,.06)
    const through=max(facing.negate(),0).mul(strands.y).mul(skin).mul(transmitted)
    reflectedLight.directDiffuse.addAssign(soft.add(through).mul(lightColor).mul(diffuseColor.rgb).mul(1/Math.PI))
    // The way of the strands is where their number stays the same.
    const n=normalView,x=dFdx(positionView),y=dFdy(positionView),slope=cross(y,n).mul(dFdx(strands.x)).add(cross(n,x).mul(dFdy(strands.x)))
    const way=normalize(cross(n,slope).add(vec3(0,1e-9,0))),half=normalize(to.add(positionViewDirection))
    const band=(shift:Node<'float'>,power:number)=>{
      const along=dot(normalize(way.add(n.mul(shift))),half)
      return sqrt(max(along.mul(along).oneMinus(),0)).pow(power)
    }
    const near=band(strand.mul(.22).sub(.16),110).mul(close?.029:.075),deep=diffuseColor.rgb.mul(band(strand.mul(.3).add(.06),26)).mul(.32)
    reflectedLight.directSpecular.addAssign(deep.add(near).mul(lightColor).mul(hair).mul(max(facing.add(.25),0)).mul(strand.mul(.9).add(.4)).mul(float(1/Math.PI)))
  }
}
