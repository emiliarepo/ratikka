import {cameraPosition,dot,positionWorld,select,smoothstep} from 'three/tsl'
import {openSky} from '../../render/gpu/lit.js'
import {four,pair,triple} from '../../render/gpu/nodes.js'

/* Where the train that carries the eye is in its tunnel. Daylight and the lamps of the bore reach its cars one after another. */

/** The way along the track, how far along it the eye is, and which way the open track lies: 1 ahead, -1 behind, 0 without a mouth. */
export const track=four()
/** Metres of open track at the eye, less than nothing inside, and how far a bridge covers it. */
export const mouth=pair(99,0)
/** Where along the track the middle of that train is, the height of its rails, and 1 while somebody rides in it. */
export const ride=triple()
/** Metres along the track from the eye to here. */
const ahead=dot(positionWorld.xz.sub(cameraPosition.xz),track.xy)
/** The share of the sky over this place. */
export const openHere=select(track.w.abs().greaterThan(.5),smoothstep(-13,4,mouth.x.add(ahead.mul(track.w))).mul(mouth.y.oneMinus()),openSky)
/** Metres along the track. The lamps of a bore stand at every 18th, on one side and then on the other. */
export const alongTrack=track.z.add(ahead)
