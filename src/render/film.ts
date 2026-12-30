import {CustomToneMapping} from 'three'
import type {Node} from 'three/webgpu'
import {Fn,clamp,dot,max,mix,pow,sqrt,toneMappingExposure,vec3} from 'three/tsl'
import type {Display} from './gpu/display.js'

type V3=Node<'vec3'>
const weights=vec3(.2126,.7152,.0722)
/* One curve for the whole picture, as film has: light over light plus a constant, raised to the contrast. It is straight
 * around middle grey, which it keeps. There it is 1.3 times as steep as the light, as in the pictures of a camera, so that
 * shade is deep and sunlit stone stands out. Towards the light it gets steeper by `lift`, so that white stone in the sun is as
 * bright as the paper and still has its shape. Nothing is cut off before five times that light. */
const contrast=1.55,white=1.005,lift=.16
const grey=.18,half=grey/unlifted(grey/(white-grey))**(1/contrast)
function unlifted(lit:number){return (Math.sqrt(1+4*lift*lit)-1)/(2*lift)}
// The channels meet before the curve and part again after it. A bright colour then pales on its way to white
// and keeps its hue, where each channel by itself would turn orange into yellow and sky into cyan.
const meet=.27,part=.21

const together=(c:V3,share:number)=>mix(c,vec3(dot(c,weights)),share)
const apart=(c:V3,share:number)=>c.sub(vec3(dot(c,weights)).mul(share)).div(1-share)
export const develop=(light:V3)=>{
  const plain=pow(together(light,meet).div(half).toVar(),vec3(contrast)).toVar(),lit=plain.mul(plain.mul(lift).add(1)).toVar()
  return clamp(apart(lit.mul(white).div(lit.add(1)).toVar(),part),0,1)
}
const film=Fn(([colour,exposure]:[V3,Node<'float'>])=>develop(max(colour,0).mul(exposure).toVar()))
/** The colour that the film turns into `wanted`, for signs that keep their own. */
export const exposedBeforeFilm=(wanted:V3)=>{
  const shown=together(clamp(wanted,0,.97).toVar(),part).toVar()
  const plain=sqrt(shown.div(vec3(white).sub(shown)).mul(4*lift).add(1)).sub(1).div(2*lift)
  return max(0,apart(pow(plain,vec3(1/contrast)).mul(half).toVar(),meet))
}
export const beforeFilm=Fn(([wanted]:[V3])=>exposedBeforeFilm(wanted).div(toneMappingExposure as unknown as Node<'float'>))

/** Give direct draws and lettering the same curve as the film pass. */
export function installFilm(display:Display){
  display.library.addToneMapping(film as unknown as Parameters<Display['library']['addToneMapping']>[0],CustomToneMapping)
  display.toneMapping=CustomToneMapping
}
