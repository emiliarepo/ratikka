import type {Node} from 'three/webgpu'
import {Fn,floor,fract,length,max,min,mix,smoothstep,vec2,vec3,vec4} from 'three/tsl'
import {speck} from './gpu/grain.js'
import type {Spell} from './frost.js'

type F=Node<'float'>
type V2=Node<'vec2'>

/** Drifting ice by the middle of each month, from December to March. The bays of Helsinki freeze after the turn of the year. */
const MONTHS:Readonly<Record<number,number>>={11:.35,0:.75,1:1,2:.7}
/** The share of a sheltered bay that plates of ice cover, from 0 to 1. A ride without a date is one in January. */
export function packAt(date?:Date,spell?:Spell){
  const depth=spell?.depth??0
  if(!date)return Math.min(1,.78+.2*depth)
  // From the middle of one month to the middle of the next.
  const day=date.getDate()/31-.5,month=date.getMonth(),next=(month+(day<0?11:1))%12,at=(m:number)=>MONTHS[m]??0
  return Math.min(1,at(month)+(at(next)-at(month))*Math.abs(day)+.15*depth)
}

/** Metres across a large plate and a small one. */
const PLATES=[6.4,2.1] as const
/** The plate at `p`: metres to its edge, two steady random numbers of its own, and what `p` is off its middle. */
const plate=Fn(([p]:[V2])=>{
  const i=floor(p).toVar(),f=fract(p).toVar(),first=vec4(9,0,0,0).toVar(),second=vec2(9,0).toVar()
  for(let y=-1;y<=1;y++)for(let x=-1;x<=1;x++){
    const cell=i.add(vec2(x,y)).toVar(),lot=vec2(speck(cell),speck(cell.add(37.7))).toVar(),d=length(vec2(x,y).add(lot.mul(.76).add(.12)).sub(f)).toVar()
    second.x.assign(min(second.x,max(d,first.x)))
    first.assign(d.lessThan(first.x).select(vec4(d,lot,0),first))
  }
  return vec3(second.x.sub(first.x).mul(.5),first.yz)
}).setLayout({name:'plateOfIce',type:'vec3',inputs:[{name:'p',type:'vec2'}]}) as unknown as (p:V2)=>Node<'vec3'>

/** Ice in pieces on the sea. `share` of it is covered, `pixel` is how many metres one point of the picture spans. Gives the cover, how white
 * the plate is, its raised rim, and the grey slush between. */
export function plates(p:V2,share:F,pixel:F){
  const layer=(size:number,room:F,offset:number)=>{
    const at=plate(p.div(size).add(offset)).toVar(),edge=at.x.mul(size).toVar()
    // Crowded plates touch. Where there is room they lie apart, and some are missing.
    const gap=mix(.9,.05,room).mul(size/6.4).add(at.z.mul(.12)),soft=max(pixel.mul(.7),.025)
    const here=smoothstep(room.mul(1.15),room.mul(1.15).add(.04),at.y).oneMinus()
    const cover=smoothstep(gap.sub(soft),gap.add(soft),edge).mul(here).toVar()
    const rim=smoothstep(gap.add(.05),gap.add(.3),edge).oneMinus().mul(cover)
    // Plates smaller than a point are only a tint.
    const far=smoothstep(.12,.5,pixel.div(size)).toVar()
    return vec3(mix(cover,room.mul(.86),far),mix(at.z,.5,far),rim.mul(far.oneMinus()))
  }
  const big=layer(PLATES[0],share,0).toVar(),small=layer(PLATES[1],share.mul(.9),11.3).toVar()
  const loose=small.x.mul(big.x.oneMinus()).toVar()
  return {cover:max(big.x,loose),white:mix(small.y.mul(.7),big.y,big.x),rim:max(big.z,small.z.mul(big.x.oneMinus())),slush:smoothstep(.45,.95,share)}
}
