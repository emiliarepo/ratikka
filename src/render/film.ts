import {CustomToneMapping} from 'three'
import type {Node} from 'three/webgpu'
import {Fn,clamp,dot,exp,float,max,min,mix,pow,step,toneMappingExposure,vec3} from 'three/tsl'
import type {Display} from './gpu/display.js'

type V3=Node<'vec3'>
const one=vec3(1),weights=vec3(.2126,.7152,.0722)
export const filmDesaturation=.035
// Let faces and stone reach the straight part of the curve just above
// middle grey. Keep the inverse for lettering on the same curve.
const knee=.22,contrast=.36
const above=(x:V3)=>one.sub(exp(x.div(-.54))).mul(.27).add(x.mul(.29).div(x.add(.54)))

/** Neutral subtracts the smallest channel near black. That deepens blue shade
 * into navy and drops night streets to black. Roll each channel through a
 * gentle toe and a long shoulder instead, so bright light bleeds to white. */
export const filmCurve=(c:V3)=>{
  const toe=c.mul(pow(clamp(c.div(knee),0,1),vec3(contrast))),over=max(vec3(0),c.sub(.46)).toVar()
  // Half exponential, half hyperbolic: whites arrive early but the sun's
  // disc still reads against its own glow.
  return mix(toe,above(over).add(.46),step(vec3(.46),c))
}
export const develop=(raised:V3)=>filmCurve(mix(raised,vec3(dot(raised,weights)),filmDesaturation).toVar())
const film=Fn(([colour,exposure]:[V3,Node<'float'>])=>develop(colour.mul(exposure).toVar()))
/** The colour that the film turns into `wanted`, for signs that keep their own. */
export const exposedBeforeFilm=(wanted:V3)=>{
  const y=min(max(wanted,vec3(0)),vec3(.97)).toVar(),t=max(vec3(0),y.sub(.46)).toVar()
  const toe=pow(y.mul(knee**contrast),vec3(1/(1+contrast)))
  // The toe is straight from the knee on. The shoulder has no inverse to write
  // down. It only bends one way, so these steps close in from below.
  const straight=step(vec3(knee),y)
  let over:V3=t.div(.56).mul(.54).toVar()
  for(let i=0;i<7;i++){
    const gap=over.add(.54),slope=exp(over.div(-.54)).mul(.5).add(float(.29*.54).div(gap.mul(gap)))
    over=over.add(max(vec3(0),t.sub(above(over))).div(slope)).toVar()
  }
  const c=mix(mix(toe,y,straight),over.add(.46),step(vec3(.46),y)).toVar()
  return max(vec3(0),c.sub(vec3(dot(c,weights)).mul(filmDesaturation)).div(1-filmDesaturation))
}
export const beforeFilm=Fn(([wanted]:[V3])=>exposedBeforeFilm(wanted).div(toneMappingExposure as unknown as Node<'float'>))

/** A phone has no room for the light pass and its buffers. Give what is drawn
 * straight to the screen the same curve. */
export function installFilm(display:Display){
  display.library.addToneMapping(film as unknown as Parameters<Display['library']['addToneMapping']>[0],CustomToneMapping)
  display.toneMapping=CustomToneMapping
}
