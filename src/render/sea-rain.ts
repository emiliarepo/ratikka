import type {Node} from 'three/webgpu'
import {If,cos,exp,float,floor,fract,hash,length,mix,smoothstep,uint,vec2} from 'three/tsl'
import {rainClock,raining} from './rain/air.js'

type F=Node<'float'>
type V2=Node<'vec2'>
/** Metres across the squares in which one drop falls at a time, and how many a second. Grids that do not fit each other hide themselves. */
const GRIDS=[[.67,1.15],[.41,1.5],[.27,1.9]] as const
/** Metres from crest to crest in a ring. */
const RING=.045

/** From how far the eye takes the drops together, from 0 to 1. */
const distant=(far:F)=>smoothstep(25,130,far)
/** What rain does to the sea at `p`. `pixel` is the size of a point of the picture in metres, `way` the way of the wind, and `noise` a smooth grain.
 * `slope` are the rings of single drops near by. Further off nobody tells them apart, and there `rough` is how much they roughen the water. Between the two the water still mirrors the wall beside it. Showers fall
 * in long streaks, which drift with the wind: `heavy` is how hard it rains in this one, about 1 on the average. */
export function pelted(p:V2,pixel:F,far:F,way:V2,noise:(p:V2)=>F){
  const slope=vec2(0).toVar(),rough=float(0).toVar(),heavy=float(0).toVar()
  If(raining.greaterThan(.01),()=>{
    const q=vec2(p.dot(way).sub(rainClock.mul(6)),p.dot(vec2(way.y.negate(),way.x))).toVar(),bent=noise(q.mul(.009)).sub(.5)
    heavy.assign(smoothstep(.33,.67,noise(vec2(q.x.mul(.0075),q.y.mul(.019).add(bent.mul(3.4)))).mul(.6).add(noise(vec2(q.x.mul(.027),q.y.mul(.071).add(bent.mul(7)))).mul(.4))).mul(1.7).add(.15).mul(raining))
    const near=smoothstep(.014,.045,pixel).oneMinus().toVar()
    rough.assign(heavy.mul(mix(.0003,.004,distant(far))))
    If(near.greaterThan(0),()=>{
      GRIDS.forEach(([size,rate],layer)=>{
        const at=p.div(size).add(layer*.37).toVar(),cell=floor(at).add(4096).mod(1024).toVar(),seed=uint(cell.x).add(uint(cell.y).mul(uint(1024))).add(uint(layer*1048576)).toVar()
        const beat=rainClock.mul(rate).add(hash(seed)).toVar(),turn=uint(floor(beat)).mul(uint(2097152)).toVar(),old=fract(beat).toVar(),lot=(n:number)=>hash(seed.add(turn).add(uint(n*4194304+n)))
        // The middle keeps so far from the rim of its square that the ring never touches it.
        const off=fract(at).sub(vec2(lot(1),lot(2)).sub(.5).mul(.34).add(.5)).mul(size).toVar(),gone=length(off).toVar(),past=gone.sub(old.mul(size*.32)).toVar()
        const strong=lot(3).lessThan(heavy.mul(.9).min(1)).select(old.oneMinus().pow2(),0)
        slope.addAssign(off.div(gone.max(.002)).mul(cos(past.mul(2*Math.PI/RING)).mul(exp(past.div(RING*.9).pow2().negate())).mul(strong).mul(.62).mul(near)))
      })
    })
  })
  return {slope,rough,heavy}
}
/** The haze of all the crowns that drops throw up, as a share of what one sees at `far` metres. Close by one looks between them at what the water mirrors, and
 * far out they add up over flat water. */
export const spattered=(heavy:F,cot:F,far:F)=>heavy.mul(smoothstep(1.5,11,cot)).mul(distant(far)).mul(.36) as F
