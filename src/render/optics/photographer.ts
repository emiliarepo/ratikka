import type {Node,Texture} from 'three/webgpu'
import {clamp,dot,exp,float,fract,max,min,mix,screenCoordinate,smoothstep,texture,vec2,vec3} from 'three/tsl'
import {number} from '../gpu/nodes.js'

type F=Node<'float'>
type V2=Node<'vec2'>
type V3=Node<'vec3'>
const weights=vec3(.2126,.7152,.0722)

/** How far a clear summer noon on Ultra is taken by a camera, and how far its picture gets the colours of one. */
export const CAMERA=1,RESPONSE=1
/** The share of such a noon that is in the picture: 0 at dusk, in winter, rain, snow and under a closed sky. */
export const photo=number()
/** What the picture is multiplied by beside the eye. The meter needs it, for its limits are those of the finished picture. */
export const exposure=number(1)

/** What the film of a noon adds to the one of a clear day: contrast, how much the channels meet, how far strong light is held back, and the foot.
 * It lies between that film and the one that eleven sunny photographs of Helsinki ask for by their tones alone (contrast 2, foot .02). That one is for streets:
 * it took a quarter of its light from a crown in the shade. This one leaves two thirds of that there and the sunlit side of a street as bright. */
export const NOON={contrast:.2*RESPONSE,meet:.05*RESPONSE,bend:-.05*RESPONSE,toe:.004*RESPONSE}

/** A camera measures for what is bright, so that white walls keep their cornices and a cloud its folds. It is a mean of fourth powers: a tenth of the picture
 * in sunlit white counts, a lamp or the disc of the sun hardly does: with `CAP` at 3 the camera closed by a third whenever one of the 96 places met the sun. */
const CAP=1.5
export const brightOf=(light:F):F=>{const l=min(light,CAP).toVar(),two=l.mul(l).toVar();return two.mul(two)}
/** How far a place lies in the dark as the eye shows it: the road and the underside of a bridge do, a street in the shade does not. */
export const darkOf=(shown:F):F=>smoothstep(.045,.09,shown).oneMinus()
/** What the bright parts should come to, and how far the camera closes for the sun in the view and opens where nothing is white. */
const WHITES=.48,LEAST=.5,MOST=1.3
/** How many times further it opens where dark fills the picture. Under a bridge half of the places are dark, in a street at noon a fifth. Then a small bright
 * opening may burn out, for the road under the deck has to be seen: 35 to 50 of 255. */
const DARK=1.6
/** How far the camera opens beside the eye. `fourth` is the mean of `brightOf`, `dark` that of `darkOf` and `eye` what the eye does with that light. */
export const metered=(fourth:F,dark:F,eye:F):F=>
  mix(1,mix(clamp(float(WHITES).div(max(fourth.pow(.25).mul(eye),1e-3)).pow(.6),LEAST,MOST),DARK,smoothstep(.25,.5,dark)),photo.mul(CAMERA))

/** The bright air around the sun is as wide as haze makes it. A camera that measures for it holds a small sun with a short glow, and the sky is blue again a few
 * degrees beside it. `v` is one less the cosine from the sun. The whole glow burnt a fifth of the picture. */
export const aureole=(wide:V3,close:V3,v:F,/** How clean the air is, where no camera measures. */clean:F=float(0)):V3=>{
  const small=max(photo.mul(CAMERA),clean).toVar()
  return mix(wide.mul(exp(v.mul(-3))).add(close.mul(exp(v.mul(-30)))),wide.mul(.8).mul(exp(v.mul(-3))).add(close.mul(exp(v.mul(-60)).mul(.2).add(exp(v.mul(-420)).mul(.8)))),small)
}
/** The veil that the sun lays over the lens at a distance `r`, in heights of the picture. */
export const sunVeil=(r:F):F=>mix(exp(r.mul(-2.6)).mul(.13).add(float(.009).div(r.mul(r).add(.012))),exp(r.mul(-4)).mul(.03).add(float(.0016).div(r.mul(r).add(.003))),photo.mul(CAMERA))

/** Light that strays between the lenses lies evenly over the picture. It is a share of all that comes in, so black stays black
 * in the street and turns grey where the sun or a white wall fills the view. */
const STRAY=.012
export const veiled=(c:V3,all:V3):V3=>mix(c,all,photo.mul(CAMERA*STRAY))

/** The noise of a sensor, in the shade alone. `shown` is what the screen gets. */
const NOISE=.012
export const noisy=(shown:V3,grains:Texture,turn:F):V3=>{
  const at=screenCoordinate.xy.div(256).add(fract(vec2(turn.mul(7.13),turn.mul(3.71)))) as unknown as V2
  const speck=(texture(grains,at).level(float(0)) as unknown as Node<'vec4'>).x.sub(.5),light=dot(shown,weights)
  return max(shown.add(speck.mul(NOISE*CAMERA).mul(photo).mul(exp(light.mul(-9))).mul(min(light.mul(30),1))),0)
}
