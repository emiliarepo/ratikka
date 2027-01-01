import type {Node} from 'three/webgpu'
import {exp2,float,floor,log2,max,min,mix,pow,smoothstep} from 'three/tsl'

type F=Node<'float'>

/** What asphalt of one place has to do with water. */
interface Lie {
  /** How much tyres have pressed on it, and noise 16 cm, 3 m and 20 m wide. */
  polish:F;speck:F;patina:F;scatter:F
  /** Metres that it lies below the even road, and below zero where it stands out. */
  sunk:F
  /** From 0 to 1: a new patch, bitumen, iron, and the foot of the kerb. */
  smooth:F;tar:F;iron:F;gutter:F
}
/** How far the rain closes over the stones of a road, from 0 to 1. Wheel paths, new patches and what has sunk carry a whole film. So does bitumen, which has
 * no stones at all. The crown between the wheels and a patch that stands out shed their water. */
export function closedFilm({polish,speck,patina,scatter,sunk,smooth,tar,iron,gutter}:Lie):F{
  // The map has a tenth of the full wear in a back street and all of it on a main road. A dent of a millimetre fills as well as a deep one.
  // No path is worn evenly along its way. With one film all along, those of a straight street lay as rays from its far end.
  const uneven=patina.mul(.6).add(scatter.mul(.4))
  const wheels=smoothstep(.02,.24,polish.mul(speck.mul(.5).add(patina.mul(.9)).add(.3))).mul(.94).mul(mix(.35,1,smoothstep(.3,.62,uneven)))
  // No road is even. Its broad hollows hold a thin film between the wheels too, and that is what one sees of it from far off.
  const broad=smoothstep(.47,.66,uneven).mul(.5)
  const lies=max(max(max(wheels,broad),smoothstep(.0004,.006,sunk).mul(.88)),max(smooth.mul(.5),smoothstep(.35,.95,gutter).mul(.92)))
  return min(1,max(lies.mul(smoothstep(-.0035,-.0005,sunk).mul(.6).add(.4)),max(tar,iron.mul(.8))))
}

/** What the stones of an open road give back by day, where `edge` is 0 from straight above and 1 along the ground. It was half of what the traced road has from
 * 6 m on, and the houses hardly showed in it. */
export const openMirror=(edge:F):F=>pow(edge,3.5).mul(.575).add(.008)
/** The same where the film is closed. It always is the clearer of the two, or wheel paths would not show. */
export const closedMirror=(edge:F):F=>pow(edge,4.6).mul(.95).add(.022)
/** How far wet asphalt is a neutral grey: near the feet, where one looks down on its stones, at a cosine of `down`. Further off that grey lay over the houses in
 * the road as a veil, and there the road has its own dull colour. */
export const plainGrey=(down:F):F=>smoothstep(.1,.35,down)

/** The same on the smooth concrete of a track bed. It is closed all over, and only a little thinner in patches with wide soft edges. */
export const slabFilm=(patina:F):F=>smoothstep(.2,.7,patina).mul(.12).add(.86)

/** The finest grain, in stones to a metre, and after how many doublings of its size nothing is left but an even sheen. The largest has 88 to a metre, as
 * asphalt has no stone wider than a centimetre and a half. Six metres off that is as small as a pixel is long, and from there on the points only fade. */
const STONES=700,LAST=3
/** The sharpness of a point, and the mean of a noise from 0 to 1, blended between its places, to that power. */
const SHARP=5,MEAN=.0854
/** The tops of stones that stand out of the film, where each mirrors a point of the sky: 1 on the mean, and several times that on a few. They lie still in the
 * road. `pixel` is how many metres of the road a pixel covers across the view, and `long` along it. `noise` gives a value from 0 to 1 at that many places to a
 * metre, `aside` in the noise and `on` metres further along the view, and never a smaller copy. Each size of stone goes over into one twice as large while its points
 * are about as wide as a pixel, so they never grow into flakes. Seen flat, a pixel is much longer than wide. There the mean of four places counts, which leaves less
 * and less of each point. Cutting the noise off at a height instead gave grey scraps like torn paper. */
export function skyPoints(noise:(stones:F,aside:F,on:F)=>F,pixel:F,long:F):F{
  const wide=max(pixel,long.div(4)),size=log2(wide.mul(STONES).max(.92).div(.92)).toVar(),first=floor(size).toVar()
  const layer=(at:F)=>{
    const stones=float(STONES).div(exp2(at)).toVar()
    return [-.375,-.125,.125,.375].map(on=>pow(noise(stones,at.mul(.37),long.mul(on)),SHARP)).reduce((a,b)=>a.add(b)).div(4*MEAN)
  }
  return mix(mix(layer(first),layer(first.add(1)),smoothstep(.15,.85,size.sub(first))),1,smoothstep(LAST-1.2,LAST,size))
}
