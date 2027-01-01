import type {Node} from 'three/webgpu'
import {dot,max,min,mix,smoothstep,vec2} from 'three/tsl'
import {initialLevel} from './levels.js'
import {lying,surfaceWater} from './materials.js'

type F=Node<'float'>
type V3=Node<'vec3'>
/** How wet the street is, from 0 to 1, for whatever has no sky of its own to ask. Below snow nothing is. */
export const streetWet=surfaceWater.mul(lying.oneMinus())

/** Water in the pores of a stone throws back part of the light that would leave it: what comes out at a flat angle stays below the film, by
 * the square of 1.33, and meets the stone once more. So a dark stone loses nearly half of its light and a white one hardly any, and
 * whichever colour a brick has least of goes first. No other rule makes wet things deeper in colour. */
const KEPT=1-1/1.33**2
/** How far water gets into a material, from 0 for enamel to 1 for brick. */
export const SOAKS={brick:1,concrete:.95,tile:.9,wood:.9,plaster:.8,felt:.7,granite:.45,sheet:.4,enamel:.08} as const
/** A colour as it is when wet. `amount` is how much of the pores the water has filled. */
export const deepened=(dry:V3,amount:F|number):V3=>mix(dry,dry.mul(1-KEPT).div(dry.mul(KEPT).oneMinus()),amount) as unknown as V3
/** The same as a factor, for a coat whose colour Three multiplies in later. It goes by the middle of plaster, stone and zinc. */
export const dulled=(amount:F)=>amount.mul((1-KEPT)/(1-KEPT*.4)-1).add(1)

/** The smoothest that rain makes a wall on Ultra. Only what is this dull mirrors the houses opposite (`environment` in `sky-light.ts`). Anything smoother shows
 * the open sky there, and brown stone at the foot of a narrow street was blue-grey and paler than when dry. */
export const DULLEST=.44
/** How rough a wall is that the rain makes smoother by `less`. One that was smoother than `DULLEST` when dry stays as it was. */
export const filmed=(dry:F,less:F,ultra=initialLevel.passes===3):F=>ultra?max(dry.sub(less),min(dry,DULLEST)):dry.sub(less)

/** Which way the rain comes from, east and south. */
const FROM=vec2(-.91,.41)
/** How much of the rain comes to a face: all of it to what looks up, some to a wall, most of that on the windward side, and none to a soffit. */
export const rainedOn=(n:V3)=>smoothstep(-.35,.5,n.y).add(max(dot(n.xz,FROM),0).mul(.35)).min(1)
/** What a wet sheet shows of the sky along `ray`, for a view that meets it at a cosine of `facing`. Its folds and grains stand in each
 * other's way at a low angle, so a rough one never comes to a full mirror. And low over the ground there are houses and not the sky. */
export const wetSheen=(facing:F,rough:F,ray:V3)=>max(rough.oneMinus(),.02).sub(.02).mul(facing.clamp(0,1).oneMinus().pow(5)).add(.02).mul(smoothstep(-.02,.45,ray.y))
