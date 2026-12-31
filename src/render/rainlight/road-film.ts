import type {Node} from 'three/webgpu'
import {float,max,min,mix,smoothstep} from 'three/tsl'

type F=Node<'float'>

/** What asphalt of one place has to do with water. */
interface Lie {
  /** How much tyres have polished it, and noise a few centimetres and some metres wide. */
  polish:F;speck:F;patina:F
  /** Metres that it lies below the even road, and below zero where it stands out. */
  sunk:F
  /** From 0 to 1: a new patch, bitumen, iron, and the foot of the kerb. */
  smooth:F;tar:F;iron:F;gutter:F
}
/** How far the rain closes over the stones of a road, from 0 to 1. Wheel paths, new patches and what has sunk carry a whole film. So does bitumen, which has
 * no stones at all. The crown between the wheels and a patch that stands out shed their water. */
export function closedFilm({polish,speck,patina,sunk,smooth,tar,iron,gutter}:Lie):F{
  const wheels=smoothstep(.05,.6,polish.add(speck.sub(.5).mul(.1)).add(patina.sub(.5).mul(.16))).mul(.72)
  const lies=max(max(wheels,smoothstep(.0005,.008,sunk).mul(.88)),max(smooth.mul(.5),smoothstep(.35,.95,gutter).mul(.92)))
  return min(1,max(lies.mul(smoothstep(-.0035,-.0005,sunk).mul(.6).add(.4)),max(tar,iron.mul(.8))))
}

/** Stones to a metre, small ones and the largest that asphalt has, about a centimetre wide. Clumps of three and seven centimetres lay on the road like torn paper. */
const STONES=[230,97] as const
/** The share of the road that `skyPoints` covers, at every distance. */
export const POINTS=.134
/** The tops of stones that stand out of the film, where each mirrors a point of the sky. They lie still in the road. `noise` gives a value from 0 to 1 at
 * that many places to a metre, the same for every picture, and `footprint` is how many metres of road a pixel covers. Every size goes over into the next
 * before a pixel is as wide, and the last into the mean of all, so nothing sparkles, and no distance is brighter than another. */
export function skyPoints(noise:(stones:number)=>F,footprint:F):F{
  return STONES.reduceRight<F>((further,stones)=>mix(smoothstep(.66,.8,noise(stones)),further,smoothstep(.4/stones,1.2/stones,footprint)),float(POINTS))
}
