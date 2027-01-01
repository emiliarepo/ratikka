import type {Node,Texture} from 'three/webgpu'
import {clamp,dot,exp,float,fract,max,min,mix,screenCoordinate,smoothstep,texture,vec2,vec3} from 'three/tsl'
import {number} from '../gpu/nodes.js'

type F=Node<'float'>
type V2=Node<'vec2'>
type V3=Node<'vec3'>
const weights=vec3(.2126,.7152,.0722)

/** How far a clear summer noon on Ultra is taken by a camera. It decides how much light the film gets. The film itself is that of every hour (`film.ts`). */
export const CAMERA=1
/** The share of such a noon that is in the picture: 0 at dusk, in winter, rain, snow and under a closed sky. */
export const photo=number()
/** What the picture is multiplied by beside the eye. The meter needs it, for its limits are those of the finished picture. */
export const exposure=number(1)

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
const DARK=1.35
/** How far the camera opens beside the eye. `fourth` is the mean of `brightOf`, `dark` that of `darkOf` and `eye` what the eye does with that light. */
export const metered=(fourth:F,dark:F,eye:F):F=>
  mix(1,mix(clamp(float(WHITES).div(max(fourth.pow(.25).mul(eye),1e-3)).pow(.6),LEAST,MOST),DARK,smoothstep(.25,.5,dark)),photo.mul(CAMERA))

/** What a view comes to on the film, as the mean of the powers of two of its light: streets that look right lie from .11 to .15. Below the first number everything
 * drowns, above the second it glares. Snow and the white of a closed sky are meant to be brighter. */
const DIM=[.095,.125] as const,GLARING=[.3,.42] as const
/** A lit room is no street in the shade: a hallway with dark stone and wood is dimmer than a street, and the eye opens for it as a camera would. */
const DIM_ROOM=.165,GLARING_ROOM=.24,OPENS_ROOM=1.6
/** The same where a low sun lights the clouds and the roofs and the street lies in the shade. In photographs of such an evening the paving has 50 to 75 of 255 below a
 * pale sky, and with the number of a noon the whole Senate Square was black under it. */
const DIM_LOW=.17,OPENS_LOW=1.9
/** The least that a glaring view is closed to, and the most that a dim one is opened, under a clear sky and a closed one. In the shade of a sunny street it is not a grey day. */
const CLOSES=.65,OPENS=[1.3,2.2] as const
/** What brings a view back into that range by day. `mean` is its light on the film, `closed` how far cloud covers the sky and `pale` how white the ground or the air is. In between nothing changes. */
export const comfortable=(mean:F,closed:F,pale:F,/** How far the eye is in a lit room. */room:F=float(0),/** How far it lies in the shade of a low sun. */low:F=float(0)):F=>{
  const dim=mix(mix(mix(...DIM,closed),DIM_LOW,low),DIM_ROOM,room),glaring=mix(mix(...GLARING,pale),GLARING_ROOM,room)
  return clamp(max(dim.div(max(mean,1e-3)),1).mul(min(glaring.div(max(mean,1e-3)),1)).pow(.8),CLOSES,mix(mix(mix(...OPENS,closed),OPENS_LOW,low),OPENS_ROOM,room))
}

/** How many times white a low sun may make the white walls of a view before the eye closes for them, and the least it closes to. The camera of a noon is off at
 * that hour, and in January the Cathedral was one burnt patch over blue snow. Closed further than this, the snow in the shade turned into grey ice. */
const BURNT=3,WHOLE=.85,SHIELDS=.8
export const burntOf=(shown:F):F=>{const l=min(shown,BURNT).toVar(),two=l.mul(l).toVar();return two.mul(two)}
/** `fourth` is the mean of `burntOf`. The disc of the sun fills one place in a hundred and hardly counts. */
export const shielded=(fourth:F):F=>clamp(float(WHOLE).div(max(fourth.pow(.25),1e-3)),SHIELDS,1)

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
