import type {Node} from 'three/webgpu'
import {float,floor,fract,length,max,mix,smoothstep,vec2} from 'three/tsl'
import {number} from '../gpu/nodes.js'

type F=Node<'float'>
type V2=Node<'vec2'>
/** 1 while rain wets a street that was dry, from the first drops until all of it is soaked. */
export const begins=number()
/** How full the hollows and the kerbs are of what a long rain leaves there. */
export const filled=number(1)

/** Wetness below which a street counts as dry when rain starts, and from which on it is soaked. */
const DRY=.08,SOAKED=.97
const ramp=(from:number,to:number,v:number)=>{const k=Math.min(1,Math.max(0,(v-from)/(to-from)));return k*k*(3-2*k)}

/** Follows a shower from its first drops. A street that is seen for the first time in the rain has long been wet. */
export function createOnset(){
  let on=false
  return {
    step(seconds:number,rain:number,wet:number){
      if(rain>0&&wet<DRY&&!on){on=true;begins.value=1;filled.value=0}
      else if(on&&(wet>SOAKED||rain<=0&&begins.value<=0))on=false
      // Rain that stops half way leaves what it has wetted to dry as always.
      if(on&&rain<=0)begins.value=Math.max(0,begins.value-seconds/20)
      else if(!on)begins.value=Math.max(0,begins.value-seconds/3)
      if(rain>0)filled.value=Math.max(filled.value,ramp(.2,.7,wet))
    },
    /** What the grain of the stone holds by now, from 0 to 1. */
    film:(wet:number)=>1+(ramp(.03,.3,wet)-1)*begins.value,
    /** The first minutes do the work of an hour: once the grain is full, all that falls runs to the kerb. */
    runoff:(wet:number)=>1+2*begins.value*(ramp(.06,.2,wet)-ramp(.6,.95,wet)),
    clear(){on=false;begins.value=0;filled.value=1}
  }
}

/** Layers of drops: metres to a square, how each is turned, and where it starts. */
const LAYERS=[[.047,.31,0],[.039,1.07,17.3],[.032,2.2,41.7],[.055,2.75,73.1]] as const
/** How much of a place the first drops have made dark. Each leaves one spot as large as a coin, the spots grow in number, and each spreads
 * until they join. What lies furthest from all of them goes last. `soak` is how wet the street is, faster for a stone that drinks less. `lot` gives four numbers for a square,
 * `patches` is noise as fine as a finger, and `footprint` is metres to a pixel. */
export function firstDrops(p:V2,soak:F,footprint:F,lot:(cell:V2)=>F,patches:F){
  const grown=smoothstep(0,.13,soak).toVar(),spots=float(0).toVar(),closest=float(1).toVar()
  for(const [size,turn,shift] of LAYERS){
    const c=Math.cos(turn),s=Math.sin(turn),q=vec2(p.x.mul(c).sub(p.y.mul(s)),p.x.mul(s).add(p.y.mul(c))).div(size).add(shift).toVar(),cell=floor(q).toVar()
    const h=lot(cell).toVar(),part=(k:number)=>fract(h.mul(k)),when=part(37.7).toVar()
    const off=length(q.sub(cell).sub(.5).sub(vec2(part(61.3),part(113.9)).sub(.5).mul(.5))).add(patches.sub(.5).mul(.16)),wide=mix(.1,.24,part(173.1).pow2()).mul(smoothstep(when,when.add(.05),grown.mul(1.05)))
    closest.assign(closest.min(off.add(part(37.7).mul(.16))))
    const soft=footprint.div(size).max(.05)
    spots.assign(max(spots,smoothstep(wide.sub(soft),wide.add(soft.mul(.4)),off).oneMinus()))
  }
  // Beyond some metres a spot is smaller than a pixel, and what is left is how many there are.
  const near=mix(spots,grown.mul(.3),smoothstep(.006,.02,footprint)),between=mix(closest.oneMinus().sub(.42).mul(1.7),.55,smoothstep(.006,.02,footprint)).mul(.62).add(patches.mul(.38)).toVar(),line=mix(1,-.02,smoothstep(.04,.25,soak)).toVar()
  return max(near,smoothstep(line.sub(.13),line.add(.13),between))
}
/** How far the film on a stone has closed, so that it shines. */
export const shines=(soak:F)=>smoothstep(.17,.36,soak)
